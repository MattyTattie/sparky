// v0.51.1: circuit list above Board details, pre-PDF items visible, circuit header follows 4L1-L3,
// 3-phase tick wraps, tidy PDF viewer filename. FAKE data only. Source + numbering checks, no full suite.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const T = await import('../js/threephase.js');
const S = await import('./sample-data.mjs');

test('v0.51.1 version and cache', () => {
  assert.match(read('js/config.js'), /APP_VERSION = '0\.51\.1 beta'/);
  assert.match(read('sw.js'), /const CACHE = 'sparky-v0\.51\.1'/);
  assert.match(read('sw.js'), /const VENDOR_CACHE = 'sparky-vendor-1'/);
});

test('phone board page: circuit list sits above Board details; details collapse once there are circuits', () => {
  const s = read('js/schedule.js');
  const tools = s.indexOf('tools, // v0.45 / v0.51.1: circuit list first');
  const cards = s.indexOf('circuitCards(cert, b, +bi),\n    boardDetails(cert, b),');
  const detailsFn = s.indexOf('function boardDetails');
  assert.ok(tools > 0 && cards > tools, 'circuitCards come immediately after the tools, before boardDetails');
  assert.ok(detailsFn > cards, 'boardDetails call is still the fold, not removed');
  assert.match(s, /open: BD_OPEN\.has\(bk\) \|\| empty \? true : null/, 'open on an empty board, collapsed once there are circuits unless the user opened it');
  // 3-phase tick is the first control inside the fold, label in a wrapping span
  const fold = s.slice(s.indexOf('function boardDetails'), s.indexOf('function threePhaseBox'));
  const tick = fold.indexOf('threePhaseBox(cert, b, bk)');
  const ref = fold.indexOf("F('ref', 'DB reference')");
  assert.ok(tick > 0 && tick < ref, '3-phase tick sits above DB reference');
  assert.match(read('js/schedule.js'), /h\('span', \{\}, '3-phase board \(circuits on L1 \/ L2 \/ L3\)'\)/);
  assert.match(read('styles.css'), /\.tpbox \.check span/);
});

test('circuit header uses the printed number (e.g. 4L1-L3) and updates when the phase is picked', () => {
  const s = read('js/schedule.js');
  assert.match(s, /title: `Circuit \$\{numLabel\(cert, b, c\)\}`/);
  assert.match(s, /const setHead = \(\) =>/);
  assert.match(s, /node\.textContent = t/);
  assert.match(s, /drawPh\(\); drawPhRead\(\); setHead\(\);/);
  assert.match(s, /setHead\(\);\n    const res = checkCircuit/);
  const c = S.sampleEIC(); c.supply.conductors = '3-phase, 4-wire';
  const b = c.boards[0];
  b.circuits = [
    { num: '1', ph: 'L1', desc: 'Lights' },
    { num: '2', ph: 'L1', desc: 'Ring final: sockets' },
    { num: '3', ph: 'L1', desc: 'Cooker' },
    { num: '4', ph: 'L2', desc: 'Lights' },
    { num: '5', ph: '3P', desc: 'Cooker' },
  ];
  assert.equal(T.numLabel(c, b, b.circuits[4]), '4L1-L3');
  assert.equal(`Circuit ${T.numLabel(c, b, b.circuits[4])}`, 'Circuit 4L1-L3');
  assert.equal(T.numLabel(c, b, b.circuits[0]), '1L1');
  c.supply.conductors = '1-phase, 2-wire'; b.threePhase = false;
  b.circuits = [{ num: '1', ph: 'L1' }, { num: '2' }, { num: '3' }];
  assert.deepEqual(b.circuits.map((x) => T.numLabel(c, b, x)), ['1', '2', '3']);
});

test('Before the PDF goes out: Still to fill in and Worth a look are open so the items show', () => {
  const u = read('js/certui.js');
  assert.match(u, /open: g\.id === 'fix' \|\| g\.id === 'missing' \|\| pdf \|\| its\.length <= 8 \? true : null/);
  assert.doesNotMatch(u, /open: g\.id === 'fix' \|\| \(!pdf && its\.length <= 6\)/);
});

test('PDF viewer filename sits in its own slot and ellipsizes instead of wrapping mid-word', () => {
  const v = read('js/pdfview.js');
  const c = read('styles.css');
  assert.match(v, /class: 'pdfwho'/);
  assert.match(v, /class: 'pdfactions'/);
  assert.match(c, /text-overflow: ellipsis/);
  assert.match(c, /\.pdfwho \{/);
  assert.match(c, /@media \(max-width: 520px\) \{\n  \.pdfactions \{ flex: 1 1 100%/);
});
