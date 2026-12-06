import {normalizePatientText} from './patientSearch';
import {emptyAnamnese} from './storage';
import type {DB, Patient, Rdv, Staff} from './types';
import {getStaffDomain, getStaffTarif, timeToMinutes} from './utils';

const PLANNINGS_SEED_ID_PREFIX = 'rdv_plan16_';
const PLANNINGS_SEED_FLAG_PREFIX = 'ortho_seed_plannings_full_v2_';

// Current week starting Monday 2026-11-30 through Sunday 2026-12-06
// Matches existing Monday 2026-11-30 & Saturday 2026-12-05 Oumaima schedules.
export const PLANNING_WEEK_DATES = {
  lun: '2026-11-30',
  mar: '2026-12-01',
  mer: '2026-12-02',
  jeu: '2026-12-03',
  ven: '2026-12-04',
  sam: '2026-12-05',
  dim: '2026-12-06',
} as const;

export type DayKey = keyof typeof PLANNING_WEEK_DATES;

interface SlotEntry {
  day: DayKey;
  heure: string;
  dur: number;
  patientQuery: string;
  note?: string;
}

interface TherapistPlanningSpec {
  code: string;
  defaultName: string;
  domainHint?: 'ortho' | 'psy' | 'denver';
  aliases: string[];
  slots: SlotEntry[];
}

const s = (
  day: DayKey,
  heure: string,
  dur: number,
  patientQuery: string,
  note?: string,
): SlotEntry => (note ? {day, heure, dur, patientQuery, note} : {day, heure, dur, patientQuery});

/**
 * Alias map from handwritten planning surnames/variants (normalized) to
 * canonical surname/patient fragments present in the patient database.
 */
const PATIENT_ALIAS_TARGETS: Record<string, string[]> = {
  'abd allaoui': ['abd alaoui', 'abdallaoui'],
  'abdlmazane': ['abdelmeziane', 'ammeziane'],
  'abdselmaine': ['bendaoui abd salem', 'abdeslam'],
  'ait chaalal': ['ait chalal'],
  'alouache': ['alouache'],
  'aloui': ['aloui', 'alouache', 'alouane'],
  'amara': ['amara', 'ben amara'],
  'amari': ['amari', 'amri', 'amiri'],
  'amimour': ['amimour'],
  'amri': ['amri salem', 'amri', 'amiri'],
  'aoua': ['aoua', 'aouad', 'bouawa'],
  'aouabdi': ['aouabdi'],
  'bach tandji': ['bach tandji'],
  'badih': ['badih'],
  'belache': ['belache'],
  'belahda': ['belahda', 'belhda'],
  'belakrouf': ['belakrouf'],
  'beldjelaoui': ['beldjouhri', 'beldjoudi', 'bendjeltia'],
  'beldjoudi': ['beldjoudi', 'bendjedi'],
  'belgacem': ['belgacem', 'belkacemi'],
  'belgaoui': ['belgaoui'],
  'belgarai': ['belgarai'],
  'belhafsi': ['belkafsi', 'bouhafs'],
  'belhda': ['belahda'],
  'belhi': ['belhi'],
  'belhi amir': ['belhi'],
  'belkaci': ['belkaci'],
  'belkhir': ['ben belkhir'],
  'belkhiti': ['belkhiti'],
  'bellal': ['bellal'],
  'belouis': ['belouis'],
  'ben ayad': ['ben ayad'],
  'ben hadadi': ['ben hadadi', 'haddidi'],
  'ben halima': ['ben halima'],
  'ben hani': ['ben hani'],
  'ben iche': ['benche', 'ben iche'],
  'ben kerira': ['ben kerira'],
  'ben mened': ['ben mened'],
  'ben naya': ['ben naya'],
  'ben salem': ['ben salem'],
  'ben tonati': ['ben tonati'],
  'ben turkia': ['ben turkia'],
  'ben zeghiba': ['ben zeghiba'],
  'benabdellah': ['benabdallah'],
  'benbouchit': ['benbouchit'],
  'benchikha': ['benchikha', 'benchikhe'],
  'bendjedi': ['beldjoudi'],
  'bendjeltia': ['bendjeltia'],
  'benelouis': ['belouis'],
  'bengana': ['bengana'],
  'bengatio': ['bengatio'],
  'benhabiles': ['benhbiles', 'benhabiles', 'ben lebiles'],
  'bentit': ['bentit'],
  'benzayed': ['benzayed'],
  'berhail': ['berhail'],
  'bernou': ['bernaoui'],
  'betaher': ['betaher'],
  'bezzi': ['bezzi'],
  'boora': ['boora'],
  'bouakicha': ['bouakicha'],
  'bouawa': ['bouawa'],
  'boubaidi': ['boubaidi'],
  'boubakeur': ['boubakeur'],
  'bouchouk': ['bouchouk'],
  'boudaina': ['boudaine', 'bouaouina'],
  'boudarbala': ['boudarbala', 'bendarbala'],
  'boudaren': ['boudaren'],
  'boudjemaa': ['boudjemaa'],
  'boudogzdane': ['boudogzdane'],
  'boudraa': ['boudraa'],
  'boufadjlua': ['boufadjlua'],
  'boufrioua': ['boufrioua'],
  'bougara': ['bougara'],
  'boughaba': ['boughaba'],
  'bouhafs': ['bouhafs'],
  'boukhari': ['boukhari'],
  'boulachbak': ['boulachbak'],
  'boulache': ['boulache'],
  'bouladji': ['bouladji'],
  'boumadane': ['boumadane'],
  'boumadjaoui': ['boumadjaoui'],
  'bounachoul': ['bounachoul'],
  'bourada': ['bourada'],
  'bourdi': ['bourdi'],
  'bourouba': ['bourdouba'],
  'bousabha': ['bousabha'],
  'bousbaa': ['bousbaa'],
  'bousouf': ['bousouf'],
  'boustila': ['boustila'],
  'boutaleb': ['boutaleb'],
  'boutandjat': ['boutandjat', 'bentrdjat'],
  'boutaren': ['boutaren'],
  'boutite': ['boutite'],
  'bouzagzi': ['bouzagzi'],
  'bouzidi': ['bouzid'],
  'chaalal': ['ait chalal', 'chaalal', 'chalal'],
  'chahri': ['chahri'],
  'chaib draa': ['cherif chaib'],
  'chanchane': ['chanchane'],
  'chaouche': ['chaouche'],
  'chaouf': ['chaouf'],
  'cheraid': ['cheraid'],
  'cherif': ['cherif chaib'],
  'chlighane': ['chlighane'],
  'daibi': ['daibi'],
  'dala': ['dala'],
  'daoudi': ['daoudi', 'bendaoui'],
  'dardar': ['dardar'],
  'denahi': ['denahi'],
  'difallah': ['difallah'],
  'djaid': ['djaid'],
  'djamaa': ['djamea'],
  'djaoui': ['djaoui'],
  'djarbouaa': ['djarbouaa'],
  'djelid': ['djelid'],
  'djouahra': ['djouahra'],
  'dougaichi': ['dougaichi'],
  'elhadj': ['lhadj', 'hadj'],
  'elkouraichi': ['elkouraichi'],
  'elwaoud': ['elwaoud'],
  'faradj': ['faradj'],
  'farah': ['farah'],
  'fartoum': ['fartoum'],
  'fedghouche': ['fedghouche'],
  'gamoune': ['gamoune'],
  'gatar': ['gatar'],
  'gharaf': ['gharaf'],
  'gharbi': ['gharbi'],
  'gontale': ['gontale'],
  'goufi': ['goufi'],
  'habes': ['habes'],
  'hachid': ['hachid'],
  'hadji': ['hadji'],
  'hafid': ['hafid'],
  'hamdi': ['hamdi'],
  'hamodouche': ['hamodouche'],
  'hamouche': ['ait hamouche'],
  'hamoud': ['hamoud'],
  'hamoudi': ['hamoudi'],
  'hamroune': ['hamroune'],
  'haouchine': ['haouchine'],
  'haroni': ['haroni'],
  'kasi': ['kasi', 'kaci', 'belkaci'],
  'khadache': ['khadache', 'khedache', 'hamodouche'],
  'kharbouche': ['kharbouch', 'kharbouche'],
  'krobchi': ['krobchi', 'kharbouch', 'kharbouche'],
  'laakel': ['laakel'],
  'laanani': ['laanani'],
  'ladi': ['ladi'],
  'lahdjazi': ['lahdjazi'],
  'lali': ['lali'],
  'laribi': ['laribi', 'laarabi'],
  'ledji': ['ledji'],
  'legagra': ['legagra'],
  'leghwage': ['djaoui leghouat', 'leghwage'],
  'lezar': ['lezar'],
  'lhadj': ['lhadj'],
  'lounis': ['lounis'],
  'louzif': ['louzif'],
  'lwahab': ['lwahab'],
  'maalem': ['maalem'],
  'maamri': ['moumri djaber', 'maamri', 'moumri'],
  'maamri djaber': ['moumri djaber'],
  'maamri sara': ['moumri sara'],
  'maatouk': ['maatouk'],
  'madi': ['madi'],
  'mahfouf': ['mahfouf'],
  'mahmoudi': ['mahmoudi'],
  'mahnaoui': ['mahnaoui'],
  'maitia': ['maitia'],
  'mebarki': ['mebarki'],
  'meftah': ['meftah'],
  'memadi': ['memadi'],
  'merain': ['merain'],
  'mermate': ['mermate'],
  'merzougui': ['merzougui'],
  'messaoudi': ['messaoudi'],
  'mezouari': ['mezouari'],
  'mihoubi': ['mihoubi'],
  'mikiri': ['mikiri'],
  'mokhnache': ['mokhnache'],
  'mokrane': ['mokrane'],
  'mokhtari': ['mokhtari'],
  'mostphaoui': ['mostphaoui'],
  'moussa': ['moussa'],
  'nadjah': ['nadjah'],
  'nadji': ['nadji'],
  'nadoul': ['nadoul'],
  'nahi': ['nahi'],
  'nasef': ['nasef'],
  'neniwa': ['neniwa'],
  'oubelil': ['oubelil'],
  'oudjani': ['oudjani'],
  'oudjidane': ['oudjidani'],
  'oudni': ['oudni'],
  'ouirhan': ['ouirhan'],
  'oulabsoui': ['oulabsoui'],
  'ouled rabah': ['ouled rabah'],
  'ousmani': ['ousmani'],
  'ouzitki': ['ouzitki'],
  'ouznadji': ['ouznadji'],
  'ouzrab': ['ouzrab'],
  'raache': ['raache'],
  'rabia': ['rabia'],
  'rabia ramine': ['rabia ramine'],
  'rafia': ['rafia'],
  'rahmani': ['rahmani'],
  'ramane': ['ramane'],
  'rekhila': ['rekhila'],
  'rezadni': ['rezadni'],
  'rezaze': ['rezaze'],
  'rezouge': ['rezouge'],
  'rouina': ['rouina'],
  'saadaoui': ['saadaoui'],
  'saadat': ['saadat'],
  'sabour': ['sabour'],
  'sadik': ['sadik'],
  'sadkaoui': ['sadkaoui'],
  'santouhi': ['santouhi'],
  'snoussi': ['snoussi'],
  'soltane': ['soltane'],
  'tabchouche': ['tabchouche'],
  'takoumba': ['takoumba'],
  'talokamra': ['talokamra'],
  'tamar': ['tamar'],
  'tamarantat': ['tamarantat'],
  'taoui': ['taoui'],
  'tatarkar': ['tatarkar'],
  'tilidjane': ['tilidjane'],
  'tilzazat': ['tilzazat'],
  'tirabchi': ['tirabchi'],
  'toui': ['toui'],
  'toulmout': ['toulmout'],
  'toumia': ['toumia'],
  'tounsi': ['tounsi'],
  'wanoughi': ['ouaoughi'],
  'zairifi': ['zairifi'],
  'zaoughli': ['zaoughli'],
  'zegan': ['zegan'],
  'zegroum': ['zegroum'],
  'zekri': ['zekri'],
  'zemouri': ['zemouri'],
  'zerouki': ['zerougui'],
  'zeyan': ['zeyan'],
  'zidani': ['zidani'],
  'ziloutirki': ['zitouni tmiki'],
  'zirour': ['zirour'],
  'zitili': ['zetili'],
};

