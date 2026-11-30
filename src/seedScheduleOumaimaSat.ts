import {normalizePatientText} from './patientSearch';
import type {DB, Patient, Rdv, Staff} from './types';
import {getStaffDomain, getStaffTarif} from './utils';

const SAT_SEED_ID_PREFIX = 'rdv_sat_oumaima_';
const SAT_SEED_FLAG_PREFIX = 'ortho_seed_sat_oumaima_v1_';
const SATURDAY_DATE = '2026-12-05';

interface SaturdaySlotSpec {
  id: string;
  heure: string;
  dur: number;
  arabicLabel: string;
  matchPatient: (patients: Patient[]) => {patient: Patient; note: string} | null;
}

function findByNorm(
  patients: Patient[],
  predicate: (normNom: string, p: Patient) => boolean,
): Patient | undefined {
  return patients.find((p) => predicate(normalizePatientText(p.nom), p));
}

const SATURDAY_SLOTS: readonly SaturdaySlotSpec[] = [
  {
    id: 'rdv_sat_oumaima_01',
    heure: '09:00',
    dur: 30,
    arabicLabel: 'إسراء',
    matchPatient: (patients) => {
      const exact = findByNorm(patients, (n) => /^(isra|israa|esra)$/.test(n));
      if (exact) return {patient: exact, note: ''};
      const benHani =
        patients.find((p) => p.id === 'pat_sec_ab2_076') ??
        findByNorm(patients, (n) => /\b(isra|israa)\b/.test(n));
      return benHani
        ? {
            patient: benHani,
            note: 'Programme samedi : إسراء (vérifier si Ben Hani Isra ou Boustila Isra)',
          }
        : null;
    },
  },
  {
    id: 'rdv_sat_oumaima_02',
    heure: '09:30',
    dur: 30,
    arabicLabel: 'دارين ومحمد',
    matchPatient: (patients) => {
      const both = findByNorm(patients, (n) => /darin/.test(n) && /moh/.test(n));
      if (both) return {patient: both, note: ''};
      const darin =
        patients.find((p) => p.id === 'pat_sec_ab2_045') ??
        findByNorm(patients, (n) => /darin/.test(n));
      return darin
        ? {patient: darin, note: 'Programme samedi : دارين ومحمد (Darine et Mohamed)'}
        : null;
    },
  },
  {
    id: 'rdv_sat_oumaima_03',
    heure: '10:00',
    dur: 30,
    arabicLabel: 'معمري جابر',
    matchPatient: (patients) => {
      const exact = findByNorm(
        patients,
        (n) => /(maamri|maameri|moumri|mamri)/.test(n) && /(djaber|jaber)/.test(n),
      );
      if (exact) return {patient: exact, note: ''};
      const fallback = patients.find((p) => p.id === 'pat_sec_full3_217');
      return fallback ? {patient: fallback, note: ''} : null;
    },
  },
  {
    id: 'rdv_sat_oumaima_04',
    heure: '10:30',
    dur: 30,
    arabicLabel: 'العربي آية',
    matchPatient: (patients) => {
      const exact = findByNorm(
        patients,
        (n) => /(laribi|laarabi|larbi|laarbi|elarbi|\barbi\b)/.test(n) && /\b(aya|aia)\b/.test(n),
      );
      if (exact) return {patient: exact, note: ''};
      const family =
        patients.find((p) => p.id === 'pat_sec_full3_159') ??
        findByNorm(patients, (n) => /(laribi|laarabi|larbi)/.test(n));
      return family
        ? {
            patient: family,
            note: 'Programme samedi : العربي آية (Laribi / Laarabi Aya — fiche familiale)',
          }
        : null;
    },
  },
  {
    id: 'rdv_sat_oumaima_05',
    heure: '11:00',
    dur: 30,
    arabicLabel: 'قريشي أمير',
    matchPatient: (patients) => {
      const exact = findByNorm(
        patients,
        (n) =>
          /(kouraich|koraich|qoraich|quraich|kourich|korich)/.test(n) && /\b(amir|amer)\b/.test(n),
      );
      if (exact) return {patient: exact, note: ''};
      const fallback = patients.find((p) => p.id === 'pat_sec_full3_108');
      return fallback ? {patient: fallback, note: ''} : null;
    },
  },
  {
    id: 'rdv_sat_oumaima_06',
    heure: '11:30',
    dur: 30,
    arabicLabel: 'العربي سامي',
    matchPatient: (patients) => {
      const exact = findByNorm(
        patients,
        (n) => /(laribi|laarabi|larbi|laarbi|elarbi|\barbi\b)/.test(n) && /\bsami\b/.test(n),
      );
      if (exact) return {patient: exact, note: ''};
      const fallback = patients.find((p) => p.id === 'pat_sec_full3_159');
      return fallback ? {patient: fallback, note: ''} : null;
    },
  },
  {
    id: 'rdv_sat_oumaima_07',
    heure: '12:00',
    dur: 30,
    arabicLabel: 'شعلال',
    matchPatient: (patients) => {
      const exact = findByNorm(patients, (n) => /^(chaalal|chalal|chealal)$/.test(n));
      if (exact) return {patient: exact, note: ''};
      const chalal =
        findByNorm(patients, (n) => /(chaalal|chalal)/.test(n)) ??
        patients.find((p) => p.id === 'pat_sec_ab2_028') ??
        findByNorm(patients, (n) => /chaal/.test(n));
      return chalal ? {patient: chalal, note: 'Programme samedi : شعلال (Chalal)'} : null;
    },
  },
  {
    id: 'rdv_sat_oumaima_08',
    heure: '12:30',
    dur: 30,
    arabicLabel: 'بن سالم ضياء الدين',
    matchPatient: (patients) => {
      const exact = findByNorm(
        patients,
        (n) => /(ben\s*salem|bensalem)/.test(n) && /(dia|dhia|diya|eddine|dine)/.test(n),
      );
      if (exact) return {patient: exact, note: ''};
      const ocrVariant =
        patients.find((p) => p.id === 'pat_sec_ab2_089') ??
        findByNorm(patients, (n) => /(ben\s*salem|bensalem)/.test(n));
      return ocrVariant
        ? {
            patient: ocrVariant,
            note: 'Programme samedi : بن سالم ضياء الدين (Ben Salem Diaeddine)',
          }
        : null;
    },
  },
  {
    id: 'rdv_sat_oumaima_09',
    heure: '13:00',
    dur: 30,
    arabicLabel: 'زيتلي آية',
    matchPatient: (patients) => {
      const exact = findByNorm(
        patients,
        (n) => /(zetili|zitili|zeitli|zetli)/.test(n) && /\b(aya|aia)\b/.test(n),
      );
      if (exact) return {patient: exact, note: ''};
      const fallback = patients.find((p) => p.id === 'pat_sec_full3_317');
      return fallback ? {patient: fallback, note: ''} : null;
    },
  },
  {
    id: 'rdv_sat_oumaima_10',
    heure: '13:30',
    dur: 30,
    arabicLabel: 'محفوظ محمد',
    matchPatient: (patients) => {
      const exact = findByNorm(patients, (n) => /(mahfoud|mahfoudh)/.test(n) && /moh/.test(n));
      if (exact) return {patient: exact, note: ''};
      const ocrVariant =
        patients.find((p) => p.id === 'pat_sec_full3_186') ??
        findByNorm(patients, (n) => /mahfou/.test(n));
      return ocrVariant
        ? {
            patient: ocrVariant,
            note: 'Programme samedi : محفوظ محمد (Mahfoud / Mahfouf Mohamed)',
          }
        : null;
    },
  },
  {
    id: 'rdv_sat_oumaima_11',
    heure: '14:00',
    dur: 30,
    arabicLabel: 'عثمان محمد',
    matchPatient: (patients) => {
      const exact = findByNorm(
        patients,
        (n) => /(othman|otman|ousman|osman|athman)/.test(n) && /moh/.test(n),
      );
      if (exact) return {patient: exact, note: ''};
      const atamna =
        patients.find((p) => p.id === 'pat_sec_a_25') ??
        findByNorm(patients, (n) => /atamna/.test(n) && /moh/.test(n));
      return atamna
        ? {
            patient: atamna,
            note: 'Programme samedi : عثمان محمد (Othmane / Atamna Mohamed)',
          }
        : null;
    },
  },
  {
    id: 'rdv_sat_oumaima_12',
    heure: '14:30',
    dur: 60,
    arabicLabel: 'محناوي نوح',
    matchPatient: (patients) => {
      const exact = findByNorm(
        patients,
        (n) => /(mahnaoui|mahnawi|mehnaoui)/.test(n) && /\bnouh\b/.test(n),
      );
      if (exact) return {patient: exact, note: ''};
      const fallback = patients.find((p) => p.id === 'pat_sec_full3_185');
      return fallback ? {patient: fallback, note: ''} : null;
    },
  },
];

