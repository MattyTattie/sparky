// v0.51.0: bonding schedule (main + supplementary), board continuation sheet, 3-phase columns. FAKE data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
globalThis.jspdf ||= require('./jspdf-node.cjs');
const { certificatePdf, boardContCount, bondSheetCount, scheduleRows } = await import('../js/pdf.js');
const { sectionsFor, sectionDone, copyCertForJob, normaliseCert } = await import('../js/certmodel.js');
const { copyCircuit, copyToNextWay, blankCircuit } = await import('../js/templates.js');
const T = await import('../js/threephase.js');
const B = await import('../js/bondsched.js');
const S = await import('./sample-data.mjs');
const { sample3ph } = await import('./sample510.mjs');
const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sparky-v510-'));
const save = async (name, blob) => { const f = path.join(tmp, name); fs.writeFileSync(f, Buffer.from(await blob.arrayBuffer())); return f; };
const pages = (f) => { const n = Number(/Pages:\s+(\d+)/.exec(spawnSync('pdfinfo', [f]).stdout.toString())[1]); return Array.from({ length: n }, (_, i) => spawnSync('pdftotext', ['-f', String(i + 1), '-l', String(i + 1), '-layout', f, '-']).stdout.toString()); };

test('v0.51.0 version, cache, new modules precached', () => {
  assert.match(read('js/config.js'), /APP_VERSION = '0\.5[1-9]\.\d beta'/);
  const sw = read('sw.js'); assert.match(sw, /const CACHE = 'sparky-v0\.5[1-9]\.\d'/);
  assert.match(sw, /"\.\/js\/threephase\.js"/); assert.match(sw, /"\.\/js\/bondsched\.js"/);
  assert.match(sw, /const VENDOR_CACHE = 'sparky-vendor-1'/); // no vendor file changed
});

test('3-phase board: follows the supply unless set; phase labels; counts', () => {
  const c = S.sampleEIC(); const b = c.boards[0];
  assert.equal(T.boardIs3ph(c, b), false);
  c.supply.conductors = '3-phase, 4-wire'; assert.equal(T.boardIs3ph(c, b), true);
  b.threePhase = false; assert.equal(T.boardIs3ph(c, b), false); delete b.threePhase;
  const set = (list) => { b.circuits = list.map((ph, i) => ({ num: String(i + 1), ph })); return b.circuits.map((x) => T.numLabel(c, b, x)).join(' '); };
  assert.equal(set(['L1', 'L1', 'L1', 'L2', 'L2', 'L3']), '1L1 2L1 3L1 1L2 2L2 1L3', 'way number + phase, counted per phase');
  assert.equal(set(['L1', 'L2', 'L3', 'L1', 'L2', 'L3']), '1L1 1L2 1L3 2L1 2L2 2L3', 'listed way by way');
  assert.equal(set(['L1', 'L1', '3P', 'L2']), '1L1 2L1 3L1-L3 4L2', 'all three phases take the next way free on all three');
  b.circuits = [{ num: '7', ph: 'L2' }, { num: '1L1', ph: 'L1' }, { num: '9', ph: '3P' }, { num: '3' }];
  assert.deepEqual(b.circuits.map((x) => T.numLabel(c, b, x)), ['7L2', '1L1', '9L1-L3', '3'], 'numbers typed by hand are kept');
  c.supply.conductors = '1-phase, 2-wire'; b.circuits = [{ num: '1', ph: 'L1' }, { num: '2', ph: 'L2' }];
  assert.deepEqual(b.circuits.map((x) => T.numLabel(c, b, x)), ['1', '2'], 'single-phase board: plain numbers');
  assert.deepEqual(T.phaseCounts({ circuits: [{ ph: 'L1' }, { ph: 'L2' }, { ph: '3P' }, {}] }), { L1: 2, L2: 2, L3: 1, TP: 1, none: 1 });
});

test('per-phase readings: highest fills the form box; only on a 3-phase circuit', () => {
  const c = { ph: '3P', zsL1: '0.62', zsL2: '0.66', zsL3: '0.6', zs: '' };
  assert.equal(T.applyPhaseMax(c, 'zs'), true); assert.equal(c.zs, '0.66');
  assert.equal(T.applyPhaseMax(c, 'zs'), false);
  assert.equal(T.phaseMax({ zsL1: 'N/A' }, 'zs'), '');
  assert.equal(T.hasPhaseReadings(c), true);
  assert.equal(T.hasPhaseReadings({ ph: 'L1', zsL1: '0.5' }), false);
});

test('copying: per-phase readings cleared; next way moves to the next phase', () => {
  const c = { ...blankCircuit(1), ph: '3P', zsL1: '0.6', r1r2L2: '0.3', zs: '0.6' };
  const k = copyCircuit(c, 2); assert.equal(k.zsL1, ''); assert.equal(k.r1r2L2, ''); assert.equal(k.ph, '3P');
  const list = [{ ...blankCircuit(1), ph: 'L1', desc: 'A' }]; copyToNextWay(list, 0); assert.equal(list[1].ph, 'L1', 'same phase: 1L1 → 2L1');
  const cert = sample3ph(); const cp = copyCertForJob(cert, {});
  const tp = cp.boards[0].circuits.find((x) => x.ph === '3P'); assert.equal(tp.zsL1, ''); assert.equal(tp.r1r2L3, '');
  assert.equal(cp.mainBond.Water.r, ''); assert.equal(cp.mainBond.Water.loc, cert.mainBond.Water.loc, 'where it connects is kept');
});

