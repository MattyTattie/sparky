// =====================================================================
// checks.js — live red/amber flags for a row of the schedule.
// =====================================================================
// Plain JS (no browser needed), tested by tests/checks.test.mjs.
// Every limit comes from limits.js.
import { CABLES, CABLE_PICKS, CU_MOHM_PER_M, ARMOUR_CSA, CA, CABLE_TEMP, cgFor, effectiveCi, CF_BS3036 } from './cables.js';
import { maxZsForTrip } from './limits.js';
import { parseFeed, feedCircuit } from './feed.js';
import { rcdForWay, hasRcd2 } from './rcdways.js';
import { adiabatic, kFor } from './design.js';
import { maxZs, coldLimit, irMinFor, IR_TABLE, rcdTimeLimit, RING, RCD_ZS, rcdMaxZs, deviceById, deviceFromBs, isLegacyTable, RULE_OF_THUMB } from './limits.js';

// "0.42" -> 0.42, ">999" -> 999, "≥200" -> 200, "N/A" / "" / "LIM" -> null
export function num(v) {
  if (v == null) return null;
  const s = String(v).trim().replace(',', '.');
  if (!s || /^(n\/?a|lim|n\/?v|-|—)$/i.test(s)) return null;
  const m = /^[<>≥≤+]*\s*(-?\d*\.?\d+)/.exec(s);
  return m ? Number(m[1]) : null;
}
const isGreater = (v) => /^\s*[>≥]/.test(String(v || ''));
const isLess = (v) => /^\s*[<≤]/.test(String(v || '')); // v0.45: '<1' means below 1

import { isSpareCircuit, isRingCircuit, evMissing } from './templates.js';
import { isSType } from './rcdtype.js';
export const isSpare = isSpareCircuit;

