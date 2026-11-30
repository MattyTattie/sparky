// v0.51.0: made-up sample: a 3-phase board (phases, two 3-phase circuits with per-phase readings), main bonding details and continuation notes. FAKE data only.
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
globalThis.jspdf ||= require('./jspdf-node.cjs');
const { certificatePdf } = await import('../js/pdf.js');
const S = await import('./sample-data.mjs');
export function sample3ph() {
  const c = S.sampleEIC();
  c.supply.conductors = '3-phase, 4-wire'; c.supply.u = '400/230';
  c.parts.bondWater = true; c.parts.bondGas = true; c.parts.bondSteel = true; c.parts.bondOther = 'Oil tank pipe';
  c.mainBond = { Water: { loc: 'Under the kitchen sink, 300 mm from entry', r: '0.02' }, Gas: { loc: 'Gas meter outlet, within 600 mm', r: '0.03' }, Steel: { loc: 'Garage RSJ', r: '0.04', ok: true }, Other: { loc: 'Boiler house', r: '0.8', ok: false } };
  c.bonding = [{ id: 'x1', location: 'Bathroom', parts: 'Hot and cold water pipes, Central heating pipes', csa: '4', material: 'Copper', reading: '0.05', verified: true }];
  const b = c.boards[0]; b.phaseSeq = true;
  const ph = ['L1', 'L2', 'L3'];
  b.circuits.forEach((x, i) => { x.ph = ph[Math.min(2, Math.floor(i / 3))]; }); // phase by phase: 1L1 2L1 3L1 1L2 …
  const tp = { ...b.circuits[0], id: 'tp1', num: String(b.circuits.length + 1), desc: 'Workshop 3-phase compressor', ph: '3P', device: 'mcb', bs: '60898', type: 'C', rating: '16', live: '4', cpc: '2.5', r1r2L1: '0.31', r1r2L2: '0.33', r1r2L3: '0.32', r1r2: '0.33', zsL1: '0.62', zsL2: '0.66', zsL3: '0.64', zs: '0.66', remarks: '' };
  const tp2 = { ...tp, id: 'tp2', num: String(b.circuits.length + 2), desc: 'Lathe', rating: '32', type: 'C', zsL1: '0.71', zsL2: '0.95', zsL3: '0.70', zs: '0.95', r1r2L1: '0.4', r1r2L2: '0.45', r1r2L3: '0.42', r1r2: '0.45' };
  b.circuits.push(tp, tp2);
  b.contNotes = 'Inverter in the workshop disconnected for insulation resistance testing.\nCompressor soft-starter is sensitive to testing at 500 V: tested at 250 V between live conductors and earth only.';
  return c;
}
if (process.argv[1] && process.argv[1].endsWith('sample510.mjs') && process.argv[2]) { const blob = await certificatePdf(sample3ph(), { profile: S.PROFILE }); fs.writeFileSync(process.argv[2], Buffer.from(await blob.arrayBuffer())); console.log('ok'); }
