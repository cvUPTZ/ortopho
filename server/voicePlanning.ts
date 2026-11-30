import {GoogleGenAI, Type} from '@google/genai';
import {ServerAiError} from './gemini.ts';

export interface VoicePlanningStaffRef {
  id: string;
  nom: string;
}

export interface VoicePlanningPatientRef {
  id: string;
  nom: string;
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

export interface VoicePlanningServerResult {
  transcript: string;
  defaultTherapistId: string;
  defaultTherapistSpoken: string;
  entries: VoicePlanningRawEntry[];
}

export interface VoicePlanningServerInput {
  audioBase64?: unknown;
  mimeType?: unknown;
  transcript?: unknown;
  staff?: unknown;
  patients?: unknown;
  weekStart?: unknown;
  today?: unknown;
  openHour?: unknown;
  closeHour?: unknown;
  defaultDur?: unknown;
  defaultTherapistId?: unknown;
  lang?: unknown;
  signal?: AbortSignal;
}

const TRANSCRIBE_MODEL = 'gemini-3.5-transcribe';
const PARSE_MODEL = 'gemini-4-hydrogen';

const ALLOWED_AUDIO_MIME_PREFIXES = [
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/aac',
  'audio/flac',
  'audio/m4a',
  'audio/x-m4a',
  'audio/3gpp',
];

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new ServerAiError('key', 503);
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function classifySdkError(err: unknown): ServerAiError {
  if (err instanceof ServerAiError) return err;
  const msg =
    err && typeof err === 'object' && 'message' in err && typeof err.message === 'string'
      ? err.message.toLowerCase()
      : '';
  const status =
    err && typeof err === 'object' && 'status' in err && typeof err.status === 'number'
      ? err.status
      : 0;

  if (msg.includes('abort') || msg.includes('cancel')) {
    return new ServerAiError('cancelled', 499);
  }
  if (
    status === 401 ||
    status === 403 ||
    msg.includes('api key') ||
    msg.includes('api_key_invalid') ||
    msg.includes('permission_denied')
  ) {
    return new ServerAiError('key', 401);
  }
  if (
    status === 429 ||
    status === 404 ||
    msg.includes('quota') ||
    msg.includes('resource_exhausted') ||
    msg.includes('not_found')
  ) {
    return new ServerAiError('quota', status === 404 ? 404 : 429);
  }
  if (msg.includes('safety') || msg.includes('blocked') || msg.includes('finish_reason')) {
    return new ServerAiError('blocked', 422);
  }
  if (msg.includes('timeout') || msg.includes('timed out')) {
    return new ServerAiError('timeout', 504);
  }
  return new ServerAiError('network', 502);
}

async function callWithTimeoutAndSignal<T>(
  fn: (signal: AbortSignal) => Promise<T>,
  externalSignal?: AbortSignal,
  timeoutMs = 45_000,
): Promise<T> {
  if (externalSignal?.aborted) {
    throw new ServerAiError('cancelled', 499);
  }
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => controller.abort();
  externalSignal?.addEventListener('abort', onExternalAbort, {once: true});

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    return await Promise.race([
      fn(controller.signal),
      new Promise<never>((_, reject) => {
        controller.signal.addEventListener(
          'abort',
          () => {
            reject(
              timedOut
                ? new ServerAiError('timeout', 504)
                : new ServerAiError('cancelled', 499),
            );
          },
          {once: true},
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

function sanitizeAudioMimeType(raw: unknown): string {
  if (typeof raw !== 'string') return 'audio/webm';
  const base = raw.split(';')[0].trim().toLowerCase();
  if (ALLOWED_AUDIO_MIME_PREFIXES.includes(base)) {
    return base;
  }
  if (base.startsWith('audio/')) {
    return base;
  }
  return 'audio/webm';
}

function sanitizeCatalog(
  raw: unknown,
  maxItems: number,
): Array<{id: string; nom: string}> {
  if (!Array.isArray(raw)) return [];
  const result: Array<{id: string; nom: string}> = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (result.length >= maxItems) break;
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    if (typeof obj.id !== 'string' || typeof obj.nom !== 'string') continue;
    const id = obj.id.trim().slice(0, 100);
    const nom = obj.nom.trim().replace(/\s+/g, ' ').slice(0, 120);
    if (!id || !nom || seen.has(id)) continue;
    seen.add(id);
    result.push({id, nom});
  }
  return result;
}

function sanitizeISO(raw: unknown, fallback: string): string {
  if (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) {
    return raw.trim();
  }
  return fallback;
}

function sanitizeHHMM(raw: unknown, fallback: string): string {
  if (typeof raw === 'string' && /^\d{2}:\d{2}$/.test(raw.trim())) {
    return raw.trim();
  }
  return fallback;
}

function addDaysISO(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function buildWeekCalendarGuide(weekStart: string): string {
  const names = [
    'Monday / Lundi / الإثنين (dayOfWeek=1)',
    'Tuesday / Mardi / الثلاثاء (dayOfWeek=2)',
    'Wednesday / Mercredi / الأربعاء (dayOfWeek=3)',
    'Thursday / Jeudi / الخميس (dayOfWeek=4)',
    'Friday / Vendredi / الجمعة (dayOfWeek=5)',
    'Saturday / Samedi / السبت (dayOfWeek=6)',
    'Sunday / Dimanche / الأحد (dayOfWeek=0)',
  ];
  return names.map((label, i) => `  - ${label}: ${addDaysISO(weekStart, i)}`).join('\n');
}

const VOICE_PLANNING_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    defaultTherapistId: {
      type: Type.STRING,
      description: 'Exact staff id if a default/header therapist was mentioned, otherwise empty string.',
    },
    defaultTherapistSpoken: {
      type: Type.STRING,
      description: 'Therapist name as spoken or written in the dictation, if any.',
    },
    entries: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          therapistId: {
            type: Type.STRING,
            description: 'Exact staff id from the provided staff list, or empty string if uncertain.',
          },
          therapistSpoken: {
            type: Type.STRING,
            description: 'Therapist name mentioned for this entry (or inherited from header).',
          },
          dayOfWeek: {
            type: Type.INTEGER,
            description: '0=Sunday, 1=Monday, 2=Tuesday, 3=Wednesday, 4=Thursday, 5=Friday, 6=Saturday, -1 if unknown.',
          },
          date: {
            type: Type.STRING,
            description: 'Explicit YYYY-MM-DD date if spoken or resolved to current week, else empty string.',
          },
          startTime: {
            type: Type.STRING,
            description: 'Start time in 24-hour HH:MM format (e.g. 09:00, 14:30).',
          },
          endTime: {
            type: Type.STRING,
            description: 'End time in 24-hour HH:MM format (e.g. 09:30, 15:30), or empty string if omitted.',
          },
          patientId: {
            type: Type.STRING,
            description: 'Exact patient id from the provided patients catalog, or empty string if no good match.',
          },
          patientSpoken: {
            type: Type.STRING,
            description: 'Patient name as spoken in the dictation.',
          },
          confidence: {
            type: Type.STRING,
            description: 'Match confidence for patientId: "high", "medium", or "low".',
          },
          note: {
            type: Type.STRING,
            description: 'Optional short session note if explicitly mentioned, else empty string.',
          },
        },
        required: [
          'therapistId',
          'therapistSpoken',
          'dayOfWeek',
          'date',
          'startTime',
          'endTime',
          'patientId',
          'patientSpoken',
          'confidence',
          'note',
        ],
      },
    },
  },
  required: ['defaultTherapistId', 'defaultTherapistSpoken', 'entries'],
};

const PARSE_SYSTEM_INSTRUCTION = `You are a precision scheduling parser for an Algerian speech-therapy clinic (cabinet d'orthophonie).
Your job is to extract structured appointments from a dictated (or typed) clinic planning in Arabic, Algerian Darija, French, or a mix of these languages, and accurately sync each therapist and patient to their exact ID from the provided clinic catalogs.

CRITICAL RULES:
1. Context inheritance:
   - If a therapist name is stated at the beginning (e.g. "عشوش أميمة" or "Programme de Oumaima"), apply that therapist to all following entries until another therapist is mentioned.
   - If a day of the week is stated (e.g. "برنامج السبت", "pour lundi", "نهار الخميس"), apply that day to all following entries until another day is mentioned.
2. Time parsing (24-hour HH:MM):
   - Convert spoken/written times to 24-hour HH:MM (e.g. "9h", "التاسعة" -> "09:00"; "9h30", "تسعة ونص", "9:30" -> "09:30"; "10h15", "عشرة وربع" -> "10:15"; "11h45", "اثنا عشر إلا ربع" -> "11:45").
   - IMPORTANT 12-hour clinic clock disambiguation: Clinic hours are daytime (typically 08:00 to 17:00 or 18:00). Spoken times like "1:00", "1:30", "2:00", "2:30", "3:00", "3:30", "4:00", "الواحدة", "الثانية", "الثالثة", "الرابعة", "الزوج", "التلاتة", "الربعة" ALWAYS mean afternoon: 13:00, 13:30, 14:00, 14:30, 15:00, 15:30, 16:00!
   - If both start time and end time are given (e.g. "من 2:30 إلى 3:30" or "de 9h à 9h30"), output startTime="14:30" and endTime="15:30".
   - If only a start time is given, leave endTime="" (the client will apply the default session duration).
3. Strict Patient Catalog Synchronization (NEVER invent IDs):
   - Match each spoken patient name against the provided PATIENTS CATALOG using Algerian French/Arabic phonetic transliteration and spelling tolerance.
   - Common Maghreb transliteration equivalences:
     * ق / ك / غ <-> k / q / g / gh (e.g. قريشي = Koreichi / Qoreichi / Kourichi)
     * ش <-> ch / sh (e.g. شعلال = Chaalal / Chellal, عشوش = Achouche)
     * ع <-> a / aa / e (e.g. عثمان = Othmane / Athmane, العربي = Larbi / El Arbi)
     * ح / ه <-> h, خ <-> kh, ذ / ض / د <-> d / dh, ط / ت <-> t, ص / س <-> s, ز <-> z
     * و <-> ou / w / o, ي <-> i / y / e, ج <-> dj / j / g (e.g. جابر = Djaber / Jaber)
     * بن / ب <-> Ben / B, ال <-> El / Al / L
   - Ignore phonetic minor spelling differences or reversed first/last name order (e.g. "آية العربي" matches "Larbi Aya").
   - If a spoken slot mentions two siblings/patients together (e.g. "دارين ومحمد"), check if a combined patient entry exists in the catalog (e.g. "Darine + Mohamed" or similar); if not, check if they match two separate patients and emit one entry per matched patient with the same time slot, or emit one entry with the closest match.
   - ONLY return a patientId that appears VERBATIM in the PATIENTS CATALOG. If no reasonable match exists in the catalog, return patientId="" and confidence="low".
   - Confidence levels:
     * "high": clear unambiguous match on full name or unique surname/first name in catalog.
     * "medium": likely phonetic match or partial name match (e.g. first name only with 1-2 candidates).
     * "low": ambiguous or unmatched (set patientId="" if no sensible candidate).
4. Therapist Matching:
   - Match therapist name against the STAFF CATALOG using exact/Arabic/French phonetic matching.
   - ONLY return a therapistId that appears VERBATIM in the STAFF CATALOG, else "".
5. Dates & Days:
   - Set dayOfWeek as 0=Sunday, 1=Monday, 2=Tuesday, 3=Wednesday, 4=Thursday, 5=Friday, 6=Saturday, or -1 if no day was mentioned.
   - If a specific date is spoken (e.g. "le 12 décembre" or "5 ديسمبر"), put YYYY-MM-DD in date; if only a weekday is spoken, map it to the matching date from the CURRENT WEEK CALENDAR provided in the prompt.
6. Return ONLY valid JSON matching the schema.`;

async function transcribeAudioWithGemini(
  ai: GoogleGenAI,
  audioBase64: string,
  mimeType: string,
  staffHint: string,
  signal?: AbortSignal,
): Promise<string> {
  const prompt = `Transcribe this spoken speech-therapy clinic schedule accurately in the exact language(s) spoken (Arabic, Algerian Darija, French, or mixed).
Preserve all therapist names, days of the week, dates, start times, end times, and patient names accurately.
Do not summarize or omit any appointment. Output only the plain transcript text.${
    staffHint ? `\nKnown clinic therapists (for spelling guidance): ${staffHint}` : ''
  }`;

  try {
    const response = await callWithTimeoutAndSignal(
      (sig) =>
        ai.models.generateContent({
          model: TRANSCRIBE_MODEL,
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType,
                  data: audioBase64,
                },
              },
              {text: prompt},
            ],
          },
          config: {
            abortSignal: sig,
          },
        }),
      signal,
      45_000,
    );
    const finishReason = response.candidates?.[0]?.finishReason;
    if (finishReason === 'SAFETY' || finishReason === 'RECITATION') {
      throw new ServerAiError('blocked', 422);
    }
    return (response.text ?? '').trim();
  } catch (err) {
    throw classifySdkError(err);
  }
}

