import {normalizePatientText, scorePatientMatch} from './patientSearch';
import {makeId, todayISO} from './storage';
import type {DB, Lang, Patient, Rdv, Staff} from './types';
import {
  addDaysISO,
  getStaffDomain,
  getStaffTarif,
  hasOverlap,
  minutesToTime,
  timeToMinutes,
} from './utils';

export type VoicePlanningErrorCode =
  | 'key'
  | 'quota'
  | 'network'
  | 'blocked'
  | 'malformed'
  | 'timeout'
  | 'cancelled';

export class VoicePlanningError extends Error {
  code: VoicePlanningErrorCode;

  constructor(code: VoicePlanningErrorCode) {
    super(code);
    this.code = code;
  }
}

export interface VoicePlanningRawEntry {
  therapistId: string;
  therapistSpoken: string;
  dayOfWeek: number;
  date: string;
  startTime: string;
  endTime: string;
  patientId: string;
  patientSpoken: string;
  confidence: 'high' | 'medium' | 'low';
  note: string;
}

export interface VoicePlanningServerResponse {
  transcript: string;
  defaultTherapistId: string;
  defaultTherapistSpoken: string;
  entries: VoicePlanningRawEntry[];
}

export interface ResolvedVoiceEntry {
  rowId: string;
  selected: boolean;
  th: string;
  therapistSpoken: string;
  date: string;
  startTime: string;
  endTime: string;
  dur: number;
  pid: string;
  patientSpoken: string;
  confidence: 'high' | 'medium' | 'low';
  note: string;
}

export interface ResolveContext {
  db: DB;
  weekStart: string;
  fallbackDate: string;
  defaultTherapistId?: string;
}

/**
 * Normalizes a spoken/parsed clock string (e.g. "9:30", "9h30", "02:30", "14:00")
 * into 24-hour "HH:MM", applying daytime clinic 12h->24h disambiguation.
 */