// v0.47.0: a board can be TT (its own earth electrode, e.g. an outbuilding) when the supply isn't.
// board.earthing 'TT' (optional), board.ra (Ω), board.elType / board.elLocation. Blank = same as the supply.
export const boardIsTT = (b) => !!b && String(b.earthing || '').trim().toUpperCase() === 'TT';
export const boardEarthing = (cert, b) => (boardIsTT(b) ? 'TT' : ((cert && cert.supply) || {}).earthing);
const realV = (v) => v != null && String(v).trim() !== '' && !/^n\/?a$/i.test(String(v).trim());
// v0.49.0: the board (and circuit) that feeds board b, from its 'Supplied from' text ('DB1 circuit 8').
export function feedOf(cert, b) {
  const boards = (cert && cert.boards) || []; const bi = boards.indexOf(b); if (bi <= 0) return null;
  // v0.50.0: one reader (feed.js) for the checks, the diagram and the board page ("DB1/9", "DB 1 - 9", "Circuit 9 of DB1"…)
  const f = parseFeed(b && b.suppliedFrom, boards, bi); if (!f) return null;
  const fb = boards[f.bi]; const fc = feedCircuit(boards, f);
  return { board: fb, circuit: fc || null, circuitNum: f.circuitNum };
}
// v0.49.0: an RCD upstream of board b (optional b.upRcd = true, "Protected by an RCD upstream"): the feeding
// circuit's RCD (an RCBO counts as 30 mA unless its boxes say otherwise), else the feeding board's own RCD.
// { rcdIdn, rcdType, where } or null.
export function upstreamRcd(cert, b) {
  if (!b || b.upRcd !== true) return null; const f = feedOf(cert, b); if (!f) return null;
  const c = f.circuit; const ref = f.board.ref || 'the board feeding it';
  // a named feeding circuit: its own RCD only ('N/A' there = not on an RCD); a circuit that isn't on that board: unknown
  if (f.circuitNum) { if (!c || c.noDevice) return null; const d = deviceById(c.device) || {}; return realV(c.rcdIdn) || d.rcd ? { rcdIdn: realV(c.rcdIdn) ? c.rcdIdn : '30', rcdType: c.rcdType || '', where: `${ref} circuit ${c.num}` } : null; }
  if (realV(f.board.rcdIdn)) return { rcdIdn: f.board.rcdIdn, rcdType: f.board.rcdType || '', where: ref };
  return null;
}
// The check context for a board's circuits: earthing, Zdb, RA (TT), the board's own RCD and (v0.49.0) an RCD upstream.
export function boardCtx(cert, b) {
  b = b || {}; const tt = boardIsTT(b); const sup = (cert && cert.supply) || {};
  const ra = tt ? b.ra : (String(sup.earthing || '').toUpperCase() === 'TT' ? ((cert && cert.parts) || {}).elRa : '');
  return { earthing: boardEarthing(cert, b), zdb: b.zdb, ra, boardTT: tt, boardRcd: realV(b.rcdIdn) ? { rcdBs: b.rcdBs, rcdType: b.rcdType, rcdIdn: b.rcdIdn, rcdRating: b.rcdRating } : null, upRcd: upstreamRcd(cert, b), split: (String(b.rcdWays ?? '').trim() || hasRcd2(b)) ? { rcdWays: b.rcdWays, rcd2: b.rcd2, rcdIdn: b.rcdIdn } : null };
}
// v0.49.0: the RCD that protects circuit c on TT: its own boxes, else (MCB / fuse lines) the board's RCD, else one upstream.
export function ttRcdFor(c, ctx = {}) {
  const dev = deviceById(c.device) || {};
  if (num(c.rcdIdn) > 0) return { idn: num(c.rcdIdn), where: '' };
  if (dev.rcd) return { idn: 30, where: '' };
  if (/^n\/?a$/i.test(String(c.rcdIdn ?? '').trim())) return null; // 'N/A' typed: no RCD on this line
  // v0.50.0: split-load / dual RCD: only the RCD that covers this way
  const w = ctx.split ? rcdForWay(ctx.split, c.num).which : 'board';
  if (w === '2' && num(ctx.split.rcd2.rcdIdn) > 0) return { idn: num(ctx.split.rcd2.rcdIdn), where: 'RCD 2' };
  if (w !== 'none' && w !== '2' && ctx.boardRcd && num(ctx.boardRcd.rcdIdn) > 0) return { idn: num(ctx.boardRcd.rcdIdn), where: w === '1' ? 'RCD 1' : 'the board\u2019s RCD' };
  if (ctx.upRcd && num(ctx.upRcd.rcdIdn) > 0) return { idn: num(ctx.upRcd.rcdIdn), where: 'RCD upstream in ' + ctx.upRcd.where };
  return null;
}
// v0.47.0: max Zs as printed: 2 decimals, but whole ohms from 100 Ω up (Table 41.5's 1667, not 1667.00)
export const fmtZs = (v) => (v == null || !isFinite(v) ? '' : v >= 100 ? String(Math.round(v)) : v.toFixed(2));
// The max Zs used for a circuit: your own figure (e.g. from the maker's
// data) wins; otherwise the BS 7671 table; on TT with an RCD, Table 41.5.
export function limitZs(c, ctx = {}) {
  const own = num(c.maxZsOverride);
  if (own != null) return { value: own, source: 'Entered by you (state source in Remarks)' };
  // v0.20: MPCB / MCCB: max Zs from the magnetic trip setting (optional field c.im, amps).
  // v0.25: MCCB earth fault setting Ig (LSIG), when put in, is what trips on an earth fault.
  if ((deviceById(c.device) || {}).adj === 'mccb' && num(c.ig) > 0) return { value: maxZsForTrip(num(c.ig)), source: `Uo × Cmin ÷ earth fault setting Ig ${num(c.ig)} A (maker\u2019s setting)`, byIg: true };
  if ((deviceById(c.device) || {}).adj && num(c.im) > 0) return { value: maxZsForTrip(num(c.im)), source: `Uo × Cmin ÷ magnetic trip ${num(c.im)} A (maker\u2019s setting)` };
  // v0.45: only a real IΔn counts ('N/A' in the RCD boxes = no RCD, so the Table 41.3 figure applies)
  const ttr = ctx.earthing === 'TT' ? ttRcdFor(c, ctx) : null; // v0.49.0: the board's RCD or one upstream counts too
  if (ttr) {
    const v = rcdMaxZs(ttr.idn);
    if (v != null) return { value: v, source: RCD_ZS.source + (ttr.where ? ` (${ttr.where})` : ''), tt: true };
  }
  const v = maxZs({ device: c.device, type: c.type, rating: c.rating, time: c.time || 0.4 });
  return v == null ? { value: null, source: '' } : { value: v, source: 'BS 7671 Table 41.' + (Number(c.time) >= 5 ? '4' : (c.device === 'mcb' || c.device === 'rcbo' ? '3' : '2')) + (isLegacyTable(c.device) ? ' (legacy table — check)' : '') };
}

