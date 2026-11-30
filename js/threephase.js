// =====================================================================
// threephase.js — v0.51.0: 3-phase boards and circuits.
// All optional and additive (old jobs and backups load as before):
//   board.threePhase  true / false. Unset = follow the supply (a 3-phase supply → 3-phase board).
//   board.contNotes   free text for this board's continuation sheet.
//   circuit.ph        'L1' | 'L2' | 'L3' | '3P' (all three phases).
//   circuit.r1r2L1..3, circuit.zsL1..3  per-phase readings on a 3-phase circuit.
// The IET schedule has one (R1 + R2) and one "Zs maximum measured" box, so the highest
// per-phase reading fills those; every phase prints on the board's continuation sheet.
// =====================================================================
import { get } from './certmodel.js';

export const PHASES = [['L1', 'L1'], ['L2', 'L2'], ['L3', 'L3'], ['3P', 'L1 L2 L3 (3-phase)']];
export const PH_READ = [['r1r2', '(R1 + R2)'], ['zs', 'Zs']];
export const PH_KEYS = PH_READ.flatMap(([k]) => ['L1', 'L2', 'L3'].map((p) => k + p));
const s = (v) => String(v ?? '').trim();

export const supplyIs3ph = (cert) => /^3-phase/.test(s(get(cert || {}, 'supply.conductors')));
export function boardIs3ph(cert, b) {
  if (!b) return false;
  if (typeof b.threePhase === 'boolean') return b.threePhase;
  return supplyIs3ph(cert);
}
export const isTP = (c) => !!c && c.ph === '3P';
export const phaseOf = (cert, b, c) => (boardIs3ph(cert, b) && c && ['L1', 'L2', 'L3', '3P'].includes(c.ph) ? c.ph : '');

// The highest per-phase reading, as typed (so '0.42' stays '0.42'). '' if none is a number.
export function phaseMax(c, k) {
  let best = null, txt = '';
  for (const p of ['L1', 'L2', 'L3']) { const t = s(c && c[k + p]); const v = parseFloat(t); if (!isNaN(v) && (best == null || v > best)) { best = v; txt = t; } }
  return txt;
}
// After a per-phase box changes: the form's single box takes the highest phase. Returns true if it changed.
export function applyPhaseMax(c, k) {
  const m = phaseMax(c, k); if (!m || s(c[k]) === m) return false;
  c[k] = m; return true;
}
export const hasPhaseReadings = (c) => isTP(c) && PH_KEYS.some((k) => s(c[k]));

// Circuit number as printed: "1L1", "2L2", "4 TP". A number already typed with its phase ("1L1") is left alone.
export function numLabel(cert, b, c) {
  const n = s(c && c.num); const ph = phaseOf(cert, b, c);
  if (!ph || /L\s*[123]/i.test(n) || /\bTP\b/i.test(n)) return n;
  return ph === '3P' ? `${n} TP` : `${n}${ph}`;
}
// Circuits on each phase (a 3-phase circuit counts on all three).
export function phaseCounts(b) {
  const o = { L1: 0, L2: 0, L3: 0, TP: 0, none: 0 };
  for (const c of (b && b.circuits) || []) { if (c.ph === '3P') { o.TP++; o.L1++; o.L2++; o.L3++; } else if (o[c.ph] != null) o[c.ph]++; else o.none++; }
  return o;
}

// The rows for a board's continuation sheet: 3-phase circuits with per-phase readings.
export function phaseRows(cert, b) {
  if (!boardIs3ph(cert, b)) return [];
  return ((b && b.circuits) || []).filter(hasPhaseReadings);
}
export const CONT_ROWS_PER_PAGE = 18;
export const hasContSheet = (cert, b) => !!(phaseRows(cert, b).length || s(b && b.contNotes));
export function contSheetPages(cert, b) {
  if (!hasContSheet(cert, b)) return 0;
  const n = phaseRows(cert, b).length; const notes = s(b.contNotes);
  // rows first; long notes (roughly 40 lines a page) may need one more
  return Math.max(1, Math.ceil(n / CONT_ROWS_PER_PAGE)) + (notes && notes.length > 2400 ? Math.ceil((notes.length - 2400) / 4000) : 0);
}
export const PHASE_REMARK = 'Per-phase readings on the continuation sheet';
