import {emptyAnamnese} from './storage';
import type {DB, Patient} from './types';
import {normalizeSearch} from './utils';

const SEED_ID_PREFIX = 'pat_sec_a_';
const SEED_FLAG_PREFIX = 'ortho_seed_patients_sec_a_v1_';

interface SeedPatientEntry {
  id: string;
  nom: string;
  tel: string;
  notes?: string;
}

const SECTION_A_ENTRIES: readonly SeedPatientEntry[] = [
  {id: 'pat_sec_a_01', nom: 'Azzi Anes', tel: '0549 61 70 00'},
  {id: 'pat_sec_a_02', nom: 'Arofa Amir', tel: '0667 51 10 62'},
  {id: 'pat_sec_a_03', nom: 'Adwana Nour Elhouda', tel: '0697 61 88 15 / 0553 89 32 61'},
  {
    id: 'pat_sec_a_04',
    nom: 'Ardna Meriem',
    tel: '0659 54 04 29 (M) / 0671 44 80 13 (P)',
    notes: 'Tél. mère (M) : 0659 54 04 29 · Tél. père (P) : 0671 44 80 13',
  },
  {id: 'pat_sec_a_05', nom: 'Azizi Akram', tel: '0660 44 49 06'},
  {
    id: 'pat_sec_a_06',
    nom: 'Alliche Adam',
    tel: '0541 15 80 07 (P) / 0667 84 33 32 (M)',
    notes: 'Tél. père (P) : 0541 15 80 07 · Tél. mère (M) : 0667 84 33 32',
  },
  {
    id: 'pat_sec_a_07',
    nom: 'Azouz Louiz',
    tel: '0552 22 56 99 (M) / 0659 86 06 42',
    notes: 'Tél. mère (M) : 0552 22 56 99 · 2e tél. : 0659 86 06 42',
  },
  {id: 'pat_sec_a_08', nom: 'Amiri Oussama', tel: '0557 76 28 53'},
  {id: 'pat_sec_a_09', nom: 'Amimour Mohamed', tel: '0669 48 85 56'},
  {
    id: 'pat_sec_a_10',
    nom: 'Alilouni Chakib',
    tel: '0772 60 19 71',
    notes: 'Registre (page A) : lettre "m" coupée au bord après le numéro.',
  },
  {
    id: 'pat_sec_a_11',
    nom: 'Alili Rihane',
    tel: '0778 07 08 35 / 0549 48 64 0…',
    notes: 'Registre (page A) : 2e numéro incomplet (coupé au bord) : 0549 48 64 0…',
  },
  {
    id: 'pat_sec_a_12',
    nom: 'Arson Mustapha',
    tel: '0776 42 89 63 / 0797 82 07 5…',
    notes: 'Registre (page A) : 2e numéro incomplet (coupé au bord) : 0797 82 07 5…',
  },
  {
    id: 'pat_sec_a_13',
    nom: 'Ayet Merole',
    tel: '0551 14 89 22 (M) / 0552 31 81 4…',
    notes:
      'Registre (page A) : tél. mère (M) : 0551 14 89 22 · 2e numéro incomplet (coupé au bord) : 0552 31 81 4…',
  },
  {
    id: 'pat_sec_a_14',
    nom: 'Rahmani Amira',
    tel: '0664 37 25 43',
    notes: 'Registre (page A) : début du nom taché/illisible avant "Rahmani Amira" (à vérifier).',
  },
  {
    id: 'pat_sec_a_15',
    nom: 'Yacine',
    tel: '0552 88 09 50',
    notes: 'Registre (page A) : nom de famille taché/illisible avant "Yacine" (à vérifier).',
  },
  {id: 'pat_sec_a_16', nom: 'Alleb Safori', tel: '0799 73 16 46'},
  {id: 'pat_sec_a_17', nom: 'Atil Abdrahmane', tel: '0662 53 52 54'},
  {id: 'pat_sec_a_18', nom: 'Aissat Wassim', tel: '0561 42 91 51'},
  {id: 'pat_sec_a_19', nom: 'Ayouaj Aksil', tel: '0560 92 93 67'},
  {id: 'pat_sec_a_20', nom: 'Ait Hamouche Ynas', tel: '0542 18 08 92'},
  {id: 'pat_sec_a_21', nom: 'Adila Ibrahim', tel: '0663 03 17 31'},
  {
    id: 'pat_sec_a_22',
    nom: 'Agnaou Khalil',
    tel: '0784 60 96 22 (M) / 0773 38 75 31…',
    notes:
      'Registre (page A) : tél. mère (M) : 0784 60 96 22 · 2e numéro coupé au bord : 0773 38 75 31…',
  },
  {id: 'pat_sec_a_23', nom: 'Ait Aba Arwa', tel: '0561 87 17 49'},
  {id: 'pat_sec_a_24', nom: 'Asli Ghilas', tel: '0550 83 61 86 / 0662 53 84 46 / 0779 57 15 29'},
  {
    id: 'pat_sec_a_25',
    nom: 'Atamna Mohamed',
    tel: '0794 54 82 42 / 0796 09 34…',
    notes: 'Registre (page A) : 2e numéro incomplet (coupé au bord) : 0796 09 34…',
  },
  {id: 'pat_sec_a_26', nom: 'Afafsa Oussaid', tel: '0799 81 07 27'},
  {id: 'pat_sec_a_27', nom: 'Amrache Abdelmalek', tel: '0541 59 09 90'},
  {id: 'pat_sec_a_28', nom: 'Ait Hamou Sami', tel: '0541 93 12 22'},
];

export function hasAppliedSectionASeed(scopeKey: string): boolean {
  try {
    return window.localStorage.getItem(`${SEED_FLAG_PREFIX}${scopeKey}`) === '1';
  } catch {
    return false;
  }
}

export function markSectionASeedApplied(scopeKey: string): void {
  try {
    window.localStorage.setItem(`${SEED_FLAG_PREFIX}${scopeKey}`, '1');
  } catch {
    // Ignore storage quota/block errors
  }
}

/**
 * Merges the 28 Section "A" patients into `db` if they have not been seeded yet.
 * - Skips if any `pat_sec_a_*` patient already exists in `db.patients` (prevents resurrecting
 *   intentionally deleted patients across devices).
 * - Deduplicates by normalized name against any manually entered patients.
 */
export function mergeSectionAPatients(db: DB): {nextDb: DB; addedCount: number} {
  const alreadySeededInDb = db.patients.some((p) => p.id.startsWith(SEED_ID_PREFIX));
  if (alreadySeededInDb) {
    return {nextDb: db, addedCount: 0};
  }

  const existingIds = new Set(db.patients.map((p) => p.id));
  const existingNames = new Set(db.patients.map((p) => normalizeSearch(p.nom)));

  const toAdd: Patient[] = [];
  for (const entry of SECTION_A_ENTRIES) {
    if (existingIds.has(entry.id)) continue;
    if (existingNames.has(normalizeSearch(entry.nom))) continue;
    toAdd.push({
      id: entry.id,
      nom: entry.nom,
      naissance: '',
      tel: entry.tel,
      parent: '',
      medecin: '',
      patho: '',
      motif: '',
      notes: entry.notes ?? '',
      stage: 'suivi',
      th: '',
      billingMode: 'monthly',
      an: emptyAnamnese(),
    });
  }

  if (toAdd.length === 0) {
    return {nextDb: db, addedCount: 0};
  }

  return {
    nextDb: {
      ...db,
      patients: [...db.patients, ...toAdd],
    },
    addedCount: toAdd.length,
  };
}