// ---- Cable vs device (Appendix 4 tabulated ratings, before correction factors) ----
const hasVal = (v) => v != null && String(v).trim() !== '' && !/^n\/?a$/i.test(String(v).trim());
export const isRingLike = isRingCircuit;
export function cableTable(c) {
  const p = CABLE_PICKS[c.cable]; if (p) return p.calc;
  const w = String(c.wiring || '').toUpperCase();
  if (w === 'A' || (!w && num(c.cpc) != null && num(c.cpc) < num(c.live))) return 'te';
  if (w === 'F') return 'swa'; if (w === 'G') return 'swaX';
  return null;
}
export function cableCheck(c) {
  const live = num(c.live), In = num(c.rating); const t = cableTable(c);
  if (live == null || !t) return null;
  // v0.29: D1 = the old D (in a duct); D2 = direct in the ground (its own figures where the app has them).
  const R = String(c.ref || '').toUpperCase(); const tbl = CABLES[t];
  const ref = R === 'D1' ? 'D' : R === 'D2' && !(tbl && tbl.methods.D2) ? 'D' : R;
  const m = tbl && tbl.methods[ref];
  if (!m) return ref ? { level: null, msg: `No current rating in the app for ${tbl ? tbl.label.split(',')[0] : 'this cable'} with reference method ${c.ref}. Check Appendix 4.` } : null;
  const it = m.amps[live]; if (it == null) return null;
  const src = `${tbl.source.split(' (')[0].split(' and')[0]}, method ${c.ref}`;
  // v0.48: optional ambient / grouping / Ci on the circuit → Iz after factors (same sums as the Check calculator).
  // With no factors entered, keep the old "before correction factors" wording and compare In to It.
  const temp = CABLE_TEMP[t] || 70;
  const amb = num(c.ambient);
  const methodD = /^D/.test(ref);
  let ca = 1;
  if (!methodD && amb != null && CA[temp] && CA[temp][amb] != null) ca = CA[temp][amb];
  const grouped = num(c.grouped);
  const grouping = c.grouping || 'bunched';
  const cg = (grouped != null && grouped > 1) ? cgFor(grouping, grouped) : 1;
  const ciRaw = (c.ci == null || String(c.ci).trim() === '') ? null : num(c.ci);
  const ci = effectiveCi(ref, ciRaw == null ? 1 : ciRaw);
  const factor = ca * cg * ci;
  const used = Math.abs(factor - 1) > 1e-12;
  const iz = Math.round(it * factor * 100) / 100;
  const bits = [];
  if (ca !== 1) bits.push('Ca ' + ca + ' at ' + amb + ' °C');
  else if (methodD && amb != null && amb !== 30) bits.push('buried method D: air-temperature factor is not used');
  if (cg !== 1) bits.push('Cg ' + cg + ' for ' + grouped + ' cables');
  if (ci !== 1) bits.push('Ci ' + ci);
  const base = used
    ? `Cable tabulated rating It ${it} A (${src}). Iz ${iz} A after ${bits.join(' × ')}.`
    : `Cable rating ${it} A (${src}), before correction factors.`;
  const cmp = used ? iz : it;
  const ringNeed = 20; // 433.1.204: Iz ≥ 20 A
  // v0.50.0: a BS 3036 rewirable fuse needs In ≤ 0.725 × Iz (Reg 433.1.202), the same Cf as the Check / Size calculators.
  // Where 433.1.204 applies (a 30/32 A ring on 2.5 mm² or more) the ring rule (Iz ≥ 20 A) is used instead, as in calc.js.
  const fuse3036 = (deviceById(c.device) || deviceFromBs(c.bs) || {}).id === 'bs3036';
  const cf = fuse3036 ? CF_BS3036 : 1;
  const izCf = Math.round(cmp * cf * 100) / 100;
  const cfBit = fuse3036 ? ` A BS 3036 rewirable fuse needs In \u2264 0.725 \u00d7 Iz (Reg 433.1.202): 0.725 \u00d7 ${cmp} A = ${izCf} A.` : '';
  const out = (level, msg, reg) => ({ level, msg, ...(reg ? { reg } : {}), it, iz: used ? iz : it, ca, cg, ci, factor, cf });
  if (In == null) return out(null, base);
  // v0.50.1: a ring only when the tick is on, or r1/rn/r2 are filled (isRingLike). Descriptions like "sockets" are not guessed from.
  const ringShape = live >= 2.5 && [30, 32].includes(In) && isRingLike(c);
  if (!ringShape && In <= izCf + 1e-9) return out(null, base + (fuse3036 ? cfBit + ` ${In} A is OK.` : ''));
  if (ringShape) {
    if (cmp >= ringNeed - 1e-9) return out(null, `${base} ${In} A on ${live} mm² is OK as a ring final (Regulation 433.1.204, Iz ≥ 20 A); a ${live} mm² radial can\u2019t be on ${In} A.`);
    return out('red', `As a ring final on ${In} A the cable needs Iz \u2265 20 A (Reg 433.1.204), and ${live} mm² here is only ${cmp} A (${src}${used ? ', after ' + bits.join(' \u00d7 ') : ', before correction factors'}). Check the installation method, the cable size or the device.`, '433.1.204');
  }
  // v0.49.0: In > Iz breaks Reg 433.1.1 (Ib \u2264 In \u2264 Iz): a fault (red), not just worth a look.
  if (fuse3036) return out('red', `The fuse (${In} A) is too big for the cable.${cfBit} ${In} A is more than ${izCf} A: check the cable size or the fuse.`, '433.1.202');
  const why = used
    ? `The device (${In} A) is bigger than the cable\u2019s Iz (${iz} A after ${bits.join(' × ')}). Overload protection needs In \u2264 Iz (Reg 433.1.1): check the cable size, the device, or the correction factors.`
    : `The device (${In} A) is bigger than the cable\u2019s rating (${it} A, ${src}, before correction factors). Overload protection needs In \u2264 Iz (Reg 433.1.1): check the cable size or the device.`;
  return out('red', why, '433.1.1');
}
// Cable picker on the circuit page → live and CPC columns.
export function applyCable(c) {
  const p = CABLE_PICKS[c.cable]; if (!p || c.cableSize === '' || c.cableSize == null) return c;
  const cp = p.sizes[c.cableSize]; if (cp === undefined) return c;
  c.live = String(c.cableSize); c.cpc = cp === 'armour' ? 'SWA' : cp === 'none' ? 'N/A' : String(cp); // v0.19: 'none' = 2-core flex (Class II)
  return c;
}

