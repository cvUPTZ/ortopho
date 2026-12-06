import React, {useMemo, useRef, useState} from 'react';
import {Plus, Printer, Search, Wallet, X} from 'lucide-react';
import {HighlightText} from '../components/HighlightText';
import type {TranslationKey} from '../i18n';
import {
  filterAndRankPatients,
  getAvailableInitials,
  getPatientInitial,
} from '../patientSearch';
import type {DB, Patient} from '../types';
import {formatAge, formatCurrency, patientFinancials} from '../utils';

interface PatientsViewProps {
  db: DB;
  onOpenPatient: (patient: Patient | null) => void;
  onOpenVersement: (patientId: string) => void;
  onPrintDossier: (patientId: string) => void;
  t: (key: TranslationKey) => string;
}

export const PatientsView: React.FC<PatientsViewProps> = ({
  db,
  onOpenPatient,
  onOpenVersement,
  onPrintDossier,
  t,
}) => {
  const lang = db.lang;
  const [query, setQuery] = useState('');
  const [letterFilter, setLetterFilter] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);

  const availableInitials = useMemo(
    () => getAvailableInitials(db.patients, lang),
    [db.patients, lang],
  );

  // If the previously selected initial no longer exists in the list, treat it as cleared
  const activeLetter = availableInitials.includes(letterFilter) ? letterFilter : '';

  const filtered = useMemo(
    () => filterAndRankPatients(db.patients, query, lang, activeLetter),
    [db.patients, query, lang, activeLetter],
  );

  const isFiltered = Boolean(query.trim() || activeLetter);

  const handleQueryChange = (nextVal: string) => {
    setQuery(nextVal);
    // Automatically clear an active letter filter if the user starts typing a different prefix
    if (activeLetter && nextVal.trim()) {
      const typedInitial = getPatientInitial(nextVal);
      if (typedInitial !== activeLetter) {
        setLetterFilter('');
      }
    }
  };

  const handleClearSearch = () => {
    setQuery('');
    searchInputRef.current?.focus();
  };

  const handleResetAll = () => {
    setQuery('');
    setLetterFilter('');
    searchInputRef.current?.focus();
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape' && (query || activeLetter)) {
      e.preventDefault();
      handleResetAll();
    } else if (e.key === 'Enter' && query.trim() && filtered.length === 1) {
      e.preventDefault();
      onOpenPatient(filtered[0]);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-1 flex-wrap items-center gap-3 min-w-[240px]">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="pointer-events-none absolute top-1/2 -translate-y-1/2 start-3 h-4 w-4 text-slate-400" />
            <input
              ref={searchInputRef}
              type="text"
              inputMode="search"
              autoComplete="off"
              spellCheck={false}
              aria-label={t('search')}
              value={query}
              onChange={(e) => handleQueryChange(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder={t('searchPatientsPlaceholder')}
              className="w-full min-h-11 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 ps-9 pe-10 py-2 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
            />
            {query && (
              <button
                type="button"
                onClick={handleClearSearch}
                aria-label={t('clearSearch')}
                className="absolute top-1/2 -translate-y-1/2 end-1.5 inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
            {isFiltered ? (
              <>
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {filtered.length}
                </span>
                {' / '}
                <span>{db.patients.length}</span>{' '}
                <span>{t('patientsCountShort')}</span>
              </>
            ) : (
              <>
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {db.patients.length}
                </span>{' '}
                <span>{t('patientsCountShort')}</span>
              </>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onOpenPatient(null)}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg accent-bg px-4 py-2 text-sm font-semibold whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>{t('newPatient')}</span>
        </button>
      </div>

      {availableInitials.length > 1 && (
        <div
          role="group"
          aria-label={t('filterByInitialLabel')}
          className="flex items-center gap-1 overflow-x-auto pb-0.5"
        >
          <button
            type="button"
            onClick={() => setLetterFilter('')}
            className={`min-h-9 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              activeLetter === ''
                ? 'accent-bg font-semibold'
                : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {t('all')}
          </button>
          {availableInitials.map((letter) => {
            const active = activeLetter === letter;
            return (
              <button
                key={letter}
                type="button"
                onClick={() => {
                  setLetterFilter(active ? '' : letter);
                  if (!active && query.trim() && getPatientInitial(query) !== letter) {
                    setQuery('');
                  }
                }}
                className={`min-h-9 min-w-9 rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'accent-bg font-semibold'
                    : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {letter}
              </button>
            );
          })}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        {filtered.length === 0 ? (
          <div className="px-4 py-10 text-center space-y-3">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {t('noPatientsFound')}
            </p>
            {isFiltered && (
              <button
                type="button"
                onClick={handleResetAll}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
              >
                <X className="h-3.5 w-3.5" />
                <span>{t('resetSearch')}</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <th className="px-4 py-3 text-start">{t('colPatient')}</th>
                  <th className="px-4 py-3 text-start">{t('colAge')}</th>
                  <th className="px-4 py-3 text-start">{t('colPhone')}</th>
                  <th className="px-4 py-3 text-end">{t('colBalance')}</th>
                  <th className="px-4 py-3 text-end">{t('colActions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filtered.map((pat) => {
                  const fin = patientFinancials(db, pat.id);
                  const ageStr = formatAge(pat.naissance, lang, t('yearOld'), t('yearsOld'));
                  return (
                    <tr
                      key={pat.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => onOpenPatient(pat)}
                          className="text-start group"
                        >
                          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                            <span className="font-semibold text-slate-900 dark:text-slate-100 group-hover:underline">
                              <HighlightText text={pat.nom} query={query} />
                            </span>
                            <span className="text-xs text-slate-500 dark:text-slate-400">
                              <span aria-hidden="true">· </span>
                              {t(`stage_${pat.stage}`)}
                            </span>
                          </div>
                          {pat.parent && (
                            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                              <HighlightText text={pat.parent} query={query} />
                            </div>
                          )}
                        </button>
                      </td>
                      <td className="px-4 py-3 tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {ageStr}
                      </td>
                      <td className="px-4 py-3 tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {pat.tel ? <HighlightText text={pat.tel} query={query} /> : '—'}
                      </td>
                      <td className="px-4 py-3 text-end tabular-nums whitespace-nowrap">
                        {fin.balance > 0 ? (
                          <span className="font-semibold text-amber-700 dark:text-amber-400">
                            {formatCurrency(fin.balance, lang)}
                          </span>
                        ) : fin.balance < 0 ? (
                          <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                            {t('creditLabel')} {formatCurrency(Math.abs(fin.balance), lang)}
                          </span>
                        ) : (
                          <span className="text-slate-500 dark:text-slate-400">
                            {formatCurrency(0, lang)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-end whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenVersement(pat.id)}
                            title={`${t('versementBtn')} — ${pat.nom}`}
                            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                          >
                            <Wallet className="h-3.5 w-3.5" />
                            <span>{t('versementBtn')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onPrintDossier(pat.id)}
                            aria-label={`${t('fullDossierPrint')} — ${pat.nom}`}
                            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          >
                            <Printer className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
