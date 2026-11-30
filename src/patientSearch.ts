import type {Lang, Patient} from './types';
import {sortPatientsByName} from './utils';

/**
 * Normalizes Latin accents/diacritics and common Arabic letter variants
 * for fast, forgiving prefix and token search.
 */
export function normalizePatientText(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function getNormalizedChar(ch: string): string {
  const n = ch
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .toLowerCase();
  return n;
}

function tokenizeWords(normalized: string): string[] {
  return normalized.split(/[\s\-''/]+/).filter(Boolean);
}

/**
 * Returns the canonical uppercase initial letter of a patient's name (e.g. 'A', 'B', 'م').
 */
export function getPatientInitial(nom: string): string {
  const trimmed = nom.trim();
  if (!trimmed) return '#';
  const firstNorm = normalizePatientText(trimmed[0]);
  if (!firstNorm) return '#';
  const ch = firstNorm[0];
  if (/[a-z]/.test(ch)) return ch.toUpperCase();
  if (/[\u0600-\u06FF]/.test(ch)) return ch;
  return '#';
}

/**
 * Returns the sorted list of unique initials present in `patients`.
 */
export function getAvailableInitials(patients: Patient[], lang: Lang): string[] {
  const set = new Set<string>();
  for (const p of patients) {
    set.add(getPatientInitial(p.nom));
  }
  const locale = lang === 'ar' ? 'ar-DZ' : 'fr-FR';
  return Array.from(set).sort((a, b) => {
    if (a === '#') return 1;
    if (b === '#') return -1;
    return a.localeCompare(b, locale, {sensitivity: 'base'});
  });
}

/**
 * Scores how well a patient matches `rawQuery`. Lower score = better match.
 * Returns `null` if the patient does not match.
 *
 * Priority order (prefix-first):
 *  0 — Full name starts with query (or phone segment starts with numeric query)
 *  1 — Word prefix match (single word starts with query, or multi-word ordered prefix e.g. "b y" -> "Ben Ayad Yacine")
 *  2 — Unordered multi-word prefix match (e.g. "yac ben" -> "Ben Ayad Yacine")
 *  3 — Substring inside name (only for queries >= 2 chars, avoiding single-letter mid-word noise)
 *  4 — Parent name / extra text / phone digits match
 */
export function scorePatientMatch(
  patient: Pick<Patient, 'nom' | 'tel' | 'parent'>,
  rawQuery: string,
  extraText = '',
): number | null {
  const trimmed = rawQuery.trim();
  if (!trimmed) return 0;

  const queryDigits = trimmed.replace(/\D+/g, '');
  const isNumericOnly = queryDigits.length > 0 && /^[0-9\s+./\-()]+$/.test(trimmed);

  const telSegments = patient.tel
    .split('/')
    .map((seg) => seg.replace(/\D+/g, ''))
    .filter(Boolean);
  const allTelDigits = patient.tel.replace(/\D+/g, '');

  if (isNumericOnly) {
    if (telSegments.some((seg) => seg.startsWith(queryDigits))) return 0;
    if (allTelDigits.includes(queryDigits)) return 1;
    return null;
  }

  const normQuery = normalizePatientText(trimmed);
  if (!normQuery) return 0;

  const normNom = normalizePatientText(patient.nom);
  const nomWords = tokenizeWords(normNom);
  const tokens = tokenizeWords(normQuery);

  // Rank 0: Exact full-name prefix
  if (normNom.startsWith(normQuery)) {
    return 0;
  }

  // Rank 1 & 2: Word-prefix matching
  if (tokens.length === 1) {
    const tok = tokens[0];
    if (nomWords.some((w) => w.startsWith(tok))) {
      return 1;
    }
  } else if (tokens.length >= 2) {
    // Ordered word-prefix match (e.g. "ben a" or "b y" -> "Ben Ayad Yacine")
    let wordIdx = 0;
    let matchedOrdered = true;
    for (const tok of tokens) {
      let found = false;
      while (wordIdx < nomWords.length) {
        if (nomWords[wordIdx].startsWith(tok)) {
          wordIdx++;
          found = true;
          break;
        }
        wordIdx++;
      }
      if (!found) {
        matchedOrdered = false;
        break;
      }
    }
    if (matchedOrdered) return 1;

    // Unordered word-prefix match (each token matches a distinct word start)
    const used = new Set<number>();
    let matchedUnordered = true;
    for (const tok of tokens) {
      const idx = nomWords.findIndex((w, i) => !used.has(i) && w.startsWith(tok));
      if (idx === -1) {
        matchedUnordered = false;
        break;
      }
      used.add(idx);
    }
    if (matchedUnordered) return 2;
  }

  // For single-character alphabetic queries, also allow parent word-start match,
  // but avoid noisy mid-word single-letter matches.
  const normParent = normalizePatientText(patient.parent);
  const parentWords = tokenizeWords(normParent);

  if (normQuery.length === 1) {
    if (normParent.startsWith(normQuery) || parentWords.some((w) => w.startsWith(normQuery))) {
      return 4;
    }
    return null;
  }

  // Rank 3: Substring inside name (for 2+ chars)
  if (normNom.includes(normQuery) || (tokens.length >= 2 && tokens.every((tok) => normNom.includes(tok)))) {
    return 3;
  }

  // Rank 4: Parent name, extra metadata, or phone digits
  if (
    normParent.includes(normQuery) ||
    (tokens.length >= 2 && tokens.every((tok) => normParent.includes(tok)))
  ) {
    return 4;
  }

  if (queryDigits.length >= 2 && allTelDigits.includes(queryDigits)) {
    return 4;
  }

  if (extraText) {
    const normExtra = normalizePatientText(extraText);
    if (normExtra.includes(normQuery)) {
      return 4;
    }
  }

  return null;
}

/**
 * Filters and ranks patients by prefix priority, preserving alphabetical order
 * within each relevance tier.
 */
export function filterAndRankPatients(
  patients: Patient[],
  rawQuery: string,
  lang: Lang,
  letterFilter = '',
): Patient[] {
  const sorted = sortPatientsByName(patients, lang);
  const scoped = letterFilter
    ? sorted.filter((p) => getPatientInitial(p.nom) === letterFilter)
    : sorted;

  const trimmed = rawQuery.trim();
  if (!trimmed) return scoped;

  const scored: Array<{patient: Patient; score: number; index: number}> = [];
  for (let i = 0; i < scoped.length; i++) {
    const p = scoped[i];
    const score = scorePatientMatch(p, trimmed);
    if (score !== null) {
      scored.push({patient: p, score, index: i});
    }
  }

  scored.sort((a, b) => {
    if (a.score !== b.score) return a.score - b.score;
    return a.index - b.index;
  });

  return scored.map((entry) => entry.patient);
}

export interface HighlightSegment {
  text: string;
  match: boolean;
}

/**
 * Splits `text` into highlighted and non-highlighted segments corresponding to
 * the matched prefix / word-prefixes (or substring) of `rawQuery`.
 */
export function getHighlightSegments(text: string, rawQuery: string): HighlightSegment[] {
  const trimmed = rawQuery.trim();
  if (!text || !trimmed) {
    return [{text, match: false}];
  }

  const normQuery = normalizePatientText(trimmed);
  if (!normQuery) {
    return [{text, match: false}];
  }

  // Build normalized string with index mapping back to original characters
  const chars = Array.from(text);
  let normStr = '';
  const mapToOrig: number[] = [];
  for (let i = 0; i < chars.length; i++) {
    const nc = getNormalizedChar(chars[i]);
    for (let j = 0; j < nc.length; j++) {
      normStr += nc[j];
      mapToOrig.push(i);
    }
  }

  const highlightedOrig = new Array<boolean>(chars.length).fill(false);

  const markRange = (startNorm: number, lengthNorm: number) => {
    for (let k = startNorm; k < startNorm + lengthNorm && k < mapToOrig.length; k++) {
      highlightedOrig[mapToOrig[k]] = true;
    }
  };

  // 1. Direct full-string prefix match
  if (normStr.startsWith(normQuery)) {
    markRange(0, normQuery.length);
  } else {
    // 2. Match tokens at word boundaries first
    const tokens = tokenizeWords(normQuery);
    let anyWordMatch = false;
    const wordStarts: number[] = [];
    for (let i = 0; i < normStr.length; i++) {
      if (i === 0 || /[\s\-''/]/.test(normStr[i - 1])) {
        if (!/[\s\-''/]/.test(normStr[i])) {
          wordStarts.push(i);
        }
      }
    }

    const usedWords = new Set<number>();
    for (const tok of tokens) {
      const ws = wordStarts.find((start) => !usedWords.has(start) && normStr.startsWith(tok, start));
      if (ws !== undefined) {
        usedWords.add(ws);
        markRange(ws, tok.length);
        anyWordMatch = true;
      }
    }

    // 3. Fallback substring highlight (only for 2+ char queries)
    if (!anyWordMatch && normQuery.length >= 2) {
      const idx = normStr.indexOf(normQuery);
      if (idx !== -1) {
        markRange(idx, normQuery.length);
      } else {
        for (const tok of tokens) {
          if (tok.length < 2) continue;
          const tidx = normStr.indexOf(tok);
          if (tidx !== -1) markRange(tidx, tok.length);
        }
      }
    }
  }

  // Merge consecutive characters with the same match flag
  const segments: HighlightSegment[] = [];
  for (let i = 0; i < chars.length; i++) {
    const isMatch = highlightedOrig[i];
    if (segments.length > 0 && segments[segments.length - 1].match === isMatch) {
      segments[segments.length - 1].text += chars[i];
    } else {
      segments.push({text: chars[i], match: isMatch});
    }
  }
  return segments;
}