const THERAPIST_PLANNINGS: readonly TherapistPlanningSpec[] = [
  // =========================================================================
  // 1. SOUHILA (Sheet 1 — Sam, Dim, Lun, Mar)
  // =========================================================================
  {
    code: 'souhila',
    defaultName: 'Souhila',
    domainHint: 'ortho',
    aliases: ['souhila', 'sohila', 'سهيلة', 'سوهيلة'],
    slots: [
      // Samedi
      s('sam', '08:00', 30, 'Amari'),
      s('sam', '08:30', 30, 'Dahmani'),
      s('sam', '09:00', 30, 'Bent Hamer'),
      s('sam', '09:30', 30, 'Boutidaa'),
      s('sam', '10:00', 60, 'Ben Ayad'),
      s('sam', '11:00', 30, 'Moussa'),
      s('sam', '11:30', 60, 'Mikiri', 'Kouchair / Mikiri'),
      s('sam', '12:30', 30, 'Lahdjazi'),
      s('sam', '13:00', 60, 'Abd Allaoui'),
      s('sam', '14:00', 30, 'Amimour'),
      s('sam', '14:30', 30, 'Amoura'),
      s('sam', '15:00', 60, 'Alleb'),
      // Dimanche
      s('dim', '08:30', 60, 'Dahmani'),
      s('dim', '09:30', 30, 'Belhi'),
      s('dim', '10:00', 30, 'Bousbaa'),
      s('dim', '10:30', 60, 'Rahmani'),
      s('dim', '11:30', 30, 'Amalou'),
      s('dim', '12:00', 60, 'Abd Allaoui', 'Allaoui'),
      s('dim', '13:00', 60, 'Kouiba'),
      s('dim', '14:00', 30, 'Talbi'),
      s('dim', '15:00', 60, 'Bouabid'),
      // Lundi
      s('lun', '08:00', 30, 'Betaher'),
      s('lun', '09:00', 60, 'Belgacem'),
      s('lun', '10:00', 30, 'Belarbi'),
      s('lun', '10:30', 60, 'Kasab'),
      s('lun', '11:30', 30, 'Djelid'),
      s('lun', '12:30', 30, 'Tilzazat'),
      s('lun', '13:00', 30, 'Ben Hadadi'),
      s('lun', '14:00', 30, 'Chahri'),
      s('lun', '14:30', 30, 'Bouakaz'),
      s('lun', '15:30', 30, 'Benzayed'),
      // Mardi
      s('mar', '08:30', 30, 'Amari'),
      s('mar', '09:00', 30, 'Boustila'),
      s('mar', '09:30', 30, 'Raache'),
      s('mar', '10:00', 30, 'Abdlmazane'),
      s('mar', '11:30', 30, 'Benzayed'),
      s('mar', '12:00', 30, 'Kouiba'),
      s('mar', '12:30', 30, 'Amara'),
      s('mar', '13:00', 60, 'Bouzidi'),
      s('mar', '14:00', 60, 'Dahmani'),
      s('mar', '15:00', 30, 'Benchikha'),
      s('mar', '15:30', 30, 'Denahi'),
    ],
  },

  // =========================================================================
  // 2. AMANI (Sheet 2 — Sam, Dim, Lun, Mar, Mer)
  // =========================================================================
  {
    code: 'amani',
    defaultName: 'Amani',
    domainHint: 'ortho',
    aliases: ['amani', 'أماني', 'اماني'],
    slots: [
      // Samedi
      s('sam', '08:00', 30, 'Mihoubi'),
      s('sam', '08:30', 30, 'Lwahab'),
      s('sam', '09:00', 30, 'Atamna'),
      s('sam', '09:30', 30, 'Saadaoui'),
      s('sam', '10:00', 30, 'Sabour'),
      s('sam', '10:30', 60, 'Khelaf'),
      s('sam', '11:30', 30, 'Chaalal'),
      s('sam', '12:00', 60, 'Khilifi'),
      s('sam', '13:00', 60, 'Halimi'),
      s('sam', '14:00', 60, 'Kawa'),
      s('sam', '15:00', 30, 'Nadji'),
      s('sam', '15:30', 30, 'Aoua'),
      // Dimanche
      s('dim', '08:30', 60, 'Belhafsi'),
      s('dim', '10:30', 30, 'Talokamra'),
      s('dim', '11:00', 30, 'Tamarantat'),
      s('dim', '11:30', 60, 'Kermazli'),
      s('dim', '13:00', 60, 'Brahimi'),
      s('dim', '14:00', 30, 'Rabia'),
      s('dim', '15:00', 30, 'Nadjah'),
      s('dim', '15:30', 30, 'Belgarai'),
      // Lundi
      s('lun', '08:30', 60, 'Belhafsi'),
      s('lun', '10:00', 30, 'Dala'),
      s('lun', '10:30', 30, 'Ramane'),
      s('lun', '11:00', 60, 'Djafer', '15j'),
      s('lun', '12:00', 30, 'Mezouari'),
      s('lun', '13:00', 60, 'Kaskas'),
      s('lun', '14:00', 30, 'Bouakaz'),
      s('lun', '14:30', 30, 'Ben Mened'),
      s('lun', '15:00', 30, 'Arar'),
      s('lun', '15:30', 30, 'Nadjah'),
      // Mardi
      s('mar', '08:00', 30, 'Boubakeur'),
      s('mar', '08:30', 30, 'Zegan'),
      s('mar', '09:00', 30, 'Ben Hamadi'),
      s('mar', '09:30', 30, 'Ouznadji'),
      s('mar', '10:00', 60, 'Zayer'),
      s('mar', '11:30', 30, 'Neniwa'),
      s('mar', '12:00', 30, 'Fartoum'),
      s('mar', '12:30', 30, 'Bourada'),
      s('mar', '13:00', 60, 'Goufi'),
      s('mar', '14:00', 60, 'Ait Hamou'),
      s('mar', '15:00', 60, 'Mahnaoui'),
      // Mercredi
      s('mer', '08:00', 30, 'Bouakicha'),
      s('mer', '08:30', 30, 'Tabchouche'),
      s('mer', '09:00', 30, 'Tounsi'),
      s('mer', '09:30', 30, 'Bouakaz'),
      s('mer', '10:00', 30, 'Hafid'),
      s('mer', '11:00', 60, 'Amiri'),
      s('mer', '12:00', 60, 'Aloui'),
      s('mer', '13:00', 60, 'Aoua'),
      s('mer', '14:00', 30, 'Mokhtari'),
      s('mer', '14:30', 30, 'Bezzi'),
      s('mer', '15:00', 30, 'Belgarai'),
    ],
  },

  // =========================================================================
  // 3. BESSMA (Sheet 3 — Sam, Mar, Mer, Jeu, Ven)
  // =========================================================================
  {
    code: 'bessma',
    defaultName: 'Bessma',
    domainHint: 'ortho',
    aliases: ['bessma', 'besma', 'basma', 'بسمة'],
    slots: [
      // Samedi
      s('sam', '08:00', 60, 'Nadoul'),
      s('sam', '09:00', 60, 'Mokrane'),
      s('sam', '10:00', 60, 'Ledji'),
      s('sam', '11:00', 60, 'Zegroum'),
      s('sam', '12:00', 30, 'Chaouche'),
      s('sam', '12:30', 30, 'Hamroune'),
      s('sam', '13:00', 30, 'Guichi'),
      s('sam', '13:30', 30, 'Abdselmaine'),
      s('sam', '14:00', 30, 'Amrache'),
      s('sam', '14:30', 60, 'Adwana'),
      s('sam', '15:30', 30, 'Fedghouche'),
      // Mardi
      s('mar', '08:00', 30, 'Amrane'),
      s('mar', '08:30', 60, 'Hanafi'),
      s('mar', '09:30', 30, 'Dougaichi'),
      s('mar', '10:00', 30, 'Zaoughli'),
      s('mar', '10:30', 30, 'Gatar'),
      s('mar', '11:00', 30, 'Difallah'),
      s('mar', '12:00', 30, 'Lhadj'),
      s('mar', '12:30', 30, 'Boulache'),
      s('mar', '13:00', 30, 'Tabchouche'),
      s('mar', '13:30', 60, 'Sabour'),
      s('mar', '14:30', 30, 'Hamdi'),
      s('mar', '15:00', 30, 'Chaalal'),
      s('mar', '15:30', 30, 'Amri'),
      // Mercredi
      s('mer', '08:00', 30, 'Tabchouche'),
      s('mer', '08:30', 30, 'Kermia'),
      s('mer', '09:00', 60, 'Berlek'),
      s('mer', '10:00', 30, 'Ouled Rabah'),
      s('mer', '11:00', 30, 'Ben Iche'),
      s('mer', '11:30', 30, 'Khalkhal'),
      s('mer', '12:00', 30, 'Alem Islem'),
      s('mer', '12:30', 30, 'Hamdi'),
      s('mer', '13:00', 30, 'Beldjelaoui'),
      s('mer', '13:30', 30, 'Benali'),
      s('mer', '14:00', 30, 'Boughaba'),
      s('mer', '14:30', 30, 'Mokhtari'),
      s('mer', '15:00', 30, 'Maredj'),
      s('mer', '15:30', 30, 'Ben Salem'),
      // Jeudi
      s('jeu', '08:00', 30, 'Bengana'),
      s('jeu', '08:30', 60, 'Zekri'),
      s('jeu', '09:30', 30, 'Djelid'),
      s('jeu', '10:00', 30, 'Bernou'),
      s('jeu', '10:30', 30, 'Gatar'),
      s('jeu', '11:30', 60, 'Yesli'),
      s('jeu', '12:30', 30, 'Zemouri'),
      s('jeu', '13:00', 30, 'Boughaba'),
      s('jeu', '13:30', 30, 'Hachid'),
      s('jeu', '14:00', 30, 'Dahmani'),
      s('jeu', '14:30', 30, 'Ben Salem'),
      s('jeu', '15:00', 60, 'Zait'),
      // Vendredi
      s('ven', '08:00', 30, 'Bouzagzi'),
      s('ven', '08:30', 30, 'Djarbouaa'),
      s('ven', '09:00', 60, 'Boora'),
      s('ven', '10:00', 30, 'Hamroune'),
      s('ven', '10:30', 30, 'Amimour'),
      s('ven', '11:00', 30, 'Kharbouche'),
      s('ven', '11:30', 60, 'Farah'),
      s('ven', '14:00', 60, 'Ziloutirki'),
      s('ven', '15:00', 60, 'Boutaren'),
    ],
  },

  // =========================================================================
  // 4. CHAIMA (Sheet 4 — Sam, Lun, Jeu, Ven)
  // =========================================================================
  {
    code: 'chaima',
    defaultName: 'Chaima',
    domainHint: 'ortho',
    aliases: ['chaima', 'chaimaa', 'chaïma', 'شيماء', 'شيما'],
    slots: [
      // Samedi
      s('sam', '08:00', 60, 'Ben Hani'),
      s('sam', '09:00', 60, 'Akloul'),
      s('sam', '10:00', 60, 'Boumadane'),
      s('sam', '11:00', 60, 'Zairifi'),
      s('sam', '12:00', 60, 'Djehiche'),
      s('sam', '13:00', 30, 'Ben Salem'),
      s('sam', '13:30', 30, 'Khilifi'),
      s('sam', '14:00', 30, 'Mahfouf'),
      s('sam', '14:30', 30, 'Atamna'),
      s('sam', '15:00', 60, 'Rekhila'),
      // Lundi
      s('lun', '08:30', 30, 'Betaher'),
      s('lun', '09:00', 30, 'Belahda'),
      s('lun', '09:30', 30, 'Atamna'),
      s('lun', '10:00', 30, 'Kharbouche'),
      s('lun', '10:30', 60, 'Nabhi'),
      s('lun', '11:30', 60, 'Yesli'),
      s('lun', '13:00', 60, 'Belahda'),
      s('lun', '14:00', 30, 'Belarbi'),
      s('lun', '14:30', 30, 'Ben Halima'),
      s('lun', '15:00', 30, 'Hamodouche'),
      s('lun', '15:30', 30, 'Ismaili'),
      // Jeudi
      s('jeu', '08:00', 30, 'Zidani'),
      s('jeu', '08:30', 60, 'Bousbaa'),
      s('jeu', '09:30', 30, 'Boudraa'),
      s('jeu', '10:00', 60, 'Lahdjazi'),
      s('jeu', '11:00', 30, 'Djouahra'),
      s('jeu', '11:30', 30, 'Hamodouche'),
      s('jeu', '12:00', 30, 'Rafia'),
      s('jeu', '12:30', 60, 'Mekki'),
      s('jeu', '13:30', 30, 'Boughaba'),
      s('jeu', '14:00', 30, 'Mahmoudi'),
      s('jeu', '14:30', 30, 'Hamdi'),
      s('jeu', '15:00', 60, 'Benbroze'),
      // Vendredi
      s('ven', '08:00', 60, 'Benbouchit'),
      s('ven', '09:00', 30, 'Mechri'),
      s('ven', '09:30', 30, 'Mokhnache'),
      s('ven', '10:00', 30, 'Khalkhal'),
      s('ven', '10:30', 30, 'Bouchakha'),
      s('ven', '11:00', 30, 'Mangali'),
      s('ven', '11:30', 60, 'Bouchouk'),
      s('ven', '13:30', 30, 'Bourihi'),
      s('ven', '14:00', 60, 'Mechakou'),
      s('ven', '15:00', 60, 'Boora'),
    ],
  },

  // =========================================================================
  // 5. KARIMA (Sheet 5 — Sam, Mar, Mer, Jeu, Ven)
  // =========================================================================
  {
    code: 'karima',
    defaultName: 'Karima',
    domainHint: 'ortho',
    aliases: ['karima', 'كريمة'],
    slots: [
      // Samedi
      s('sam', '08:00', 30, 'Mahmoudi'),
      s('sam', '08:30', 60, 'Boudaren'),
      s('sam', '09:30', 30, 'Zirour'),
      s('sam', '10:00', 30, 'Belarbi'),
      s('sam', '10:30', 30, 'Aoua'),
      s('sam', '11:00', 30, 'Amimour'),
      s('sam', '11:30', 30, 'Elkouraichi'),
      s('sam', '12:00', 30, 'Benabdellah'),
      s('sam', '12:30', 60, 'Kouali'),
      s('sam', '13:30', 60, 'Alili'),
      s('sam', '14:30', 30, 'Oulabsoui'),
      s('sam', '15:00', 30, 'Messaoudi'),
      s('sam', '15:30', 30, 'Saadat'),
      // Mardi
      s('mar', '08:00', 30, 'Adila'),
      s('mar', '08:30', 30, 'Zegan'),
      s('mar', '09:00', 30, 'Bengatio'),
      s('mar', '10:00', 30, 'Ladi'),
      s('mar', '10:30', 30, 'Rouina'),
      s('mar', '11:00', 30, 'Amalal'),
      s('mar', '11:30', 60, 'Tilzazat'),
      s('mar', '12:30', 30, 'Djaid'),
      s('mar', '13:00', 30, 'Beldjelaoui'),
      s('mar', '13:30', 30, 'Aoua'),
      s('mar', '14:00', 30, 'Boulache'),
      s('mar', '14:30', 30, 'Saadaoui'),
      s('mar', '15:00', 30, 'Amri'),
      s('mar', '15:30', 30, 'Haroni'),
      // Mercredi
      s('mer', '08:00', 60, 'Messaoudi'),
      s('mer', '09:30', 30, 'Kermia'),
      s('mer', '10:00', 30, 'Bernou'),
      s('mer', '11:00', 30, 'Benelouis'),
      s('mer', '12:00', 30, 'Gharbi'),
      s('mer', '12:30', 60, 'Chahri'),
      s('mer', '13:30', 30, 'Mokhtari'),
      s('mer', '14:00', 30, 'Maalem'),
      s('mer', '14:30', 30, 'Belgaoui'),
      s('mer', '15:30', 30, 'Belgarai'),
      // Jeudi
      s('jeu', '08:00', 30, 'Afkir'),
      s('jeu', '08:30', 30, 'Khelaf'),
      s('jeu', '09:00', 60, 'Kamaoui'),
      s('jeu', '11:00', 60, 'Belhi'),
      s('jeu', '12:00', 30, 'Oudjani'),
      s('jeu', '12:30', 30, 'Chahri'),
      s('jeu', '13:00', 30, 'Snoussi'),
      s('jeu', '13:30', 30, 'Ouzrab'),
      s('jeu', '14:00', 60, 'Djaoui'),
      s('jeu', '15:00', 60, 'Halimi'),
      // Vendredi
      s('ven', '08:00', 30, 'Djarbouaa'),
      s('ven', '08:30', 60, 'Atil'),
      s('ven', '09:30', 30, 'Bouladji'),
      s('ven', '10:00', 30, 'Mokhnache'),
      s('ven', '10:30', 30, 'Betaher'),
      s('ven', '11:00', 60, 'Benabdellah'),
      s('ven', '12:00', 30, 'Azzdine Sidra'),
      s('ven', '14:00', 60, 'Boudaina'),
      s('ven', '15:00', 60, 'Lhadj'),
    ],
  },

  // =========================================================================
  // 6. PLANNING 6 — Unlabeled header cropped off (Sheet 6 — Sam, Mar, Jeu, Ven)
  // =========================================================================
  {
    code: 'planning6',
    defaultName: 'Planning 6 (à renommer)',
    domainHint: 'ortho',
    aliases: ['planning 6'],
    slots: [
      // Samedi
      s('sam', '08:00', 60, 'Asli'),
      s('sam', '09:00', 30, 'Kharbouche'),
      s('sam', '09:30', 30, 'Belkaci'),
      s('sam', '10:00', 60, 'Messaoudi'),
      s('sam', '11:00', 30, 'Toulmout'),
      s('sam', '11:30', 60, 'Ousmani'),
      s('sam', '12:30', 30, 'Badaoui'),
      s('sam', '13:30', 30, 'Boulachbak'),
      s('sam', '14:00', 30, 'Mermate'),
      s('sam', '14:30', 60, 'Tamar'),
      s('sam', '15:30', 30, 'Kahel Ras'),
      // Mardi
      s('mar', '09:30', 30, 'Boutite'),
      s('mar', '10:00', 30, 'Dougaichi'),
      s('mar', '10:30', 30, 'Memadi'),
      s('mar', '11:00', 30, 'Khadache'),
      s('mar', '11:30', 30, 'Kola'),
      s('mar', '12:00', 30, 'Kouiba'),
      s('mar', '12:30', 30, 'Afkir'),
      s('mar', '13:00', 30, 'Djaid'),
      s('mar', '13:30', 30, 'Hadji'),
      s('mar', '14:00', 30, 'Gharbi'),
      s('mar', '14:30', 30, 'Chaalal'),
      s('mar', '15:00', 30, 'Chaouche'),
      s('mar', '15:30', 30, 'Tirabchi', 'en ligne'),
      // Jeudi
      s('jeu', '08:00', 30, 'Zegan'),
      s('jeu', '08:30', 60, 'Madi', 'تعويض'),
      s('jeu', '10:00', 60, 'Kharbouche'),
      s('jeu', '11:30', 60, 'Kouiba'),
      s('jeu', '12:30', 30, 'Djaid'),
      s('jeu', '13:00', 60, 'Mermate'),
      s('jeu', '14:00', 30, 'Boubaidi'),
      s('jeu', '14:30', 30, 'Dahmani'),
      s('jeu', '15:00', 30, 'Boudaren'),
      s('jeu', '15:30', 30, 'Arofa'),
      // Vendredi
      s('ven', '08:30', 60, 'Sadik'),
      s('ven', '09:30', 30, 'Khalkhal'),
      s('ven', '10:00', 30, 'Elwaoud'),
      s('ven', '10:30', 30, 'Zegan'),
      s('ven', '11:30', 30, 'Takoumba'),
      s('ven', '12:00', 30, 'Arson'),
      s('ven', '14:00', 30, 'Bengana'),
      s('ven', '14:30', 30, 'Bentit'),
      s('ven', '15:00', 60, 'Boufrioua'),
    ],
  },

  // =========================================================================
  // 7. OUMAIMA (Sheet 7 — Sam, Dim, Lun, Mar, Ven)
  // =========================================================================
  {
    code: 'oumaima',
    defaultName: 'عشوش أميمة',
    domainHint: 'ortho',
    aliases: ['oumaima', 'oumayma', 'achouch', 'عشوش', 'أميمة', 'اميمة'],
    slots: [
      // Samedi (overlap guard preserves existing seedScheduleOumaimaSat slots)
      s('sam', '09:00', 30, 'Ben Hani'),
      s('sam', '09:30', 30, 'Bezzi', 'دارين ومحمد'),
      s('sam', '10:00', 30, 'Maamri Djaber'),
      s('sam', '10:30', 30, 'Laribi', 'العربي آية'),
      s('sam', '11:00', 30, 'Elkouraichi'),
      s('sam', '11:30', 30, 'Laribi'),
      s('sam', '12:00', 30, 'Chaalal'),
      s('sam', '12:30', 30, 'Ben Salem'),
      s('sam', '13:00', 30, 'Zitili'),
      s('sam', '13:30', 30, 'Mahfouf'),
      s('sam', '14:00', 30, 'Atamna'),
      s('sam', '14:30', 60, 'Mahnaoui'),
      // Dimanche
      s('dim', '09:00', 30, 'Mokhtari'),
      s('dim', '09:30', 30, 'Khalkhal'),
      s('dim', '10:00', 30, 'Lali'),
      s('dim', '10:30', 30, 'Boudarbala', '(d)'),
      s('dim', '11:00', 30, 'Kermia'),
      s('dim', '11:30', 60, 'Ben Iche'),
      s('dim', '12:30', 30, 'Hamoudi'),
      s('dim', '13:30', 30, 'Oudni'),
      s('dim', '14:00', 30, 'Dardar'),
      s('dim', '14:30', 30, 'Talbi'),
      s('dim', '15:00', 30, 'Boukhari'),
      s('dim', '15:30', 30, 'Nadjah'),
      s('dim', '16:00', 30, 'Ladi'),
      // Lundi (overlap guard preserves existing manually entered Monday sessions)
      s('lun', '09:00', 60, 'Laanani'),
      s('lun', '10:00', 30, 'Atamna'),
      s('lun', '10:30', 30, 'Kharbouche'),
      s('lun', '11:30', 30, 'Benhabiles'),
      s('lun', '12:30', 30, 'Laakel'),
      s('lun', '13:30', 30, 'Boudarbala'),
      s('lun', '14:00', 30, 'Belahda'),
      s('lun', '15:00', 30, 'Nadjah'),
      s('lun', '15:30', 30, 'Belbahi', 'en ligne'),
      s('lun', '16:00', 30, 'Ladi'),
      // Mardi
      s('mar', '09:00', 30, 'Maamri Djaber'),
      s('mar', '09:30', 60, 'Memadi'),
      s('mar', '10:30', 30, 'Abdlmazane'),
      s('mar', '11:00', 30, 'Oudni'),
      s('mar', '11:30', 30, 'Kermia'),
      s('mar', '12:00', 30, 'Maamri Sara', '(S)'),
      s('mar', '13:00', 30, 'Afkir'),
      s('mar', '13:30', 30, 'Hamoudi'),
      s('mar', '14:00', 30, 'Chaalal'),
      s('mar', '14:30', 30, 'Benbasit'),
      s('mar', '15:00', 30, 'Boudarbala'),
      s('mar', '15:30', 30, 'Barteqni'),
      s('mar', '16:00', 60, 'Lwahab'),
      // Vendredi
      s('ven', '09:00', 30, 'Khalkhal'),
      s('ven', '10:00', 30, 'Belache'),
      s('ven', '10:30', 30, 'Laribi'),
      s('ven', '11:00', 30, 'Elkouraichi'),
      s('ven', '11:30', 30, 'Bousabha'),
      s('ven', '13:30', 60, 'Boutite'),
      s('ven', '14:30', 30, 'Dardar'),
      s('ven', '15:00', 30, 'Chaouche'),
      s('ven', '15:30', 30, 'Benbasit'),
    ],
  },

  // =========================================================================
  // 8. ASSMA (Sheet 8 — Sam, Mar, Mer, Jeu, Ven)
  // =========================================================================
  {
    code: 'assma',
    defaultName: 'Assma',
    domainHint: 'ortho',
    aliases: ['assma', 'asma', 'asmaa', 'أسماء', 'اسماء', 'أسما'],
    slots: [
      // Samedi
      s('sam', '08:00', 60, 'Zemouri'),
      s('sam', '09:00', 30, 'Oudjidane'),
      s('sam', '09:30', 30, 'Boufadjlua'),
      s('sam', '10:00', 30, 'Maitia'),
      s('sam', '10:30', 30, 'Boustila'),
      s('sam', '11:00', 30, 'Melah'),
      s('sam', '11:30', 30, 'Toulmout'),
      s('sam', '12:00', 60, 'Nahi'),
      s('sam', '13:00', 60, 'Elwaoud'),
      s('sam', '14:00', 30, 'Badih'),
      s('sam', '14:30', 30, 'Belgarai'),
      s('sam', '15:00', 30, 'Saadat'),
      s('sam', '15:30', 30, 'Nadji'),
      // Mardi
      s('mar', '08:00', 30, 'Sager'),
      s('mar', '08:30', 30, 'Boughaba'),
      s('mar', '09:00', 60, 'Oudjidane'),
      s('mar', '10:00', 30, 'Rouina'),
      s('mar', '10:30', 30, 'Amalal'),
      s('mar', '11:00', 30, 'Hamodouche'),
      s('mar', '11:30', 30, 'Ouzitki'),
      s('mar', '12:00', 30, 'Mezouari'),
      s('mar', '12:30', 30, 'Tatarkar'),
      s('mar', '13:00', 60, 'Cheraid'),
      s('mar', '14:00', 30, 'Hadji'),
      s('mar', '14:30', 30, 'Maitia'),
      s('mar', '15:00', 30, 'Boufadjlua'),
      s('mar', '15:30', 30, 'Maitia'),
      // Mercredi
      s('mer', '08:00', 30, 'Amrouche'),
      s('mer', '09:30', 30, 'Taoui'),
      s('mer', '11:00', 30, 'Bendjeltia'),
      s('mer', '11:30', 30, 'Hamodouche'),
      s('mer', '12:30', 30, 'Chaouf'),
      s('mer', '13:00', 30, 'Bendjedi'),
      s('mer', '13:30', 30, 'Boughaba'),
      s('mer', '14:00', 30, 'Nadji'),
      s('mer', '14:30', 30, 'Rabab'),
      s('mer', '15:00', 30, 'Rabia Ramine'),
      s('mer', '15:30', 30, 'Abdelkader'),
      // Jeudi
      s('jeu', '08:30', 30, 'Bengana'),
      s('jeu', '09:30', 30, 'Ouzitki'),
      s('jeu', '10:00', 30, 'Rabia Ramine'),
      s('jeu', '10:30', 30, 'Djouahra'),
      s('jeu', '12:00', 30, 'Santouhi'),
      s('jeu', '13:00', 30, 'Bendjedi'),
      s('jeu', '13:30', 30, 'Nadji'),
      s('jeu', '14:00', 30, 'Boustila'),
      s('jeu', '14:30', 30, 'Halimi'),
      s('jeu', '15:00', 30, 'Dahmani'),
      s('jeu', '15:30', 30, 'Chaouf'),
      // Vendredi
      s('ven', '08:30', 30, 'Zemouri'),
      s('ven', '09:00', 30, 'Toulmout'),
      s('ven', '09:30', 30, 'Chaouf'),
      s('ven', '10:00', 60, 'Belkaci'),
      s('ven', '11:00', 30, 'Mezouari'),
      s('ven', '11:30', 60, 'Akloul'),
      s('ven', '13:30', 30, 'Bengana'),
      s('ven', '14:00', 60, 'Amrache'),
      s('ven', '15:00', 30, 'Amrouche'),
      s('ven', '15:30', 30, 'Melah'),
    ],
  },

  // =========================================================================
  // 9. DALIA (Sheet 9 — Sam, Dim, Lun, Mar, Mer; 09:00–17:00)
  // =========================================================================
  {
    code: 'dalia',
    defaultName: 'Dalia',
    domainHint: 'ortho',
    aliases: ['dalia', 'داليا'],
    slots: [
      // Samedi
      s('sam', '09:00', 30, 'Rezaze'),
      s('sam', '09:30', 30, 'Zidani'),
      s('sam', '10:00', 30, 'Habes'),
      s('sam', '10:30', 30, 'Kizou'),
      s('sam', '11:00', 30, 'Leghwage'),
      s('sam', '11:30', 30, 'Berhail'),
      s('sam', '12:30', 30, 'Ben Tonati'),
      s('sam', '13:00', 30, 'Khilifi'),
      s('sam', '13:30', 30, 'Amrane'),
      s('sam', '14:00', 30, 'Benbasit'),
      s('sam', '14:30', 30, 'Ben Zeghiba'),
      s('sam', '15:30', 30, 'Boubaidi'),
      // Dimanche
      s('dim', '09:00', 30, 'Chanchane'),
      s('dim', '10:00', 30, 'Daoudi'),
      s('dim', '11:30', 30, 'Bougara'),
      s('dim', '13:30', 30, 'Belakrouf'),
      s('dim', '14:00', 30, 'Gharaf'),
      s('dim', '14:30', 30, 'Boukhalal'),
      s('dim', '15:00', 30, 'Ben Zeghiba'),
      s('dim', '16:00', 60, 'Khilifi', 'تعويض'),
      // Lundi
      s('lun', '09:00', 30, 'Chanchane'),
      s('lun', '09:30', 30, 'Faradj'),
      s('lun', '10:00', 30, 'Ramane'),
      s('lun', '10:30', 30, 'Dala'),
      s('lun', '11:00', 60, 'Bounachoul'),
      s('lun', '12:00', 60, 'Alouache'),
      s('lun', '13:00', 60, 'Maalem'),
      s('lun', '14:00', 30, 'Ben Halima'),
      s('lun', '14:30', 30, 'Arar'),
      s('lun', '15:00', 60, 'Leghwage'),
      s('lun', '16:00', 30, 'Ben Zeghiba'),
      // Mardi
      s('mar', '09:00', 90, 'Bengatio'),
      s('mar', '10:30', 30, 'Zaoughli'),
      s('mar', '11:00', 30, 'Rabia'),
      s('mar', '11:30', 30, 'Khadache'),
      s('mar', '12:00', 60, 'Atala'),
      s('mar', '13:00', 30, 'Bougara'),
      s('mar', '13:30', 30, 'Boukhalal'),
      s('mar', '14:00', 30, 'Bouawa'),
      s('mar', '14:30', 30, 'Benbasit'),
      s('mar', '15:00', 30, 'Hamdi'),
      s('mar', '15:30', 30, 'Dala'),
      s('mar', '16:00', 60, 'Mehsas'),
      // Mercredi
      s('mer', '09:00', 60, 'Chanchane'),
      s('mer', '10:00', 30, 'Leghwage'),
      s('mer', '10:30', 30, 'Hafid'),
      s('mer', '11:00', 30, 'Leghwage'),
      s('mer', '11:30', 30, 'Daoudi'),
      s('mer', '12:30', 30, 'Gharbi'),
      s('mer', '13:00', 30, 'Louzif'),
      s('mer', '13:30', 30, 'Belakrouf'),
      s('mer', '14:00', 30, 'Djelid'),
      s('mer', '14:30', 30, 'Maalem'),
      s('mer', '15:00', 30, 'Arar'),
    ],
  },

  // =========================================================================
  // 10. AMINA (Sheet 10 — Lun, Mar, Mer, Jeu, Ven)
  // =========================================================================
  {
    code: 'amina',
    defaultName: 'Amina',
    domainHint: 'ortho',
    aliases: ['amina', 'أمينة', 'امينة'],
    slots: [
      // Lundi
      s('lun', '08:30', 30, 'Boudraa'),
      s('lun', '09:00', 60, 'Djelid'),
      s('lun', '10:00', 60, 'Meftah'),
      s('lun', '11:30', 30, 'Khalkhal'),
      s('lun', '12:00', 30, 'Tilzazat'),
      s('lun', '12:30', 30, 'Khelaf'),
      s('lun', '13:00', 30, 'Tamarantat'),
      s('lun', '13:30', 30, 'Bellal'),
      s('lun', '14:00', 30, 'Maredj'),
      s('lun', '14:30', 30, 'Bendaoui'),
      s('lun', '15:00', 30, 'Darkaoui'),
      s('lun', '15:30', 30, 'Merain'),
      // Mardi
      s('mar', '08:00', 60, 'Alouane'),
      s('mar', '09:00', 30, 'Ouznadji'),
      s('mar', '09:30', 30, 'Ksentini'),
      s('mar', '10:00', 60, 'Merain'),
      s('mar', '11:00', 30, 'Tilzazat'),
      s('mar', '12:00', 30, 'Nasef'),
      s('mar', '12:30', 30, 'Azzdine'),
      s('mar', '13:00', 30, 'Kasi'),
      s('mar', '13:30', 30, 'Hamoud'),
      s('mar', '14:00', 60, 'Aoua'),
      s('mar', '15:00', 30, 'Denahi'),
      s('mar', '15:30', 30, 'Chaouche'),
      // Mercredi
      s('mer', '09:00', 30, 'Kamaoui'),
      s('mer', '09:30', 30, 'Aissat'),
      s('mer', '10:00', 30, 'Bellal'),
      s('mer', '10:30', 30, 'Guedda'),
      s('mer', '11:30', 60, 'Yesli'),
      s('mer', '12:30', 60, 'Bouafia'),
      s('mer', '13:30', 30, 'Belouis'),
      s('mer', '14:00', 30, 'Djelid', 'Djelid Yacine'),
      s('mer', '14:30', 60, 'Darkaoui'),
      s('mer', '15:30', 30, 'Maredj'),
      // Jeudi
      s('jeu', '08:00', 60, 'Farah'),
      s('jeu', '09:00', 30, 'Boudraa'),
      s('jeu', '09:30', 30, 'Djelid', 'Djelid Yacine'),
      s('jeu', '11:00', 30, 'Khalkhal'),
      s('jeu', '12:00', 60, 'Belkhiti'),
      s('jeu', '13:00', 30, 'Djaid'),
      s('jeu', '13:30', 30, 'Khelaf'),
      s('jeu', '14:00', 30, 'Ouznadji'),
      s('jeu', '14:30', 30, 'Rafia'),
      s('jeu', '15:00', 30, 'Arofa'),
      // Vendredi
      s('ven', '08:30', 30, 'Mebarki'),
      s('ven', '09:00', 60, 'Hamroune'),
      s('ven', '10:00', 30, 'Boora'),
      s('ven', '10:30', 30, 'Benzayed'),
      s('ven', '11:00', 30, 'Amimour'),
      s('ven', '11:30', 30, 'Chaouche'),
      s('ven', '12:00', 30, 'Kasi'),
      s('ven', '14:00', 60, 'Yahia'),
      s('ven', '15:00', 60, 'Belkhir'),
    ],
  },

  // =========================================================================
  // 11. NADA (Sheet 11 — Sam, Dim, Lun, Mar, Ven; 08:00–15:30)
  // =========================================================================
  {
    code: 'nada',
    defaultName: 'Nada',
    domainHint: 'ortho',
    aliases: ['nada', 'ندى'],
    slots: [
      // Samedi
      s('sam', '08:00', 30, 'Nadjah'),
      s('sam', '08:30', 30, 'Amari'),
      s('sam', '09:00', 30, 'Zidani'),
      s('sam', '09:30', 30, 'Bourouba'),
      s('sam', '10:00', 30, 'Santouhi'),
      s('sam', '10:30', 30, 'Maamri Djaber'),
      s('sam', '11:00', 30, 'Bouaiga'),
      s('sam', '11:30', 30, 'Ait Hamou'),
      s('sam', '12:00', 30, 'Hamodouche'),
      s('sam', '12:30', 30, 'Zitili'),
      s('sam', '13:00', 30, 'Hamouche'),
      s('sam', '13:30', 30, 'Gharaf'),
      s('sam', '14:00', 30, 'Oulabsoui'),
      s('sam', '14:30', 30, 'Talbi'),
      s('sam', '15:00', 30, 'Mahmoudi'),
      // Dimanche
      s('dim', '08:00', 30, 'Boubakeur'),
      s('dim', '08:30', 30, 'Aissat'),
      s('dim', '09:00', 30, 'Khalkhal'),
      s('dim', '09:30', 30, 'Wanoughi'),
      s('dim', '10:00', 30, 'Tounsi'),
      s('dim', '10:30', 30, 'Belhafsi'),
      s('dim', '11:00', 30, 'Bousabha'),
      s('dim', '11:30', 30, 'Alem Islem'),
      s('dim', '12:00', 30, 'Maamri Sara'),
      s('dim', '12:30', 30, 'Lounis'),
      s('dim', '13:00', 30, 'Louzif'),
      s('dim', '14:00', 30, 'Khadache'),
      s('dim', '14:30', 30, 'Kola'),
      s('dim', '15:00', 30, 'Ait Chaalal'),
      // Lundi
      s('lun', '08:30', 60, 'Faradj'),
      s('lun', '09:30', 30, 'Benelouis'),
      s('lun', '10:00', 30, 'Maitia'),
      s('lun', '10:30', 30, 'Ben Naya'),
      s('lun', '11:00', 30, 'Chlighane'),
      s('lun', '11:30', 30, 'Fartoum'),
      s('lun', '12:00', 30, 'Laakel'),
      s('lun', '12:30', 60, 'Bellal'),
      s('lun', '13:30', 30, 'Chahri'),
      s('lun', '14:00', 30, 'Bouawa'),
      s('lun', '14:30', 30, 'Belouis', 'PR'),
      s('lun', '15:00', 30, 'Merain'),
      // Mardi
      s('mar', '08:00', 60, 'Meftah'),
      s('mar', '09:00', 30, 'Ksentini'),
      s('mar', '09:30', 30, 'Wanoughi'),
      s('mar', '10:00', 30, 'Bourdi'),
      s('mar', '10:30', 30, 'Ouled Rabah'),
      s('mar', '11:00', 30, 'Boumadjaoui'),
      s('mar', '11:30', 30, 'Nasef'),
      s('mar', '12:00', 30, 'Ouzitki'),
      s('mar', '12:30', 30, 'Oubelil'),
      s('mar', '13:00', 30, 'Chlighane'),
      s('mar', '13:30', 30, 'Azzdine'),
      s('mar', '14:00', 30, 'Gharaf'),
      s('mar', '14:30', 30, 'Badih'),
      s('mar', '15:00', 30, 'Maitia'),
      // Vendredi
      s('ven', '08:00', 30, 'Zemouri'),
      s('ven', '08:30', 30, 'Djamaa'),
      s('ven', '09:00', 30, 'Elwaoud'),
      s('ven', '09:30', 30, 'Mechri'),
      s('ven', '10:00', 30, 'Maamri', 'Maamri Yacer'),
      s('ven', '10:30', 60, 'Moussa'),
      s('ven', '11:30', 30, 'Elkouraichi'),
      s('ven', '12:00', 30, 'Bousabha'),
      s('ven', '13:30', 30, 'Daibi'),
      s('ven', '14:00', 60, 'Bach Tandji'),
      s('ven', '15:00', 30, 'Hachid'),
    ],
  },

  // =========================================================================
  // 12. SABRINA (Sheet 12 — Sam, Dim, Lun, Mar, Mer)
  // =========================================================================
  {
    code: 'sabrina',
    defaultName: 'Sabrina',
    domainHint: 'ortho',
    aliases: ['sabrina', 'صابرينة', 'صبرينة'],
    slots: [
      // Samedi
      s('sam', '08:00', 30, 'Kharbouche'),
      s('sam', '08:30', 60, 'Bourouba'),
      s('sam', '10:00', 30, 'Saadaoui'),
      s('sam', '11:00', 30, 'Ait Hamou'),
      s('sam', '11:30', 60, 'Youcefi'),
      s('sam', '12:30', 30, 'Ousmani'),
      s('sam', '13:00', 30, 'Badaoui'),
      s('sam', '14:00', 30, 'Ziloutirki'),
      s('sam', '14:30', 30, 'Talokamra'),
      s('sam', '15:00', 30, 'Fedghouche'),
      s('sam', '15:30', 30, 'Maaniche'),
      // Dimanche
      s('dim', '08:00', 30, 'Zerouki'),
      s('dim', '08:30', 30, 'Belhafsi'),
      s('dim', '09:00', 30, 'Mostphaoui'),
      s('dim', '09:30', 30, 'Daibi'),
      s('dim', '10:00', 30, 'Talokamra'),
      s('dim', '11:00', 30, 'Amedjoudj'),
      s('dim', '11:30', 30, 'Oudjani'),
      s('dim', '13:00', 30, 'Lezar'),
      s('dim', '13:30', 30, 'Gamoune'),
      s('dim', '14:30', 30, 'Ait Chaalal'),
      s('dim', '15:00', 30, 'Benchikha'),
      // Lundi
      s('lun', '08:00', 60, 'Hamdani'),
      s('lun', '09:00', 30, 'Maatouk'),
      s('lun', '09:30', 30, 'Ouirhan'),
      s('lun', '10:00', 30, 'Benelouis'),
      s('lun', '12:00', 30, 'Legagra'),
      s('lun', '13:00', 60, 'Krobchi'),
      s('lun', '14:00', 30, 'Soltane'),
      s('lun', '14:30', 30, 'Daibi'),
      s('lun', '15:30', 30, 'Amri'),
      // Mardi
      s('mar', '08:00', 30, 'Zerouki'),
      s('mar', '09:00', 30, 'Maatouk'),
      s('mar', '09:30', 30, 'Gontale'),
      s('mar', '10:00', 30, 'Memadi'),
      s('mar', '11:00', 30, 'Kola'),
      s('mar', '12:30', 30, 'Fartoum'),
      s('mar', '13:00', 30, 'Oubelil'),
      s('mar', '13:30', 30, 'Rezouge'),
      s('mar', '14:00', 30, 'Djaoui'),
      s('mar', '14:30', 30, 'Halimi'),
      s('mar', '15:00', 30, 'Ait Hamou'),
      s('mar', '15:30', 30, 'Benchikha'),
      // Mercredi
      s('mer', '08:00', 30, 'Maaniche'),
      s('mer', '09:30', 30, 'Bernou'),
      s('mer', '10:00', 30, 'Belgacem'),
      s('mer', '10:30', 30, 'Legagra'),
      s('mer', '11:00', 30, 'Amedjoudj'),
      s('mer', '11:30', 30, 'Oudjani'),
      s('mer', '12:00', 30, 'Bengatio'),
      s('mer', '12:30', 30, 'Lezar'),
      s('mer', '13:00', 60, 'Krobchi'),
      s('mer', '14:00', 30, 'Mokhtari'),
      s('mer', '14:30', 30, 'Soltane'),
      s('mer', '15:30', 30, 'Ait Chaalal'),
    ],
  },

  // =========================================================================
  // 13. AHLAM (Sheet 13 — Sam, Mar, Mer, Jeu, Ven)
  // =========================================================================
  {
    code: 'ahlam',
    defaultName: 'Ahlam',
    domainHint: 'ortho',
    aliases: ['ahlam', 'ahlem', 'أحلام', 'احلام'],
    slots: [
      // Samedi
      s('sam', '08:00', 30, 'Bousouf'),
      s('sam', '08:30', 30, 'Bouhafs'),
      s('sam', '09:00', 30, 'Zayer'),
      s('sam', '09:30', 30, 'Zeyan'),
      s('sam', '10:00', 60, 'Zegan'),
      s('sam', '11:00', 30, 'Ben Saryah'),
      s('sam', '11:30', 60, 'Chouaibia'),
      s('sam', '13:00', 60, 'Haouchine'),
      s('sam', '14:00', 60, 'Bouabid'),
      s('sam', '15:00', 30, 'Kahel Ras'),
      // Mardi
      s('mar', '08:00', 60, 'Moussa', 'Ben Moussa'),
      s('mar', '09:00', 30, 'Bouhafs'),
      s('mar', '09:30', 30, 'Madi'),
      s('mar', '10:00', 60, 'Nasri'),
      s('mar', '11:00', 30, 'Toumia'),
      s('mar', '11:30', 30, 'Boumadjaoui'),
      s('mar', '12:30', 30, 'Elhadj'),
      s('mar', '13:00', 30, 'Bousouf'),
      s('mar', '13:30', 30, 'Boulache'),
      s('mar', '14:00', 60, 'Cherif'),
      s('mar', '15:00', 30, 'Haroni'),
      s('mar', '15:30', 30, 'Boudjemaa'),
      // Mercredi
      s('mer', '08:00', 30, 'Khelaf'),
      s('mer', '08:30', 30, 'Bouakicha'),
      s('mer', '09:00', 30, 'Kermia'),
      s('mer', '10:00', 30, 'Kermia'),
      s('mer', '10:30', 60, 'Chouaibia'),
      s('mer', '12:00', 30, 'Boumadjaoui'),
      s('mer', '12:30', 30, 'Beldjelaoui'),
      s('mer', '13:00', 30, 'Bourdi'),
      s('mer', '13:30', 30, 'Belkhiti'),
      s('mer', '14:00', 30, 'Bezzi'),
      s('mer', '14:30', 60, 'Bouladji'),
      s('mer', '15:30', 30, 'Abdelkader'),
      // Jeudi
      s('jeu', '08:00', 60, 'Adila'),
      s('jeu', '09:00', 30, 'Khelaf'),
      s('jeu', '09:30', 30, 'Boutaleb'),
      s('jeu', '10:00', 30, 'Bousbaa'),
      s('jeu', '11:00', 30, 'Toumia'),
      s('jeu', '11:30', 60, 'Zemouri'),
      s('jeu', '12:30', 30, 'Zeyan'),
      s('jeu', '13:00', 30, 'Ben Saryah', 'Ben Saryah / Zayer'),
      s('jeu', '13:30', 30, 'Snoussi'),
      s('jeu', '14:00', 30, 'Elhadj'),
      s('jeu', '14:30', 60, 'Gharbi'),
      s('jeu', '15:30', 30, 'Madi'),
      // Vendredi
      s('ven', '08:30', 30, 'Mechri'),
      s('ven', '09:00', 30, 'Boukhari'),
      s('ven', '09:30', 30, 'Kahel Ras'),
      s('ven', '10:00', 60, 'Tilidjane'),
      s('ven', '11:00', 30, 'Bouakicha'),
      s('ven', '11:30', 30, 'Bourdi'),
      s('ven', '13:30', 30, 'Chouaibia'),
      s('ven', '14:00', 60, 'Haouchine'),
      s('ven', '15:00', 60, 'Merzougui'),
    ],
  },

  // =========================================================================
  // 14. AMEL (Sheet 14 — Sam, Dim, Mar mornings)
  // =========================================================================
  {
    code: 'amel',
    defaultName: 'Amel',
    domainHint: 'ortho',
    aliases: ['amel', 'amal', 'أمل', 'امل'],
    slots: [
      // Samedi
      s('sam', '09:00', 30, 'Bourihi'),
      s('sam', '09:30', 30, 'Boumadane'),
      s('sam', '10:00', 30, 'Sadkaoui'),
      s('sam', '10:30', 30, 'Moussa'),
      s('sam', '11:00', 30, 'Boutandjat'),
      s('sam', '11:30', 30, 'Boughaba'),
      s('sam', '12:00', 30, 'Mamy'),
      s('sam', '12:30', 30, 'Hamoud'),
      // Dimanche
      s('dim', '09:00', 30, 'Belhi'),
      s('dim', '09:30', 30, 'Belaifa'),
      s('dim', '10:00', 30, 'Chaib Draa'),
      s('dim', '10:30', 30, 'Bousbaa'),
      s('dim', '11:00', 30, 'Boutandjat'),
      s('dim', '12:00', 30, 'Yesli'),
      // Mardi
      s('mar', '09:00', 30, 'Belhi Amir', 'Belhi Amir'),
      s('mar', '09:30', 60, 'Ben Kerira'),
      s('mar', '10:30', 30, 'Boutandjat'),
      s('mar', '11:00', 30, 'Belaifa'),
      s('mar', '11:30', 30, 'Difallah'),
      s('mar', '12:00', 30, 'Chaib Draa'),
    ],
  },

  // =========================================================================
  // 15. DENVER (ESDM) (Sheets 15 & 16 — Sam, Dim, Lun, Mar, Mer)
  // =========================================================================
  {
    code: 'denver',
    defaultName: 'DENVER (ESDM)',
    domainHint: 'denver',
    aliases: ['denver', 'esdm', 'دنفر', 'دينفر'],
    slots: [
      // Samedi
      s('sam', '08:00', 60, 'Tatarkar', 's.p'),
      s('sam', '09:00', 20, 'Santouhi'),
      s('sam', '09:20', 20, 'Bouhafs'),
      s('sam', '09:40', 20, 'Habes'),
      s('sam', '10:00', 60, 'Bengatio'),
      s('sam', '11:00', 30, 'Boudogzdane', 'PEC'),
      s('sam', '11:30', 30, 'Hamodouche'),
      s('sam', '12:00', 30, 'Louzif'),
      s('sam', '12:30', 30, 'Belouis'),
      s('sam', '13:00', 20, 'Ben Tonati'),
      s('sam', '13:20', 20, 'Belkhir'),
      s('sam', '13:40', 20, 'Merain'),
      s('sam', '14:00', 60, 'Lounis'),
      s('sam', '15:00', 20, 'Gamoune'),
      s('sam', '15:20', 20, 'Badih'),
      s('sam', '15:40', 20, 'Aouabdi'),
      // Dimanche
      s('dim', '09:00', 20, 'Toui'),
      s('dim', '09:20', 20, 'Lali'),
      s('dim', '09:40', 20, 'Maamri'),
      s('dim', '10:00', 30, 'Daibi'),
      s('dim', '10:30', 30, 'Ben Naya', 'Récp'),
      s('dim', '11:00', 30, 'Maamri'),
      s('dim', '11:30', 30, 'Boudarbala'),
      s('dim', '12:00', 20, 'Lezar'),
      s('dim', '12:20', 20, 'Boudogzdane'),
      s('dim', '12:40', 20, 'Boumadjaoui'),
      s('dim', '13:00', 30, 'Lounis'),
      s('dim', '13:30', 30, 'Dardar', 's.p'),
      s('dim', '14:00', 30, 'Hamoudi'),
      s('dim', '14:30', 30, 'Gamoune'),
      // Lundi
      s('lun', '08:00', 60, 'Maatouk'),
      s('lun', '09:00', 60, 'Maamri'),
      s('lun', '10:00', 60, 'Ouirhan'),
      s('lun', '11:00', 60, 'Ben Naya'),
      s('lun', '12:00', 30, 'Benhabiles'),
      s('lun', '12:30', 30, 'Bengatio'),
      s('lun', '13:00', 60, 'Zitili'),
      s('lun', '14:00', 20, 'Boudarbala', '30 / 1h'),
      s('lun', '14:20', 20, 'Ben Turkia'),
      s('lun', '14:40', 20, 'Hamoudi'),
      s('lun', '15:00', 60, 'Daibi', 's. orth'),
      // Mardi
      s('mar', '08:00', 60, 'Maatouk'),
      s('mar', '09:00', 30, 'Bourdi'),
      s('mar', '09:30', 30, 'Benhabiles', 'Récp'),
      s('mar', '10:00', 30, 'Hamodouche'),
      s('mar', '10:30', 30, 'Gontale'),
      s('mar', '11:00', 20, 'Lali'),
      s('mar', '11:20', 20, 'Toui'),
      s('mar', '11:40', 20, 'Maamri'),
      s('mar', '12:00', 30, 'Lounis'),
      s('mar', '12:30', 30, 'Kasi'),
      s('mar', '13:00', 30, 'Azzdine', 's.p'),
      s('mar', '13:30', 30, 'Ben Naya'),
      s('mar', '14:00', 20, 'Hamoudi'),
      s('mar', '14:20', 20, 'Rezadni'),
      s('mar', '14:40', 20, 'Boudarbala'),
      s('mar', '15:00', 20, 'Badih'),
      s('mar', '15:20', 20, 'Ben Turkia'),
      s('mar', '15:40', 20, 'Aouabdi'),
      // Mercredi
      s('mer', '08:00', 30, 'Ouirhan'),
      s('mer', '08:30', 30, 'Ben Turkia'),
      s('mer', '09:00', 30, 'Benhabiles'),
      s('mer', '09:30', 30, 'Laakel'),
      s('mer', '10:00', 30, 'Maatouk'),
      s('mer', '10:30', 30, 'Zitili'),
      s('mer', '11:00', 30, 'Boumadjaoui'),
      s('mer', '11:30', 30, 'Bengatio'),
      s('mer', '12:00', 30, 'Bourdi'),
      s('mer', '12:30', 30, 'Louzif'),
      s('mer', '13:00', 30, 'Lounis'),
      s('mer', '13:30', 30, 'Lezar'),
      s('mer', '14:00', 30, 'Belouis'),
      s('mer', '14:30', 30, 'Karoum'),
    ],
  },
];

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const prev = new Array<number>(n + 1);
  const curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= n; j++) prev[j] = curr[j];
  }
  return prev[n];
}

