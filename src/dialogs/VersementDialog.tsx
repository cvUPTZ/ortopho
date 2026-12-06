import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Plus, Search, Trash2, UserRound, X} from 'lucide-react';
import {HighlightText} from '../components/HighlightText';
import {Modal} from '../components/Modal';
import type {TranslationKey} from '../i18n';
import {filterAndRankPatients} from '../patientSearch';
import {todayISO} from '../storage';
import type {DB, Lang, Patient, Rdv} from '../types';
import {
  formatCurrency,
  formatDateShort,
  patientFinancials,
  rdvBilledAmount,
  rdvPaidTotal,
} from '../utils';

interface VersementDialogProps {
  open: boolean;
  patient: Patient | null;
  db: DB;
  allowPatientPicker?: boolean;
  scopeLabel: string;
  sessions: Rdv[];
  lang: Lang;
  onClose: () => void;
  onSelectPatient?: (patientId: string) => void;
  onAddVersement: (
    targetRdvIds: string[],
    amount: number,
    payDate: string,
    patientId?: string,
  ) => void;
  onRemoveVersement: (rdvId: string, payIndex: number) => void;
  onOpenRdv: (rdv: Rdv) => void;
  t: (key: TranslationKey) => string;
}

interface FlattenedVersement {
  rdv: Rdv;
  payIndex: number;
  date: string;
  amount: number;
}

