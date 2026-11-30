import {emptyAnamnese} from './storage';
import type {DB, Patient} from './types';
import {normalizeSearch} from './utils';

const BATCH2_ID_PREFIX = 'pat_sec_ab2_';
const BATCH2_FLAG_PREFIX = 'ortho_seed_patients_sec_ab_v2_';

interface SeedPatientEntry {
  id: string;
  nom: string;
  tel: string;
  notes?: string;
}

const BATCH2_ENTRIES: readonly SeedPatientEntry[] = [
  // Section A — Page 2 (24 unique patients; Adoune Batoul / Batoule merged)
  {id: 'pat_sec_ab2_001', nom: 'Alouache Abdladim', tel: '0540 33 23 45'},
  {id: 'pat_sec_ab2_002', nom: 'Atala Marai', tel: '0551 60 20 38'},
  {id: 'pat_sec_ab2_003', nom: 'Alouane Ishak', tel: '0655 39 81 47'},
  {id: 'pat_sec_ab2_004', nom: 'Amalou Nour Elbatoul', tel: '0667 59 49 20'},
  {id: 'pat_sec_ab2_005', nom: 'Adjraid Takwa', tel: '0541 29 46 65'},
  {id: 'pat_sec_ab2_006', nom: 'Amrouche Serie', tel: '0541 26 22 88'},
  {id: 'pat_sec_ab2_007', nom: 'Akhrib Abd Elallah', tel: '0549 67 35 65'},
  {id: 'pat_sec_ab2_008', nom: 'Amer Mohamed (Reiba)', tel: '0557 54 85 78'},
  {id: 'pat_sec_ab2_009', nom: 'Abdelmeziane Amir', tel: '0555 94 96 12'},
  {id: 'pat_sec_ab2_010', nom: 'Ammeziane Motasime', tel: '0550 04 16 40'},
  {
    id: 'pat_sec_ab2_011',
    nom: 'Allouche Oussama',
    tel: '0657 39 61 61 / 0658 28 11 32 (M)',
    notes: '1er tél. : 0657 39 61 61 · Tél. mère (M) : 0658 28 11 32',
  },
  {
    id: 'pat_sec_ab2_012',
    nom: 'Adoune Batoul',
    tel: '0551 20 92 07 (P) / 0662 51 45 15 / 0779 91 17 41',
    notes: 'Tél. père (P) : 0551 20 92 07 · Autres tél. : 0662 51 45 15 / 0779 91 17 41',
  },
  {
    id: 'pat_sec_ab2_013',
    nom: 'Abd Alaoui Racim',
    tel: '0552 68 48 59 / 0780 86 37 38 (M) / 0550 48 98 28 (M)',
    notes: '1er tél. : 0552 68 48 59 · Tél. mère (M) : 0780 86 37 38 / 0550 48 98 28',
  },
  {id: 'pat_sec_ab2_014', nom: 'Awadi Haitam', tel: '0662 96 81 97'},
  {id: 'pat_sec_ab2_015', nom: 'Arar Mohamed', tel: '0661 36 63 05'},
  {id: 'pat_sec_ab2_016', nom: 'Amelal Abd Rahmane', tel: '0540 16 48 72'},
  {id: 'pat_sec_ab2_017', nom: 'Atar Ousaid', tel: '0770 35 35 78'},
  {id: 'pat_sec_ab2_018', nom: 'Amri Salem', tel: '0698 95 65 01'},
  {id: 'pat_sec_ab2_019', nom: 'Azzdine Sidra', tel: '0667 23 31 53'},
  {id: 'pat_sec_ab2_020', nom: 'Amrane Ishak', tel: '0660 63 31 66'},
  {id: 'pat_sec_ab2_021', nom: 'Azzdine Nouir', tel: '0551 85 85 83'},
  {id: 'pat_sec_ab2_022', nom: 'Allami Abdelmezid', tel: '0774 80 60 17'},
  {id: 'pat_sec_ab2_023', nom: 'Afkir Mahmoudi', tel: '0781 72 03 28'},
  {id: 'pat_sec_ab2_024', nom: 'Aouabdi Zakaria', tel: '0772 14 74 99'},

  // Section A — Page 3 (5 unique patients; Amri Salem already included above)
  {id: 'pat_sec_ab2_025', nom: 'Akloul Asmat', tel: '0554 05 84 26'},
  {id: 'pat_sec_ab2_026', nom: 'Amedjoudj Amalia', tel: '0552 87 34 14'},
  {
    id: 'pat_sec_ab2_027',
    nom: 'Atousa Islam Zakaria',
    tel: '0655 15 97 71',
    notes: 'Registre (page A) : première lettre du nom légèrement coupée au bord gauche (à vérifier).',
  },
  {id: 'pat_sec_ab2_028', nom: 'Ait Chalal Adam', tel: '0542 09 96 18'},
  {id: 'pat_sec_ab2_029', nom: 'Amalal Ibrahim', tel: '0553 75 98 49'},

  // Section B — Page 1 (28 patients)
  {
    id: 'pat_sec_ab2_030',
    nom: 'Boora Iyad',
    tel: '0555 97 54 17 (M) / 0560 07 66 63 (P)',
    notes: 'Tél. mère (M) : 0555 97 54 17 · Tél. père (P) : 0560 07 66 63',
  },
  {id: 'pat_sec_ab2_031', nom: 'Bouaiga Yacine', tel: '0553 63 36 07'},
  {id: 'pat_sec_ab2_032', nom: 'Boulache Amine', tel: '0669 75 89 87 / 0661 45 58 49'},
  {
    id: 'pat_sec_ab2_033',
    nom: 'Bouahla Sondos',
    tel: '0660 88 43 14 (P) / 0669 45 69 54 (M)',
    notes: 'Tél. père (P) : 0660 88 43 14 · Tél. mère (M) : 0669 45 69 54',
  },
  {id: 'pat_sec_ab2_034', nom: 'Benchikha Nour', tel: '0550 80 97 36'},
  {
    id: 'pat_sec_ab2_035',
    nom: 'Boulouf Anfel',
    tel: '0667 54 86 84 (P) / 0777 43 07 39 (M)',
    notes: 'Tél. père (P) : 0667 54 86 84 · Tél. mère (M) : 0777 43 07 39',
  },
  {id: 'pat_sec_ab2_036', nom: 'Badaoui Yasmine', tel: '0780 02 38 04'},
  {id: 'pat_sec_ab2_037', nom: 'Badih Dania', tel: '0540 82 85 11'},
  {id: 'pat_sec_ab2_038', nom: 'Benbroze Hadil', tel: '0673 97 27 98'},
  {id: 'pat_sec_ab2_039', nom: 'Boudane Ahmed', tel: '0656 75 64 79'},
  {id: 'pat_sec_ab2_040', nom: 'Bouhafs Yahia', tel: '0558 05 00 99'},
  {id: 'pat_sec_ab2_041', nom: 'Boukarm Wassim', tel: '0551 02 17 29'},
  {id: 'pat_sec_ab2_042', nom: 'Bouteldji Ossama', tel: '0540 90 01 39 / 0790 41 41 42'},
  {
    id: 'pat_sec_ab2_043',
    nom: 'Bouladji Milina',
    tel: '0561 81 20 16 (M) / 0661 44 71 25 (P)',
    notes: 'Tél. mère (M) : 0561 81 20 16 · Tél. père (P) : 0661 44 71 25',
  },
  {id: 'pat_sec_ab2_044', nom: 'Badji Anes', tel: '0561 86 54 10'},
  {id: 'pat_sec_ab2_045', nom: 'Bezzi Darin', tel: '0549 25 48 21'},
  {id: 'pat_sec_ab2_046', nom: 'Benhatab Yacine', tel: '0562 91 19 38'},
  {id: 'pat_sec_ab2_047', nom: 'Belgaoui Ibrahim', tel: '0552 11 03 81'},
  {id: 'pat_sec_ab2_048', nom: 'Ben Aaide Yacine', tel: '0697 45 03 65'},
  {id: 'pat_sec_ab2_049', nom: 'Ben Aaide Ossama', tel: '0781 69 18 51 / 0782 58 17 21'},
  {id: 'pat_sec_ab2_050', nom: 'Belkadi', tel: '0667 75 36 01'},
  {id: 'pat_sec_ab2_051', nom: 'Belhi Lamar', tel: '0671 00 90 97'},
  {id: 'pat_sec_ab2_052', nom: 'Belgarai Hani', tel: '0559 66 18 30 / 0553 94 35 82'},
  {
    id: 'pat_sec_ab2_053',
    nom: 'Benchikhe Ali',
    tel: '0782 83 12 72',
    notes: 'Registre (page B) : chiffre "5" noté au-dessus du "8" dans 83 (à vérifier : 0782 83 ou 0782 53).',
  },
  {id: 'pat_sec_ab2_054', nom: 'Brafia Asil', tel: '0557 50 20 64 / 0699 26 06 48'},
  {id: 'pat_sec_ab2_055', nom: 'Bouzid Zaina', tel: '0670 43 95 16'},
  {id: 'pat_sec_ab2_056', nom: 'Boufrioua Mohamed', tel: '0791 14 19 18'},
  {id: 'pat_sec_ab2_057', nom: 'Bouchouk Amir', tel: '0555 17 92 42'},

  // Section B — Page 2 (28 patients)
  {id: 'pat_sec_ab2_058', nom: 'Ben Tebiche Hossam', tel: '0558 83 59 94'},
  {id: 'pat_sec_ab2_059', nom: 'Bousbaa Iyad', tel: '0540 95 93 25'},
  {id: 'pat_sec_ab2_060', nom: 'Ben Halima Adam', tel: '0660 65 13 20 / 0669 60 83 47'},
  {
    id: 'pat_sec_ab2_061',
    nom: 'Boutite Adam',
    tel: '0793 60 77 99 / 0770 02 01 30 (P)',
    notes: '1er tél. : 0793 60 77 99 · Tél. père (P) : 0770 02 01 30',
  },
  {id: 'pat_sec_ab2_062', nom: 'Boukhlifa Yakoub', tel: '0664 84 21 90'},
  {id: 'pat_sec_ab2_063', nom: 'Boulkhout Anes', tel: '0770 50 80 93'},
  {id: 'pat_sec_ab2_064', nom: 'Belka Louai', tel: '0661 35 53 71'},
  {id: 'pat_sec_ab2_065', nom: 'Ben Mahfoud Ishak', tel: '0561 14 90 44'},
  {id: 'pat_sec_ab2_066', nom: 'Belkaci Maria', tel: '0559 37 18 79'},
  {
    id: 'pat_sec_ab2_067',
    nom: 'Boudaren',
    tel: '0661 65 42 69 / 0655 33 42 47 (M)',
    notes: '1er tél. : 0661 65 42 69 · Tél. mère (M) : 0655 33 42 47',
  },
  {id: 'pat_sec_ab2_068', nom: 'Bouawa Rami', tel: '0557 35 37 86'},
  {id: 'pat_sec_ab2_069', nom: 'Bouzagzi Anes', tel: '0770 55 83 21'},
  {id: 'pat_sec_ab2_070', nom: 'Boussa Aylan', tel: '0556 04 07 39 / 0784 24 32 06'},
  {id: 'pat_sec_ab2_071', nom: 'Boudogzdane Asil', tel: '0779 20 73 57 / 0796 70 99 82'},
  {
    id: 'pat_sec_ab2_072',
    nom: 'Benchanaaf Haroun',
    tel: '0770 84 99 96 (P) / 0559 20 91 67 (M)',
    notes: 'Tél. père (P) : 0770 84 99 96 · Tél. mère (M) : 0559 20 91 67',
  },
  {id: 'pat_sec_ab2_073', nom: 'Belkacemi Marya', tel: '0664 61 60 83'},
  {id: 'pat_sec_ab2_074', nom: 'Bimimoune Nour Elyakin', tel: '0659 69 81 60'},
  {
    id: 'pat_sec_ab2_075',
    nom: 'Boumadane Maram',
    tel: '0553 73 47 33 (P) / 0656 56 98 46 (M)',
    notes: 'Tél. père (P) : 0553 73 47 33 · Tél. mère (M) : 0656 56 98 46',
  },
  {id: 'pat_sec_ab2_076', nom: 'Ben Hani Isra', tel: '0657 95 60 14'},
  {
    id: 'pat_sec_ab2_077',
    nom: 'Ben Naili',
    tel: '',
    notes: 'Registre (page B) : aucun numéro de téléphone inscrit.',
  },
  {
    id: 'pat_sec_ab2_078',
    nom: 'Ben Ayad Yacine',
    tel: '0697 45 03 65',
    notes: 'Registre (page B) : même numéro que Ben Aaide Yacine (à vérifier si doublon).',
  },
  {id: 'pat_sec_ab2_079', nom: 'Betaher Abdelmadjid', tel: '0552 19 91 36'},
  {
    id: 'pat_sec_ab2_080',
    nom: 'Boudaine',
    tel: '',
    notes: 'Registre (page B) : aucun numéro de téléphone inscrit.',
  },
  {
    id: 'pat_sec_ab2_081',
    nom: 'Boutajan Chotwassim',
    tel: '',
    notes: 'Registre (page B) : aucun numéro de téléphone inscrit.',
  },
  {id: 'pat_sec_ab2_082', nom: 'Boulanouar Imade', tel: '0540 20 73 01'},
  {id: 'pat_sec_ab2_083', nom: 'Bourada Mohamed', tel: '0775 33 57 28'},
  {id: 'pat_sec_ab2_084', nom: 'Belkadi Lina', tel: '0796 11 00 46'},
  {id: 'pat_sec_ab2_085', nom: 'Ben Amara Moh Ayman', tel: '0559 26 64 35'},

  // Section B — Page 3 (28 patients)
  {id: 'pat_sec_ab2_086', nom: 'Boughaba Moh Islam', tel: '0662 10 13 51'},
  {id: 'pat_sec_ab2_087', nom: 'Boutaleb Zakaria', tel: '0555 01 91 04'},
  {id: 'pat_sec_ab2_088', nom: 'Bernaoui Mehdi', tel: '0550 04 53 60'},
  {id: 'pat_sec_ab2_089', nom: 'Ben Salem Daoudia', tel: '0660 13 17 95'},
  {
    id: 'pat_sec_ab2_090',
    nom: 'Ben Kerira Hodayfa',
    tel: '0540 67 34 07 (M) / 0550 84 78 49 (P)',
    notes: 'Tél. mère (M) : 0540 67 34 07 · Tél. père (P) : 0550 84 78 49',
  },
  {
    id: 'pat_sec_ab2_091',
    nom: 'Benkouche Arwa',
    tel: '',
    notes: 'Registre (page B) : aucun numéro de téléphone inscrit.',
  },
  {id: 'pat_sec_ab2_092', nom: 'Beldjouhri Islam', tel: '0781 35 32 38 / 0784 79 38 29'},
  {
    id: 'pat_sec_ab2_093',
    nom: 'Benche Mehraze',
    tel: '0557 37 91 06 / 0553 60 96 08 (P)',
    notes: '1er tél. : 0557 37 91 06 · Tél. père (P) : 0553 60 96 08',
  },
  {
    id: 'pat_sec_ab2_094',
    nom: 'Bousabha Sondos',
    tel: '0794 26 31 36 (P)',
    notes: 'Tél. père (P) : 0794 26 31 36',
  },
  {
    id: 'pat_sec_ab2_095',
    nom: 'Boustila Isra',
    tel: '0555 19 14 04 (M) / 0551 71 94 29',
    notes: 'Tél. mère (M) : 0555 19 14 04 · 2e tél. : 0551 71 94 29',
  },
  {id: 'pat_sec_ab2_096', nom: 'Bandri Ilyane', tel: '0540 97 65 98'},
  {id: 'pat_sec_ab2_097', nom: 'Bellal Iyad', tel: '0779 38 84 23'},
  {
    id: 'pat_sec_ab2_098',
    nom: 'Balouza Nour Elaikin',
    tel: '0662 91 08 94 (P) / 0563 58 91 04 (M)',
    notes: 'Tél. père (P) : 0662 91 08 94 · Tél. mère (M) : 0563 58 91 04',
  },
  {id: 'pat_sec_ab2_099', nom: 'Ben Iladjawad', tel: '0541 36 31 26 / 0552 96 22 44'},
  {id: 'pat_sec_ab2_100', nom: 'Boudraa Mohamed', tel: '0559 01 33 74 / 0562 96 07 02'},
  {id: 'pat_sec_ab2_101', nom: 'Belaid Alaa', tel: '0560 65 89 52'},
  {id: 'pat_sec_ab2_102', nom: 'Ben Abdi', tel: '0666 65 16 65'},
  {
    id: 'pat_sec_ab2_103',
    nom: 'Belouis Fadi',
    tel: '0551 60 96 37 (M) / 0664 54 42 43',
    notes: 'Tél. mère (M) : 0551 60 96 37 · 2e tél. : 0664 54 42 43',
  },
  {
    id: 'pat_sec_ab2_104',
    nom: 'Bourdouba Adam',
    tel: '0770 37 36 99 (M) / 0770 65 45 49',
    notes: 'Tél. mère (M) : 0770 37 36 99 · 2e tél. : 0770 65 45 49',
  },
  {id: 'pat_sec_ab2_105', nom: 'Bendarbala Nacer', tel: '0699 72 18 54'},
  {id: 'pat_sec_ab2_106', nom: 'Bouaouina Walid', tel: '0558 58 00 14'},
  {id: 'pat_sec_ab2_107', nom: 'Boudarbala Omar', tel: '0560 09 33 91'},
  {id: 'pat_sec_ab2_108', nom: 'Boutandjat Yakin', tel: '0670 10 98 56 / 0675 78 13 01'},
  {id: 'pat_sec_ab2_109', nom: 'Bazin Syline', tel: '0696 81 77 56 / 0540 96 17 70'},
  {
    id: 'pat_sec_ab2_110',
    nom: 'Belache Ikram',
    tel: '0556 02 99 09 (M) / 0557 75 45 09 (P)',
    notes: 'Tél. mère (M) : 0556 02 99 09 · Tél. père (P) : 0557 75 45 09',
  },
  {id: 'pat_sec_ab2_111', nom: 'Belhadi Meriem', tel: '0554 59 30 65'},
  {id: 'pat_sec_ab2_112', nom: 'Boussa Adil', tel: '0550 10 63 35'},
  {
    id: 'pat_sec_ab2_113',
    nom: 'Bot… (à vérifier)',
    tel: '0673 21 51 80',
    notes: 'Registre (page B) : dernière ligne coupée au bord inférieur — nom et chiffres du milieu à vérifier.',
  },
];