function slugId(raw: string): string {
  const cleaned = normalizePatientText(raw)
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  return cleaned || 'patient';
}

interface IndexedPatient {
  patient: Patient;
  norm: string;
  compact: string;
  tokens: string[];
  surnameKey: string;
}

function indexPatients(patients: Patient[]): IndexedPatient[] {
  return patients.map((patient) => {
    const norm = normalizePatientText(patient.nom);
    const tokens = norm.split(' ').filter(Boolean);
    const surnameKey =
      tokens.length >= 2 && (tokens[0] === 'ben' || tokens[0] === 'ait' || tokens[0] === 'ouled' || tokens[0] === 'abd')
        ? `${tokens[0]} ${tokens[1]}`
        : (tokens[0] ?? '');
    return {
      patient,
      norm,
      compact: norm.replace(/\s+/g, ''),
      tokens,
      surnameKey,
    };
  });
}

function matchSingleQuery(query: string, indexed: IndexedPatient[]): Patient | null {
  const normQ = normalizePatientText(query);
  if (!normQ) return null;
  const compactQ = normQ.replace(/\s+/g, '');
  const qTokens = normQ.split(' ').filter(Boolean);

  // 1. Exact full name match
  for (const item of indexed) {
    if (item.norm === normQ || item.compact === compactQ) {
      return item.patient;
    }
  }

  // 2. Multi-word query: all query tokens appear in patient name
  if (qTokens.length >= 2) {
    for (const item of indexed) {
      if (qTokens.every((qt) => item.tokens.includes(qt) || item.norm.includes(qt))) {
        return item.patient;
      }
    }
  }

  // 3. Exact surname key or leading prefix match (e.g. "Zidani" -> "Zidani Abdraouf", "Ben Hani" -> "Ben Hani Isra")
  for (const item of indexed) {
    if (
      item.surnameKey === normQ ||
      item.surnameKey.replace(/\s+/g, '') === compactQ ||
      item.norm.startsWith(`${normQ} `) ||
      item.tokens[0] === normQ
    ) {
      return item.patient;
    }
  }

  // 4. Compact prefix match for compound surnames written with/without spaces (e.g. "Benabdellah" vs "Benabdallah")
  if (compactQ.length >= 5) {
    for (const item of indexed) {
      const firstCompact = item.surnameKey.replace(/\s+/g, '');
      if (
        (firstCompact.length >= 5 && firstCompact === compactQ) ||
        (item.tokens[0] && item.tokens[0].length >= 5 && levenshtein(item.tokens[0], compactQ) <= 1) ||
        (firstCompact.length >= 6 && levenshtein(firstCompact, compactQ) <= 1)
      ) {
        return item.patient;
      }
    }
  }

  return null;
}

