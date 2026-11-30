import {emptyAnamnese} from './storage';
import type {DB, Patient} from './types';
import {normalizeSearch} from './utils';

const BATCH3_ID_PREFIX = 'pat_sec_full3_';
const BATCH3_FLAG_PREFIX = 'ortho_seed_patients_full_v3_';

interface SeedPatientEntry {
  id: string;
  nom: string;
  tel: string;
  notes?: string;
}

const BATCH3_ENTRIES: readonly SeedPatientEntry[] = [
  // Section B — additional pages (58 entries; Belhi Lamar & explicit repeats omitted)
  {id: 'pat_sec_full3_001', nom: 'Boumadjaoui Iyad Khalil', tel: '0773 22 31 32'},
  {id: 'pat_sec_full3_002', nom: 'Boubaidi Ibrahim', tel: '0770 88 15 25'},
  {id: 'pat_sec_full3_003', nom: 'Ben Naya Chahine', tel: '0794 84 35 45'},
  {
    id: 'pat_sec_full3_004',
    nom: 'Ben Tonati Anes',
    tel: '0559 61 70 36',
    notes: 'Registre (section B) : derniers chiffres réécrits (à vérifier).',
  },
  {
    id: 'pat_sec_full3_005',
    nom: 'Ben Belkhir Nouh',
    tel: '0776 91 34 39 (M) / 0797 30 61…',
    notes: 'Registre (section B) : tél. mère (M) : 0776 91 34 39 · 2e numéro coupé/réécrit : 0797 30 61…',
  },
  {id: 'pat_sec_full3_006', nom: 'Boucaadi Moh Amine', tel: '0799 70 83 53 / 0771 90 73 66'},
  {id: 'pat_sec_full3_007', nom: 'Ben Tounes Merain', tel: '0791 42 69 13'},
  {id: 'pat_sec_full3_008', nom: 'Bendaoui Abd Salem', tel: '0671 67 09 22'},
  {
    id: 'pat_sec_full3_009',
    nom: 'Ben Hadadi Asil',
    tel: '0549 42 22 64 (M)',
    notes: 'Tél. mère (M) : 0549 42 22 64',
  },
  {
    id: 'pat_sec_full3_010',
    nom: 'Bentit (WhatsApp)',
    tel: '0670 03 14 01',
    notes: 'Registre (section B) : mention effacée à côté du numéro.',
  },
  {id: 'pat_sec_full3_011', nom: 'Benabdallah Sif Eddine', tel: '0778 59 29 90'},
  {id: 'pat_sec_full3_012', nom: 'Ben Khedim Allah', tel: '0550 80 26 53'},
  {
    id: 'pat_sec_full3_013',
    nom: 'Bourdi Abdelghafour',
    tel: '0557 82 22 43 / 0561 27 25 40…',
    notes: 'Registre (section B) : 2e numéro coupé au bord.',
  },
  {
    id: 'pat_sec_full3_014',
    nom: 'Boucha Adem',
    tel: '0555 31 02 80 (M)',
    notes: 'Tél. mère (M) · Rouiba',
  },
  {
    id: 'pat_sec_full3_015',
    nom: 'Ben Turkia',
    tel: '0779 63 75 39',
    notes: 'Registre (section B) : corrigé de 36 à 63 dans le cahier.',
  },
  {
    id: 'pat_sec_full3_016',
    nom: 'Bendjeltia Kamel',
    tel: '0556 05 01 63',
    notes: 'Registre (section B) : note à côté du numéro peu lisible.',
  },
  {
    id: 'pat_sec_full3_017',
    nom: 'Belbahi Manel',
    tel: '0668 22 12 20 / 0666 74 63 20',
    notes: 'Registre (section B) : écriture peu lisible (à vérifier).',
  },
  {
    id: 'pat_sec_full3_018',
    nom: 'Bekai Ikram',
    tel: '0555 02 50 04 (M) / 0657 … 73 57',
    notes: 'Registre (section B) : tél. mère (M) : 0555 02 50 04 · 2e numéro peu lisible (à vérifier).',
  },
  {
    id: 'pat_sec_full3_019',
    nom: 'Boutaren Zakaria',
    tel: '0555 01 91 04',
    notes: 'Registre (section B) : même numéro que Boutaleb Zakaria (orthographe à vérifier).',
  },
  {id: 'pat_sec_full3_020', nom: 'Ben Albar Adam', tel: '0796 57 72 87'},
  {id: 'pat_sec_full3_021', nom: 'Bouhafs Mouad', tel: '0562 65 22 73'},
  {id: 'pat_sec_full3_022', nom: 'Beldjoudi Djaber', tel: '0540 07 55 72'},
  {id: 'pat_sec_full3_023', nom: 'Ben Turkia Firas', tel: '0772 26 63 92 / 0779 63 75 39'},
  {
    id: 'pat_sec_full3_024',
    nom: 'Boursasa Younes',
    tel: '0792 87 19 03 / 0555 69 97 90',
    notes: 'Registre (section B) : derniers chiffres réécrits (à vérifier).',
  },
  {id: 'pat_sec_full3_025', nom: 'Belkhiti Abd Rahmane', tel: '0662 34 04 39'},
  {id: 'pat_sec_full3_026', nom: 'Bougara Lina', tel: '0664 66 18 13'},
  {id: 'pat_sec_full3_027', nom: 'Beddaa', tel: '0661 23 42 96'},
  {id: 'pat_sec_full3_028', nom: 'Benbouchit Mohamed', tel: '0561 60 14 00'},
  {id: 'pat_sec_full3_029', nom: 'Bach Tandji Rassine', tel: '0560 08 21 04'},
  {
    id: 'pat_sec_full3_030',
    nom: 'Bentrdjat Yakin',
    tel: '0670 10 98 56 / 0675 78 13 01',
    notes: 'Registre (section B) : mêmes numéros que Boutandjat Yakin (orthographe à vérifier).',
  },
  {id: 'pat_sec_full3_031', nom: 'Bankras', tel: '0557 82 15 45'},
  {id: 'pat_sec_full3_032', nom: 'Ben Mened Wissam', tel: '0556 52 93 48 / 0772 49 15 47'},
  {id: 'pat_sec_full3_033', nom: 'Benbaiout Anis + Alaa Malek', tel: '0552 37 31 11'},
  {
    id: 'pat_sec_full3_034',
    nom: 'BankHdoma',
    tel: '0671 00 55 24',
    notes: 'Registre (section B) : 2e chiffre corrigé (à vérifier).',
  },
  {id: 'pat_sec_full3_035', nom: 'Boukhari Kamilia', tel: '0552 87 40 65'},
  {id: 'pat_sec_full3_036', nom: 'Ben Zeghiba Mohamed', tel: '0664 60 25 21'},
  {id: 'pat_sec_full3_037', nom: 'Bemaboo Younes', tel: '0562 10 11 85'},
  {id: 'pat_sec_full3_038', nom: 'Benzayed Lila', tel: '0560 73 10 90'},
  {id: 'pat_sec_full3_039', nom: 'Bouakicha Anes', tel: '0540 40 27 97'},
  {id: 'pat_sec_full3_040', nom: 'Bouacha Ramine', tel: '0660 05 05 28'},
  {id: 'pat_sec_full3_041', nom: 'Boudjemaa Ibrahim', tel: '0540 62 01 70'},
  {
    id: 'pat_sec_full3_042',
    nom: 'Ben Lebiles Mohamed',
    tel: '0659 55 01 83 / 0560 34 02 73',
    notes: 'Registre (section B) : derniers chiffres réécrits (à vérifier).',
  },
  {id: 'pat_sec_full3_043', nom: 'Belakrouf Imad (Amin)', tel: '0777 95 06 52'},
  {id: 'pat_sec_full3_044', nom: 'Ben Salem Abd Raouf', tel: '0779 53 02 63'},
  {id: 'pat_sec_full3_045', nom: 'Belahda Wail', tel: '0552 68 83 04'},
  {id: 'pat_sec_full3_046', nom: 'Boulachbak Nacer', tel: '0552 03 20 33'},
  {id: 'pat_sec_full3_047', nom: 'Bengana Abdrahim', tel: '0659 53 50 26'},
  {id: 'pat_sec_full3_048', nom: 'Bousouf Maysa', tel: '0698 53 12 87'},
  {id: 'pat_sec_full3_049', nom: 'Bousbaa Rahma', tel: '0778 76 54 22'},
  {
    id: 'pat_sec_full3_050',
    nom: 'Boufadjlua Abdrazak',
    tel: '0773 55 68 80',
    notes: 'Registre (section B) : difficile à lire (à vérifier).',
  },
  {
    id: 'pat_sec_full3_051',
    nom: 'Bengatio Mehdi Mohamed',
    tel: '0670 07 15 76 (P) / 0659 92 83 58 (M)',
    notes: 'Tél. père (P) : 0670 07 15 76 · Tél. mère (M) : 0659 92 83 58',
  },
  {
    id: 'pat_sec_full3_052',
    nom: 'Bouhani Mohamed Ilyas',
    tel: '0555 66 97 65',
    notes: 'Registre (section B) : difficile à lire (à vérifier).',
  },
  {id: 'pat_sec_full3_053', nom: 'Belkafsi Zayad', tel: '0781 01 41 60'},
  {
    id: 'pat_sec_full3_054',
    nom: 'Bounachoul Dalia',
    tel: '0557 7…',
    notes: 'Registre (section B) : numéro coupé en bas de page.',
  },
  {
    id: 'pat_sec_full3_055',
    nom: 'Boubakeur Mohamed Elfatah',
    tel: '0678 90 02 84',
    notes: 'Registre (section B) : 2e chiffre peu lisible.',
  },
  {
    id: 'pat_sec_full3_056',
    nom: 'Bengoura Bissam',
    tel: '0782 39 41 92',
    notes: 'Registre (section B) : prénom barré dans le cahier.',
  },
  {id: 'pat_sec_full3_057', nom: 'Berhail', tel: '0670 04 92 83'},
  {
    id: 'pat_sec_full3_058',
    nom: 'Belgacem Farah',
    tel: '0698 81 17 82',
    notes: 'Registre (section B) : 3e–4e chiffres réécrits (à vérifier).',
  },

  // Section C (14 entries)
  {
    id: 'pat_sec_full3_059',
    nom: 'Chaouche Yahia',
    tel: '0790 73 78 97 / 0776 01 …',
    notes: 'Registre (section C) : 2e numéro coupé au bord.',
  },
  {id: 'pat_sec_full3_060', nom: 'Chaoual Youcef', tel: '0561 82 95 06'},
  {
    id: 'pat_sec_full3_061',
    nom: 'Cheraid',
    tel: '',
    notes: 'Registre (section C) : aucun numéro inscrit.',
  },
  {id: 'pat_sec_full3_062', nom: 'Chikhli Youcef', tel: '0559 94 64 62'},
  {id: 'pat_sec_full3_063', nom: 'Chardou', tel: '0773 60 41 48'},
  {id: 'pat_sec_full3_064', nom: 'Chahri Moh Yasser', tel: '0541 71 50 56'},
  {id: 'pat_sec_full3_065', nom: 'Chaalane Manal', tel: '0667 90 46 06'},
  {id: 'pat_sec_full3_066', nom: 'Chaalane Houda', tel: '0698 61 55 20'},
  {
    id: 'pat_sec_full3_067',
    nom: 'Chaouf Rayan',
    tel: '0560 80 01 10 / 0669 49 9…',
    notes: 'Registre (section C) : 2e numéro coupé au bord.',
  },
  {id: 'pat_sec_full3_068', nom: 'Chabouh Rahil', tel: '0559 60 53 67'},
  {id: 'pat_sec_full3_069', nom: 'Chlighane Amer', tel: '0561 98 15 04'},
  {
    id: 'pat_sec_full3_070',
    nom: 'Chalouche Abdelmoumen',
    tel: '0659 19 29 41',
    notes: 'Registre (section C) : 2e chiffre peu lisible.',
  },
  {id: 'pat_sec_full3_071', nom: 'Cherif Chaib + Oussama', tel: '0661 69 69 76'},
  {id: 'pat_sec_full3_072', nom: 'Chanchane Oussaid', tel: '0542 91 45 96'},

  // Section D (33 entries)
  {
    id: 'pat_sec_full3_073',
    nom: 'Djelid Kawtar',
    tel: '0772 01 91 09 (P) / 0671 93 20 53',
    notes: 'Tél. père (P) : 0772 01 91 09 · 2e tél. : 0671 93 20 53',
  },
  {
    id: 'pat_sec_full3_074',
    nom: 'Denahi Amir',
    tel: '0661 71 11 05 (P) / 0551 24 40 60 (M)',
    notes: 'Tél. père (P) : 0661 71 11 05 · Tél. mère (M) : 0551 24 40 60',
  },
  {
    id: 'pat_sec_full3_075',
    nom: 'Dahmani Rawda',
    tel: '0671 80 93 61',
    notes: 'Registre (section D) : 2e numéro barré dans le cahier.',
  },
  {id: 'pat_sec_full3_076', nom: 'Dahmani Kamil', tel: '0559 57 95 40 / 0560 10 67 26'},
  {id: 'pat_sec_full3_077', nom: 'Djelid Youcef', tel: '0783 83 66 92'},
  {id: 'pat_sec_full3_078', nom: 'Djouahra Yacer Djalil', tel: '0542 76 51 49'},
  {id: 'pat_sec_full3_079', nom: 'Djouahra Abdrahmane', tel: '0558 32 02 18'},
  {id: 'pat_sec_full3_080', nom: 'Dekiche Youcef', tel: '0540 20 07 32'},
  {id: 'pat_sec_full3_081', nom: 'Dahmani Akram', tel: '0666 52 00 84'},
  {id: 'pat_sec_full3_082', nom: 'Djaoui Lokmane', tel: '0668 93 90 94'},
  {id: 'pat_sec_full3_083', nom: 'Dardar Amir', tel: '0553 71 45 90'},
  {id: 'pat_sec_full3_084', nom: 'Dougaichi Mahdi', tel: '0655 73 75 93'},
  {id: 'pat_sec_full3_085', nom: 'Daibi Mohamed Rafik', tel: '0699 47 73 49'},
  {id: 'pat_sec_full3_086', nom: 'Dani Khaled', tel: '0561 19 64 94'},
  {id: 'pat_sec_full3_087', nom: 'Djarbouaa Khaled', tel: '0770 09 15 65'},
  {id: 'pat_sec_full3_088', nom: 'Derbala Anes', tel: '0698 14 00 26 / 0698 14 00 48'},
  {id: 'pat_sec_full3_089', nom: 'Difallah Younes', tel: '0797 28 38 25 / 0556 84 97 01'},
  {id: 'pat_sec_full3_090', nom: 'Dahmani Imed', tel: '0798 39 84 16'},
  {
    id: 'pat_sec_full3_091',
    nom: 'Drebakhe',
    tel: '',
    notes: 'Registre (section D) : aucun numéro inscrit.',
  },
  {id: 'pat_sec_full3_092', nom: 'Djelid Nadjib', tel: '0676 74 47 67'},
  {id: 'pat_sec_full3_093', nom: 'Djaoui Leghouat', tel: '0672 20 78 74'},
  {id: 'pat_sec_full3_094', nom: 'Danik Khadidja', tel: '0781 29 70 50'},
  {
    id: 'pat_sec_full3_095',
    nom: 'Djabri Abir',
    tel: '0558 70 22 26',
    notes: 'Registre (section D) : encre pâle (à vérifier).',
  },
  {id: 'pat_sec_full3_096', nom: 'Djabrani Wassim', tel: '0561 60 67 40'},
  {id: 'pat_sec_full3_097', nom: 'Djaid Takoua', tel: '0541 29 46 65'},
  {id: 'pat_sec_full3_098', nom: 'Djahri Chiama', tel: '0794 77 30 28'},
  {
    id: 'pat_sec_full3_099',
    nom: 'D… (nom effacé)',
    tel: '0550 48 89 28',
    notes: 'Registre (section D) : nom effacé ; chiffre réécrit (à vérifier).',
  },
  {
    id: 'pat_sec_full3_100',
    nom: 'Dabbaihi Anes',
    tel: '0665 46 98 9…',
    notes: 'Registre (section D) : numéro coupé au bord.',
  },
  {id: 'pat_sec_full3_101', nom: 'Dahmani Islem + f.', tel: '0553 77 71 69'},
  {id: 'pat_sec_full3_102', nom: 'Dahmani Racim', tel: '0554 11 03 57'},
  {
    id: 'pat_sec_full3_103',
    nom: 'Djamea',
    tel: '0770 20 21 12 (M)',
    notes: 'Tél. mère (M) : 0770 20 21 12',
  },
  {id: 'pat_sec_full3_104', nom: 'Dala Rijane', tel: '0696 94 04 93'},
  {
    id: 'pat_sec_full3_105',
    nom: 'Djaoui Islam',
    tel: '0770 20 21 12',
    notes: 'Registre (section D) : même numéro que Djamea.',
  },

  // Section E (5 entries)
  {id: 'pat_sec_full3_106', nom: 'Essyd Mohamed', tel: '0781 77 25 24'},
  {
    id: 'pat_sec_full3_107',
    nom: 'Elwaoud Ayoub',
    tel: '0791 41 09 43 / 0782 73 52…',
    notes: 'Registre (section E) : 2e numéro coupé au bord.',
  },
  {
    id: 'pat_sec_full3_108',
    nom: 'Elkouraichi Amir',
    tel: '0553 59 84 35 / 0559 04 6…',
    notes: 'Registre (section E) : 2e numéro coupé au bord.',
  },
  {id: 'pat_sec_full3_109', nom: 'Elhour Nada', tel: '0668 84 23 75'},
  {id: 'pat_sec_full3_110', nom: 'Elmanchadi Kriba', tel: '0781 48 42 39'},

  // Section F (8 entries)
  {id: 'pat_sec_full3_111', nom: 'Ferhani Sohaib', tel: '0557 79 12 18 / 0655 10 37 08'},
  {id: 'pat_sec_full3_112', nom: 'Farnace Yacine', tel: '0559 48 02 51'},
  {id: 'pat_sec_full3_113', nom: 'Faradj Mustapha', tel: '0666 14 01 48'},
  {id: 'pat_sec_full3_114', nom: 'Farah Mohamed', tel: '0557 70 86 67 / 0540 60 43 47'},
  {id: 'pat_sec_full3_115', nom: 'Fedghouche', tel: '0661 72 93 33'},
  {
    id: 'pat_sec_full3_116',
    nom: 'Feghoum',
    tel: '',
    notes: 'Registre (section F) : aucun numéro inscrit.',
  },
  {
    id: 'pat_sec_full3_117',
    nom: 'Fartoum Amir',
    tel: '0558 39 41 38 / 0540 76 12 39 (M)',
    notes: '1er tél. : 0558 39 41 38 · Tél. mère (M) : 0540 76 12 39',
  },
  {id: 'pat_sec_full3_118', nom: 'Fahame Moh Ouais', tel: '0673 89 43 39'},

  // Section G (12 entries)
  {id: 'pat_sec_full3_119', nom: 'Goumidi Wassime', tel: '0561 37 21 96'},
  {id: 'pat_sec_full3_120', nom: 'Gharbi Ayoube', tel: '0793 85 19 24 / 0560 07 45 70'},
  {id: 'pat_sec_full3_121', nom: 'Gebase Karime', tel: '0796 27 47 88'},
  {
    id: 'pat_sec_full3_122',
    nom: 'Gharaf Yakoube',
    tel: '0551 39 26 86 (P) / 0554 23 48 10 (M)',
    notes: 'Tél. père (P) : 0551 39 26 86 · Tél. mère (M) : 0554 23 48 10',
  },
  {id: 'pat_sec_full3_123', nom: 'Gontale Djawad', tel: '0656 85 31 48'},
  {id: 'pat_sec_full3_124', nom: 'Gharbi Younes T21', tel: '0559 63 61 48'},
  {id: 'pat_sec_full3_125', nom: 'Goudjil Raouf', tel: '0664 94 01 07'},
  {id: 'pat_sec_full3_126', nom: 'Gamoune Riyem', tel: '0549 74 68 18'},
  {
    id: 'pat_sec_full3_127',
    nom: 'Gharbi Tarek Sifeddine',
    tel: '0796 03 51 85 (M)',
    notes: 'Registre (section G) : 1er numéro effacé ; tél. mère (M) : 0796 03 51 85',
  },
  {id: 'pat_sec_full3_128', nom: 'Gharbi (Dalia, Karina)', tel: '0796 03 51 85'},
  {id: 'pat_sec_full3_129', nom: 'Gatar Yousra', tel: '0798 35 59 68'},
  {id: 'pat_sec_full3_130', nom: 'Goufi Adam', tel: '0782 05 75 74'},

  // Section H (25 entries)
  {id: 'pat_sec_full3_131', nom: 'Habes', tel: '0671 76 39 80'},
  {
    id: 'pat_sec_full3_132',
    nom: 'Hachid Moucain',
    tel: '0556 99 00 01',
    notes: 'Registre (section H) : nom peu lisible (à vérifier).',
  },
  {id: 'pat_sec_full3_133', nom: 'Hamdi Anes', tel: '0797 43 48 94'},
  {id: 'pat_sec_full3_134', nom: 'Hafid Ilyes', tel: '0556 31 93 28 / 0794 61 01 39'},
  {id: 'pat_sec_full3_135', nom: 'Hamroune Mohamed', tel: '0552 42 46 52'},
  {id: 'pat_sec_full3_136', nom: 'Hamoud Djilad + Mehdi', tel: '0552 00 55 43'},
  {id: 'pat_sec_full3_137', nom: 'Hadji Anes', tel: '0562 73 79 83'},
  {id: 'pat_sec_full3_138', nom: 'Haloueche Mehdi', tel: '0555 83 56 69'},
  {id: 'pat_sec_full3_139', nom: 'Haoula Taha', tel: '0666 57 85 52'},
  {
    id: 'pat_sec_full3_140',
    nom: 'Hadj Ilyas',
    tel: '',
    notes: 'Registre (section H) : ligne barrée, aucun numéro.',
  },
  {id: 'pat_sec_full3_141', nom: 'Haouchine Hossane', tel: '0541 75 70 20'},
  {id: 'pat_sec_full3_142', nom: 'Haroni Ilem', tel: '0550 57 53 25'},
  {id: 'pat_sec_full3_143', nom: 'Hamdine Zakaria', tel: '0556 58 35 21'},
  {id: 'pat_sec_full3_144', nom: 'Hassnaoui Ilyas', tel: '0770 00 99 94'},
  {
    id: 'pat_sec_full3_145',
    nom: 'Hamoudi Yahia',
    tel: '0557 98 92 06 / 0552 95 59 9…',
    notes: 'Registre (section H) : 2e numéro coupé au bord.',
  },
  {id: 'pat_sec_full3_146', nom: 'Hibout Walid', tel: '0779 94 38 44'},
  {id: 'pat_sec_full3_147', nom: 'Hasnaoui Maria', tel: '0779 29 30 66'},
  {id: 'pat_sec_full3_148', nom: 'Haddidi Fairouz', tel: '0699 25 36 33'},
  {
    id: 'pat_sec_full3_149',
    nom: 'Haouchine Hossam',
    tel: '0541 75 70 20',
    notes: 'Registre (section H) : même numéro que Haouchine Hossane.',
  },
  {id: 'pat_sec_full3_150', nom: 'Haouaas Siroj', tel: '0781 67 06 60'},
  {id: 'pat_sec_full3_151', nom: 'Hasaine Islam', tel: '0774 87 83 40'},
  {id: 'pat_sec_full3_152', nom: 'Hadj Zoubir Wassim', tel: '0661 53 36 71'},
  {id: 'pat_sec_full3_153', nom: 'Hadji Alia Warda', tel: '0557 78 15 37'},
  {id: 'pat_sec_full3_154', nom: 'Hamodouche Amine', tel: '0552 39 22 76'},
  {id: 'pat_sec_full3_155', nom: 'Hamodouche Ali', tel: '0663 62 42 53'},

  // Section L (18 unique entries; crossed-out blank Ledji Rabah deduplicated with active Ledji Rabah)
  {id: 'pat_sec_full3_156', nom: 'Laadjal Zineddine', tel: '0552 60 28 18'},
  {id: 'pat_sec_full3_157', nom: 'Laanani Mohamed', tel: '0784 48 79 35'},
  {id: 'pat_sec_full3_158', nom: 'Lhadj Ilyas', tel: '0770 41 91 10 / 0770 31 37 33'},
  {id: 'pat_sec_full3_159', nom: 'Laribi Moh Sami', tel: '0670 08 87 62'},
  {id: 'pat_sec_full3_160', nom: 'Lwahab Mohamed R', tel: '0557 40 50 48'},
  {id: 'pat_sec_full3_161', nom: 'Lwahab Faras Amir', tel: '0552 67 36 30'},
  {id: 'pat_sec_full3_162', nom: 'Laarabi Ilyas *', tel: '0661 36 85 81'},
  {id: 'pat_sec_full3_163', nom: 'Laagoun Maysam + Anes', tel: '0781 55 94 56 / 0659 58 33 33'},
  {id: 'pat_sec_full3_164', nom: 'Ledji Rabah', tel: '0551 68 04 32'},
  {
    id: 'pat_sec_full3_165',
    nom: 'Lechter',
    tel: '0558 13 61',
    notes: 'Registre (section L) : seulement 8 chiffres inscrits (numéro incomplet).',
  },
  {id: 'pat_sec_full3_166', nom: 'Lounis Khadidja', tel: '0782 93 09 31'},
  {id: 'pat_sec_full3_167', nom: 'Lali Mohamed Racim', tel: '0541 94 03 54'},
  {
    id: 'pat_sec_full3_168',
    nom: 'Latreche Raid',
    tel: '0665 19 69 11 (M) / 0696 52 54 54',
    notes: 'Tél. mère (M) : 0665 19 69 11 · 2e tél. : 0696 52 54 54',
  },
  {id: 'pat_sec_full3_169', nom: 'Louzif Said', tel: '0559 49 07 36'},
  {id: 'pat_sec_full3_170', nom: 'Legagra Mohamed', tel: '0657 52 88 15'},
  {id: 'pat_sec_full3_171', nom: 'Lakas Zakaria', tel: '0770 60 34 08'},
  {
    id: 'pat_sec_full3_172',
    nom: 'Lezar Ilyne',
    tel: '0542 97 90 07 (P) / 0540 77 55 89 (M)',
    notes: 'Tél. père (P) : 0542 97 90 07 · Tél. mère (M) : 0540 77 55 89',
  },
  {id: 'pat_sec_full3_173', nom: 'Lahdjazi Aya', tel: '0675 80 81 67'},

  // Section M (59 entries)
  {id: 'pat_sec_full3_174', nom: 'Memou Amina', tel: '0668 98 43 11'},
  {
    id: 'pat_sec_full3_175',
    nom: 'Maaga Fares',
    tel: '0560 73 10 90',
    notes: 'Registre (section M) : même numéro que Benzayed Lila.',
  },
  {id: 'pat_sec_full3_176', nom: 'Madouni Mohamed', tel: '0561 65 06 81'},
  {id: 'pat_sec_full3_177', nom: 'Meftah Nadjwa', tel: '0796 04 41 29'},
  {id: 'pat_sec_full3_178', nom: 'Mahmoudi Khalil', tel: '0659 09 56 81 / 0663 00 30 79'},
  {
    id: 'pat_sec_full3_179',
    nom: 'Merain Khalil',
    tel: '0668 47 95 47 (P) / 0656 12 79 16',
    notes: 'Tél. père (P) : 0668 47 95 47 · 2e tél. : 0656 12 79 16',
  },
  {id: 'pat_sec_full3_180', nom: 'Maouadj Amir', tel: '0553 54 38 29'},
  {id: 'pat_sec_full3_181', nom: 'Mezouari Imane', tel: '0793 57 81 53'},
  {id: 'pat_sec_full3_182', nom: 'Mokhnache Moh', tel: '0770 81 44 40'},
  {id: 'pat_sec_full3_183', nom: 'Mahdi Maria', tel: '0664 37 00 38'},
  {id: 'pat_sec_full3_184', nom: 'Madouni Wassim', tel: '0779 66 10 73'},
  {
    id: 'pat_sec_full3_185',
    nom: 'Mahnaoui Nouh',
    tel: '0797 16 00 56 (P) / 0659 98 73 37 (M)',
    notes: 'Tél. père (P) : 0797 16 00 56 · Tél. mère (M) : 0659 98 73 37 (2e numéro réécrit).',
  },
  {id: 'pat_sec_full3_186', nom: 'Mahfouf Moh', tel: '0558 33 04 06'},
  {id: 'pat_sec_full3_187', nom: 'Mokrane Aymane', tel: '0555 93 89 72'},
  {
    id: 'pat_sec_full3_188',
    nom: 'Mansour Achraf',
    tel: '',
    notes: 'Registre (section M) : aucun numéro inscrit.',
  },
  {id: 'pat_sec_full3_189', nom: 'Mousafer Djalil +', tel: '0541 39 91 20'},
  {id: 'pat_sec_full3_190', nom: 'Mikiri Abdrahmane', tel: '0542 41 75 98'},
  {id: 'pat_sec_full3_191', nom: 'Moulaoud Iblissane', tel: '0556 85 11 28'},
  {id: 'pat_sec_full3_192', nom: 'Moussa Abdellah', tel: '0561 71 06 22'},
  {id: 'pat_sec_full3_193', nom: 'Mokhtari Akram + Anis', tel: '0776 62 42 03'},
  {id: 'pat_sec_full3_194', nom: 'Mezouze Oussama', tel: '0672 18 13 72'},
  {id: 'pat_sec_full3_195', nom: 'Mihoubi Ahmed Khalil', tel: '0542 39 63 17'},
  {id: 'pat_sec_full3_196', nom: 'Mermate Lamis', tel: '0655 15 37 76'},
  {id: 'pat_sec_full3_197', nom: 'Mikidoche Khalil Islem', tel: '0550 06 88 68'},
  {id: 'pat_sec_full3_198', nom: 'Messaoudi Wassim', tel: '0551 70 33 03'},
  {
    id: 'pat_sec_full3_199',
    nom: 'Makhtar Rayane',
    tel: '0553 33 71 64',
    notes: 'Registre (section M) : 1er numéro effacé dans le cahier.',
  },
  {id: 'pat_sec_full3_200', nom: 'Marmate Rayane', tel: '0795 87 87 02'},
  {
    id: 'pat_sec_full3_201',
    nom: 'Midrin Ishak',
    tel: '0770 06 84 97 / 087…',
    notes: 'Registre (section M) : 2e numéro coupé en bas de page.',
  },
  {id: 'pat_sec_full3_202', nom: 'Memadi Iyal', tel: '0662 07 06 63'},
  {
    id: 'pat_sec_full3_203',
    nom: 'Mebarki Adam',
    tel: '0554 36 94 95',
    notes: 'Registre (section M) : 4e chiffre réécrit (à vérifier).',
  },
  {id: 'pat_sec_full3_204', nom: 'Mebarki Anes', tel: '0553 51 48 24'},
  {id: 'pat_sec_full3_205', nom: 'Mebarki Rim', tel: '0657 97 27 38'},
  {id: 'pat_sec_full3_206', nom: 'Mustapha Soudjoud', tel: '0772 49 70 96'},
  {
    id: 'pat_sec_full3_207',
    nom: 'Merzougui Alaa',
    tel: '0773 32 4…',
    notes: 'Registre (section M) : 1er numéro effacé ; 2e numéro coupé au bord.',
  },
  {
    id: 'pat_sec_full3_208',
    nom: 'Mekhalfa Ghait',
    tel: '0562 45 01 09',
    notes: 'Registre (section M) : 2e numéro masqué/couvert.',
  },
  {id: 'pat_sec_full3_209', nom: 'Moussa Merole', tel: '0542 70 90 02'},
  {
    id: 'pat_sec_full3_210',
    nom: 'Maatouk Yakoub',
    tel: '0551 24 86 14 / 0555 42…',
    notes: 'Registre (section M) : 2e numéro coupé au bord.',
  },
  {
    id: 'pat_sec_full3_211',
    nom: 'Moumri Sara',
    tel: '0549 17 97 66 / 0553 91 67 0…',
    notes: 'Registre (section M) : 2e numéro coupé au bord.',
  },
  {id: 'pat_sec_full3_212', nom: 'Maalem Iline', tel: '0662 85 95 66'},
  {id: 'pat_sec_full3_213', nom: 'Merhani Yacine', tel: '0773 21 10 82'},
  {id: 'pat_sec_full3_214', nom: 'Maarouf Mohamed', tel: '0666 59 22 75'},
  {id: 'pat_sec_full3_215', nom: 'Mahdid Moh Anes', tel: '0561 37 93 11'},
  {id: 'pat_sec_full3_216', nom: 'Maatalah Mourad', tel: '0554 15 63 77'},
  {
    id: 'pat_sec_full3_217',
    nom: 'Moumri Djaber',
    tel: '0778 61 98 55 / 0564 74…',
    notes: 'Registre (section M) : 2e numéro coupé au bord.',
  },
  {
    id: 'pat_sec_full3_218',
    nom: 'Memi Sidra',
    tel: '0783 29 81 93',
    notes: 'Registre (section M) : zéro initial ajouté (manquant dans le cahier).',
  },
  {id: 'pat_sec_full3_219', nom: 'Menzer Hodaifa', tel: '0677 51 91 89'},
  {id: 'pat_sec_full3_220', nom: 'Mohamedi Yssa', tel: '0696 37 74 88'},
  {id: 'pat_sec_full3_221', nom: 'Merotchi Abdelghafour + Sihade', tel: '0549 96 97 50'},
  {
    id: 'pat_sec_full3_222',
    nom: 'Mezouar Moufida',
    tel: '0659 98 73 37',
    notes: 'Registre (section M) : la maman.',
  },
  {id: 'pat_sec_full3_223', nom: 'Melyam Adene Arezki', tel: '0770 10 15 51'},
  {id: 'pat_sec_full3_224', nom: 'Merzine Aline', tel: '0558 89 86 04'},
  {
    id: 'pat_sec_full3_225',
    nom: 'Mouaiek Nazim',
    tel: '0697 34 30 16 / 0556 91 33…',
    notes: 'Registre (section M) : 2e numéro coupé au bord.',
  },
  {
    id: 'pat_sec_full3_226',
    nom: 'Madani Zaid Sif',
    tel: '0561 6…',
    notes: 'Registre (section M) : numéro coupé en bas de page.',
  },
  {
    id: 'pat_sec_full3_227',
    nom: 'Merain Mourad',
    tel: '0773 07 30 01 / 0552 35 09 62…',
    notes: 'Registre (section M) : 2e numéro coupé au bord.',
  },
  {
    id: 'pat_sec_full3_228',
    nom: 'Maitia Iyad',
    tel: '0561 01 19 96 (P) / 0655 19 99 8…',
    notes: 'Tél. père (P) : 0561 01 19 96 · 2e numéro coupé au bord.',
  },
  {id: 'pat_sec_full3_229', nom: 'Messaoudi Ritadj', tel: '0793 48 91 80'},
  {id: 'pat_sec_full3_230', nom: 'Madi Rayane', tel: '0560 98 68 25'},
  {
    id: 'pat_sec_full3_231',
    nom: 'Berhail Amir',
    tel: '0670 04 92 83',
    notes: 'Registre (section M) : même numéro que Berhail (section B).',
  },
  {id: 'pat_sec_full3_232', nom: 'Mostphaoui Ismail', tel: '0675 16 94 52'},

  // Section N (10 entries)
  {id: 'pat_sec_full3_233', nom: 'Nadjar Ilyas', tel: '0799 16 02 76'},
  {id: 'pat_sec_full3_234', nom: 'Nasef Adam', tel: '0696 93 58 71'},
  {
    id: 'pat_sec_full3_235',
    nom: 'Nahi Bouchra + Anes',
    tel: '0550 94 33 15 / 0549 96 56 3…',
    notes: 'Registre (section N) : 2e numéro coupé au bord.',
  },
  {id: 'pat_sec_full3_236', nom: 'Nadoul Mohamed Anes', tel: '0552 19 36 97'},
  {id: 'pat_sec_full3_237', nom: 'Neniwa Yaise', tel: '0781 53 62 53'},
  {
    id: 'pat_sec_full3_238',
    nom: 'Nadri Haythem',
    tel: '0554 69 36 77 (M) / 0776 81 0… 44',
    notes: 'Tél. mère (M) : 0554 69 36 77 · 2e numéro peu lisible (à vérifier).',
  },
  {id: 'pat_sec_full3_239', nom: 'Nechoh Malik', tel: '0557 19 64 91'},
  {id: 'pat_sec_full3_240', nom: 'Neniwa Adame', tel: '0557 87 82 83'},
  {id: 'pat_sec_full3_241', nom: 'Nadjah Mohamed Lamine', tel: '0771 02 52 41'},
  {
    id: 'pat_sec_full3_242',
    nom: 'Nadji Adam',
    tel: '0557 76 01 44 (M)',
    notes: 'Tél. mère (M) : 0557 76 01 44',
  },

  // Section O (14 entries)
  {id: 'pat_sec_full3_243', nom: 'Ousmani Imode', tel: '0770 78 47 00'},
  {id: 'pat_sec_full3_244', nom: 'Ouzitki Moh', tel: '0540 72 92 37 / 0551 06 53 36'},
  {
    id: 'pat_sec_full3_245',
    nom: 'Ouled Rabah',
    tel: '0784 63 45 52 / 0776 36 41 30',
    notes: 'Registre (section O) : 2e numéro peu lisible (à vérifier).',
  },
  {id: 'pat_sec_full3_246', nom: 'Oumalel Kamzi', tel: '0779 45 07 60'},
  {id: 'pat_sec_full3_247', nom: 'Oudni Doaa', tel: '0555 79 29 61'},
  {id: 'pat_sec_full3_248', nom: 'Ouzrab Anes', tel: '0776 98 18 65'},
  {id: 'pat_sec_full3_249', nom: 'Oubelil Maamer', tel: '0782 76 05 04'},
  {id: 'pat_sec_full3_250', nom: 'Oudjani Imane', tel: '0671 60 05 77'},
  {
    id: 'pat_sec_full3_251',
    nom: 'Ousmani Nihal',
    tel: '0770 96 27 22 (M) / 0771 00 06 6… (P)',
    notes: 'Tél. mère (M) : 0770 96 27 22 · Tél. père (P) coupé au bord : 0771 00 06 6…',
  },
  {
    id: 'pat_sec_full3_252',
    nom: 'Ouznadji Khadidja',
    tel: '0672 41 87 96',
    notes: 'Registre (section O) : 3e–4e chiffres peu lisibles (à vérifier).',
  },
  {
    id: 'pat_sec_full3_253',
    nom: 'Oulabsoui Merole',
    tel: '0549 09 45 60 (M)',
    notes: 'Tél. mère (M) : 0549 09 45 60',
  },
  {id: 'pat_sec_full3_254', nom: 'Ougaroudj Sohaib', tel: '0557 89 07 98'},
  {
    id: 'pat_sec_full3_255',
    nom: 'Ouirhan Ibrahim',
    tel: '0556 54 60 21 (P) / 0541 13 06 86 (M)',
    notes: 'Tél. père (P) : 0556 54 60 21 · Tél. mère (M) : 0541 13 06 86 (chiffres réécrits, à vérifier).',
  },
  {id: 'pat_sec_full3_256', nom: 'Oudjidani Asil', tel: '0773 30 66 69'},

  // Section R (17 entries)
  {id: 'pat_sec_full3_257', nom: 'Rachdi Abdelouaheb', tel: '0669 24 21 75 / 0563 68 72 78'},
  {id: 'pat_sec_full3_258', nom: 'Rouina Mehdi', tel: '0661 75 81 33'},
  {id: 'pat_sec_full3_259', nom: 'Rabia Ramine', tel: '0796 88 03 73'},
  {id: 'pat_sec_full3_260', nom: 'Rabi Merain (G)', tel: '0657 96 75 27'},
  {
    id: 'pat_sec_full3_261',
    nom: 'Rafia Ilyane',
    tel: '0660 34 16 40 (P) / 0660 38 16 49 (M)',
    notes: 'Tél. père (P) : 0660 34 16 40 · Tél. mère (M) : 0660 38 16 49',
  },
  {id: 'pat_sec_full3_262', nom: 'Rafia Amir', tel: '0697 67 44 83'},
  {id: 'pat_sec_full3_263', nom: 'Rezaze Kamar', tel: '0556 86 24 37'},
  {id: 'pat_sec_full3_264', nom: 'Rekkache', tel: '0561 60 25 77'},
  {id: 'pat_sec_full3_265', nom: 'Rekhila', tel: '0792 51 81 93'},
  {
    id: 'pat_sec_full3_266',
    nom: 'Rezadni Eva',
    tel: '0798 46 61 20 (M) / 0776 55 33 10 (P)',
    notes: 'Tél. mère (M) : 0798 46 61 20 · Tél. père (P) : 0776 55 33 10',
  },
  {id: 'pat_sec_full3_267', nom: 'Rezouge Soufiane', tel: '0550 66 20 46'},
  {id: 'pat_sec_full3_268', nom: 'Rahed Wlaa', tel: '0782 10 84 93'},
  {id: 'pat_sec_full3_269', nom: 'Rabia Racim', tel: '0784 23 02 61'},
  {id: 'pat_sec_full3_270', nom: 'Rwabah Djawad', tel: '0554 15 16 70'},
  {id: 'pat_sec_full3_271', nom: 'Rahmani Zakaria', tel: '0551 39 32 63'},
  {id: 'pat_sec_full3_272', nom: 'Raache', tel: '0552 08 68 94'},
  {id: 'pat_sec_full3_273', nom: 'Ramane Firdaus', tel: '0699 77 79 70'},

  // Section S (20 entries)
  {id: 'pat_sec_full3_274', nom: 'Soulile Ghilas', tel: '0673 15 46 13'},
  {id: 'pat_sec_full3_275', nom: 'Saadou Tamim', tel: '0549 32 03 54'},
  {id: 'pat_sec_full3_276', nom: 'Safrioui Adam', tel: '0561 50 00 93'},
  {id: 'pat_sec_full3_277', nom: 'Sadkaoui Amir', tel: '0550 16 93 29'},
  {id: 'pat_sec_full3_278', nom: 'Saadi Tarek', tel: '0672 95 78 09'},
  {
    id: 'pat_sec_full3_279',
    nom: 'Soltane Wassim',
    tel: '0778 39 33 80',
    notes: 'Registre (section S) : 4e chiffre réécrit (à vérifier).',
  },
  {id: 'pat_sec_full3_280', nom: 'Sihamedi Adam', tel: '0673 97 48 74'},
  {
    id: 'pat_sec_full3_281',
    nom: 'Saidje',
    tel: '',
    notes: 'Registre (section S) : aucun numéro inscrit.',
  },
  {
    id: 'pat_sec_full3_282',
    nom: 'Snoussi Moh Islem',
    tel: '0656 54 67 68 (M) / 0658 14 44 63',
    notes: 'Tél. mère (M) : 0656 54 67 68 · 2e tél. : 0658 14 44 63',
  },
  {id: 'pat_sec_full3_283', nom: 'Samar Yacoub', tel: '0561 21 03 08'},
  {id: 'pat_sec_full3_284', nom: 'Smara Djaouad', tel: '0676 44 83 73 / 0662 17 36 01'},
  {
    id: 'pat_sec_full3_285',
    nom: 'Santouhi Lilia + Walida',
    tel: '0784 77 23 70',
    notes: 'Registre (section S) : un autre numéro est barré dans le cahier.',
  },
  {id: 'pat_sec_full3_286', nom: 'Saadaoui Nour Elhouda', tel: '0659 89 11 58'},
  {
    id: 'pat_sec_full3_287',
    nom: 'Sadkaoui',
    tel: '0540 93 37 50 (M)',
    notes: 'Tél. mère (M) : 0540 93 37 50',
  },
  {id: 'pat_sec_full3_288', nom: 'Sabour Yacoub', tel: '0676 12 23 48'},
  {id: 'pat_sec_full3_289', nom: 'Saadoudi Mohamed + Syad', tel: '0554 69 31 59'},
  {id: 'pat_sec_full3_290', nom: 'Saaoudi + sra', tel: '0542 65 59 04'},
  {id: 'pat_sec_full3_291', nom: 'Sadik', tel: '0795 10 28 39'},
  {id: 'pat_sec_full3_292', nom: 'Saadat Farouk', tel: '0793 12 17 74'},
  {id: 'pat_sec_full3_293', nom: 'Sadkaoui Adam', tel: '0549 36 63 11'},

  // Section T (20 entries)
  {id: 'pat_sec_full3_294', nom: 'Taoui Rayane', tel: '0782 05 00 91'},
  {id: 'pat_sec_full3_295', nom: 'Toulmout Islem', tel: '0553 79 52 65'},
  {id: 'pat_sec_full3_296', nom: 'Tamar Merain', tel: '0551 15 63 46'},
  {id: 'pat_sec_full3_297', nom: 'Talokamra Yacine', tel: '0772 91 81 13'},
  {id: 'pat_sec_full3_298', nom: 'Taibi Lamis', tel: '0553 09 24 03'},
  {
    id: 'pat_sec_full3_299',
    nom: 'Ben Tounsi',
    tel: '',
    notes: 'Registre (section T) : ligne barrée (anciens numéros 0772 15 54 02 / 0796 18 63 88 également barrés).',
  },
  {id: 'pat_sec_full3_300', nom: 'Tilidjane Mehdi', tel: '0661 48 10 29'},
  {id: 'pat_sec_full3_301', nom: 'Tounsi Anes', tel: '0675 78 40 48'},
  {
    id: 'pat_sec_full3_302',
    nom: 'Toui Oussaid',
    tel: '0552 28 54 26 (P) / 0779 84 02 82 (M)',
    notes: 'Tél. père (P) : 0552 28 54 26 · Tél. mère (M) : 0779 84 02 82',
  },
  {
    id: 'pat_sec_full3_303',
    nom: 'Tounsi Merain',
    tel: '',
    notes: 'Registre (section T) : aucun numéro inscrit.',
  },
  {id: 'pat_sec_full3_304', nom: 'Tirabchi Tahine', tel: '0671 13 13 29'},
  {id: 'pat_sec_full3_305', nom: 'Tounsi Arwa', tel: '0796 08 92 58'},
  {id: 'pat_sec_full3_306', nom: 'Tatarkar Zahra', tel: '0661 16 78 05'},
  {id: 'pat_sec_full3_307', nom: 'Tsahi Fatiha', tel: '0553 37 68 10'},
  {id: 'pat_sec_full3_308', nom: 'Takoumba Mohamed', tel: '0663 05 52 85'},
  {id: 'pat_sec_full3_309', nom: 'Toumia Ilyes', tel: '0541 95 18 40'},
  {id: 'pat_sec_full3_310', nom: 'Tayane Akram / Ayoub', tel: '0555 32 45 89'},
  {id: 'pat_sec_full3_311', nom: 'Tilzazat Aya', tel: '0540 28 64 45'},
  {id: 'pat_sec_full3_312', nom: 'Tamarantat Mortasim', tel: '0551 12 65 31'},
  {id: 'pat_sec_full3_313', nom: 'Tabchouche Mohamed', tel: '0658 66 13 98'},

  // Section Z (14 entries)
  {
    id: 'pat_sec_full3_314',
    nom: 'Zemouri Ghait',
    tel: '0660 43 92 32 (P) / 0540 66 95 77 (M)',
    notes: 'Tél. père (P) : 0660 43 92 32 · Tél. mère (M) : 0540 66 95 77',
  },
  {
    id: 'pat_sec_full3_315',
    nom: 'Zidani Abdraouf',
    tel: '0661 97 80 15 (P) / 0673 53 25 48 (M)',
    notes: 'Tél. père (P) : 0661 97 80 15 · Tél. mère (M) : 0673 53 25 48',
  },
  {id: 'pat_sec_full3_316', nom: 'Zitouni Adam', tel: '0797 99 91 87'},
  {id: 'pat_sec_full3_317', nom: 'Zetili Aya', tel: '0772 14 87 94'},
  {id: 'pat_sec_full3_318', nom: 'Zegan Nilya', tel: '0775 89 56 38'},
  {id: 'pat_sec_full3_319', nom: 'Zairifi Wassim', tel: '0771 84 38 02'},
  {id: 'pat_sec_full3_320', nom: 'Zemouri Younes', tel: '0561 63 12 81'},
  {id: 'pat_sec_full3_321', nom: 'Zitouni Tmiki Malek', tel: '0540 23 19 39 / 0550 71 70 44'},
  {
    id: 'pat_sec_full3_322',
    nom: 'Zegroum Bahadine',
    tel: '',
    notes: 'Registre (section Z) : aucun numéro inscrit.',
  },
  {id: 'pat_sec_full3_323', nom: 'Zirour Serien', tel: '0542 90 43 52'},
  {id: 'pat_sec_full3_324', nom: 'Zeyan Meriem', tel: '0551 73 81 53'},
  {id: 'pat_sec_full3_325', nom: 'Zerougui Mohamed Amir', tel: '0774 91 12 01'},
  {id: 'pat_sec_full3_326', nom: 'Zaoughli Mohamed', tel: '0775 80 71 40 / 0550 89 27 76'},
  {id: 'pat_sec_full3_327', nom: 'Zekri Zakaria', tel: '0553 94 68 67'},

  // Section ? (1 entry)
  {
    id: 'pat_sec_full3_328',
    nom: 'Ouaoughi? Ismail',
    tel: '0558 68 57 17',
    notes: 'Registre (page tournée) : première lettre/section peu lisible (à vérifier).',
  },
];

