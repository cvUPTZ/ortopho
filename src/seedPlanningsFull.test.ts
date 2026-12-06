import assert from 'node:assert/strict';
import test from 'node:test';
import {mergeSectionAPatients} from './seedPatientsSectionA';
import {mergeBatch2Patients} from './seedPatientsBatch2';
import {mergeBatch3Patients} from './seedPatientsBatch3';
import {mergeOumaimaSaturdaySchedule} from './seedScheduleOumaimaSat';
import {mergeFullPlanningsSchedule, PLANNING_WEEK_DATES} from './seedPlanningsFull';
import {createEmptyDB, emptyAnamnese, sanitize} from './storage';
import type {DB} from './types';

function buildSeededDb(): DB {
  let db = createEmptyDB('fr');
  db = mergeSectionAPatients(db).nextDb;
  db = mergeBatch2Patients(db).nextDb;
  db = mergeBatch3Patients(db).nextDb;
  db = {
    ...db,
    staff: [
      {
        id: 'st_oumaima',
        nom: 'عشوش أميمة',
        role: 'main',
        domainId: 'dom_ortho',
        specialite: 'Orthophonie',
      },
    ],
  };
  return db;
}

test('imports all 15 plannings cleanly without duplicating Oumaima or existing slots', () => {
  let db = buildSeededDb();
  // Add custom Firestore-like patients that appear in Oumaima Monday schedule
  db = {
    ...db,
    patients: [
      ...db.patients,
      {
        id: 'pat_custom_kharbouch',
        nom: 'KHARBOUCH IYAD',
        naissance: '',
        tel: '',
        parent: '',
        medecin: '',
        patho: '',
        motif: '',
        notes: '',
        stage: 'suivi',
        th: 'st_oumaima',
        billingMode: 'monthly',
        an: emptyAnamnese(),
      },
      {
        id: 'pat_custom_laakel',
        nom: 'LAAKEL LOUYAE',
        naissance: '',
        tel: '',
        parent: '',
        medecin: '',
        patho: '',
        motif: '',
        notes: '',
        stage: 'suivi',
        th: 'st_oumaima',
        billingMode: 'monthly',
        an: emptyAnamnese(),
      },
      {
        id: 'pat_custom_ladi',
        nom: 'LADI ABDERRAHMANE',
        naissance: '',
        tel: '',
        parent: '',
        medecin: '',
        patho: '',
        motif: '',
        notes: '',
        stage: 'suivi',
        th: 'st_oumaima',
        billingMode: 'monthly',
        an: emptyAnamnese(),
      },
      {
        id: 'pat_custom_benhbiles',
        nom: 'BENHBILES MOHAMED AMIR',
        naissance: '',
        tel: '',
        parent: '',
        medecin: '',
        patho: '',
        motif: '',
        notes: '',
        stage: 'suivi',
        th: 'st_oumaima',
        billingMode: 'monthly',
        an: emptyAnamnese(),
      },
    ],
  };

  // Seed Oumaima Saturday first
  const satRes = mergeOumaimaSaturdaySchedule(db);
  assert.equal(satRes.ready, true);
  assert.equal(satRes.addedCount, 12);

  // Also add an already-entered Monday 09:00–10:00 Oumaima RDV
  db = {
    ...satRes.nextDb,
    rdv: [
      ...satRes.nextDb.rdv,
      {
        id: 'rdv_manual_mon_01',
        pid: 'pat_sec_full3_157',
        date: PLANNING_WEEK_DATES.lun,
        heure: '09:00',
        statut: 'prevu',
        tarif: 2000,
        pay: [],
        note: '',
        rno: '',
        kind: 'suivi',
        th: 'st_oumaima',
        domainId: 'dom_ortho',
        dur: 60,
        rem: '',
      },
    ],
  };

  const res = mergeFullPlanningsSchedule(db);

  // All 15 plannings present (1 existing + 14 added), within Firestore <=20 staff cap
  assert.equal(res.nextDb.staff.length, 15);
  assert.equal(res.addedStaffCount, 14);
  assert.ok(res.addedRdvCount > 700, `Expected >700 RDVs, got ${res.addedRdvCount}`);

  // Custom Firestore patients matched directly (not duplicated as placeholders)
  assert.ok(!res.createdPlaceholderNames.includes('Kharbouche'));
  assert.ok(!res.createdPlaceholderNames.includes('Laakel'));
  assert.ok(!res.createdPlaceholderNames.includes('Ladi'));

  // Oumaima Saturday slots were NOT duplicated
  const oumaimaSatRdvs = res.nextDb.rdv.filter(
    (r) => r.th === 'st_oumaima' && r.date === PLANNING_WEEK_DATES.sam,
  );
  assert.equal(oumaimaSatRdvs.length, 12);

  // Oumaima Monday 09:00 manual slot was NOT duplicated
  const oumaimaMon09 = res.nextDb.rdv.filter(
    (r) => r.th === 'st_oumaima' && r.date === PLANNING_WEEK_DATES.lun && r.heure === '09:00',
  );
  assert.equal(oumaimaMon09.length, 1);
  assert.equal(oumaimaMon09[0].id, 'rdv_manual_mon_01');

  // DENVER (ESDM) linked to Denver domain
  const denverStaff = res.nextDb.staff.find((s) => /denver/i.test(s.nom));
  assert.ok(denverStaff);
  assert.equal(denverStaff.domainId, 'dom_denver');

  // Every RDV passes sanitize() & Firestore rules invariants
  const cleaned = sanitize(res.nextDb, 'fr');
  assert.equal(cleaned.rdv.length, res.nextDb.rdv.length);
  const patientIds = new Set(cleaned.patients.map((p) => p.id));
  for (const r of cleaned.rdv) {
    assert.ok(/^[a-zA-Z0-9_\-]+$/.test(r.id), `Invalid rdv id: ${r.id}`);
    assert.ok(patientIds.has(r.pid), `Missing patient ${r.pid} for rdv ${r.id}`);
    assert.equal(r.date.length, 10);
    assert.equal(r.heure.length, 5);
    assert.ok(r.dur >= 5 && r.dur <= 240);
  }

  // Idempotent when called a second time
  const second = mergeFullPlanningsSchedule(res.nextDb);
  assert.equal(second.addedRdvCount, 0);
  assert.equal(second.addedStaffCount, 0);
  assert.equal(second.addedPatientCount, 0);

  // Partial recovery: if only first 50 seeded RDVs survived a previous failed sync, re-running fills the rest
  const partialDb: DB = {
    ...res.nextDb,
    rdv: res.nextDb.rdv.slice(0, 63),
  };
  const recovered = mergeFullPlanningsSchedule(partialDb);
  assert.equal(recovered.nextDb.rdv.length, res.nextDb.rdv.length);
  assert.equal(recovered.addedStaffCount, 0);
  assert.equal(recovered.addedPatientCount, 0);
});

test('partitionBatchOps groups by pid and caps distinct checkKeys at 8 per Firestore batch', async () => {
  const {partitionBatchOps} = await import('./firestoreSync');
  let db = buildSeededDb();
  const res = mergeFullPlanningsSchedule(db);

  const ops = res.nextDb.rdv.map((r) => ({id: r.id, checkKey: r.pid}));
  const chunks = partitionBatchOps(ops);

  assert.ok(chunks.length > 1, 'Expected multiple chunks for 775 RDVs');
  let totalCount = 0;
  for (const chunk of chunks) {
    totalCount += chunk.length;
    assert.ok(chunk.length <= 400, `Chunk exceeded 400 ops: ${chunk.length}`);
    const distinctPids = new Set(chunk.map((o) => o.checkKey).filter(Boolean));
    assert.ok(
      distinctPids.size <= 8,
      `Chunk exceeded 8 distinct patient checkKeys (${distinctPids.size}), which would breach Firestore 20-read batch rule limit`,
    );
  }
  assert.equal(totalCount, ops.length);
});