export function hasAppliedBatch2Seed(scopeKey: string): boolean {
  try {
    return window.localStorage.getItem(`${BATCH2_FLAG_PREFIX}${scopeKey}`) === '1';
  } catch {
    return false;
  }
}

export function markBatch2SeedApplied(scopeKey: string): void {
  try {
    window.localStorage.setItem(`${BATCH2_FLAG_PREFIX}${scopeKey}`, '1');
  } catch {
    // Ignore storage quota/block errors
  }
}

/**
 * Merges the 113 patients from the 5 scanned Section A/B pages into `db` once.
 * - Skips if any `pat_sec_ab2_*` patient already exists in `db.patients` (prevents resurrecting
 *   intentionally deleted patients across devices).
 * - Deduplicates by normalized name against existing patients.
 */
export function mergeBatch2Patients(db: DB): {nextDb: DB; addedCount: number} {
  const alreadySeededInDb = db.patients.some((p) => p.id.startsWith(BATCH2_ID_PREFIX));
  if (alreadySeededInDb) {
    return {nextDb: db, addedCount: 0};
  }

  const existingIds = new Set(db.patients.map((p) => p.id));
  const existingNames = new Set(db.patients.map((p) => normalizeSearch(p.nom)));

  const toAdd: Patient[] = [];
  for (const entry of BATCH2_ENTRIES) {
    if (existingIds.has(entry.id)) continue;
    if (existingNames.has(normalizeSearch(entry.nom))) continue;
    existingNames.add(normalizeSearch(entry.nom));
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