export function hasAppliedBatch3Seed(scopeKey: string): boolean {
  try {
    return window.localStorage.getItem(`${BATCH3_FLAG_PREFIX}${scopeKey}`) === '1';
  } catch {
    return false;
  }
}

export function markBatch3SeedApplied(scopeKey: string): void {
  try {
    window.localStorage.setItem(`${BATCH3_FLAG_PREFIX}${scopeKey}`, '1');
  } catch {
    // Ignore storage quota/block errors
  }
}

/**
 * Merges the 328 additional patients (Sections B–Z) into `db` once.
 * - Skips if any `pat_sec_full3_*` patient already exists in `db.patients` (prevents resurrecting
 *   intentionally deleted patients across devices).
 * - Deduplicates by normalized name against existing patients.
 */
export function mergeBatch3Patients(db: DB): {nextDb: DB; addedCount: number} {
  const alreadySeededInDb = db.patients.some((p) => p.id.startsWith(BATCH3_ID_PREFIX));
  if (alreadySeededInDb) {
    return {nextDb: db, addedCount: 0};
  }

  const existingIds = new Set(db.patients.map((p) => p.id));
  const existingNames = new Set(db.patients.map((p) => normalizeSearch(p.nom)));

  const toAdd: Patient[] = [];
  for (const entry of BATCH3_ENTRIES) {
    if (existingIds.has(entry.id)) continue;
    const normName = normalizeSearch(entry.nom);
    if (existingNames.has(normName)) continue;
    existingNames.add(normName);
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