export function checkCircuit(c, ctx = {}) {
  const flags = {};
  const put = (field, level, msg) => { if (!flags[field] || flags[field].level === 'amber') flags[field] = { level, msg }; };
  if (!c || isSpare(c)) return { flags, worst: null, maxZs: null };

  // --- Zs
  const lim = limitZs(c, ctx);
  const zs = num(c.zs);
  if (zs != null && lim.value != null) {
    if (zs > lim.value) put('zs', 'red', `Zs ${zs} Ω is over the maximum ${lim.value} Ω (${lim.source}).` + (ctx.earthing === 'TT' && !lim.tt ? ' On TT the circuit needs an RCD (Table 41.5): fill in its RCD or the board\u2019s, or tick \u201cRCD upstream\u201d in Board details if one further up protects it.' : ''));
    else if (!lim.tt && zs > coldLimit(lim.value)) put('zs', 'amber', `Zs ${zs} Ω is over ${Math.round(RULE_OF_THUMB * 100)}% of the maximum (${coldLimit(lim.value)} Ω). Readings taken cold may be over the limit when the cable is hot.`);
  } else if (zs != null && lim.value == null && c.device && c.device !== 'other') {
    put('zs', 'amber', 'No table figure for this device and rating. Enter the max Zs yourself (maker\u2019s data) and note the source in Remarks.');
  }

  // --- Insulation resistance (Table 64)
  const testV = Number(c.irV) || 500;
  const min = irMinFor(testV);
  for (const f of ['irLL', 'irLE']) {
    const v = num(c[f]); if (v == null) continue;
    if (v < min || (isLess(c[f]) && v <= min)) put(f, 'red', `${isLess(c[f]) ? `Under ${v} MΩ: below` : `${v} MΩ is below`} the ${min} MΩ minimum at ${testV} V (${IR_TABLE.source}).`);
    else if (!isGreater(c[f]) && v < IR_TABLE.adviseBelow) put(f, 'amber', `Below ${IR_TABLE.adviseBelow} MΩ. Not a fail, but worth looking into (GN3 rule of thumb).`);
  }
  if (c.irV && ![250, 500, 1000].includes(testV)) put('irV', 'amber', 'Table 64 test voltages are 250 V, 500 V or 1000 V.');

  // --- Cable vs device rating
  const cab = cableCheck(c); if (cab && cab.level) { put('live', cab.level, cab.msg); if (cab.reg && flags.live && flags.live.msg === cab.msg) flags.live.reg = cab.reg; }

  // --- Polarity
  if (/^(x|✗|✘|fail|no)$/i.test(String(c.pol || '').trim())) put('pol', 'red', 'Incorrect polarity. An \u2018X\u2019 can\u2019t go on a schedule issued with an EIC.');

  // --- RCD time at IΔn
  const ms = num(c.rcdMs);
  if (ms != null) {
    const sT = !!c.rcdS || isSType(c.rcdType); const t = rcdTimeLimit(sT);
    if (isGreater(c.rcdMs) && ms >= t.maxMs) put('rcdMs', 'red', `Over ${ms} ms: it didn\u2019t trip within the ${t.maxMs} ms limit for ${sT ? 'an S-type' : 'a general'} RCD at IΔn.`);
    else if (ms > t.maxMs) put('rcdMs', 'red', `${ms} ms is over the ${t.maxMs} ms limit for ${sT ? 'an S-type' : 'a general'} RCD at IΔn.`);
    else if (t.minMs && ms < t.minMs) put('rcdMs', 'amber', `${ms} ms is faster than the ${t.minMs} ms an S-type should take. Is it really an S-type?`);
  }
  // v0.47.0: TT: every circuit needs an RCD, and RA × IΔn ≤ 50 V (Reg 411.5.3)
  const dev = deviceById(c.device) || {}; const ttr = ctx.earthing === 'TT' ? ttRcdFor(c, ctx) : null; const idnN = ttr ? ttr.idn : (num(c.rcdIdn) || (dev.rcd ? 30 : null));
  // v0.50.0: not twice for one cause: the red Zs line already says 'on TT the circuit needs an RCD'
  if (ctx.earthing === 'TT' && c.device && !idnN && !(flags.zs && flags.zs.level === 'red' && /On TT the circuit needs an RCD/.test(flags.zs.msg))) put('rcdIdn', 'amber', 'TT earthing: this circuit needs RCD protection (Reg 411.5.2). Fill in its RCD or the board\u2019s RCD, or, if an RCD further up protects this board, tick \u201cRCD upstream\u201d in Board details.');
  const raN = num(ctx.ra);
  if (ctx.earthing === 'TT' && raN != null && idnN) { const v = raN * idnN / 1000; if (v > 50) put('rcdIdn', 'red', `RA ${raN} \u03a9 \u00d7 I\u0394n ${idnN} mA = ${+v.toFixed(1)} V, over 50 V (Reg 411.5.3). Lower RA or use a more sensitive RCD.`); }
  // v0.47.0: on the board's RCD but its S (time delay) doesn't match the board's
  const br = ctx.split && ['2', 'none'].includes(rcdForWay(ctx.split, c.num).which) ? null : ctx.boardRcd; // v0.50.0: not on the board's RCD
  if (br && !dev.rcd && !c.noDevice && String(c.rcdIdn ?? '').trim() === String(br.rcdIdn ?? '').trim() && (!realV(c.rcdRating) || !realV(br.rcdRating) || String(c.rcdRating).trim() === String(br.rcdRating).trim())) {
    const bs = isSType(br.rcdType), cs = !!c.rcdS || isSType(c.rcdType);
    if (bs !== cs) put('rcdType', 'amber', bs ? 'The board\u2019s RCD is S-type (time-delayed), but this circuit\u2019s RCD isn\u2019t marked S. Is it the same RCD?' : 'This circuit\u2019s RCD is marked S-type, but the board\u2019s RCD isn\u2019t. Is it the same RCD?');
  }
  // v0.47.0: EV charger (Section 722)
  const ev = evMissing(c, ctx.earthing);
  if (ev.length) put('remarks', 'amber', 'EV charger: ' + [ev.includes('dc') ? 'say how DC faults are covered (RDC-DD 6 mA DC in the charger, or a Type B RCD, Reg 722.531.3.101)' : '', ev.includes('pen') ? 'on PME, say how an open PEN is covered (protection in the charger, or a TT electrode, Reg 722.411.4.1)' : ''].filter(Boolean).join('; ') + '. Tap a chip on the circuit to add it to Remarks.');
  for (const f of ['rcdBtn', 'afddBtn']) if (/^(x|✗|✘|fail|no)$/i.test(String(c[f] || '').trim())) put(f, 'red', 'Test button did not work.');

  // --- Ring final circuit end-to-end readings (rule of thumb)
  const r1 = num(c.r1), rn = num(c.rn), r2 = num(c.r2);
  if (r1 != null && rn != null && Math.abs(r1 - rn) > RING.endToEndMatch + 1e-9) put('rn', 'amber', `r1 and rn differ by ${(Math.abs(r1 - rn)).toFixed(2)} Ω (should be within ${RING.endToEndMatch} Ω).`);
  if (r1 != null && r2 != null) {
    const ratio = (num(c.live) && num(c.cpc)) ? num(c.live) / num(c.cpc) : 1;
    const expect = r1 * ratio;
    if (Math.abs(r2 - expect) > RING.endToEndMatch + 0.05 * expect) put('r2', 'amber', `r2 ${r2} Ω doesn\u2019t match r1 × ${ratio.toFixed(2)} (≈${expect.toFixed(2)} Ω) for these cable sizes.`);
    const r1r2 = num(c.r1r2);
    if (r1r2 != null && Math.abs(r1r2 - (r1 + r2) / 4) > RING.r1r2Match + 1e-9) put('r1r2', 'amber', `(R1+R2) ${r1r2} Ω should be about (r1+r2)÷4 = ${((r1 + r2) / 4).toFixed(2)} Ω.`);
  }

  // --- Adiabatic check of the CPC (543.1.3), from the measured Zs
  const ad = circuitAdiabatic(c, ctx);
  if (ad && ad.ok && ad.pass === false) put('cpc', 'amber', `Adiabatic: at Zs ${zs} Ω the CPC needs about ${ad.smin} mm² (√(I²t) ÷ k, k ${ad.k}); it\u2019s ${ad.cpc} mm²${ad.armourNote || ''}. This is a worst case: the maker\u2019s let-through (I²t) figure is usually much lower, so check that.`);

  // --- Zs should be about Ze/Zdb + (R1+R2)
  const r1r2 = num(c.r1r2), zdb = num(ctx.zdb);
  if (zs != null && r1r2 != null && zdb != null && zs + 0.05 < zdb + r1r2 - 0.25) put('zs', 'amber', `Zs looks low compared with Zdb + (R1+R2) = ${(zdb + r1r2).toFixed(2)} Ω. Worth a re-test.`);

  const levels = Object.values(flags).map((f) => f.level);
  const worst = levels.includes('red') ? 'red' : levels.includes('amber') ? 'amber' : null;
  return { flags, worst, maxZs: lim.value, maxZsSource: lim.source, cold: lim.value != null && !lim.tt ? coldLimit(lim.value) : null };
}