function validateParsedResult(
  raw: unknown,
  transcript: string,
  validStaffIds: Set<string>,
  validPatientIds: Set<string>,
): VoicePlanningServerResult | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.entries)) return null;

  const rawDefaultThId =
    typeof obj.defaultTherapistId === 'string' ? obj.defaultTherapistId.trim() : '';
  const defaultTherapistId = validStaffIds.has(rawDefaultThId) ? rawDefaultThId : '';
  const defaultTherapistSpoken =
    typeof obj.defaultTherapistSpoken === 'string'
      ? obj.defaultTherapistSpoken.trim().slice(0, 120)
      : '';

  const entries: VoicePlanningRawEntry[] = [];
  for (const item of obj.entries.slice(0, 120)) {
    if (!item || typeof item !== 'object') continue;
    const e = item as Record<string, unknown>;
    const rawThId = typeof e.therapistId === 'string' ? e.therapistId.trim() : '';
    const therapistId = validStaffIds.has(rawThId) ? rawThId : defaultTherapistId;
    const therapistSpoken =
      typeof e.therapistSpoken === 'string' && e.therapistSpoken.trim()
        ? e.therapistSpoken.trim().slice(0, 120)
        : defaultTherapistSpoken;

    const rawPatId = typeof e.patientId === 'string' ? e.patientId.trim() : '';
    const patientId = validPatientIds.has(rawPatId) ? rawPatId : '';
    const patientSpoken =
      typeof e.patientSpoken === 'string' ? e.patientSpoken.trim().slice(0, 140) : '';

    const startTime = typeof e.startTime === 'string' ? e.startTime.trim().slice(0, 10) : '';
    const endTime = typeof e.endTime === 'string' ? e.endTime.trim().slice(0, 10) : '';
    const date =
      typeof e.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.date.trim())
        ? e.date.trim()
        : '';

    const rawDow = Number(e.dayOfWeek);
    const dayOfWeek =
      Number.isInteger(rawDow) && rawDow >= 0 && rawDow <= 6 ? rawDow : -1;

    const rawConf = typeof e.confidence === 'string' ? e.confidence.trim().toLowerCase() : '';
    const confidence: 'high' | 'medium' | 'low' =
      rawConf === 'high' || rawConf === 'medium' || rawConf === 'low'
        ? patientId
          ? rawConf
          : 'low'
        : patientId
          ? 'medium'
          : 'low';

    const note = typeof e.note === 'string' ? e.note.trim().slice(0, 200) : '';

    if (!startTime && !patientSpoken && !patientId) continue;

    entries.push({
      therapistId,
      therapistSpoken,
      dayOfWeek,
      date,
      startTime,
      endTime,
      patientId,
      patientSpoken,
      confidence,
      note,
    });
  }

  return {
    transcript,
    defaultTherapistId,
    defaultTherapistSpoken,
    entries,
  };
}