export function findMatchingPatientForPlanning(
  query: string,
  indexed: IndexedPatient[],
): Patient | null {
  const normQ = normalizePatientText(query);
  if (!normQ) return null;

  // Check alias targets first so known OCR/spelling variants hit the exact patient cleanly
  const aliasTargets = PATIENT_ALIAS_TARGETS[normQ];
  if (aliasTargets) {
    for (const target of aliasTargets) {
      const found = matchSingleQuery(target, indexed);
      if (found) return found;
    }
  }

  return matchSingleQuery(query, indexed);
}

function findMatchingTherapist(staff: Staff[], spec: TherapistPlanningSpec): Staff | null {
  for (const st of staff) {
    const n = normalizePatientText(st.nom);
    if (!n) continue;
    for (const alias of spec.aliases) {
      const normAlias = normalizePatientText(alias);
      if (!normAlias) continue;
      if (n === normAlias || n.includes(normAlias) || normAlias.includes(n)) {
        return st;
      }
    }
  }
  return null;
}

function resolveDomainIdForSpec(db: DB, hint?: 'ortho' | 'psy' | 'denver'): string {
  if (hint === 'denver') {
    const d = db.domains.find(
      (dom) => dom.id === 'dom_denver' || /denver|esdm|دنفر/i.test(dom.name),
    );
    if (d) return d.id;
  }
  if (hint === 'psy') {
    const d = db.domains.find((dom) => dom.id === 'dom_psy' || /psy|نفس/i.test(dom.name));
    if (d) return d.id;
  }
  const ortho = db.domains.find(
    (dom) => dom.id === 'dom_ortho' || /ortho|أرطوفونيا/i.test(dom.name),
  );
  return ortho?.id ?? db.domains[0]?.id ?? '';
}

