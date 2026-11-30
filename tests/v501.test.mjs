// v0.50.1: ring finals only when ticked (or r1/rn/r2 filled); TT max Zs for any IΔn.
// Made-up data only. Built locally, not live.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { newCert } from '../js/certmodel.js';
import { isRingCircuit, autoNA } from '../js/templates.js';
import { cableCheck, checkCircuit, limitZs, isRingLike } from '../js/checks.js';
import { isRingC } from '../js/wiring.js';
import { rcdMaxZs, RCD_ZS } from '../js/limits.js';
import { checkCert } from '../js/certcheck.js';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');

const kitchen = (x = {}) => ({
  num: '1', desc: 'Kitchen sockets', device: 'mcb', bs: '60898', type: 'B', rating: '32',
  live: '2.5', cpc: '1.5', wiring: 'A', ref: 'C', cable: 'te', cableSize: '2.5', ...x,
});

test('v0.50.1 version and cache', () => {
  assert.match(read('js/config.js'), /APP_VERSION = '0\.5\d\.\d beta'/);
  assert.match(read('sw.js'), /const CACHE = 'sparky-v0\.5\d\.\d'/);
});

test('ring: 32 A on 2.5 mm² method C named Kitchen sockets is a radial until the tick (or r1/rn/r2)', () => {
  const off = kitchen(); // tick never set, no ring readings
  const red = cableCheck(off);
  assert.equal(isRingCircuit(off), false);
  assert.equal(isRingLike(off), false);
  assert.equal(isRingC(off), false);
  assert.equal(red.level, 'red');
  assert.equal(red.reg, '433.1.1');
  assert.match(red.msg, /32 A/);
  assert.match(red.msg, /27 A/);
  assert.doesNotMatch(red.msg, /ring final/i);
  assert.equal(checkCircuit(off).flags.live.level, 'red');
  assert.equal(checkCircuit(off).flags.live.reg, '433.1.1');
  assert.ok(autoNA(off, 'r1'), 'empty r1/rn/r2 are automatic N/A on a radial');

  const on = kitchen({ ring: true });
  const ok = cableCheck(on);
  assert.equal(isRingCircuit(on), true);
  assert.equal(isRingC(on), true);
  assert.equal(ok.level, null);
  assert.match(ok.msg, /433\.1\.204/);
  assert.match(ok.msg, /ring final/i);
  assert.equal(checkCircuit(on).flags.live, undefined);
  assert.equal(autoNA(on, 'r1'), false);

  const byReading = kitchen({ r1: '0.48' }); // tick never set
  assert.equal(isRingCircuit(byReading), true);
  assert.equal(cableCheck(byReading).level, null);
  assert.equal(autoNA(byReading, 'r1'), false);

  const tickOff = kitchen({ ring: false, r1: '0.48', desc: 'Ring final kitchen' });
  assert.equal(isRingCircuit(tickOff), false, 'tick off is definitive');
  assert.equal(cableCheck(tickOff).level, 'red');
  assert.equal(cableCheck(tickOff).reg, '433.1.1');
});

test('ring: Check certificate lists the unticked Kitchen sockets radial under Needs fixing', () => {
  const cert = newCert('EIC', {});
  cert.boards = [{ ref: 'DB1', circuits: [kitchen(), kitchen({ num: '2', ring: true, desc: 'Upstairs sockets' })] }];
  const cc = checkCert(cert);
  const fix = cc.groups.find((g) => g.id === 'fix');
  assert.ok(fix.items.some((i) => /DB1 circuit 1:.*433\.1\.1/.test(i.text)), JSON.stringify(fix && fix.items));
  assert.ok(!fix.items.some((i) => /DB1 circuit 2:/.test(i.text)));
});

test('TT max Zs: 50 V ÷ IΔn for any IΔn; tabulated sizes unchanged', () => {
  assert.equal(rcdMaxZs(30), 1667);
  assert.equal(rcdMaxZs(100), 500);
  assert.equal(rcdMaxZs(300), 167);
  assert.equal(rcdMaxZs(500), 100);
  assert.equal(rcdMaxZs(10), 5000);
  assert.equal(rcdMaxZs('10'), 5000);
  assert.equal(rcdMaxZs(6), Math.round(50 / 0.006));
  assert.equal(rcdMaxZs(0), null);
  assert.equal(rcdMaxZs(''), null);
  assert.equal(RCD_ZS[30], 1667);
});

test('TT: 10 mA RCBO, Zs 200 Ω passes (max 5000 Ω) with no needs-an-RCD message', () => {
  const c = {
    num: '3', desc: 'Alarm (FAKE)', device: 'rcbo', bs: '61009', type: 'B', rating: '6',
    live: '1.5', cpc: '1.0', wiring: 'A', ref: 'C', rcdIdn: '10', rcdType: 'A', rcdBs: '61009', rcdRating: '6', zs: '200',
  };
  const ctx = { earthing: 'TT' };
  const lim = limitZs(c, ctx);
  assert.equal(lim.value, 5000);
  assert.equal(lim.tt, true);
  assert.match(lim.source, /41\.5/);
  const r = checkCircuit(c, ctx);
  assert.equal(r.worst, null);
  assert.equal(r.flags.zs, undefined);
  assert.ok(!Object.values(r.flags).some((f) => /needs an RCD/i.test(f.msg || '')));

  // known sizes still as printed; a 30 mA over the old MCB table but under 1667 still passes
  const thirty = { ...c, rcdIdn: '30', zs: '40' };
  assert.equal(limitZs(thirty, ctx).value, 1667);
  assert.equal(checkCircuit(thirty, ctx).worst, null);
});