export function normalizeClockTime(
  raw: string,
  openHour = '08:00',
  closeHour = '17:00',
): string {
  const cleaned = raw.trim().toLowerCase().replace(/[hH.]/g, ':');
  const m = cleaned.match(/^(\d{1,2})(?::(\d{1,2}))?$/);
  if (!m) return '';
  let hour = Number(m[1]);
  const minute = m[2] !== undefined ? Number(m[2]) : 0;
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return '';
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return '';

  const openH = Math.floor(timeToMinutes(openHour || '08:00') / 60);
  const closeH = Math.ceil(timeToMinutes(closeHour || '17:00') / 60);
  // If clinic opens at 08:00 and spoken hour is 1..7, map to afternoon 13..19 when <= closeH + 2
  if (hour >= 1 && hour < openH && hour + 12 <= Math.min(23, closeH + 3)) {
    hour += 12;
  }

  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

/**
 * Computes valid startTime, endTime, and clamped duration (5..240 min).
 */
export function computeDurationMinutes(
  rawStart: string,
  rawEnd: string,
  fallbackDur: number,
  openHour = '08:00',
  closeHour = '17:00',
): {startTime: string; endTime: string; dur: number} {
  const safeFallback = Math.min(240, Math.max(5, Math.round(fallbackDur) || 30));
  const start = normalizeClockTime(rawStart, openHour, closeHour) || openHour || '09:00';
  const startMin = timeToMinutes(start);
  let end = normalizeClockTime(rawEnd, openHour, closeHour);

  if (end) {
    let endMin = timeToMinutes(end);
    // Handle boundary crossing e.g. start=12:30, end=01:00 -> 13:00
    if (endMin <= startMin && endMin + 12 * 60 > startMin && endMin + 12 * 60 <= 23 * 60 + 59) {
      endMin += 12 * 60;
      end = minutesToTime(endMin);
    }
    const diff = endMin - startMin;
    if (diff >= 5 && diff <= 240) {
      return {startTime: start, endTime: end, dur: diff};
    }
  }

  const endMin = Math.min(23 * 60 + 59, startMin + safeFallback);
  return {
    startTime: start,
    endTime: minutesToTime(endMin),
    dur: Math.max(5, Math.min(240, endMin - startMin || safeFallback)),
  };
}

/**
 * Resolves a dayOfWeek (0=Sun..6=Sat) onto the exact YYYY-MM-DD inside the displayed Mon..Sun week.
 */
export function resolveDateInWeek(
  weekStart: string,
  dayOfWeek: number | null | undefined,
  explicitDate?: string,
  fallbackDate?: string,
): string {
  if (explicitDate && /^\d{4}-\d{2}-\d{2}$/.test(explicitDate.trim())) {
    return explicitDate.trim();
  }
  if (typeof dayOfWeek === 'number' && Number.isInteger(dayOfWeek) && dayOfWeek >= 0 && dayOfWeek <= 6) {
    // weekStart is Monday (day 1). Map 1->0, 2->1, 3->2, 4->3, 5->4, 6->5, 0->6
    const offset = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    return addDaysISO(weekStart, offset);
  }
  if (fallbackDate && /^\d{4}-\d{2}-\d{2}$/.test(fallbackDate)) {
    return fallbackDate;
  }
  return weekStart;
}

/**
 * Deterministic local fallback matcher for patients when server left patientId empty.
 */
export function matchPatientLocally(
  spoken: string,
  patients: Patient[],
): {patientId: string; confidence: 'high' | 'medium' | 'low'} {
  const q = spoken.trim();
  if (!q || patients.length === 0) return {patientId: '', confidence: 'low'};

  const normQ = normalizePatientText(q);
  if (!normQ) return {patientId: '', confidence: 'low'};

  // 1. Exact normalized name match
  for (const p of patients) {
    if (normalizePatientText(p.nom) === normQ) {
      return {patientId: p.id, confidence: 'high'};
    }
  }

  // 2. Prefix / multi-word token match via scorePatientMatch
  let best: {patient: Patient; score: number} | null = null;
  let tiesAtBest = 0;

  for (const p of patients) {
    const score = scorePatientMatch(p, q);
    if (score === null || score > 3) continue;
    if (!best || score < best.score) {
      best = {patient: p, score};
      tiesAtBest = 1;
    } else if (score === best.score) {
      tiesAtBest++;
    }
  }

  if (best) {
    if (best.score <= 1 && tiesAtBest === 1) {
      return {patientId: best.patient.id, confidence: 'high'};
    }
    if (best.score <= 2) {
      return {patientId: best.patient.id, confidence: 'medium'};
    }
    if (tiesAtBest === 1) {
      return {patientId: best.patient.id, confidence: 'medium'};
    }
  }

  return {patientId: '', confidence: 'low'};
}

/**
 * Deterministic local fallback matcher for therapists against db.staff.
 */
export function matchTherapistLocally(
  spoken: string,
  staff: Staff[],
  defaultTherapistId?: string,
): string {
  const q = normalizePatientText(spoken);
  if (q && staff.length > 0) {
    // Exact normalized match
    const exact = staff.find((s) => normalizePatientText(s.nom) === q);
    if (exact) return exact.id;

    // Token / substring match
    const qTokens = q.split(/[\s\-']+/).filter((tok) => tok.length >= 2);
    let bestId = '';
    let bestHits = 0;
    for (const s of staff) {
      const sNorm = normalizePatientText(s.nom);
      if (sNorm.includes(q) || q.includes(sNorm)) {
        return s.id;
      }
      if (qTokens.length > 0) {
        const hits = qTokens.filter((tok) => sNorm.includes(tok)).length;
        if (hits > bestHits) {
          bestHits = hits;
          bestId = s.id;
        }
      }
    }
    if (bestId && bestHits > 0) return bestId;
  }

  if (defaultTherapistId && staff.some((s) => s.id === defaultTherapistId)) {
    return defaultTherapistId;
  }
  return staff[0]?.id ?? '';
}

/**
 * Converts server-extracted raw entries into editable, validated review rows
 * strictly synced to existing db.patients and db.staff.
 */
export function resolveVoicePlanningEntries(
  raw: VoicePlanningServerResponse,
  ctx: ResolveContext,
): ResolvedVoiceEntry[] {
  const {db, weekStart, fallbackDate, defaultTherapistId} = ctx;
  const validPatientIds = new Set(db.patients.map((p) => p.id));
  const validStaffIds = new Set(db.staff.map((s) => s.id));

  const resolvedDefaultTh =
    (raw.defaultTherapistId && validStaffIds.has(raw.defaultTherapistId)
      ? raw.defaultTherapistId
      : '') ||
    matchTherapistLocally(raw.defaultTherapistSpoken, db.staff, defaultTherapistId);

  return raw.entries.map((entry, idx) => {
    const th =
      (entry.therapistId && validStaffIds.has(entry.therapistId) ? entry.therapistId : '') ||
      matchTherapistLocally(entry.therapistSpoken, db.staff, resolvedDefaultTh);

    let pid = entry.patientId && validPatientIds.has(entry.patientId) ? entry.patientId : '';
    let confidence: 'high' | 'medium' | 'low' = pid ? entry.confidence : 'low';

    if (!pid && entry.patientSpoken) {
      const localMatch = matchPatientLocally(entry.patientSpoken, db.patients);
      pid = localMatch.patientId;
      confidence = localMatch.confidence;
    }

    const date = resolveDateInWeek(weekStart, entry.dayOfWeek, entry.date, fallbackDate);
    const defaultDurNum = Number(db.cab.dur) || 30;
    const {startTime, endTime, dur} = computeDurationMinutes(
      entry.startTime,
      entry.endTime,
      defaultDurNum,
      db.cab.h1,
      db.cab.h2,
    );

    return {
      rowId: `vp_${idx}_${Date.now().toString(36)}`,
      selected: true,
      th,
      therapistSpoken: entry.therapistSpoken || raw.defaultTherapistSpoken || '',
      date,
      startTime,
      endTime,
      dur,
      pid,
      patientSpoken: entry.patientSpoken,
      confidence,
      note: entry.note,
    };
  });
}

/**
 * Checks if a review row overlaps with any existing appointment in db.rdv
 * or with another selected row in the same batch.
 */
export function checkEntryOverlap(
  entry: ResolvedVoiceEntry,
  allEntries: ResolvedVoiceEntry[],
  existingRdvs: Rdv[],
): boolean {
  if (!entry.selected || !entry.date || !entry.startTime) return false;
  if (
    hasOverlap(existingRdvs, {
      date: entry.date,
      heure: entry.startTime,
      dur: entry.dur,
      th: entry.th,
    })
  ) {
    return true;
  }

  const startA = timeToMinutes(entry.startTime);
  const endA = startA + entry.dur;
  for (const other of allEntries) {
    if (other.rowId === entry.rowId || !other.selected) continue;
    if (other.date !== entry.date || other.th !== entry.th) continue;
    const startB = timeToMinutes(other.startTime);
    const endB = startB + other.dur;
    if (startA < endB && startB < endA) {
      return true;
    }
  }
  return false;
}

/**
 * Builds valid Firestore-compatible Rdv objects from confirmed voice entries.
 * Only includes selected rows that have a valid existing patient ID.
 */
export function buildRdvsFromVoiceEntries(
  entries: ResolvedVoiceEntry[],
  db: DB,
  repeatWeeks = 1,
): Rdv[] {
  const validPatientIds = new Set(db.patients.map((p) => p.id));
  const validStaffMap = new Map(db.staff.map((s) => [s.id, s]));
  const weeks = Math.min(24, Math.max(1, Math.round(repeatWeeks) || 1));

  const created: Rdv[] = [];
  for (const entry of entries) {
    if (!entry.selected) continue;
    if (!entry.pid || !validPatientIds.has(entry.pid)) continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.date)) continue;
    if (!/^\d{2}:\d{2}$/.test(entry.startTime)) continue;

    const th = entry.th && validStaffMap.has(entry.th) ? entry.th : '';
    const staffObj = th ? validStaffMap.get(th) : undefined;
    const dom = getStaffDomain(db.domains, staffObj);
    const tarif = getStaffTarif(db, th);
    const defaultDurNum = Number(db.cab.dur) || 30;
    const dur = Math.min(240, Math.max(5, Math.round(entry.dur) || defaultDurNum));

    for (let w = 0; w < weeks; w++) {
      const date = w === 0 ? entry.date : addDaysISO(entry.date, w * 7);
      created.push({
        id: makeId('r'),
        pid: entry.pid,
        date,
        heure: entry.startTime,
        dur,
        th,
        ...(dom ? {domainId: dom.id} : {}),
        statut: 'prevu',
        kind: 'suivi',
        tarif,
        pay: [],
        note: entry.note.trim().slice(0, 500),
        rno: '',
        rem: '',
      });
    }
  }

  return created;
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = res.indexOf(',');
      resolve(commaIdx >= 0 ? res.slice(commaIdx + 1) : res);
    };
    reader.onerror = () => reject(new Error('Failed to read audio file'));
    reader.readAsDataURL(blob);
  });
}