export function hasAppliedFullPlanningsSeed(scopeKey: string): boolean {
  try {
    return window.localStorage.getItem(`${PLANNINGS_SEED_FLAG_PREFIX}${scopeKey}`) === '1';
  } catch {
    return false;
  }
}

export function markFullPlanningsSeedApplied(scopeKey: string): void {
  try {
    window.localStorage.setItem(`${PLANNINGS_SEED_FLAG_PREFIX}${scopeKey}`, '1');
  } catch {
    // Ignore storage quota/block errors
  }
}

export interface FullPlanningsMergeResult {
  nextDb: DB;
  addedRdvCount: number;
  addedStaffCount: number;
  addedPatientCount: number;
  matchedExistingPatientSlots: number;
  createdPlaceholderNames: string[];
}

/**
 * Merges all 16 scanned clinic planning sheets (15 therapists/plannings) into `db`:
 * - Matches existing therapists (FR & AR) or adds missing ones (capped at 20 per Firestore rules).
 * - Syncs every slot strictly to existing `db.patients` first (including custom Firestore patients).
 * - Creates a single shared placeholder patient ONLY if no existing patient matches a surname.
 * - Never duplicates an overlapping time slot for the same therapist & date.
 * - Widens `db.cab.h1` / `db.cab.h2` to at least 08:00–17:00 so all slots display on the grid.
 */