export function findOumaimaTherapist(staff: Staff[]): Staff | null {
  const exact = staff.find((s) => {
    const n = normalizePatientText(s.nom);
    return (n.includes('عشوش') || n.includes('achouch')) && (n.includes('اميم') || n.includes('oumaim'));
  });
  if (exact) return exact;
  return (
    staff.find((s) => {
      const n = normalizePatientText(s.nom);
      return n.includes('عشوش') || n.includes('achouch');
    }) ?? null
  );
}

export function hasAppliedOumaimaSatSeed(scopeKey: string): boolean {
  try {
    return window.localStorage.getItem(`${SAT_SEED_FLAG_PREFIX}${scopeKey}`) === '1';
  } catch {
    return false;
  }
}

export function markOumaimaSatSeedApplied(scopeKey: string): void {
  try {
    window.localStorage.setItem(`${SAT_SEED_FLAG_PREFIX}${scopeKey}`, '1');
  } catch {
    // Ignore storage quota/block errors
  }
}

/**
 * Merges the 12 Saturday sessions (2026-12-05) for therapist عشوش أميمة
 * strictly using EXISTING patients in `db.patients` (never creates new patients).
 * Returns `ready: false` if therapist عشوش أميمة is not present yet in `db.staff`.
 */
export function mergeOumaimaSaturdaySchedule(db: DB): {
  nextDb: DB;
  addedCount: number;
  ready: boolean;
} {
  const therapist = findOumaimaTherapist(db.staff);
  if (!therapist) {
    return {nextDb: db, addedCount: 0, ready: false};
  }

  const alreadySeededInDb = db.rdv.some((r) => r.id.startsWith(SAT_SEED_ID_PREFIX));
  if (alreadySeededInDb) {
    return {nextDb: db, addedCount: 0, ready: true};
  }

  const existingIds = new Set(db.rdv.map((r) => r.id));
  const occupiedTimes = new Set(
    db.rdv
      .filter((r) => r.th === therapist.id && r.date === SATURDAY_DATE && r.statut !== 'absent')
      .map((r) => r.heure),
  );

  const tarif = getStaffTarif(db, therapist.id);
  const domainId = getStaffDomain(db.domains, therapist)?.id ?? '';

  const toAdd: Rdv[] = [];
  for (const slot of SATURDAY_SLOTS) {
    if (existingIds.has(slot.id)) continue;
    if (occupiedTimes.has(slot.heure)) continue;
    const matched = slot.matchPatient(db.patients);
    if (!matched) continue;
    toAdd.push({
      id: slot.id,
      pid: matched.patient.id,
      date: SATURDAY_DATE,
      heure: slot.heure,
      statut: 'prevu',
      tarif,
      pay: [],
      note: matched.note,
      rno: '',
      kind: 'suivi',
      th: therapist.id,
      domainId,
      dur: slot.dur,
      rem: '',
    });
  }

  if (toAdd.length === 0) {
    return {nextDb: db, addedCount: 0, ready: true};
  }

  return {
    nextDb: {
      ...db,
      rdv: [...db.rdv, ...toAdd],
    },
    addedCount: toAdd.length,
    ready: true,
  };
}
