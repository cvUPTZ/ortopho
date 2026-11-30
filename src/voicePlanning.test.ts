import assert from 'node:assert/strict';
import test from 'node:test';
import {createEmptyDB, emptyAnamnese} from './storage';
import {
  buildRdvsFromVoiceEntries,
  checkEntryOverlap,
  computeDurationMinutes,
  matchPatientLocally,
  matchTherapistLocally,
  normalizeClockTime,
  resolveDateInWeek,
  resolveVoicePlanningEntries,
} from './voicePlanning';

test('normalizeClockTime disambiguates 12h clinic hours into 24h HH:MM', () => {
  assert.equal(normalizeClockTime('9:00', '08:00', '17:00'), '09:00');
  assert.equal(normalizeClockTime('9h30', '08:00', '17:00'), '09:30');
  assert.equal(normalizeClockTime('12:30', '08:00', '17:00'), '12:30');
  assert.equal(normalizeClockTime('1:00', '08:00', '17:00'), '13:00');
  assert.equal(normalizeClockTime('2:30', '08:00', '17:00'), '14:30');
  assert.equal(normalizeClockTime('3:30', '08:00', '17:00'), '15:30');
  assert.equal(normalizeClockTime('14:30', '08:00', '17:00'), '14:30');
});

test('computeDurationMinutes calculates exact duration and handles noon-to-1pm boundary', () => {
  const halfHour = computeDurationMinutes('12:30', '1:00', 30, '08:00', '17:00');
  assert.equal(halfHour.startTime, '12:30');
  assert.equal(halfHour.endTime, '13:00');
  assert.equal(halfHour.dur, 30);

  const oneHour = computeDurationMinutes('2:30', '3:30', 30, '08:00', '17:00');
  assert.equal(oneHour.startTime, '14:30');
  assert.equal(oneHour.endTime, '15:30');
  assert.equal(oneHour.dur, 60);

  const omittedEnd = computeDurationMinutes('10:00', '', 45, '08:00', '17:00');
  assert.equal(omittedEnd.startTime, '10:00');
  assert.equal(omittedEnd.endTime, '10:45');
  assert.equal(omittedEnd.dur, 45);
});

test('resolveDateInWeek maps dayOfWeek (0=Sun..6=Sat) inside Mon-Sun week', () => {
  // Week starting Monday 2026-11-30
  assert.equal(resolveDateInWeek('2026-11-30', 1), '2026-11-30'); // Mon
  assert.equal(resolveDateInWeek('2026-11-30', 3), '2026-12-02'); // Wed
  assert.equal(resolveDateInWeek('2026-11-30', 6), '2026-12-05'); // Sat
  assert.equal(resolveDateInWeek('2026-11-30', 0), '2026-12-06'); // Sun
  assert.equal(resolveDateInWeek('2026-11-30', 6, '2026-12-12'), '2026-12-12'); // Explicit wins
});

test('resolveVoicePlanningEntries syncs strictly to existing patients and therapists', () => {
  const db = createEmptyDB('fr');
  db.domains = [{id: 'dom_ortho', name: 'Orthophonie', tarif: 1500}];
  db.staff = [
    {id: 'st_1', nom: 'عشوش أميمة', role: 'main', domainId: 'dom_ortho', tarif: 1600},
    {id: 'st_2', nom: 'Amira Mansouri', role: 'th'},
  ];
  db.patients = [
    {
      id: 'p_1',
      nom: 'Maamri Djaber',
      naissance: '',
      tel: '0550 00 00 01',
      parent: '',
      medecin: '',
      motif: '',
      patho: '',
      notes: '',
      stage: 'suivi',
      th: 'st_1',
      an: emptyAnamnese(),
    },
    {
      id: 'p_2',
      nom: 'Larbi Aya',
      naissance: '',
      tel: '0550 00 00 02',
      parent: '',
      medecin: '',
      motif: '',
      patho: '',
      notes: '',
      stage: 'suivi',
      th: 'st_1',
      an: emptyAnamnese(),
    },
  ];

  assert.equal(matchTherapistLocally('عشوش أميمة', db.staff), 'st_1');
  assert.equal(matchPatientLocally('Maamri', db.patients).patientId, 'p_1');

  const resolved = resolveVoicePlanningEntries(
    {
      transcript: 'عشوش أميمة السبت 10:00 - 10:30 Maamri Djaber, 10:30 - 11:00 Unknown Patient',
      defaultTherapistId: 'st_1',
      defaultTherapistSpoken: 'عشوش أميمة',
      entries: [
        {
          therapistId: 'st_1',
          therapistSpoken: 'عشوش أميمة',
          dayOfWeek: 6,
          date: '',
          startTime: '10:00',
          endTime: '10:30',
          patientId: 'p_1',
          patientSpoken: 'معمري جابر',
          confidence: 'high',
          note: '',
        },
        {
          therapistId: 'invalid_staff_id',
          therapistSpoken: '',
          dayOfWeek: 6,
          date: '',
          startTime: '10:30',
          endTime: '11:00',
          patientId: 'invented_patient_id',
          patientSpoken: 'Quelquun Inconnu',
          confidence: 'low',
          note: '',
        },
      ],
    },
    {
      db,
      weekStart: '2026-11-30',
      fallbackDate: '2026-11-30',
      defaultTherapistId: 'st_1',
    },
  );

  assert.equal(resolved.length, 2);
  assert.equal(resolved[0].pid, 'p_1');
  assert.equal(resolved[0].th, 'st_1');
  assert.equal(resolved[0].date, '2026-12-05');
  assert.equal(resolved[0].dur, 30);

  // Invented IDs are stripped so patient must be selected from existing catalog
  assert.equal(resolved[1].pid, '');
  assert.equal(resolved[1].th, 'st_1');

  // Overlap check against existing RDVs
  assert.equal(
    checkEntryOverlap(resolved[0], resolved, [
      {
        id: 'r_exist',
        pid: 'p_2',
        date: '2026-12-05',
        heure: '10:15',
        dur: 30,
        th: 'st_1',
        statut: 'prevu',
        kind: 'suivi',
        tarif: 1600,
        pay: [],
        note: '',
        rno: '',
        rem: '',
      },
    ]),
    true,
  );

  // Build RDVs skips rows with missing patient and applies repeatWeeks + staff tariff/domain
  const rdvs = buildRdvsFromVoiceEntries(resolved, db, 2);
  assert.equal(rdvs.length, 2);
  assert.equal(rdvs[0].pid, 'p_1');
  assert.equal(rdvs[0].date, '2026-12-05');
  assert.equal(rdvs[1].date, '2026-12-12');
  assert.equal(rdvs[0].tarif, 1600);
  assert.equal(rdvs[0].domainId, 'dom_ortho');
  assert.match(rdvs[0].id, /^[a-zA-Z0-9_-]+$/);
});