export function mergeFullPlanningsSchedule(db: DB): FullPlanningsMergeResult {
  const existingSeededCount = db.rdv.filter((r) =>
    r.id.startsWith(PLANNINGS_SEED_ID_PREFIX),
  ).length;
  if (existingSeededCount >= 500) {
    return {
      nextDb: db,
      addedRdvCount: 0,
      addedStaffCount: 0,
      addedPatientCount: 0,
      matchedExistingPatientSlots: 0,
      createdPlaceholderNames: [],
    };
  }

  const nextStaff: Staff[] = [...db.staff];
  const staffByCode = new Map<string, Staff>();
  const existingStaffIds = new Set(nextStaff.map((st) => st.id));
  let addedStaffCount = 0;

  for (const spec of THERAPIST_PLANNINGS) {
    let found = findMatchingTherapist(nextStaff, spec);
    if (!found && nextStaff.length < 20) {
      let id = `st_plan16_${spec.code}`;
      let suffix = 2;
      while (existingStaffIds.has(id)) {
        id = `st_plan16_${spec.code}_${suffix++}`;
      }
      existingStaffIds.add(id);
      const domainId = resolveDomainIdForSpec(db, spec.domainHint);
      const domain = db.domains.find((d) => d.id === domainId);
      found = {
        id,
        nom: spec.defaultName,
        role: nextStaff.length === 0 ? 'main' : 'th',
        ...(domainId ? {domainId} : {}),
        ...(domain ? {specialite: domain.name} : {}),
      };
      nextStaff.push(found);
      addedStaffCount++;
    }
    if (found) {
      staffByCode.set(spec.code, found);
    }
  }

  const nextPatients: Patient[] = [...db.patients];
  const preExistingPatientIds = new Set(db.patients.map((p) => p.id));
  const indexed = indexPatients(nextPatients);
  const existingPatientIds = new Set(nextPatients.map((p) => p.id));
  const createdByKey = new Map<string, Patient>();
  const createdPlaceholderNames: string[] = [];
  let addedPatientCount = 0;
  let matchedExistingPatientSlots = 0;

  const workingDbForTarif: DB = {
    ...db,
    staff: nextStaff,
  };

  // Track occupied intervals per therapist+date to prevent duplicates/overlaps
  const occupiedMap = new Map<string, Array<{start: number; end: number}>>();
  const addOccupied = (thId: string, date: string, startMin: number, dur: number) => {
    const key = `${thId}|${date}`;
    const list = occupiedMap.get(key) ?? [];
    list.push({start: startMin, end: startMin + dur});
    occupiedMap.set(key, list);
  };
  const isOccupied = (thId: string, date: string, startMin: number, dur: number): boolean => {
    const list = occupiedMap.get(`${thId}|${date}`);
    if (!list) return false;
    const endMin = startMin + dur;
    return list.some((iv) => startMin < iv.end && iv.start < endMin);
  };

  for (const r of db.rdv) {
    if (r.statut === 'absent') continue;
    addOccupied(r.th, r.date, timeToMinutes(r.heure), r.dur);
  }

  const existingRdvIds = new Set(db.rdv.map((r) => r.id));
  const addedRdvs: Rdv[] = [];

  for (const spec of THERAPIST_PLANNINGS) {
    const therapist = staffByCode.get(spec.code);
    if (!therapist) continue;

    const tarif = getStaffTarif(workingDbForTarif, therapist.id);
    const domainId = getStaffDomain(db.domains, therapist)?.id ?? '';

    spec.slots.forEach((slot, idx) => {
      const date = PLANNING_WEEK_DATES[slot.day];
      const startMin = timeToMinutes(slot.heure);
      if (isOccupied(therapist.id, date, startMin, slot.dur)) {
        return;
      }

      const rdvId = `${PLANNINGS_SEED_ID_PREFIX}${spec.code}_${String(idx + 1).padStart(3, '0')}`;
      if (existingRdvIds.has(rdvId)) return;

      let patient = findMatchingPatientForPlanning(slot.patientQuery, indexed);
      if (patient) {
        if (preExistingPatientIds.has(patient.id)) {
          matchedExistingPatientSlots++;
        }
      } else {
        const key = normalizePatientText(slot.patientQuery);
        patient = createdByKey.get(key) ?? null;
        if (!patient) {
          let pid = `pat_plan16_${slugId(slot.patientQuery)}`;
          let pSuffix = 2;
          while (existingPatientIds.has(pid)) {
            pid = `pat_plan16_${slugId(slot.patientQuery)}_${pSuffix++}`;
          }
          existingPatientIds.add(pid);
          patient = {
            id: pid,
            nom: slot.patientQuery.trim(),
            naissance: '',
            tel: '',
            parent: '',
            medecin: '',
            patho: '',
            motif: '',
            notes: 'Créé depuis les plannings hebdomadaires scannés (compléter prénom / téléphone).',
            stage: 'suivi',
            th: therapist.id,
            billingMode: 'monthly',
            an: emptyAnamnese(),
          };
          nextPatients.push(patient);
          createdByKey.set(key, patient);
          createdPlaceholderNames.push(patient.nom);
          // Index newly created placeholder so subsequent occurrences reuse it
          const [newIdx] = indexPatients([patient]);
          indexed.push(newIdx);
          addedPatientCount++;
        }
      }

      existingRdvIds.add(rdvId);
      addOccupied(therapist.id, date, startMin, slot.dur);
      addedRdvs.push({
        id: rdvId,
        pid: patient.id,
        date,
        heure: slot.heure,
        statut: 'prevu',
        tarif,
        pay: [],
        note: slot.note ?? '',
        rno: '',
        kind: 'suivi',
        th: therapist.id,
        domainId,
        dur: slot.dur,
        rem: '',
      });
    });
  }

  if (addedRdvs.length === 0 && addedStaffCount === 0 && addedPatientCount === 0) {
    return {
      nextDb: db,
      addedRdvCount: 0,
      addedStaffCount: 0,
      addedPatientCount: 0,
      matchedExistingPatientSlots,
      createdPlaceholderNames,
    };
  }

  const h1 = db.cab.h1 > '08:00' ? '08:00' : db.cab.h1;
  const h2 = db.cab.h2 < '17:00' ? '17:00' : db.cab.h2;

  return {
    nextDb: {
      ...db,
      cab: {
        ...db.cab,
        h1,
        h2,
      },
      staff: nextStaff,
      patients: nextPatients,
      rdv: [...db.rdv, ...addedRdvs],
    },
    addedRdvCount: addedRdvs.length,
    addedStaffCount,
    addedPatientCount,
    matchedExistingPatientSlots,
    createdPlaceholderNames,
  };
}
