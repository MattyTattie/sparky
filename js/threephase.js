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

// Circuit number as printed (v0.51.0, Matthew 30 Nov):
//  - single-phase board: the number as typed (1, 2, 3 …), never a phase suffix;
//  - 3-phase board: way number + phase, the way counted per phase in schedule order: 1L1 2L1 3L1 … 1L2 2L2 …
//    (or 1L1 1L2 1L3 2L1 … if the circuits are listed way by way). A circuit on all three phases takes the
//    next way free on all three, e.g. "4L1-L3".
//  Way numbers are only worked out while the board's numbers are the plain 1, 2, 3 … the app gives;
//  numbers typed by hand are kept (with the phase added unless it's already in them, e.g. "1L1").
export const TP_SUFFIX = 'L1-L3';
const plainSeq = (b) => ((b && b.circuits) || []).every((c, i) => !s(c.num) || s(c.num) === String(i + 1));
export function wayLabels(cert, b) {
  const out = new Map(); if (!boardIs3ph(cert, b)) return out;
  const auto = plainSeq(b); const n = { L1: 0, L2: 0, L3: 0 };
  for (const c of (b && b.circuits) || []) {
    const ph = phaseOf(cert, b, c); const typed = s(c.num);
    if (!ph) { out.set(c, typed); continue; }
    let way;
    if (ph === '3P') { way = Math.max(n.L1, n.L2, n.L3) + 1; n.L1 = n.L2 = n.L3 = way; } else way = (n[ph] = n[ph] + 1);
    const suf = ph === '3P' ? TP_SUFFIX : ph;
    if (!auto && typed) out.set(c, /L\s*[123]/i.test(typed) ? typed : typed + suf);
    else out.set(c, String(way) + suf);
  }
  return out;
}
export function numLabel(cert, b, c) {
  const n = s(c && c.num);
  if (!b || !boardIs3ph(cert, b) || !(b.circuits || []).includes(c)) { const ph = phaseOf(cert, b, c); return !ph || /L\s*[123]/i.test(n) ? n : n + (ph === '3P' ? TP_SUFFIX : ph); }
  return wayLabels(cert, b).get(c) ?? n;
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