// Adiabatic check for a circuit row: uses the measured Zs, the device and the CPC.
export function circuitAdiabatic(c, ctx = {}) {
  if (!c || isSpare(c)) return null;
  const zs = num(c.zs); const In = num(c.rating);
  if (zs == null || In == null || !c.device) return null;
  const pick = CABLE_PICKS[c.cable];
  const isArmour = (pick && pick.cpc === 'armour') || /^swa$/i.test(String(c.cpc || '').trim());
  let area = num(c.cpc); let armourNote = '';
  const t = cableTable(c) || (String(c.wiring).toUpperCase() === 'G' ? 'swaX' : 'te');
  if (isArmour) {
    const cores = (pick && pick.cores) || (pick && CABLES[pick.calc] && CABLES[pick.calc].cores) || (CABLES[t] && CABLES[t].cores) || 2;
    area = (ARMOUR_CSA[cores] || ARMOUR_CSA[2])[num(c.live)] ?? null; armourNote = ' (armour area from maker\u2019s data)';
  }
  if (area == null) return null;
  const k = kFor({ cable: pick ? c.cable : t, cpcMode: isArmour ? 'armour' : 'core' });
  const rcd = !!(c.rcdIdn && num(c.rcdIdn)) || !!(deviceById(c.device) || {}).rcd;
  const r = adiabatic({ zs, device: c.device, type: c.type, rating: In, k: k.k, cpcCsa: area, rcd, rcdS: !!c.rcdS, bka: num(c.bka) || 6, time: c.time || 0.4, imag: (deviceById(c.device) || {}).adj && num(c.im) > 0 ? num(c.im) : null, ig: (deviceById(c.device) || {}).adj === 'mccb' && num(c.ig) > 0 ? num(c.ig) : null, tg: num(c.tg), makerI2t: num(c.i2t) });
  return { ...r, cpc: area, kLabel: k.label, armourNote };
}

