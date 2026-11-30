import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Mic,
  Plus,
  Sparkles,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import {Modal} from '../components/Modal';
import {PatientCombobox} from '../components/PatientCombobox';
import {TherapistSelectOptions} from '../components/TherapistSelectOptions';
import type {TranslationKey} from '../i18n';
import type {DB, Rdv} from '../types';
import {formatDayMonth, minutesToTime, timeToMinutes} from '../utils';
import {
  VoicePlanningError,
  type ResolvedVoiceEntry,
  analyzeVoicePlanningOnServer,
  blobToBase64,
  buildRdvsFromVoiceEntries,
  checkEntryOverlap,
  computeDurationMinutes,
  resolveVoicePlanningEntries,
} from '../voicePlanning';

interface VoicePlanningDialogProps {
  open: boolean;
  db: DB;
  weekStart: string;
  selectedDate: string;
  defaultTherapistId?: string;
  onClose: () => void;
  onConfirmAdd: (rdvs: Rdv[]) => void;
  t: (key: TranslationKey) => string;
}

function pickSupportedRecorderMime(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const VoicePlanningDialog: React.FC<VoicePlanningDialogProps> = ({
  open,
  db,
  weekStart,
  selectedDate,
  defaultTherapistId,
  onClose,
  onConfirmAdd,
  t,
}) => {
  const lang = db.lang;
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [entries, setEntries] = useState<ResolvedVoiceEntry[]>([]);
  const [hasAnalyzed, setHasAnalyzed] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [repeatWeekly, setRepeatWeekly] = useState(false);
  const [repeatWeeks, setRepeatWeeks] = useState(4);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const audioUploadRef = useRef<HTMLInputElement>(null);

  const cleanupRecording = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore stop errors during teardown
      }
    }
    mediaRecorderRef.current = null;
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((tr) => tr.stop());
      mediaStreamRef.current = null;
    }
    setIsRecording(false);
  };

  useEffect(() => {
    if (!open) {
      cleanupRecording();
      abortRef.current?.abort();
      abortRef.current = null;
      setIsAnalyzing(false);
      setRecordSeconds(0);
      setTranscript('');
      setEntries([]);
      setHasAnalyzed(false);
      setErrorMsg(null);
      setRepeatWeekly(false);
      setRepeatWeeks(4);
    }
  }, [open]);

  useEffect(() => {
    return () => {
      cleanupRecording();
      abortRef.current?.abort();
    };
  }, []);

  const mapServerError = (err: unknown): string => {
    if (err instanceof VoicePlanningError) {
      switch (err.code) {
        case 'key':
          return t('aiErrKey');
        case 'quota':
          return t('aiErrQuota');
        case 'blocked':
          return t('aiErrBlocked');
        case 'malformed':
          return t('aiErrMalformed');
        case 'timeout':
          return t('voicePlanTimeoutErr');
        case 'cancelled':
          return t('voicePlanCancelled');
        default:
          return t('aiErrNetwork');
      }
    }
    return t('aiErrNetwork');
  };

  const runAnalysis = async (payload: {
    audioBase64?: string;
    mimeType?: string;
    transcript?: string;
  }) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsAnalyzing(true);
    setErrorMsg(null);

    try {
      const response = await analyzeVoicePlanningOnServer({
        ...payload,
        db,
        weekStart,
        defaultTherapistId,
        lang,
        signal: controller.signal,
      });

      setTranscript(response.transcript);
      const resolved = resolveVoicePlanningEntries(response, {
        db,
        weekStart,
        fallbackDate: selectedDate,
        defaultTherapistId,
      });
      setEntries(resolved);
      setHasAnalyzed(true);
    } catch (err) {
      if (err instanceof VoicePlanningError && err.code === 'cancelled') {
        return;
      }
      setErrorMsg(mapServerError(err));
    } finally {
      setIsAnalyzing(false);
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
    }
  };

  const handleStartRecording = async () => {
    setErrorMsg(null);
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function' ||
      typeof MediaRecorder === 'undefined'
    ) {
      setErrorMsg(t('voicePlanMicUnsupported'));
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio: true});
      mediaStreamRef.current = stream;
      chunksRef.current = [];

      const mime = pickSupportedRecorderMime();
      const recorder = new MediaRecorder(
        stream,
        mime ? {mimeType: mime, audioBitsPerSecond: 32000} : {audioBitsPerSecond: 32000},
      );
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const finalMime = recorder.mimeType || mime || 'audio/webm';
        const blob = new Blob(chunksRef.current, {type: finalMime});
        chunksRef.current = [];

        if (mediaStreamRef.current) {
          mediaStreamRef.current.getTracks().forEach((tr) => tr.stop());
          mediaStreamRef.current = null;
        }
        if (timerRef.current !== null) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        setIsRecording(false);

        if (blob.size < 200) {
          setErrorMsg(t('voicePlanAudioTooShort'));
          return;
        }

        void (async () => {
          try {
            const base64 = await blobToBase64(blob);
            await runAnalysis({audioBase64: base64, mimeType: finalMime});
          } catch {
            setErrorMsg(t('voicePlanAudioReadErr'));
          }
        })();
      };

      recorder.start(500);
      setIsRecording(true);
      setRecordSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((prev) => prev + 1);
      }, 1000);
    } catch {
      cleanupRecording();
      setErrorMsg(t('voicePlanMicDenied'));
    }
  };

  const handleStopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      cleanupRecording();
    }
  };

  const handleAudioFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    if (file.size > 10 * 1024 * 1024) {
      setErrorMsg(t('voicePlanAudioTooLarge'));
      return;
    }
    try {
      const base64 = await blobToBase64(file);
      await runAnalysis({
        audioBase64: base64,
        mimeType: file.type || 'audio/mpeg',
      });
    } catch {
      setErrorMsg(t('voicePlanAudioReadErr'));
    }
  };

  const handleAnalyzeText = () => {
    const clean = transcript.trim();
    if (!clean) {
      setErrorMsg(t('voicePlanEmptyTextErr'));
      return;
    }
    void runAnalysis({transcript: clean});
  };

  const defaultDurNum = Number(db.cab.dur) || 30;

  const updateRow = (rowId: string, patch: Partial<ResolvedVoiceEntry>) => {
    setEntries((prev) =>
      prev.map((row) => {
        if (row.rowId !== rowId) return row;
        const next = {...row, ...patch};
        if (patch.startTime !== undefined || patch.endTime !== undefined) {
          const {startTime, endTime, dur} = computeDurationMinutes(
            next.startTime,
            next.endTime,
            row.dur || defaultDurNum,
            db.cab.h1,
            db.cab.h2,
          );
          next.startTime = startTime;
          next.endTime = endTime;
          next.dur = dur;
        }
        return next;
      }),
    );
  };

  const handleStartTimeChange = (rowId: string, newStart: string) => {
    setEntries((prev) =>
      prev.map((row) => {
        if (row.rowId !== rowId) return row;
        if (!/^\d{2}:\d{2}$/.test(newStart)) return {...row, startTime: newStart};
        const startMin = timeToMinutes(newStart);
        const endMin = Math.min(23 * 60 + 59, startMin + (row.dur || defaultDurNum));
        return {
          ...row,
          startTime: newStart,
          endTime: minutesToTime(endMin),
        };
      }),
    );
  };

  const handleEndTimeChange = (rowId: string, newEnd: string) => {
    setEntries((prev) =>
      prev.map((row) => {
        if (row.rowId !== rowId) return row;
        if (!/^\d{2}:\d{2}$/.test(newEnd) || !/^\d{2}:\d{2}$/.test(row.startTime)) {
          return {...row, endTime: newEnd};
        }
        const diff = timeToMinutes(newEnd) - timeToMinutes(row.startTime);
        if (diff >= 5 && diff <= 240) {
          return {...row, endTime: newEnd, dur: diff};
        }
        return {...row, endTime: newEnd};
      }),
    );
  };

  const handleDeleteRow = (rowId: string) => {
    setEntries((prev) => prev.filter((r) => r.rowId !== rowId));
  };

  const handleAddManualRow = () => {
    const last = entries[entries.length - 1];
    const startTime = last ? last.endTime : db.cab.h1 || '09:00';
    const dur = defaultDurNum;
    const endTime = minutesToTime(timeToMinutes(startTime) + dur);
    setEntries((prev) => [
      ...prev,
      {
        rowId: `vp_m_${Date.now().toString(36)}`,
        selected: true,
        th: last?.th || defaultTherapistId || db.staff[0]?.id || '',
        therapistSpoken: '',
        date: last?.date || selectedDate,
        startTime,
        endTime,
        dur,
        pid: '',
        patientSpoken: '',
        confidence: 'low',
        note: '',
      },
    ]);
    setHasAnalyzed(true);
  };

  const selectedEntries = useMemo(() => entries.filter((e) => e.selected), [entries]);
  const unmatchedSelectedCount = useMemo(
    () => selectedEntries.filter((e) => !e.pid).length,
    [selectedEntries],
  );
  const invalidTimeSelectedCount = useMemo(
    () =>
      selectedEntries.filter((e) => {
        if (!/^\d{2}:\d{2}$/.test(e.startTime) || !/^\d{2}:\d{2}$/.test(e.endTime)) return true;
        const diff = timeToMinutes(e.endTime) - timeToMinutes(e.startTime);
        return diff < 5 || diff > 240;
      }).length,
    [selectedEntries],
  );
  const overlapRowIds = useMemo(() => {
    const set = new Set<string>();
    for (const entry of entries) {
      if (checkEntryOverlap(entry, entries, db.rdv)) {
        set.add(entry.rowId);
      }
    }
    return set;
  }, [entries, db.rdv]);

  const effectiveWeeks = repeatWeekly ? Math.min(24, Math.max(1, repeatWeeks)) : 1;
  const totalSessionsToCreate = selectedEntries.length * effectiveWeeks;
  const canSubmit =
    selectedEntries.length > 0 &&
    unmatchedSelectedCount === 0 &&
    invalidTimeSelectedCount === 0 &&
    !isAnalyzing &&
    !isRecording;

  const handleConfirm = () => {
    if (!canSubmit) return;
    const rdvs = buildRdvsFromVoiceEntries(entries, db, effectiveWeeks);
    if (rdvs.length === 0) return;
    onConfirmAdd(rdvs);
  };

  const isDirty = entries.length > 0 || isRecording;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('voicePlanTitle')}
      t={t}
      isDirty={isDirty}
      maxWidthClass="max-w-5xl"
      footer={
        <>
          <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
            <button
              type="button"
              onClick={onClose}
              className="min-h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 font-medium hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap"
            >
              {t('cancel')}
            </button>
            {unmatchedSelectedCount > 0 && (
              <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-400 font-medium">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  {unmatchedSelectedCount} {t('voicePlanUnmatchedHint')}
                </span>
              </span>
            )}
            {unmatchedSelectedCount === 0 && invalidTimeSelectedCount > 0 && (
              <span className="inline-flex items-center gap-1.5 text-red-700 dark:text-red-400 font-medium">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{t('voicePlanInvalidTimeHint')}</span>
              </span>
            )}
          </div>
          <button
            type="button"
            disabled={!canSubmit}
            onClick={handleConfirm}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg accent-bg px-4 py-2 text-sm font-semibold disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>
              {t('voicePlanAddBtnPrefix')} {totalSessionsToCreate}{' '}
              {totalSessionsToCreate === 1 ? t('sessionSingular') : t('sessionsCount')}
            </span>
          </button>
        </>
      }
    >
      <div className="space-y-5">
        {/* Step 1: Voice capture + transcript input */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t('voicePlanSubtitle')}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {t('voicePlanExampleHint')}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!isRecording ? (
                <button
                  type="button"
                  disabled={isAnalyzing}
                  onClick={() => void handleStartRecording()}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg accent-bg px-4 py-2 text-sm font-semibold disabled:opacity-50 whitespace-nowrap"
                >
                  <Mic className="h-4 w-4" />
                  <span>{t('voicePlanStartRec')}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleStopRecording}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-red-600 hover:bg-red-700 text-white px-4 py-2 text-sm font-semibold whitespace-nowrap"
                >
                  <Square className="h-4 w-4 fill-current" />
                  <span>{t('voicePlanStopRec')}</span>
                  <span className="font-mono text-xs tabular-nums bg-red-800/60 rounded px-1.5 py-0.5">
                    {formatTimer(recordSeconds)}
                  </span>
                </button>
              )}

              <button
                type="button"
                disabled={isRecording || isAnalyzing}
                onClick={() => audioUploadRef.current?.click()}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 whitespace-nowrap"
              >
                <Upload className="h-4 w-4" />
                <span>{t('voicePlanUploadAudio')}</span>
              </button>
              <input
                ref={audioUploadRef}
                type="file"
                accept="audio/*"
                onChange={(e) => void handleAudioFileChange(e)}
                className="hidden"
              />
            </div>
          </div>

          {isRecording && (
            <div className="flex items-center gap-2.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-sm text-red-900 dark:text-red-200">
              <span className="h-2.5 w-2.5 rounded-full bg-red-600 shrink-0" />
              <span className="font-medium">{t('voicePlanListeningMsg')}</span>
              <span className="ms-auto font-mono text-xs font-semibold tabular-nums">
                {formatTimer(recordSeconds)}
              </span>
            </div>
          )}

          {isAnalyzing && (
            <div className="flex items-center gap-2.5 rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50 dark:bg-blue-950/40 px-3.5 py-2.5 text-sm text-blue-900 dark:text-blue-200">
              <Loader2 className="h-4 w-4 animate-spin shrink-0" />
              <span className="font-medium">{t('voicePlanAnalyzingMsg')}</span>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-3.5 py-2.5 text-sm text-red-900 dark:text-red-200"
            >
              <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Transcript / Direct text dictation fallback */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="voice-plan-transcript"
                className="text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                {t('voicePlanTranscriptLabel')}
              </label>
              <button
                type="button"
                disabled={isRecording || isAnalyzing || !transcript.trim()}
                onClick={handleAnalyzeText}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-45 whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5 accent-text" />
                <span>{t('voicePlanAnalyzeBtn')}</span>
              </button>
            </div>
            <textarea
              id="voice-plan-transcript"
              rows={3}
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              placeholder={t('voicePlanTranscriptPlaceholder')}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            />
          </div>
        </section>

        {/* Step 2: Review & Sync Table */}
        {(hasAnalyzed || entries.length > 0) && (
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {t('voicePlanReviewTitle')} ({entries.length})
                </h3>
                <span className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                  {selectedEntries.length - unmatchedSelectedCount}/{selectedEntries.length}{' '}
                  {t('voicePlanSyncedCount')}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={repeatWeekly}
                    onChange={(e) => setRepeatWeekly(e.target.checked)}
                    className="h-4 w-4 rounded"
                  />
                  <span>{t('repeatWeeklyLabel')}</span>
                </label>
                {repeatWeekly && (
                  <label className="inline-flex items-center gap-1.5 text-xs sm:text-sm">
                    <input
                      type="number"
                      min={2}
                      max={24}
                      value={repeatWeeks}
                      onChange={(e) =>
                        setRepeatWeeks(Math.min(24, Math.max(2, Number(e.target.value) || 2)))
                      }
                      className="w-16 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-sm tabular-nums"
                    />
                    <span className="text-slate-600 dark:text-slate-400">{t('weeksLabel')}</span>
                  </label>
                )}
                <button
                  type="button"
                  onClick={handleAddManualRow}
                  className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{t('voicePlanAddRowBtn')}</span>
                </button>
              </div>
            </div>

            {entries.length === 0 ? (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                {t('voicePlanNoEntries')}
              </div>
            ) : (
              <div className="space-y-2.5">
                {entries.map((row) => {
                  const hasConflict = overlapRowIds.has(row.rowId);
                  const missingPatient = row.selected && !row.pid;
                  const timeDiff =
                    /^\d{2}:\d{2}$/.test(row.startTime) && /^\d{2}:\d{2}$/.test(row.endTime)
                      ? timeToMinutes(row.endTime) - timeToMinutes(row.startTime)
                      : 0;
                  const badTime = row.selected && (timeDiff < 5 || timeDiff > 240);

                  return (
                    <div
                      key={row.rowId}
                      className={`rounded-xl border p-3 transition-colors ${
                        !row.selected
                          ? 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 opacity-60'
                          : missingPatient || badTime
                            ? 'border-amber-300 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                      }`}
                    >
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-start">
                        {/* Select checkbox */}
                        <div className="lg:col-span-1 flex items-center justify-between lg:justify-center lg:pt-2.5">
                          <input
                            type="checkbox"
                            checked={row.selected}
                            onChange={(e) => updateRow(row.rowId, {selected: e.target.checked})}
                            aria-label={t('voicePlanIncludeRow')}
                            className="h-4 w-4 rounded"
                          />
                          <button
                            type="button"
                            onClick={() => handleDeleteRow(row.rowId)}
                            aria-label={t('delete')}
                            className="lg:hidden inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>

                        {/* Therapist */}
                        <div className="lg:col-span-3 space-y-1">
                          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            {t('therapistLabel')}
                          </label>
                          <select
                            value={row.th}
                            onChange={(e) => updateRow(row.rowId, {th: e.target.value})}
                            className="min-h-10 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-sm"
                          >
                            <option value="">{t('unassigned')}</option>
                            <TherapistSelectOptions db={db} t={t} showPrice={false} />
                          </select>
                          {row.therapistSpoken && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {t('voicePlanSpokenPrefix')} « {row.therapistSpoken} »
                            </p>
                          )}
                        </div>

                        {/* Day / Date */}
                        <div className="lg:col-span-2 space-y-1">
                          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            {t('dateLabel')}
                          </label>
                          <input
                            type="date"
                            value={row.date}
                            onChange={(e) => updateRow(row.rowId, {date: e.target.value})}
                            className="min-h-10 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 text-sm tabular-nums"
                          />
                          <p className="text-[11px] font-medium text-slate-600 dark:text-slate-400 capitalize">
                            {formatDayMonth(row.date, lang)}
                          </p>
                        </div>

                        {/* Start & End time */}
                        <div className="lg:col-span-2 space-y-1">
                          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            {t('voicePlanTimeRangeLabel')}
                          </label>
                          <div className="grid grid-cols-2 gap-1.5">
                            <input
                              type="time"
                              value={row.startTime}
                              onChange={(e) => handleStartTimeChange(row.rowId, e.target.value)}
                              aria-label={t('voicePlanStartTime')}
                              className={`min-h-10 w-full rounded-lg border bg-white dark:bg-slate-950 px-1.5 py-1.5 text-xs sm:text-sm tabular-nums ${
                                badTime
                                  ? 'border-red-400 dark:border-red-700'
                                  : 'border-slate-300 dark:border-slate-700'
                              }`}
                            />
                            <input
                              type="time"
                              value={row.endTime}
                              onChange={(e) => handleEndTimeChange(row.rowId, e.target.value)}
                              aria-label={t('voicePlanEndTime')}
                              className={`min-h-10 w-full rounded-lg border bg-white dark:bg-slate-950 px-1.5 py-1.5 text-xs sm:text-sm tabular-nums ${
                                badTime
                                  ? 'border-red-400 dark:border-red-700'
                                  : 'border-slate-300 dark:border-slate-700'
                              }`}
                            />
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {timeDiff >= 5 && timeDiff <= 240
                              ? `${timeDiff} min`
                              : t('voicePlanInvalidTimeShort')}
                          </p>
                        </div>

                        {/* Patient (synced with db.patients via PatientCombobox) */}
                        <div className="lg:col-span-3 space-y-1">
                          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            {t('patientLabel')}
                          </label>
                          <PatientCombobox
                            id={`vp-pat-${row.rowId}`}
                            patients={db.patients}
                            value={row.pid}
                            onChange={(pid) =>
                              updateRow(row.rowId, {
                                pid,
                                confidence: pid ? 'high' : 'low',
                              })
                            }
                            lang={lang}
                            t={t}
                          />
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
                            {row.patientSpoken && (
                              <span className="text-slate-500 dark:text-slate-400 truncate max-w-full">
                                {t('voicePlanSpokenPrefix')} « {row.patientSpoken} »
                              </span>
                            )}
                            {missingPatient ? (
                              <span className="font-semibold text-amber-700 dark:text-amber-400">
                                {t('voicePlanSelectPatientWarn')}
                              </span>
                            ) : row.pid && row.confidence === 'medium' ? (
                              <span className="font-medium text-blue-700 dark:text-blue-400">
                                {t('voicePlanVerifyMatch')}
                              </span>
                            ) : null}
                          </div>
                        </div>

                        {/* Delete row button (desktop) */}
                        <div className="hidden lg:flex lg:col-span-1 items-center justify-end pt-6">
                          <button
                            type="button"
                            onClick={() => handleDeleteRow(row.rowId)}
                            aria-label={t('delete')}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      {hasConflict && (
                        <div className="mt-2 flex items-center gap-1.5 text-xs text-amber-800 dark:text-amber-300">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          <span>{t('voicePlanOverlapWarn')}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>
    </Modal>
  );
};