export async function parseVoicePlanningOnServer(
  input: VoicePlanningServerInput,
): Promise<VoicePlanningServerResult> {
  const ai = getGeminiClient();

  const staff = sanitizeCatalog(input.staff, 50);
  const patients = sanitizeCatalog(input.patients, 2000);
  const validStaffIds = new Set(staff.map((s) => s.id));
  const validPatientIds = new Set(patients.map((p) => p.id));

  const today = sanitizeISO(input.today, new Date().toISOString().slice(0, 10));
  const weekStart = sanitizeISO(input.weekStart, today);
  const openHour = sanitizeHHMM(input.openHour, '08:00');
  const closeHour = sanitizeHHMM(input.closeHour, '17:00');
  const durNum = Number(input.defaultDur);
  const defaultDur =
    Number.isFinite(durNum) && durNum >= 5 && durNum <= 240 ? Math.round(durNum) : 30;
  const defaultThId =
    typeof input.defaultTherapistId === 'string' && validStaffIds.has(input.defaultTherapistId)
      ? input.defaultTherapistId
      : '';

  let transcript =
    typeof input.transcript === 'string' ? input.transcript.trim().slice(0, 12_000) : '';

  const rawAudio = typeof input.audioBase64 === 'string' ? input.audioBase64.trim() : '';
  if (rawAudio) {
    // Reject overly large payloads (> ~14MB base64)
    if (rawAudio.length > 15_000_000) {
      throw new ServerAiError('malformed', 413);
    }
    const mimeType = sanitizeAudioMimeType(input.mimeType);
    const staffHint = staff.map((s) => s.nom).join(', ');
    const transcribed = await transcribeAudioWithGemini(
      ai,
      rawAudio,
      mimeType,
      staffHint,
      input.signal,
    );
    transcript = transcribed;
  }

  if (!transcript) {
    return {
      transcript: '',
      defaultTherapistId: defaultThId,
      defaultTherapistSpoken: '',
      entries: [],
    };
  }

  const staffLines =
    staff.length > 0
      ? staff.map((s) => `${s.id} | ${s.nom}`).join('\n')
      : '(no therapists registered)';

  const patientLines =
    patients.length > 0
      ? patients.map((p) => `${p.id} | ${p.nom}`).join('\n')
      : '(no patients registered)';

  const userPrompt = `CLINIC CONTEXT:
- Today's date: ${today}
- Clinic working hours: ${openHour} to ${closeHour} (default session duration: ${defaultDur} min)
- Currently selected therapist filter ID: ${defaultThId || '(none)'}
- CURRENT WEEK CALENDAR:
${buildWeekCalendarGuide(weekStart)}

STAFF CATALOG (format: id | name):
${staffLines}

PATIENTS CATALOG (format: id | name):
${patientLines}

DICTATED PLANNING TRANSCRIPT:
"""
${transcript}
"""

Extract every appointment entry with therapist, day/date, startTime, endTime, and synced patientId from the catalogs above.`;

  const attemptParse = async (): Promise<VoicePlanningServerResult> => {
    let rawText = '';
    try {
      const response = await callWithTimeoutAndSignal(
        (sig) =>
          ai.models.generateContent({
            model: PARSE_MODEL,
            contents: userPrompt,
            config: {
              systemInstruction: PARSE_SYSTEM_INSTRUCTION,
              responseMimeType: 'application/json',
              responseSchema: VOICE_PLANNING_SCHEMA,
              abortSignal: sig,
            },
          }),
        input.signal,
        45_000,
      );
      const finishReason = response.candidates?.[0]?.finishReason;
      if (finishReason === 'SAFETY' || finishReason === 'RECITATION') {
        throw new ServerAiError('blocked', 422);
      }
      rawText = (response.text ?? '').trim();
    } catch (err) {
      throw classifySdkError(err);
    }

    if (!rawText) {
      throw new ServerAiError('malformed', 502);
    }

    try {
      const parsed: unknown = JSON.parse(rawText);
      const validated = validateParsedResult(
        parsed,
        transcript,
        validStaffIds,
        validPatientIds,
      );
      if (!validated) {
        throw new ServerAiError('malformed', 502);
      }
      return validated;
    } catch {
      throw new ServerAiError('malformed', 502);
    }
  };

  try {
    return await attemptParse();
  } catch (err) {
    if (err instanceof ServerAiError && err.code === 'malformed') {
      return await attemptParse();
    }
    throw err;
  }
}