test('main bonding rows come from section J; own verified tick, else section J tick', () => {
  const c = sample3ph();
  const rows = B.mainBondRows(c);
  assert.deepEqual(rows.map((r) => r.svc), ['Water', 'Gas', 'Steel', 'Other']);
  assert.equal(rows[0].name, 'To water installation pipes'); assert.equal(rows[3].name, 'To other: Oil tank pipe');
  assert.equal(rows[0].csa, '10'); assert.equal(rows[0].ok, true); assert.equal(rows[3].ok, false);
  assert.equal(B.mainBondUsed(c), true);
  c.parts.bondNone = true; assert.deepEqual(B.mainBondRows(c), []); c.parts.bondNone = false;
  const e = S.sampleEIC(); assert.equal(B.mainBondUsed(e), false);
  const sec = sectionsFor('EIC').find((s) => s.id === 'bonding'); assert.equal(sec.title, 'Bonding schedule');
  e.bonding = []; e.bondingNA = false; e.status = 'draft'; assert.equal(sectionDone(e, sec), false);
  e.parts.bondWater = true; B.setMainBond(e, 'Water', 'r', '0.02'); assert.equal(sectionDone(e, sec), true);
});

test('PDF: 3-phase numbers, remark pointer, continuation sheet and protective bonding schedule', async () => {
  const c = sample3ph();
  const rows = scheduleRows(c, c.boards[0]);
  assert.deepEqual(rows.map((r) => r.num), ['1L1', '2L1', '3L1', '1L2', '2L2', '3L2', '1L3', '2L3', '3L3', '4L1-L3', '5L1-L3']);
  assert.match(rows[rows.length - 1].remarks, /continuation sheet/);
  assert.equal(boardContCount(c), 1); assert.equal(bondSheetCount(c), 1);
  const f = await save('3ph.pdf', await certificatePdf(c, { profile: S.PROFILE }));
  const P = pages(f);
  assert.match(P.find((t) => /CONTINUATION SHEET/.test(t)), /4L1-L3[\s\S]*5L1-L3/);
  const iT = P.findIndex((t) => /GENERIC SCHEDULE OF TEST RESULTS/.test(t));
  assert.match(P[iT + 1], /SCHEDULE OF TEST RESULTS – CONTINUATION SHEET/);
  assert.match(P[iT + 1], /3-phase board, phase sequence confirmed/);
  assert.match(P[iT + 1], /Workshop 3-phase compressor/); assert.match(P[iT + 1], /0\.95/); assert.match(P[iT + 1], /Inverter in the workshop/);
  const pb = P.find((t) => /SCHEDULE OF PROTECTIVE BONDING/.test(t));
  assert.ok(pb); assert.match(pb, /To water installation pipes/); assert.match(pb, /Under the kitchen sink/); assert.match(pb, /Supplementary protective bonding/); assert.match(pb, /Bathroom/);
  assert.match(P.join('\n'), /2 Continuation sheet\(s\) \(incl\. bonding and test results\)/);
  P.forEach((t, i) => assert.match(t, new RegExp(`Page ${i + 1} of ${P.length}`)));
  const r = spawnSync('python3', [new URL('./pdf_overlap.py', import.meta.url).pathname, f]);
  assert.equal(r.status, 0, r.stdout.toString().slice(-2000));
});

test('old certificates: nothing new prints, same page count and titles', async () => {
  const c = normaliseCert(JSON.parse(JSON.stringify(S.sampleEIC())));
  assert.equal(boardContCount(c), 0);
  const P = pages(await save('old.pdf', await certificatePdf(c, { profile: S.PROFILE })));
  assert.ok(!P.some((t) => /CONTINUATION SHEET|PROTECTIVE BONDING/.test(t)));
  const rows = scheduleRows(c, c.boards[0]); assert.deepEqual(rows.map((r) => r.num), c.boards[0].circuits.map((x) => x.num));
});

test('many 3-phase circuits flow onto a second continuation sheet', async () => {
  const c = sample3ph(); const b = c.boards[0]; const tp = b.circuits.find((x) => x.ph === '3P');
  for (let i = 0; i < 24; i++) b.circuits.push({ ...tp, id: 'm' + i, num: String(20 + i), desc: 'Motor ' + i });
  const n = T.contSheetPages(c, b); assert.equal(n, 2);
  const P = pages(await save('many.pdf', await certificatePdf(c, { profile: S.PROFILE })));
  const cs = P.filter((t) => /CONTINUATION SHEET/.test(t)); assert.equal(cs.length, 2);
  assert.match(cs[1], /Continuation sheet 2 of 2/); assert.match(cs.join('\n'), /Motor 23/);
});