export const VersementDialog: React.FC<VersementDialogProps> = ({
  open,
  patient,
  db,
  allowPatientPicker = false,
  scopeLabel,
  sessions,
  lang,
  onClose,
  onSelectPatient,
  onAddVersement,
  onRemoveVersement,
  onOpenRdv,
  t,
}) => {
  const [pickerQuery, setPickerQuery] = useState('');
  const [pickingPatient, setPickingPatient] = useState(false);
  const pickerInputRef = useRef<HTMLInputElement>(null);

  const showPicker = !patient || (allowPatientPicker && pickingPatient);

  useEffect(() => {
    if (open) {
      setPickerQuery('');
      setPickingPatient(!patient);
    }
  }, [open, patient]);

  useEffect(() => {
    if (open && showPicker) {
      const id = window.setTimeout(() => pickerInputRef.current?.focus(), 40);
      return () => window.clearTimeout(id);
    }
  }, [open, showPicker]);

  const rankedPatients = useMemo(() => {
    if (!showPicker) return [];
    return filterAndRankPatients(db.patients, pickerQuery, lang);
  }, [db.patients, pickerQuery, lang, showPicker]);

  const visiblePickerPatients = useMemo(
    () => (pickerQuery.trim() ? rankedPatients.slice(0, 60) : rankedPatients.slice(0, 30)),
    [rankedPatients, pickerQuery],
  );

  const orderedSessions = useMemo(
    () =>
      [...sessions].sort((a, b) => `${a.date} ${a.heure}`.localeCompare(`${b.date} ${b.heure}`)),
    [sessions],
  );

  const realSessionCount = useMemo(
    () =>
      orderedSessions.filter((r) => !(r.statut === 'absent' && r.tarif === 0)).length,
    [orderedSessions],
  );

  const stats = useMemo(() => {
    let billed = 0;
    let plannedTarif = 0;
    let paid = 0;
    for (const r of orderedSessions) {
      billed += rdvBilledAmount(r);
      if (r.statut === 'prevu') plannedTarif += r.tarif;
      paid += rdvPaidTotal(r);
    }
    const remaining = billed - paid;
    const totalExpected = billed + plannedTarif;
    const plannedRemaining = Math.max(0, totalExpected - paid);
    return {billed, plannedTarif, paid, remaining, plannedRemaining};
  }, [orderedSessions]);

  const versements = useMemo<FlattenedVersement[]>(() => {
    const items: FlattenedVersement[] = [];
    for (const r of orderedSessions) {
      r.pay.forEach((p, idx) => {
        items.push({rdv: r, payIndex: idx, date: p.d, amount: p.m});
      });
    }
    items.sort((a, b) => {
      const dCmp = b.date.localeCompare(a.date);
      if (dCmp !== 0) return dCmp;
      return `${b.rdv.date} ${b.rdv.heure}`.localeCompare(`${a.rdv.date} ${a.rdv.heure}`);
    });
    return items;
  }, [orderedSessions]);

  const defaultAmount =
    stats.remaining > 0
      ? stats.remaining
      : stats.plannedRemaining > 0
        ? stats.plannedRemaining
        : 0;

  const [amountInput, setAmountInput] = useState<string>(
    defaultAmount > 0 ? String(Math.round(defaultAmount)) : '',
  );
  const [dateInput, setDateInput] = useState<string>(todayISO());

  useEffect(() => {
    if (open) {
      const nextDefault =
        stats.remaining > 0
          ? stats.remaining
          : stats.plannedRemaining > 0
            ? stats.plannedRemaining
            : 0;
      setAmountInput(nextDefault > 0 ? String(Math.round(nextDefault)) : '');
      setDateInput(todayISO());
    }
  }, [open, patient?.id, scopeLabel, stats.remaining, stats.plannedRemaining]);

  const parsedAmount = Math.round(Number(amountInput));
  const canSubmit =
    Boolean(patient) && Number.isFinite(parsedAmount) && parsedAmount > 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || !patient) return;
    onAddVersement(
      orderedSessions.map((r) => r.id),
      parsedAmount,
      dateInput || todayISO(),
      patient.id,
    );
    setAmountInput('');
  };

  if (!open) return null;

  const modalTitle =
    patient && !showPicker
      ? `${t('versementDialogTitle')} — ${patient.nom}`
      : t('versementDialogTitle');

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={modalTitle}
      t={t}
      maxWidthClass="max-w-xl"
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          <div>
            {patient && showPicker && (
              <button
                type="button"
                onClick={() => setPickingPatient(false)}
                className="min-h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-700"
              >
                {t('cancel')}
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-700"
          >
            {t('close')}
          </button>
        </div>
      }
    >
      {showPicker ? (
        <div className="space-y-3">
          <div>
            <label
              htmlFor="vers-pat-search"
              className="block text-sm font-medium mb-1.5"
            >
              {t('versementSelectPatientLabel')}
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 -translate-y-1/2 start-3 h-4 w-4 text-slate-400" />
              <input
                ref={pickerInputRef}
                id="vers-pat-search"
                type="text"
                inputMode="search"
                autoComplete="off"
                spellCheck={false}
                value={pickerQuery}
                onChange={(e) => setPickerQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (
                    e.key === 'Enter' &&
                    visiblePickerPatients.length === 1 &&
                    onSelectPatient
                  ) {
                    e.preventDefault();
                    onSelectPatient(visiblePickerPatients[0].id);
                    setPickingPatient(false);
                  }
                }}
                placeholder={t('searchPatientsPlaceholder')}
                className="w-full min-h-11 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 ps-9 pe-10 py-2 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
              />
              {pickerQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setPickerQuery('');
                    pickerInputRef.current?.focus();
                  }}
                  aria-label={t('clearSearch')}
                  className="absolute top-1/2 -translate-y-1/2 end-1.5 inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          <div className="max-h-80 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800">
            {visiblePickerPatients.length === 0 ? (
              <div className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                {t('noPatientsFound')}
              </div>
            ) : (
              visiblePickerPatients.map((p) => {
                const fin = patientFinancials(db, p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      onSelectPatient?.(p.id);
                      setPickingPatient(false);
                    }}
                    className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-start hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        <HighlightText text={p.nom} query={pickerQuery} />
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate tabular-nums">
                        {p.tel ? (
                          <HighlightText text={p.tel} query={pickerQuery} />
                        ) : (
                          t(`stage_${p.stage}`)
                        )}
                      </div>
                    </div>
                    <div className="text-xs font-semibold tabular-nums shrink-0">
                      {fin.balance > 0 ? (
                        <span className="text-rose-700 dark:text-rose-400">
                          {formatCurrency(fin.balance, lang)}
                        </span>
                      ) : fin.balance < 0 ? (
                        <span className="text-emerald-700 dark:text-emerald-400">
                          {t('creditLabel')} {formatCurrency(Math.abs(fin.balance), lang)}
                        </span>
                      ) : (
                        <span className="text-slate-400 dark:text-slate-500">
                          {formatCurrency(0, lang)}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
          {rankedPatients.length > visiblePickerPatients.length && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {visiblePickerPatients.length} / {rankedPatients.length} {t('patientsCountShort')}
            </p>
          )}
        </div>
      ) : (
        patient && (
          <div className="space-y-5">
            {/* Scope & Financial Summary */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {scopeLabel} · {realSessionCount}{' '}
                  {realSessionCount > 1 ? t('sessionsCount') : t('sessionSingular')}
                </div>
                {allowPatientPicker && onSelectPatient && (
                  <button
                    type="button"
                    onClick={() => {
                      setPickerQuery('');
                      setPickingPatient(true);
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    <UserRound className="h-3.5 w-3.5" />
                    <span>{t('versementChangePatientBtn')}</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 divide-x divide-slate-200 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60">
                <div className="px-3 py-2.5">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {t('totalBilled')}
                  </div>
                  <div className="mt-0.5 text-sm font-bold tabular-nums">
                    {formatCurrency(stats.billed, lang)}
                  </div>
                  {stats.plannedTarif > 0 && (
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      + {formatCurrency(stats.plannedTarif, lang)}{' '}
                      {t('versementPlannedBilledLabel').toLowerCase()}
                    </div>
                  )}
                </div>

                <div className="px-3 py-2.5">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {t('colPaid')}
                  </div>
                  <div className="mt-0.5 text-sm font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {formatCurrency(stats.paid, lang)}
                  </div>
                </div>

                <div className="px-3 py-2.5">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {t('colRemaining')}
                  </div>
                  <div
                    className={`mt-0.5 text-sm font-bold tabular-nums ${
                      stats.remaining > 0
                        ? 'text-rose-700 dark:text-rose-400'
                        : stats.remaining < 0
                          ? 'text-teal-700 dark:text-teal-400'
                          : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {stats.remaining < 0
                      ? `${t('creditLabel')} ${formatCurrency(Math.abs(stats.remaining), lang)}`
                      : formatCurrency(stats.remaining, lang)}
                  </div>
                </div>
              </div>
            </div>

            {/* Add Versement Form */}
            <form
              onSubmit={handleSubmit}
              className="rounded-lg border border-slate-200 dark:border-slate-800 p-3.5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-semibold">{t('addPaymentLabel')}</span>
                {(stats.remaining > 0 || stats.plannedRemaining > 0) && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {stats.remaining > 0 && (
                      <>
                        <button
                          type="button"
                          onClick={() => setAmountInput(String(Math.round(stats.remaining)))}
                          className="rounded border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-medium hover:bg-slate-100 dark:hover:bg-slate-800 tabular-nums"
                        >
                          {t('versementQuickFull')} ({formatCurrency(stats.remaining, lang)})
                        </button>
                        {stats.remaining >= 200 && (
                          <button
                            type="button"
                            onClick={() =>
                              setAmountInput(String(Math.round(stats.remaining / 2)))
                            }
                            className="rounded border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-medium hover:bg-slate-100 dark:hover:bg-slate-800 tabular-nums"
                          >
                            {t('versementQuickHalf')} (
                            {formatCurrency(Math.round(stats.remaining / 2), lang)})
                          </button>
                        )}
                      </>
                    )}
                    {stats.plannedRemaining > 0 &&
                      stats.plannedRemaining !== stats.remaining && (
                        <button
                          type="button"
                          onClick={() =>
                            setAmountInput(String(Math.round(stats.plannedRemaining)))
                          }
                          className="rounded border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-medium hover:bg-slate-100 dark:hover:bg-slate-800 tabular-nums"
                        >
                          {t('versementQuickPlanned')} (
                          {formatCurrency(stats.plannedRemaining, lang)})
                        </button>
                      )}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-end gap-2.5">
                <div className="flex-1 min-w-[140px]">
                  <label
                    htmlFor="vers-amt"
                    className="block text-xs text-slate-500 dark:text-slate-400 mb-1"
                  >
                    {t('versementAmountLabel')}
                  </label>
                  <input
                    id="vers-amt"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    step={1}
                    required
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    placeholder="0"
                    className="w-full min-h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-sm tabular-nums"
                  />
                </div>

                <div>
                  <label
                    htmlFor="vers-date"
                    className="block text-xs text-slate-500 dark:text-slate-400 mb-1"
                  >
                    {t('versementDateLabel')}
                  </label>
                  <input
                    id="vers-date"
                    type="date"
                    required
                    value={dateInput}
                    onChange={(e) => setDateInput(e.target.value)}
                    className="min-h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-sm tabular-nums"
                  />
                </div>

                <button
                  type="submit"
                  disabled={!canSubmit}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-lg accent-bg px-4 py-2 text-sm font-semibold disabled:opacity-40 whitespace-nowrap"
                >
                  <Plus className="h-4 w-4" />
                  <span>{t('addPaymentBtn')}</span>
                </button>
              </div>

              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {realSessionCount === 0
                  ? t('versementAdvanceNote')
                  : t('versementAllocationNote')}
              </p>
            </form>

            {/* Versements History */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">{t('versementHistoryTitle')}</h3>
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {versements.length}
                </span>
              </div>

              {versements.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
                  {t('versementEmptyHistory')}
                </p>
              ) : (
                <ul className="divide-y divide-slate-200 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800">
                  {versements.map((v, idx) => {
                    const isAdvanceCarrier =
                      v.rdv.statut === 'absent' && v.rdv.tarif === 0;
                    return (
                      <li
                        key={`${v.rdv.id}-${v.payIndex}-${idx}`}
                        className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-sm"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 tabular-nums">
                            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                              {formatCurrency(v.amount, lang)}
                            </span>
                            <span
                              aria-hidden="true"
                              className="text-slate-300 dark:text-slate-700"
                            >
                              ·
                            </span>
                            <span className="text-xs text-slate-600 dark:text-slate-300">
                              {formatDateShort(v.date, lang)}
                            </span>
                          </div>
                          {isAdvanceCarrier ? (
                            <div className="text-[11px] text-teal-700 dark:text-teal-400 mt-0.5">
                              {t('versementAdvanceBadge')}
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenRdv(v.rdv);
                              }}
                              className="text-[11px] text-slate-500 dark:text-slate-400 hover:underline tabular-nums mt-0.5 text-start"
                            >
                              {t('versementScopeSession')} : {formatDateShort(v.rdv.date, lang)}{' '}
                              · {v.rdv.heure} · {t(`statut_${v.rdv.statut}`)}
                            </button>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => onRemoveVersement(v.rdv.id, v.payIndex)}
                          className="inline-flex min-h-8 items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 whitespace-nowrap"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>{t('removePaymentBtn')}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        )
      )}
    </Modal>
  );
};
