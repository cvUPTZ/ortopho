import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Check, ChevronDown, Search, X} from 'lucide-react';
import type {TranslationKey} from '../i18n';
import {filterAndRankPatients} from '../patientSearch';
import type {Lang, Patient} from '../types';
import {HighlightText} from './HighlightText';

interface PatientComboboxProps {
  id?: string;
  patients: Patient[];
  value: string;
  onChange: (patientId: string) => void;
  lang: Lang;
  t: (key: TranslationKey) => string;
  required?: boolean;
}

export const PatientCombobox: React.FC<PatientComboboxProps> = ({
  id = 'patient-combobox',
  patients,
  value,
  onChange,
  lang,
  t,
}) => {
  const selectedPatient = useMemo(
    () => patients.find((p) => p.id === value) ?? null,
    [patients, value],
  );

  const [isOpen, setIsOpen] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const matches = useMemo(
    () => filterAndRankPatients(patients, searchText, lang),
    [patients, searchText, lang],
  );

  // Sync display text when closed or when value changes externally
  useEffect(() => {
    if (!isOpen) {
      setSearchText(selectedPatient ? selectedPatient.nom : '');
    }
  }, [selectedPatient, isOpen]);

  // Reset highlighted row when filtered list changes
  useEffect(() => {
    setActiveIndex(0);
  }, [searchText, isOpen]);

  // Close when clicking outside
  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [isOpen]);

  // Keep active option visible during keyboard navigation
  useEffect(() => {
    if (!isOpen || !listRef.current) return;
    const item = listRef.current.children[activeIndex] as HTMLElement | undefined;
    item?.scrollIntoView({block: 'nearest'});
  }, [activeIndex, isOpen]);

  const handleSelect = (patient: Patient) => {
    onChange(patient.id);
    setSearchText(patient.nom);
    setIsOpen(false);
  };

  const handleClear = () => {
    onChange('');
    setSearchText('');
    setIsOpen(true);
    inputRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      setIsOpen(true);
      return;
    }
    if (!isOpen) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (matches.length > 0 ? (prev + 1) % matches.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        matches.length > 0 ? (prev - 1 + matches.length) % matches.length : 0,
      );
    } else if (e.key === 'Enter') {
      if (matches[activeIndex]) {
        e.preventDefault();
        handleSelect(matches[activeIndex]);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setIsOpen(false);
      setSearchText(selectedPatient ? selectedPatient.nom : '');
    }
  };

  const listboxId = `${id}-listbox`;

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 -translate-y-1/2 start-3 h-4 w-4 text-slate-400" />
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-autocomplete="list"
          autoComplete="off"
          value={searchText}
          onFocus={() => {
            setIsOpen(true);
            if (selectedPatient && searchText === selectedPatient.nom) {
              setSearchText('');
            }
          }}
          onChange={(e) => {
            const nextVal = e.target.value;
            setSearchText(nextVal);
            if (!isOpen) setIsOpen(true);
            if (!nextVal.trim() && value) {
              onChange('');
            }
          }}
          onKeyDown={handleKeyDown}
          placeholder={
            selectedPatient ? selectedPatient.nom : t('typeToSearchPatient')
          }
          className="w-full min-h-11 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 ps-9 pe-16 py-2 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
        />

        <div className="absolute top-1/2 -translate-y-1/2 end-1.5 flex items-center gap-0.5">
          {(searchText || value) && (
            <button
              type="button"
              onClick={handleClear}
              aria-label={t('clearSearch')}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            tabIndex={-1}
            aria-label={t('selectPatientPlaceholder')}
            onClick={() => {
              if (isOpen) {
                setIsOpen(false);
              } else {
                setIsOpen(true);
                if (selectedPatient && searchText === selectedPatient.nom) {
                  setSearchText('');
                }
                inputRef.current?.focus();
              }
            }}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors"
          >
            <ChevronDown
              className={`h-4 w-4 transition-transform ${isOpen ? 'rotate-180' : ''}`}
            />
          </button>
        </div>
      </div>

      {isOpen && (
        <div className="absolute z-40 mt-1 w-full overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 px-3 py-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            <span>
              {matches.length} / {patients.length} {t('patientsCountShort')}
            </span>
            {searchText.trim() && (
              <span className="truncate max-w-[60%]">« {searchText.trim()} »</span>
            )}
          </div>

          {matches.length === 0 ? (
            <div className="px-3 py-4 text-center text-sm text-slate-500 dark:text-slate-400">
              {t('noPatientsFound')}
            </div>
          ) : (
            <ul
              ref={listRef}
              id={listboxId}
              role="listbox"
              className="max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70"
            >
              {matches.slice(0, 80).map((pat, idx) => {
                const isSelected = pat.id === value;
                const isActive = idx === activeIndex;
                return (
                  <li
                    key={pat.id}
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelect(pat);
                    }}
                    className={`flex cursor-pointer items-center justify-between gap-3 px-3 py-2.5 text-sm transition-colors ${
                      isActive
                        ? 'bg-slate-100 dark:bg-slate-800/80'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium text-slate-900 dark:text-slate-100">
                        <HighlightText text={pat.nom} query={searchText} />
                      </div>
                      {(pat.tel || pat.parent) && (
                        <div className="truncate text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {pat.tel && <HighlightText text={pat.tel} query={searchText} />}
                          {pat.tel && pat.parent && ' · '}
                          {pat.parent && <HighlightText text={pat.parent} query={searchText} />}
                        </div>
                      )}
                    </div>
                    {isSelected && <Check className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};