// Ring final circuit: the full end-to-end check, shown on the circuit page when "Ring final" is ticked.
// GN3 rules of thumb: r1 and rn within 0.05 Ω; r2 ≈ r1 × (live csa ÷ CPC csa), 1.67 for 2.5/1.5;
// (R1+R2) at each socket ≈ (r1 + r2) ÷ 4. Volt drop: OSG assumption of 20 A at the far point
// plus 12 A spread round the ring (32 A ring), over the loop length worked out from r1.
export const RING_VD_ASSUME = { farA: 20, spreadA: 12, source: 'IET On-Site Guide assumption for ring final circuits (20 A at the furthest point, the rest spread evenly)' };
export function ringCheck(c, ctx = {}) {
  const r1 = num(c.r1), rn = num(c.rn), r2 = num(c.r2), r1r2 = num(c.r1r2), zs = num(c.zs);
  const live = num(c.live), cpc = num(c.cpc);
  const items = [];
  const ok = (pass, text, sub) => items.push({ pass, text, sub });
  if (r1 == null && rn == null && r2 == null) return { items, empty: true };
  if (r1 != null && rn != null) { const d = Math.abs(r1 - rn); ok(d <= RING.endToEndMatch + 1e-9, `r1 ${r1} Ω and rn ${rn} Ω differ by ${d.toFixed(2)} Ω`, `Should be within ${RING.endToEndMatch} Ω (line and neutral are the same size).`); }
  else ok(null, 'Enter r1 and rn to compare line and neutral end-to-end.');
  const ratio = live && cpc ? live / cpc : 2.5 / 1.5;
  if (r1 != null && r2 != null) {
    const exp = r1 * ratio; const off = Math.abs(r2 - exp);
    ok(off <= RING.endToEndMatch + 0.05 * exp, `r2 ${r2} Ω, expected about ${exp.toFixed(2)} Ω (r1 × ${ratio.toFixed(2)})`, `For ${live || 2.5}/${cpc || 1.5} mm² the CPC end-to-end should be ${ratio.toFixed(2)} × r1${live && cpc ? '' : ' (2.5/1.5 assumed)'}; measured ratio ${(r2 / r1).toFixed(2)}.`);
    const expR = (r1 + r2) / 4;
    if (r1r2 != null) ok(Math.abs(r1r2 - expR) <= RING.r1r2Match + 1e-9, `R1+R2 ${r1r2} Ω, expected about ${expR.toFixed(2)} Ω ((r1 + r2) ÷ 4)`, 'Take the highest reading from the cross-connected test at each socket. Much higher means a socket is spurred or a joint is poor.');
    else ok(null, `Expected R1+R2 at each socket: about ${expR.toFixed(2)} Ω ((r1 + r2) ÷ 4)`, 'With L and CPC cross-connected at the board, every socket should read about the same.');
  }
  if (r1 != null && rn != null) items.push({ pass: null, text: `Expected L–N at each socket: about ${((r1 + rn) / 4).toFixed(2)} Ω ((r1 + rn) ÷ 4)` });
  const per = live ? CU_MOHM_PER_M[live] : null;
  if (r1 != null && per) {
    const L = Math.round((r1 / per) * 1000);
    const mv = (CABLES.te.mvam || {})[live];
    if (mv) { const v = (mv * (RING_VD_ASSUME.farA * L / 4 + RING_VD_ASSUME.spreadA * L / 8)) / 1000; const pct = (v / 230) * 100; ok(pct <= 5, `Ring about ${L} m round (from r1). Volt drop about ${v.toFixed(1)} V (${pct.toFixed(1)}%), limit 5%`, `${RING_VD_ASSUME.source}; ${mv} mV/A/m. Add the drop of any sub-main.`); }
  }
  const zdb = num(ctx.zdb);
  if (r1 != null && r2 != null && zdb != null) {
    const ez = zdb + (r1 + r2) / 4; const lim = limitZs(c, ctx);
    items.push({ pass: zs != null ? Math.abs(zs - ez) <= 0.25 : null, text: `Expected Zs about ${ez.toFixed(2)} Ω (Zdb ${zdb} + (r1 + r2) ÷ 4)${zs != null ? `, measured ${zs} Ω` : ''}`, sub: lim.value != null ? `Max Zs ${lim.value} Ω (${lim.source}).` : '' });
  }
  return { items, ratio };
}

// Instrument calibration: 'ok' | 'soon' (within 31 days) | 'out' | 'unknown'
export function calibrationState(dueDate, today = new Date()) {
  if (!dueDate) return 'unknown';
  const d = new Date(dueDate + 'T23:59:59');
  if (isNaN(d)) return 'unknown';
  const days = (d - today) / 86400000;
  if (days < 0) return 'out';
  if (days <= 31) return 'soon';
  return 'ok';
}