function isVoiceErrorCode(value: unknown): value is VoicePlanningErrorCode {
  return (
    value === 'key' ||
    value === 'quota' ||
    value === 'network' ||
    value === 'blocked' ||
    value === 'malformed' ||
    value === 'timeout' ||
    value === 'cancelled'
  );
}

export async function analyzeVoicePlanningOnServer(params: {
  audioBase64?: string;
  mimeType?: string;
  transcript?: string;
  db: DB;
  weekStart: string;
  defaultTherapistId?: string;
  lang: Lang;
  signal?: AbortSignal;
}): Promise<VoicePlanningServerResponse> {
  let response: Response;
  try {
    response = await fetch('/api/gemini/voice-planning', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        audioBase64: params.audioBase64,
        mimeType: params.mimeType,
        transcript: params.transcript,
        staff: params.db.staff.map((s) => ({id: s.id, nom: s.nom})),
        patients: params.db.patients.map((p) => ({id: p.id, nom: p.nom})),
        weekStart: params.weekStart,
        today: todayISO(),
        openHour: params.db.cab.h1,
        closeHour: params.db.cab.h2,
        defaultDur: params.db.cab.dur,
        defaultTherapistId: params.defaultTherapistId || '',
        lang: params.lang,
      }),
      signal: params.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new VoicePlanningError('cancelled');
    }
    throw new VoicePlanningError('network');
  }

  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const code =
      data && typeof data === 'object' && 'error' in data
        ? (data as {error?: unknown}).error
        : undefined;
    if (isVoiceErrorCode(code)) {
      throw new VoicePlanningError(code);
    }
    if (response.status === 401 || response.status === 403 || response.status === 503) {
      throw new VoicePlanningError('key');
    }
    if (response.status === 429 || response.status === 404) {
      throw new VoicePlanningError('quota');
    }
    if (response.status === 504) {
      throw new VoicePlanningError('timeout');
    }
    throw new VoicePlanningError('network');
  }

  if (!data || typeof data !== 'object' || !Array.isArray((data as {entries?: unknown}).entries)) {
    throw new VoicePlanningError('malformed');
  }

  return data as VoicePlanningServerResponse;
}
