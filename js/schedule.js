// =====================================================================
// schedule.js — boards, the schedule of test results and circuits.
// Portrait: a card per circuit, tap to fill it in.
// Landscape: the full schedule as a table, like the paper form.
// =====================================================================
import * as db from './db.js';
import { h, fill, toast, modal, confirmBox, pickFile, shrinkImage, icon, withIcon } from './ui.js';
import { orderRows, mainSide, mainRow, settleSpdMcb } from './cuscan.js';
import { route, page, go, render, notFound } from './app.js';
import { openCert, changed, flush, touchJob } from './state.js';
import { field, stateLine, addObsDialog } from './certui.js';
import { sectionsFor, get, set, mainSwitchFields } from './certmodel.js';
import { mainFromScan, mainSummary, mirrorMainRcd, liftBoardRcdToMain, mainAt, scanBoardExtras } from './boardmain.js';
import { msIsRcdAt } from './certmodel.js';
import { boardIs3ph, isTP, numLabel, phaseCounts, applyPhaseMax, PHASES, PH_READ } from './threephase.js';
import { QUICK, planQuick, applyQuick, undoQuick } from './quickfill.js';
import { supplyKindOf, feedInfo, circuitSpurList, addSpur, removeSpur, updateSpur, spurLabel, SPUR_DEVICES, spurLoadsFor, canSitInRing, spurNeedsLoad, namedLoadKind, pointKind, roomPointsNote, diagramPointTotal, setPointsToDiagramTotal, pointCount, KIND_ONE, spurFromOptions, spurAfterOptions, spurInRing, isRingC } from './wiring.js';
// v0.49.0: a board page shows only its own missing readings, each circuit a link (tap to jump to it)
const boardLine = (cert, bi) => {
  const b = cert.boards[bi]; if (!b) return null;
  if (!(b.circuits || []).length) return h('div', { class: 'notice info secstate' }, 'Still to fill in: add the circuits.');
  const m = zsMissing(b); const ref = b.ref || 'Board';
  const link = (ci, t) => h('a', { href: `#/cert/${cert.id}/b/${bi}/c/${ci}`, class: 'jump' }, t);
  const list = (xs, t) => xs.slice(0, 12).flatMap((x, i) => [i ? ', ' : '', link(x.ci, t(x))]).concat(xs.length > 12 ? [` and ${xs.length - 12} more`] : []);
  // v0.50.0: say what's actually true: no green tick while a circuit is red or has no way number
  const ctx = boardCtx(cert, b);
  const reds = (b.circuits || []).map((c, ci) => ({ c, ci })).filter(({ c }) => c && !isSpare(c) && (() => { try { return Object.values(checkCircuit(c, ctx).flags || {}).some((f) => f && f.level === 'red'); } catch { return false; } })()).map(({ c, ci }) => ({ ci, num: String(c.num ?? '').trim() || '(no number)' }));
  const noNum = noWayNumber(b.circuits);
  const out = [];
  if (m.length) out.push(h('div', { class: 'notice info secstate' }, `Still to fill in: ${ref} circuit${m.length === 1 ? '' : 's'} `, ...list(m, (x) => x.num), ': no Zs.'));
  if (noNum.length) out.push(h('div', { class: 'notice info secstate noway' }, `Still to fill in: ${ref}: ${noNum.length === 1 ? 'a circuit has' : noNum.length + ' circuits have'} no way number (`, ...list(noNum, (x) => x.desc || 'no description'), ').'));
  if (reds.length) out.push(h('div', { class: 'notice red secstate' }, `${ref}: ${reds.length === 1 ? 'circuit' : 'circuits'} `, ...list(reds, (x) => x.num), ` ${reds.length === 1 ? 'has a reading' : 'have readings'} outside the limits (red below)` + (cert.type === 'EICR' ? ': record each as an observation (open the circuit).' : '.')));
  if (!out.length) return h('div', { class: 'notice green secstate' }, `${ref}: every circuit has a Zs and nothing is over the limits \u2713`);
  if (!m.length && !reds.length) out.unshift(h('div', { class: 'note secstate', style: 'margin:0 0 6px' }, `${ref}: every circuit has a Zs reading.`));
  return out.length === 1 ? out[0] : h('div', {}, ...out);
};
// v0.49.0: circuits not in way-number order: say so, and sort them on one tap (the PDF prints the same order)
const wayOrderLine = (cert, b) => {
  const o = outOfWayOrder(b.circuits); if (!o) return null;
  return h('div', { class: 'notice info wayorder' }, `Circuits aren\u2019t in way order (${o.before} comes before ${o.after}). The schedule and PDF list them as they are here.`,
    h('div', { class: 'btns' }, h('button', { class: 'btn small primary', type: 'button', onclick: () => { const n = sortByWay(b.circuits); changed(); toast(n ? 'Sorted by way number' : 'Already in way order'); render(); } }, 'Sort by way number')));
};
const boardsLine = (cert) => { const sec = sectionsFor(cert.type).find((x) => x.special === 'boards'); if (!sec) return null; const [c, t] = stateLine(cert, sec); return h('div', { class: 'notice ' + c + ' secstate' }, t); };
import { blankBoard } from './certmodel.js';
import * as presets from './presets.js';
import { outOfWayOrder, sortByWay, FIELDS, FIELD, TEMPLATES, blankCircuit, applyTemplate, copyCircuit, copyBoard, copyBoardToCert, makeSpare, autoNA, applyNoDevice, descChanged, rcdGroupChanged, spdGroupChanged, SPD_HIDE, spdHidden, spdObservation, circuitFedBySource, boardFedBySource, bidiTarget, hasBidiNote, addBidiNote, bidiCircuits, addBidiRemark, bidiRemarksDone, GEN_NOTES, EV_NOTES, addNote, noteDone, isEvCircuit, evMissing, isBatteryCircuit, spareLine, copyToNextWay, laterSequential, deleteCircuitAt } from './templates.js';
import { noWayNumber } from './templates.js';
import { obsSuggestion, hasObsFor } from './obsfrom.js';
import { parseWays, rcdCoverText, rcdCoverFull, noRcdWays } from './rcdways.js';
import { checkCircuit, limitZs, isSpare, boardCtx, boardIsTT, fmtZs, feedOf, upstreamRcd } from './checks.js';
import { parseFeed, feedCircuit, feedText } from './feed.js';
import { zsMissing } from './certcheck.js';
import { WAVES, parseRcdType, formatRcdType, isSType } from './rcdtype.js';
import { autoFillOcpd as autoFill0, typed, fillBoardRcd, releaseRcboRcd, boardHasRcd, syncBoardS } from './ocpdfill.js';
// v0.35.2: MCB / fuse lines take the RCD boxes from their board's main RCD.
const boardOf = (cert, c) => ((cert && cert.boards) || []).find((x) => (x.circuits || []).includes(c)) || null;
import { DEVICES, deviceById, deviceFromBs, ratingsFor, CHECK_NOTE, ocpdShort, devShortLabel } from './limits.js';
import { voiceSupported, listen } from './voice.js';
import { CABLES, CABLE_PICKS, WIRING_TYPES, REF_METHODS, METHODS_FOR_PICK, AMBIENTS, GROUPINGS, CI_OPTIONS } from './cables.js';
// v0.29: only the reference methods that suit the picked cable (full list if none picked).
// A value already on the cert always stays in the list, so old certs keep theirs.
export function refMethodsFor(c) {
  const fit = c && c.cable ? METHODS_FOR_PICK(c.cable) : null;
  if (!fit || !fit.length) return REF_METHODS;
  const cur = String((c && c.ref) || '');
  return REF_METHODS.filter(([k]) => fit.some(([f]) => f === k) || k === cur);
}
import { lengthFromR1R2 } from './calc.js';
import { autoFitTable } from './fitbox.js';
import { cableCheck, isRingLike, applyCable, ringCheck, circuitAdiabatic } from './checks.js';

const LAND = window.matchMedia('(orientation: landscape) and (min-width: 600px)');
LAND.addEventListener('change', () => { if (/\/b\/\d+$/.test(location.hash)) render(); });
const ctxFor = (cert, b) => boardCtx(cert, b);
const TESTS = FIELDS.filter((f) => f.test);
const isTick = (k) => FIELD[k] && FIELD[k].tick;

// ---------- Boards list ----------
route(/^\/cert\/([^/]+)\/boards$/, async (id) => {
  const cert = await openCert(id); if (!cert) return notFound('certificate');
  if (cert.boards.length === 1) { history.replaceState(null, '', `#/cert/${id}/b/0`); return render(); }
  page('Boards', [
    boardsLine(cert),
    h('div', { class: 'list' }, cert.boards.map((b, i) => h('a', { class: 'row', href: `#/cert/${id}/b/${i}` }, h('div', { class: 'main' }, h('div', { class: 't' }, b.ref || 'Board ' + (i + 1)), h('div', { class: 's' }, `${b.circuits.length} circuits${b.location ? ' · ' + b.location : ''}`)), h('span', { class: 'go' }, '›')))),
    h('div', { class: 'btns full' }, h('button', { class: 'btn primary', onclick: () => addBoard(cert) }, '+ Add board')),
  ], { back: '#/cert/' + id, sub: cert.number });
});
// Copy a whole board (e.g. a block of identical flats): new ids, readings cleared unless you tick.
export async function copyBoardDialog(cert, b) {
  const ref = h('input', { value: nextRef(cert) });
  const keep = h('input', { type: 'checkbox' }); const keepB = h('input', { type: 'checkbox' });
  const ok = await modal('Copy this board', h('div', {},
    h('p', { class: 'note' }, `Makes a new board with the same ${b.circuits.length} circuit(s): devices, cables and descriptions. Test readings are left blank unless you tick below.`),
    h('label', { class: 'f' }, h('span', {}, 'New board reference'), ref),
    h('label', { class: 'check' }, keep, 'Keep the circuit test results too'),
    h('label', { class: 'check' }, keepB, 'Keep the board\u2019s Zdb, PFC and confirmations')),
  [{ label: 'Cancel', value: false }, { label: 'Copy board', value: true, cls: 'primary' }]);
  if (!ok) return;
  cert.boards.push(copyBoard(b, { ref: ref.value.trim() || nextRef(cert), keepResults: keep.checked, keepBoardTests: keepB.checked }));
  changed(); toast(`Copied to ${cert.boards[cert.boards.length - 1].ref}`); go(`#/cert/${cert.id}/b/${cert.boards.length - 1}`);
}
// v0.34: copy this board, with its circuits and readings, to a certificate in another job.
export async function copyBoardToJobDialog(cert, b) {
  await flush();
  const [jobs, certs] = await Promise.all([db.all('jobs'), db.all('certs')]);
  const jname = Object.fromEntries(jobs.map((j) => [j.id, j.title || 'Job']));
  const list = certs.filter((c) => c.id !== cert.id && c.type !== 'MW' && Array.isArray(c.boards) && jname[c.jobId] && c.jobId !== cert.jobId)
    .sort((a, b2) => String(b2.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  if (!list.length) return modal('Copy to another job', h('p', {}, 'No other job has an EIC or EICR yet. Start one in the job you want, then come back and copy this board.'), [{ label: 'OK', value: true, cls: 'primary' }]);
  const to = h('select', { 'aria-label': 'Copy to' }, list.map((c) => h('option', { value: c.id }, `${jname[c.jobId]} \u2013 ${c.type} ${c.number || ''} (${(c.boards || []).length} board${(c.boards || []).length === 1 ? '' : 's'})`)));
  const keep = h('input', { type: 'checkbox', checked: true }); const keepB = h('input', { type: 'checkbox', checked: true });
  const ok = await modal('Copy to another job', h('div', {},
    h('p', { class: 'note' }, `Copies ${b.ref || 'this board'} with its ${b.circuits.length} circuit(s) into the certificate you pick. This board stays as it is.`),
    h('label', { class: 'f' }, h('span', {}, 'Copy to'), to),
    h('label', { class: 'check' }, keep, 'Keep the circuit test results'),
    h('label', { class: 'check' }, keepB, 'Keep the board\u2019s Zdb, PFC and confirmations')),
  [{ label: 'Cancel', value: false }, { label: 'Copy board', value: true, cls: 'primary' }]);
  if (!ok) return;
  const target = await db.get('certs', to.value); if (!target) return toast('That certificate has gone');
  const nb = copyBoardToCert(target, b, { keepResults: keep.checked, keepBoardTests: keepB.checked });
  target.updatedAt = new Date().toISOString(); target.version = (target.version || 0) + 1;
  await db.put('certs', target); if (target.jobId) await touchJob(target.jobId);
  toast(`Copied to ${jname[target.jobId]} as ${nb.ref}`);
  if (await confirmBox('Board copied', `${nb.ref} is now in ${jname[target.jobId]} (${target.type} ${target.number || ''}). Open it?`, 'Open it')) go(`#/cert/${target.id}/b/${target.boards.length - 1}`);
}
const nextRef = (cert) => { let n = cert.boards.length + 1; while (cert.boards.some((x) => x.ref === 'DB' + n)) n++; return 'DB' + n; };
// Copy one circuit: to this board or another one, readings optional.
async function copyCircuitDialog(cert, b, bi, ci, base) {
  const c = b.circuits[ci];
  const keep = h('input', { type: 'checkbox' });
  const to = cert.boards.length > 1 ? h('select', {}, cert.boards.map((x, i) => h('option', { value: i, selected: i === bi ? true : null }, (x.ref || 'Board ' + (i + 1)) + (i === bi ? ' (this board)' : '')))) : null;
  const ok = await modal(`Copy circuit ${c.num}`, h('div', {},
    h('p', { class: 'note' }, 'The copy keeps the device, cable and description. It goes straight after this one (or at the end of the other board).'),
    to ? h('label', { class: 'f' }, h('span', {}, 'Copy to'), to) : null,
    h('label', { class: 'check' }, keep, 'Keep the test results too')),
  [{ label: 'Cancel', value: false }, { label: 'Copy circuit', value: true, cls: 'primary' }]);
  if (!ok) return;
  const tb = to ? +to.value : bi; const tgt = cert.boards[tb];
  if (tb === bi) { b.circuits.splice(ci + 1, 0, copyCircuit(c, b.circuits.length + 1, { keepResults: keep.checked })); renumberIfSequential(b); changed(); toast(keep.checked ? 'Copied with readings' : 'Copied (readings left blank)'); go(`${base}/c/${ci + 1}`); }
  else { tgt.circuits.push(copyCircuit(c, tgt.circuits.length + 1, { keepResults: keep.checked })); changed(); toast(`Copied to ${tgt.ref}`); go(`#/cert/${cert.id}/b/${tb}/c/${tgt.circuits.length - 1}`); }
}
function addBoard(cert) { cert.boards.push(blankBoard(cert.boards.length + 1)); changed(); go(`#/cert/${cert.id}/b/${cert.boards.length - 1}`); }

// ---------- One board ----------
route(/^\/cert\/([^/]+)\/b\/(\d+)$/, async (id, bi) => {
  const cert = await openCert(id); if (!cert) return notFound('certificate');
  if (cert.type === 'MW') return notFound('board', { back: '#/cert/' + id, backLabel: 'Back to the certificate', title: 'A Minor Works has no boards', note: 'It covers one circuit, so there\u2019s no board schedule. The circuit\u2019s details are on the certificate.' });
  const b = cert.boards[+bi]; if (!b) return notFound('board', { back: '#/cert/' + id, backLabel: 'Back to the certificate', inWhat: 'this certificate' });
  const back = cert.boards.length > 1 ? `#/cert/${id}/boards` : '#/cert/' + id;
  // v0.47.0: an RCD main switch is the board's RCD: one set of boxes (the main switch's), copied into the board's
  if (liftBoardRcdToMain(cert, +bi).length + mirrorMainRcd(cert, +bi).length) changed();
  if (fillBoardRcd(b, isSpare)) changed(); // v0.35.2: older jobs pick up the board's RCD on MCB lines
  const tools = boardTools(cert, b, +bi);
  if (LAND.matches) return page(`${b.ref || 'Board'} · schedule of test results`, [boardLine(cert, +bi), wayOrderLine(cert, b), boardDetails(cert, b), tools, scheduleTable(cert, b, +bi),
    h('div', { class: 'btns' }, h('button', { class: 'btn small', onclick: () => copyBoardDialog(cert, b) }, 'Copy this board'), h('button', { class: 'btn small', onclick: () => copyBoardToJobDialog(cert, b) }, 'Copy to another job'))], { back, wide: true, sub: cert.number });
  page(b.ref || 'Board', [
    boardLine(cert, +bi),
    wayOrderLine(cert, b),
    tools, // v0.45 / v0.51.1: circuit list first so ways are quick to reach; Board details folds underneath
    circuitCards(cert, b, +bi),
    boardDetails(cert, b),
    h('div', { class: 'note', style: 'margin:4px 0 8px' }, 'Tip: turn the phone sideways to see the whole schedule as a table.'),
    h('div', { class: 'btns full' }, h('button', { class: 'btn', onclick: () => addBoard(cert) }, '+ Add another board'), h('button', { class: 'btn', onclick: () => copyBoardDialog(cert, b) }, 'Copy this board'), h('button', { class: 'btn', onclick: () => copyBoardToJobDialog(cert, b) }, 'Copy to another job'), cert.boards.length > 1 ? h('button', { class: 'btn warn', onclick: async () => { if (await confirmBox('Delete this board?', `${b.ref} and its ${b.circuits.length} circuits`, 'Delete', 'warn')) { cert.boards.splice(+bi, 1); changed(); go(`#/cert/${id}/boards`); } } }, 'Delete board') : null),
    h('div', { class: 'notice amber' }, CHECK_NOTE),
  ], { back, sub: cert.number });
});

const BD_OPEN = new Set();
function boardDetails(cert, b) {
  const F = (k, label, type = 'text') => field(b, { k, label, type: type });
  const rcdBox = boardRcdBox(cert, b);
  const sChips = cert.boards.indexOf(b) > 0 ? supplyChips(cert, b) : db1SupplyChips(b);
  // v0.45: open only on a new board (no circuits yet)
  // v0.50.0: stays open when the page redraws (e.g. after the RCD boxes change the circuit lines)
  // v0.51.1: once there are circuits, stay collapsed unless the user opened it (so the list stays in reach)
  const bk = b.id || cert.id + ':' + cert.boards.indexOf(b);
  const empty = !(b.circuits || []).length;
  return h('details', { class: 'card boarddetails', open: BD_OPEN.has(bk) || empty ? true : null, ontoggle: (e) => { if (e.target.open) BD_OPEN.add(bk); else BD_OPEN.delete(bk); } },
    h('summary', { style: 'font-weight:700' }, 'Board details', boardIs3ph(cert, b) ? h('span', { class: 'note' }, '  3-phase') : null, b.zdb ? h('span', { class: 'note' }, `  Zdb ${b.zdb} Ω · PFC ${b.ipf || '–'} kA`) : null),
    h('div', { style: 'margin-top:10px' },
      threePhaseBox(cert, b, bk),
      F('ref', 'DB reference'), F('location', 'Location'),
      sChips,
      field(b, { k: 'suppliedFrom', label: 'Supplied from' }, () => sChips && sChips.redraw && sChips.redraw()),
      h('div', { class: 'grid3' }, F('ocpdBs', 'Supplying device BS (EN)'), F('ocpdType', 'Type'), F('ocpdRating', 'Rating (A)', 'num')),
      h('div', { class: 'grid3' }, F('zdb', 'Zdb (Ω)', 'num'), F('ipf', 'PFC (Ipf, kA)', 'num'), F('maxDemand', 'Max demand (A)', 'num')),
      h('a', { class: 'btn small', href: `#/calc/fault/${cert.id}/${cert.boards.indexOf(b)}` }, 'Work out the PFC at a sub-board'),
      cert.boards.indexOf(b) > 0 ? boardEarthing(cert, b) : null,
      cert.boards.indexOf(b) > 0 ? boardMainSwitch(cert, b, () => rcdBox.redraw()) : msPointer(cert),
      h('div', { class: 'note', style: 'margin-top:12px' }, 'Other sources'), bidiTick(cert, b),
      spdGrid(cert, b),
      rcdBox,
      // v0.51.0: this board's continuation sheet (after its test results), e.g. vulnerable equipment, extra remarks
      field(b, { k: 'contNotes', label: 'Continuation sheet notes (optional)', type: 'area', placeholder: 'e.g. Equipment vulnerable to testing, readings that need more room than the Remarks box' }),
      h('p', { class: 'note' }, 'Anything here prints on a continuation sheet after this board\u2019s test results' + (boardIs3ph(cert, b) ? ', with the per-phase readings of its 3-phase circuits.' : '.'))));
}
// v0.51.0: 3-phase board: on by default when the supply is 3-phase; each circuit gets a phase (L1 / L2 / L3 / all three).
function threePhaseBox(cert, b, bk) {
  const on = boardIs3ph(cert, b); const n = phaseCounts(b);
  return h('div', { class: 'tpbox' },
    h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: on, onchange: (e) => { b.threePhase = e.target.checked; changed(); BD_OPEN.add(bk); render(); } }), h('span', {}, '3-phase board (circuits on L1 / L2 / L3)')),
    on ? h('div', { class: 'note tpcount' }, `Circuits on L1: ${n.L1} · L2: ${n.L2} · L3: ${n.L3}` + (n.TP ? ` (${n.TP} of them on all three phases)` : '') + (n.none ? ` · ${n.none} with no phase yet` : '') + '. Pick each circuit\u2019s phase on its page. Tick \u201cPhase sequence confirmed\u201d under Board checks when you\u2019ve checked it.') : null);
}
// v0.47.0: when the main switch is an RCD, its boxes are the board's RCD (no second set to fill in)
function boardRcdBox(cert, b) {
  const box = h('div'); const draw = () => fill(box, boardRcdInner(cert, b)); draw(); box.redraw = draw; return box;
}
function boardRcdInner(cert, b) {
  const bi = cert.boards.indexOf(b); const { o, pre } = mainAt(cert, bi);
  if (msIsRcdAt(pre)(o)) return h('div', { class: 'note msisrcd', style: 'margin-top:12px' }, h('b', {}, 'Board RCD: '), 'the main switch is this board\u2019s RCD, so its details are the ones under Main switch' + (bi === 0 ? ' (in ' : '.'), bi === 0 ? [h('a', { href: `#/cert/${cert.id}/s/parts` }, 'Earthing, bonding and main switch'), ').'] : null);
  return h('div', {}, h('div', { class: 'note' }, 'Main RCD of the board (if any)'), rcdGrid(b), rcdSplitBox(cert, b));
}
// v0.50.0: split-load and dual-RCD boards: which ways the board's RCD covers (optional b.rcdWays) and a second RCD
// (optional b.rcd2). The RCD boxes on each MCB / fuse line follow (auto only; typed boxes are never changed), and so
// do the verdicts, the PDF, the parts list and the diagram.
function rcdSplitBox(cert, b) {
  const box = h('div', { class: 'rcdsplit', style: 'margin-top:10px' }); let dirty = false;
  const apply = () => { let n = fillBoardRcd(b, isSpare); n += syncBoardS(b); if (n) dirty = true; changed(); };
  const out = () => { if (!dirty) return; setTimeout(() => { const a = document.activeElement; if (a && box.contains(a)) return; dirty = false; const y = scrollY; Promise.resolve(render()).then(() => setTimeout(() => scrollTo(0, y), 30)); }, 0); };
  box.addEventListener('focusout', out);
  const draw = () => {
    const two = !!b.rcd2;
    const nums = (b.circuits || []).filter((c) => c && !isSpare(c)).map((c) => String(c.num ?? '').trim()).filter(Boolean);
    fill(box,
      field(b, { k: 'rcdWays', label: 'RCD covers ways (blank = every way)', hint: 'For a split-load board, e.g. 1-6. Ways it doesn’t cover get N/A in their RCD boxes.' }, () => { apply(); redrawNote(); }),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: two, onchange: (e) => { if (e.target.checked) b.rcd2 = { rcdBs: b.rcdBs || '', rcdType: b.rcdType || '', rcdIdn: b.rcdIdn || '', rcdRating: b.rcdRating || '', ways: '' }; else delete b.rcd2; apply(); dirty = true; draw(); out(); } }), 'A second RCD on this board (dual-RCD board)'),
      two ? h('div', { class: 'rcd2' }, h('div', { class: 'grid2' },
        field(b, { k: 'rcd2.rcdBs', label: 'RCD 2 BS (EN)' }, apply), field(b, { k: 'rcd2.rcdType', label: 'RCD 2 type' }, apply),
        field(b, { k: 'rcd2.rcdIdn', label: 'RCD 2 IΔn (mA)', type: 'num' }, apply), field(b, { k: 'rcd2.rcdRating', label: 'RCD 2 rating (A)', type: 'num' }, apply)),
        field(b, { k: 'rcd2.ways', label: 'RCD 2 covers ways', hint: 'e.g. 7-12' }, () => { apply(); redrawNote(); })) : null,
      note);
    function redrawNote() { const two2 = !!b.rcd2; const a = parseWays(b.rcdWays), z = two2 ? parseWays(b.rcd2.ways) : null; const bo = a && z ? nums.filter((n) => a(n) && z(n)) : []; const no = noRcdWays(b, isSpare);
      const bd = (String(b.rcdWays ?? '').trim() && !a) || (two2 && String(b.rcd2.ways ?? '').trim() && !z);
      fill(note, bd ? h('div', { class: 'note warn' }, 'Type the ways as numbers and ranges, e.g. 1-6, 9.') : null,
        bo.length ? h('div', { class: 'note warn' }, `Way${bo.length === 1 ? '' : 's'} ${bo.join(', ')} ${bo.length === 1 ? 'is' : 'are'} on both RCDs: RCD 2 is used.`) : null,
        rcdCoverText(b) ? h('div', { class: 'note' }, rcdCoverFull(b, isSpare) + '.') : null); }
    redrawNote();
  };
  const note = h('div', { class: 'rcdcover' });
  draw(); return box;
}
// v0.47.0: a board can have its own TT earth (e.g. an outbuilding on an earth rod). Blank = same as the supply.
function boardEarthing(cert, b) {
  const box = h('div', { class: 'boardearth', style: 'margin:12px 0 4px' });
  const draw = () => { const tt = boardIsTT(b);
    const chip = (v, t) => h('button', { type: 'button', class: 'segb' + (tt === v ? ' on' : ''), 'aria-pressed': String(tt === v), style: 'flex:1 1 0;min-width:0;min-height:44px;padding:4px 4px;font-size:14px;font-weight:600;white-space:normal;line-height:1.15;border:0;' + (v ? 'border-left:1px solid var(--line);' : '') + (tt === v ? 'background:var(--brand,#2952ff);color:#fff' : 'background:transparent;color:inherit'),
      onclick: () => { if (tt === v) return; if (v) b.earthing = 'TT'; else delete b.earthing; changed(); draw(); } }, t);
    fill(box, h('div', { class: 'note', style: 'margin:0 0 4px' }, 'Earthing at this board'),
      h('div', { role: 'group', 'aria-label': 'Earthing at this board', style: 'display:flex;align-items:stretch;padding:0;border:1px solid var(--line);border-radius:10px;overflow:hidden' }, chip(false, 'Same as supply' + (cert.supply.earthing ? ' (' + cert.supply.earthing + ')' : '')), chip(true, 'TT (own earth electrode)')),
      tt ? h('div', { style: 'margin-top:8px' }, h('div', { class: 'grid2' }, field(b, { k: 'ra', label: 'Electrode RA (\u03a9)', type: 'num' }), field(b, { k: 'elType', label: 'Electrode type (rod, tape\u2026)' })), field(b, { k: 'elLocation', label: 'Electrode location' }),
        h('div', { class: 'note' }, 'Circuits here are checked to Table 41.5 (TT, with an RCD) and RA \u00d7 I\u0394n \u2264 50 V. It prints on the schedule, in section G and on the diagram.')) : null,
      tt || String(cert.supply.earthing || '').toUpperCase() === 'TT' ? upRcdChip(cert, b) : null); };
  draw(); return box;
}
// v0.49.0: one tap for "this TT board is protected by an RCD further up" (optional b.upRcd = true). The RCD is
// read from the circuit (or board) that feeds it, so Table 41.5 applies to its MCB lines with no RCD of their own.
function upRcdChip(cert, b) {
  const f = feedOf(cert, b); const on = b.upRcd === true; const up = upstreamRcd(cert, b);
  const where = f ? (f.circuitNum ? `${f.board.ref} circuit ${f.circuitNum}` : f.board.ref) : '';
  const btn = h('button', { type: 'button', class: 'btn small uprcd' + (on ? ' primary' : ''), 'aria-pressed': String(on), style: 'margin-top:10px', disabled: !f && !on ? true : null,
    onclick: () => { if (on) delete b.upRcd; else b.upRcd = true; changed(); render(); } }, (on ? '\u2713 ' : '') + (where ? `RCD upstream in ${where}` : 'RCD upstream'));
  const note = !f ? 'To use an RCD further up, pick the circuit that feeds this board under Supplied from (Sub-main).'
    : on && up ? `Uses the ${up.rcdIdn} mA RCD in ${up.where}: MCB lines here with no RCD of their own are checked to Table 41.5.`
    : on ? (f.circuitNum && !f.circuit ? `${f.board.ref} has no circuit ${f.circuitNum}: check Supplied from.` : `No RCD found on ${where}. Fill in its RCD there (or untick this).`)
    : 'Tap if an RCD further up (e.g. the sub-main\u2019s RCBO) protects this board.';
  return h('div', { class: 'uprcdbox' }, btn, h('div', { class: on && !up ? 'note warn' : 'note' }, note));
}

// v0.45.1: a later board's own main switch: the same boxes as DB1's (certificate section J), kept in board.main
function boardMainSwitch(cert, b, onRcd = () => {}) {
  const box = h('div', { class: 'boardms' }); const bi = cert.boards.indexOf(b);
  // v0.47.0: the RCD boxes here are the board's RCD: keep the board's copy in step (and its circuits)
  const sync = (k) => { if (mirrorMainRcd(cert, bi).length) { fillBoardRcd(b, isSpare); syncBoardS(b); } if (k === 'main.msIsRcd') { if (b.main && b.main.msIsRcd) mirrorMainRcd(cert, bi); onRcd(); } };
  const draw = () => fill(box, h('h3', { class: 'fhead' }, 'Main switch'), mainSwitchFields('main.').map((fd) => field(b, fd, (k, v, d) => { sync(k); if (d.redraw) draw(); })));
  draw(); return box;
}
// v0.45.2: board 1's main switch lives in the certificate: say so, with a link and a short summary
function msPointer(cert) {
  const s = mainSummary(cert, 'parts.');
  return h('div', { class: 'note msptr', style: 'margin-top:12px' }, h('b', {}, 'Main switch: '), s ? s + '. Entered in ' : 'not filled in yet. Add it in ', h('a', { href: `#/cert/${cert.id}/s/parts` }, 'Earthing, bonding and main switch'), '.');
}
// v0.46.0: Ring / Radial / Lights quick fill on a circuit's test results (only empty boxes unless you say so; Undo)
let lastQuick = null; // { c, undo, label } (the circuit object itself: old circuits may have no id)
function quickFillRow(c) {
  const run = async (kind) => {
    const plan = planQuick(c, kind); let replace = false;
    if (plan.clash.length || plan.ringClash) {
      const FL = (k) => (FIELD[k] ? FIELD[k].short : k);
      const lines = [...plan.clash.map((x) => `${FL(x.k)}: ${x.from} \u2192 ${x.to}`), ...(plan.ringClash ? [plan.ring ? 'Tick \u201cRing final circuit\u201d' : 'Untick \u201cRing final circuit\u201d (r1, rn, r2 then show N/A)'] : [])];
      const r = await modal(`${QUICK[kind]}: some boxes already have readings`, h('div', {}, h('p', { class: 'note' }, 'Empty boxes get filled either way. These already have something in them:'), h('ul', { class: 'qfclash' }, lines.map((t) => h('li', {}, t)))),
        [{ label: 'Cancel', value: null }, { label: 'Only empty boxes', value: 'empty' }, { label: 'Replace these too', value: 'all', cls: 'primary' }]);
      if (!r) return; replace = r === 'all';
    }
    const undo = applyQuick(c, plan, { replace });
    if (!undo.n && c.ring === undo.ring) { toast('Nothing to fill: those boxes already have readings'); return; }
    lastQuick = { c, undo, label: QUICK[kind] }; changed(); toast(`${QUICK[kind]}: filled ${undo.n} box${undo.n === 1 ? '' : 'es'}`); render();
  };
  const mine = lastQuick && lastQuick.c === c ? lastQuick : null;
  return h('div', { class: 'quickfill' }, h('div', { class: 'note' }, 'Quick fill the usual results (empty boxes only):'),
    h('div', { class: 'btns' }, Object.entries(QUICK).map(([k, t]) => h('button', { class: 'btn small', type: 'button', 'data-quick': k, onclick: () => run(k) }, t)),
      mine ? h('button', { class: 'btn small', type: 'button', id: 'quickundo', onclick: () => { undoQuick(c, mine.undo); lastQuick = null; changed(); toast('Quick fill undone'); render(); } }, 'Undo ' + mine.label) : null));
}
// v0.45.3: board 1's 'Supplied from' chips, same look as the other boards'. Straight from the meter unless
// 'Connector block' is tapped (board.supplyKind = 'tails', never guessed from the text). The text box is left as typed.
function db1SupplyChips(b) {
  const box = h('div', { class: 'supplychips db1', style: 'margin:4px 0 8px' });
  const draw = () => { const on = b.supplyKind === 'tails';
    const chip = (v, t) => h('button', { type: 'button', class: 'segb' + (on === v ? ' on' : ''), 'aria-pressed': String(on === v), style: 'flex:1 1 0;min-width:0;min-height:44px;padding:4px 4px;font-size:14px;font-weight:600;white-space:normal;line-height:1.15;border:0;' + (v ? 'border-left:1px solid var(--line);' : '') + (on === v ? 'background:var(--brand,#2952ff);color:#fff' : 'background:transparent;color:inherit'),
      onclick: () => { if (v) b.supplyKind = 'tails'; else delete b.supplyKind; changed(); draw(); } }, t);
    fill(box, [h('div', { class: 'note', style: 'margin:0 0 4px' }, 'Supplied from'),
      h('div', { role: 'group', 'aria-label': 'Supplied from', style: 'display:flex;align-items:stretch;padding:0;border:1px solid var(--line);border-radius:10px;overflow:hidden' }, chip(false, 'Meter'), chip(true, 'Meter via connector block'))]); };
  draw(); return box;
}
// v0.43.3: one-tap 'Supplied from' for an extra board (optional board.supplyKind; the text field still works)
function supplyChips(cert, b) {
  const box = h('div', { class: 'supplychips', style: 'margin:4px 0 8px' });
  const setText = (t) => { b.suppliedFrom = t; const lab = box.nextElementSibling; const inp = lab && lab.querySelector('input'); if (inp) inp.value = t; };
  const draw = () => { const k = supplyKindOf(b) || (feedInfo(cert.boards, cert.boards.indexOf(b)).state === 'ok' ? 'submain' : '');
    const chip = (v, t) => h('button', { type: 'button', class: 'segb' + (k === v ? ' on' : ''), 'aria-pressed': String(k === v), style: 'flex:1 1 0;min-width:0;min-height:44px;padding:4px 4px;font-size:14px;font-weight:600;white-space:normal;line-height:1.15;border:0;' + (v !== 'tails' ? 'border-left:1px solid var(--line);' : '') + (k === v ? 'background:var(--brand,#2952ff);color:#fff' : 'background:transparent;color:inherit'),
      onclick: () => { b.supplyKind = v; if (v === 'tails') setText('Meter tail connector block'); else if (v === 'switchfuse') setText('Switch fuse / isolator'); else if (supplyKindOf({ suppliedFrom: b.suppliedFrom }) || !b.suppliedFrom) setText(''); changed(); draw(); } }, t);
    // v0.50.0: a board + circuit picker. It writes the plain "DB1 circuit 9" text (nothing new is stored), and the
    // typed text is read the same way as the checks and diagram (feed.js), so "DB1/9" or "DB 1 - 9" still work.
    const bi = cert.boards.indexOf(b);
    const pf = parseFeed(b.suppliedFrom, cert.boards, bi);
    const others = cert.boards.map((x, i) => [x, i]).filter(([x, i]) => i !== bi && x).flatMap(([x, i]) => [[feedText(x.ref, ''), `${x.ref} (the board, not one circuit)`, i, ''],
      ...(x.circuits || []).filter((c) => c && String(c.num ?? '').trim()).map((c) => [feedText(x.ref, c.num), `${x.ref} \u00b7 ${c.num} ${c.desc || ''}`.trim(), i, String(c.num).trim()])]);
    const isSel = (fi, num) => !!pf && pf.bi === fi && pf.circuitNum.toLowerCase() === num.toLowerCase();
    const typed = String(b.suppliedFrom || '').trim();
    const fc = pf ? feedCircuit(cert.boards, pf) : undefined;
    const reads = !typed || supplyKindOf({ suppliedFrom: typed }) === 'tails' || supplyKindOf({ suppliedFrom: typed }) === 'switchfuse' ? null
      : !pf ? h('div', { class: 'note warn feedreads' }, `\u2018${typed}\u2019 isn\u2019t a board on this certificate. Pick the board and circuit, or type e.g. \u201cDB1 circuit 9\u201d.`)
      : pf.circuitNum && !fc ? h('div', { class: 'note warn feedreads' }, `${pf.ref} has no circuit ${pf.circuitNum}: pick the circuit that feeds this board.`)
      : h('div', { class: 'note feedreads' }, `Reads as ${feedText(pf.ref, pf.circuitNum)}${fc && fc.desc ? ' (' + fc.desc + ')' : ''}.`);
    fill(box, [h('div', { class: 'note', style: 'margin:0 0 4px' }, 'Supplied from'),
      h('div', { role: 'group', 'aria-label': 'Supplied from', style: 'display:flex;align-items:stretch;padding:0;border:1px solid var(--line);border-radius:10px;overflow:hidden' }, chip('tails', 'Connector block'), chip('switchfuse', 'Switch fuse'), chip('submain', 'Sub-main')),
      k === 'submain' || pf ? h('label', { class: 'f', style: 'margin-top:6px' }, h('span', {}, 'Which board and circuit feed it'), h('select', { class: 'feedpick', 'aria-label': 'Which board and circuit feed this board', onchange: (e) => { const o = others[+e.target.value]; if (!o) return; b.supplyKind = 'submain'; setText(o[0]); changed(); draw(); } },
        [h('option', { value: '' }, pf ? 'Choose\u2026' : 'Choose\u2026'), ...others.map(([, t, fi, num], n) => h('option', { value: String(n), selected: isSel(fi, num) ? true : null }, t))])) : null,
      reads]); };
  box.redraw = () => draw();
  draw(); return box;
}

// v0.32: "Fed by battery / PV / generator" on the board, and the bidirectional reminder.
function bidiTick(cert, b) {
  const box = h('div'); const draw = () => fill(box, bidiBox(cert, () => boardFedBySource(b), () => bidiCircuits(b)));
  const t = h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!b.fedBySource, onchange: (e) => { b.fedBySource = e.target.checked; changed(); draw(); } }), 'Fed by battery / PV / generator');
  draw(); return h('div', {}, t, box);
}
function bidiBox(cert, fed, targets) {
  if (!fed()) return null;
  if (cert.type !== 'MW' && targets) { // v0.34: the note goes in the affected circuits' Remarks
    const list = targets(); const done = bidiRemarksDone(list); const n = list.length;
    const box = h('div', { class: 'notice amber bidi' },
      h('div', {}, h('b', {}, 'Bidirectional devices: '), 'this is fed by a battery, PV or generator. Confirm the protective devices are suitable for bidirectional operation (Reg 530.3.201) and note it in the circuit Remarks.'),
      done ? h('div', { class: 'note', style: 'margin-top:6px' }, '\u2713 Note is in the Remarks' + (n > 1 ? ` of all ${n} circuits.` : '.')) : h('button', { class: 'btn small', style: 'margin-top:8px', onclick: () => { list.forEach(addBidiRemark); changed(); { const y = scrollY; Promise.resolve(render()).then(() => setTimeout(() => scrollTo(0, y), 30)); } toast(n > 1 ? `Note added to the Remarks of ${n} circuits` : 'Note added to the Remarks'); fill(box, h('div', {}, h('b', {}, 'Bidirectional devices: '), 'note added to the Remarks' + (n > 1 ? ` of circuits ${list.map((c) => c.num).join(', ')}.` : '.'))); } }, n > 1 ? `Add note to ${n} circuits\u2019 Remarks` : 'Add note to Remarks'));
    return box;
  }
  const k = bidiTarget(cert); const done = hasBidiNote(get(cert, k));
  const box = h('div', { class: 'notice amber bidi' },
    h('div', {}, h('b', {}, 'Bidirectional devices: '), 'this is fed by a battery, PV or generator. Confirm the protective devices are suitable for bidirectional operation (Reg 530.3.201) and note it in the comments.'),
    done ? h('div', { class: 'note', style: 'margin-top:6px' }, '\u2713 Note is in the comments.') : h('button', { class: 'btn small', style: 'margin-top:8px', onclick: () => { set(cert, k, addBidiNote(get(cert, k))); changed(); toast('Note added to the comments'); fill(box, h('div', {}, h('b', {}, 'Bidirectional devices: '), 'note added to the comments.')); } }, 'Add note'));
  return box;
}
// v0.31.2: SPD boxes: N/A fills/ticks the blank others; a real value clears them.
function spdGrid(cert, b) {
  const els = {};
  const nofit = h('div', { class: 'note spdnone' }, 'No SPD fitted: SPD boxes set to N/A. Untick N/A to show them.');
  const hasObs = sectionsFor(cert.type).some((x) => x.special === 'observations');
  const hide = () => { const off = spdHidden(b); for (const x of SPD_HIDE) if (els[x]) els[x].style.display = off ? 'none' : ''; nofit.style.display = off ? '' : 'none'; };
  const on = (k) => { for (const x of spdGroupChanged(b, k)) { const i = els[x] && els[x].querySelector('input'); if (i) { if (i.type === 'checkbox') i.checked = !!b[x]; else i.value = b[x] ?? ''; } } const r = spdObservation(cert, b, db.newId, hasObs); if (r) { changed(); toast(r === 'added' ? 'SPD not operational: added to observations (C2, change it if needed)' : 'SPD observation removed'); } hide(); };
  const S = (k, label, type = 'text') => (els[k] = field(b, { k, label, type }, on));
  const box = h('div', {},
    h('div', { class: 'note', style: 'margin-top:12px' }, 'Board checks'), h('div', { class: 'grid2' }, F0(b, 'polOk', 'Correct polarity confirmed'), F0(b, 'phaseSeq', 'Phase sequence confirmed')),
    h('div', { class: 'note' }, 'SPD type'), h('div', { class: 'grid2' }, S('spdT1', 'T1', 'check'), S('spdT2', 'T2', 'check'), S('spdT3', 'T3', 'check'), S('spdNA', 'N/A', 'check')),
    nofit, S('spdDevice', 'SPD protective device (e.g. B32 MCB)'),
    hasObs ? h('div', { class: 'grid2' }, S('spdOk', 'SPD operational status confirmed', 'check'), S('spdNotOp', 'Not operational', 'check')) : S('spdOk', 'SPD operational status confirmed', 'check')); // v0.45: full width when it's on its own
  hide(); return box;
}
const F0 = (b, k, label) => field(b, { k, label, type: 'check' });
// v0.35.2: RCD type picker: waveform (AC / A / F / B) plus S for time-delayed, saved as e.g. 'A S'.
function rcdTypeChips(get, set) {
  const box = h('div', { class: 'chips rcdtypechips' });
  const draw = () => { const p = parseRcdType(get());
    fill(box, ...WAVES.map((w) => h('button', { type: 'button', class: 'chip' + (p.wave === w ? ' on' : ''), onclick: () => { if (p.wave === w) return; set(formatRcdType(w, p.s)); draw(); } }, w)), // v0.47.0: the chosen type stays chosen
      h('button', { type: 'button', class: 'chip' + (p.s ? ' on' : ''), title: 'Time-delayed (S-type)', onclick: () => { set(formatRcdType(p.wave, !p.s)); draw(); } }, 'S (time-delayed)')); };
  draw(); box.redraw = draw; return box;
}
// v0.31: N/A in one main RCD box fills the blank others; a real value clears them.
function rcdGrid(b) {
  const els = {}; let dirty = false;
  const on = (k) => { if (fillBoardRcd(b, isSpare)) { changed(); dirty = true; } if (syncBoardS(b)) { changed(); dirty = true; } for (const x of rcdGroupChanged(b, k)) { const i = els[x] && els[x].querySelector('input'); if (i) i.value = b[x] ?? ''; } if (chips) chips.redraw(); };
  let chips = null;
  const R = (k, label, type = 'text') => (els[k] = field(b, { k, label, type }, on));
  // the circuit lines redraw once you leave the RCD boxes (not while typing)
  const out = () => { if (!dirty) return; setTimeout(() => { const a = document.activeElement; if (a && g.contains(a)) return; dirty = false; const y = scrollY; Promise.resolve(render()).then(() => setTimeout(() => scrollTo(0, y), 30)); }, 0); };
  const g = h('div', { class: 'grid2', onfocusout: out }, R('rcdBs', 'RCD BS (EN)'), R('rcdType', 'RCD type'), R('rcdIdn', 'IΔn (mA)', 'num'), R('rcdRating', 'Rating (A)', 'num'));
  chips = rcdTypeChips(() => b.rcdType, (v) => { b.rcdType = v; const i = els.rcdType && els.rcdType.querySelector('input'); if (i) i.value = v; changed(); on('rcdType'); dirty = true; out(); });
  return h('div', {}, g, chips);
}
function boardTools(cert, b, bi) {
  const bulk = (k, v, label) => h('button', { class: 'btn small', onclick: () => { let n = 0; for (const c of b.circuits) if (!isSpare(c) && !c[k]) { c[k] = v; n++; } changed(); toast(`${label}: filled ${n}`); render(); } }, label);
  return h('div', {},
    b.circuits.length ? h('a', { class: 'btn primary bigtest', href: `#/cert/${cert.id}/b/${bi}/t/r1r2` }, h('span', { class: 'bigtop' }, withIcon('gauge', 'Test across circuits')), h('span', { class: 'bigsub' }, 'One test at a time, every circuit in a list')) : null,
    h('div', { class: 'btns' },
      h('button', { class: 'btn primary small', onclick: () => addCircuit(cert, b, bi) }, '+ Circuit'),
      h('a', { class: 'btn small', href: `#/cert/${cert.id}/b/${bi}/scan` }, 'Scan board'),
      b.circuits.length ? h('button', { class: 'btn small', onclick: () => markSpareDialog(b) }, 'Mark ways spare…') : null,
      ),
    // v0.45: only once there are circuits, and labelled for what they do
    b.circuits.length ? h('div', { class: 'fillempty' }, h('div', { class: 'note' }, 'Fill the empty boxes on every circuit:'),
      h('div', { class: 'btns' }, bulk('irLL', '>999', 'IR L-L >999'), bulk('irLE', '>999', 'IR L-E >999'), bulk('pol', '✓', 'Polarity ✓'), bulk('rcdBtn', '✓', 'RCD button ✓'), bulk('afddBtn', 'N/A', 'AFDD N/A'), bulk('irV', '500', 'Test V 500'))) : null);
}

// v0.31: tick several ways and mark them all spare in one go.
async function markSpareDialog(b) {
  const pick = new Set();
  const body = h('div', { class: 'list sparepick' }, b.circuits.map((c) => isSpare(c) ? null : h('label', { class: 'row check' }, h('input', { type: 'checkbox', onchange: (e) => { if (e.target.checked) pick.add(c.id); else pick.delete(c.id); } }), h('span', {}, `${c.num}  ${c.desc || 'No description'}`))));
  const ok = await modal('Mark ways spare', h('div', {}, h('p', { class: 'note' }, 'Tick the ways to mark spare. Nothing you’ve typed is wiped; the empty boxes show N/A.'), body), [{ label: 'Cancel', value: false }, { label: 'Mark spare', value: true, cls: 'primary' }]);
  if (!ok || !pick.size) return;
  let k = 0; for (const c of b.circuits) if (pick.has(c.id)) { const was = isSpare(c); Object.assign(c, makeSpare(c)); descChanged(c, was); k++; }
  changed(); toast(`Marked ${k} way${k === 1 ? '' : 's'} spare`); render();
}
async function addCircuit(cert, b, bi, open = true) {
  const n = b.circuits.length + 1;
  const r = await modal('Add a circuit', h('div', {}, h('p', { class: 'note' }, 'Pick a template to fill the circuit details (you can change anything), or start blank.'),
    h('div', { class: 'list' }, TEMPLATES.map((t, i) => h('button', { class: 'row', onclick: () => { document.querySelector('.modal-bg').remove(); done(applyTemplate(blankCircuit(n), t)); } }, h('div', { class: 'main' }, h('div', { class: 't' }, t.name), h('div', { class: 's' }, `${t.type || ''}${t.rating} A ${deviceById(t.device).label.split(' ')[0]} · ${t.live}/${t.cpc || '–'} mm²`)))))),
  [{ label: 'Blank', value: 'blank' }, { label: 'Spare way', value: 'spare' }]);
  if (r === 'blank') done(blankCircuit(n)); else if (r === 'spare') { const c = makeSpare(blankCircuit(n)); descChanged(c, false); done(c); }
  function done(c) { b.circuits.push(c); changed(); if (open && !LAND.matches && !c.spare) go(`#/cert/${cert.id}/b/${bi}/c/${b.circuits.length - 1}`); else render(); }
}

function summary(c, res) {
  const r = (k, label) => h('div', { class: (res.flags[k] || {}).level || '' }, label, h('b', {}, c[k] || '–'));
  return h('div', { class: 'rd' }, r('r1r2', 'R1+R2'), r('irLE', 'IR L-E'), r('zs', 'Zs'), r('rcdMs', 'RCD ms'));
}
// v0.11: select mode on a board — tick circuits, then apply a preset or set boxes on all of them.
const SEL = { board: null, ids: new Set() };
async function applyDialog(cert, b) {
  const picked = b.circuits.filter((c) => SEL.ids.has(c.id)); if (!picked.length) return toast('Tick some circuits first');
  const list = presets.shown(await presets.load());
  let choice = null; const vals = {};
  const chips = h('div', { class: 'chips presets' }, list.map((p) => h('button', { class: 'chip', type: 'button', onclick: (e) => { choice = p; chips.querySelectorAll('.chip').forEach((x) => x.classList.remove('on')); e.currentTarget.classList.add('on'); } }, p.name)));
  const body = h('div', { class: 'applydlg' },
    h('p', { class: 'note' }, `${picked.length} circuit${picked.length > 1 ? 's' : ''} ticked: ${picked.map((c) => c.num).join(', ')}.`),
    h('div', { class: 'phd' }, 'Use a device preset'), list.length ? chips : h('p', { class: 'note' }, 'No presets yet.'),
    h('div', { class: 'phd' }, 'Or set these boxes (blank = leave as it is)'),
    h('div', { class: 'grid2' }, presets.BULK_FIELDS.map(([k, label]) => h('label', { class: 'f' }, h('span', {}, label), h('input', { 'data-k': k, inputmode: ['rating', 'bka', 'rcdIdn', 'rcdRating', 'live', 'cpc'].includes(k) ? 'decimal' : null, oninput: (e) => { vals[k] = e.target.value.trim(); } })))));
  const go1 = await modal('Apply to ticked circuits', body, [{ label: 'Cancel', value: false }, { label: 'Apply', value: true, cls: 'primary' }]);
  if (!go1) return;
  const fields = {};
  if (choice) Object.assign(fields, choice.fields);
  for (const [k, v] of Object.entries(vals)) if (v) fields[k] = v;
  if (!Object.keys(fields).length) return toast('Nothing chosen, nothing changed');
  const clash = picked.map((c) => [c, presets.wouldOverwrite(c, fields)]).filter(([, ks]) => ks.length);
  let mode = 'all';
  if (clash.length) {
    const names = Object.fromEntries(presets.BULK_FIELDS.concat([['device', 'Device'], ['rcdS', 'S-type']]));
    mode = await modal('Overwrite what\u2019s there?', h('div', {}, h('p', {}, `${clash.length} of the ticked circuits already have something different in these boxes:`),
      h('ul', { class: 'clashes' }, clash.slice(0, 8).map(([c, ks]) => h('li', {}, h('b', {}, `${c.num} ${c.desc || ''}: `), ks.map((k) => `${names[k] || k} ${c[k] === true ? 'on' : c[k]} \u2192 ${fields[k] === true ? 'on' : fields[k] === false || fields[k] === '' ? 'blank' : fields[k]}`).join(', '))), clash.length > 8 ? h('li', {}, `…and ${clash.length - 8} more`) : null)),
      [{ label: 'Cancel', value: null }, { label: 'Only fill empty boxes', value: 'empty' }, { label: 'Overwrite', value: 'all', cls: 'warn' }]);
    if (!mode) return;
  }
  const n = presets.bulkApply(picked, fields, mode);
  if (choice) await presets.used(choice.id);
  changed(); SEL.ids.clear(); SEL.board = null;
  toast(`Updated ${n} box${n === 1 ? '' : 'es'} on ${picked.length} circuit${picked.length > 1 ? 's' : ''}`, 3500); render();
}
function selectBar(cert, b) {
  const n = b.circuits.filter((c) => SEL.ids.has(c.id)).length;
  return h('div', { class: 'selbar' },
    h('span', { class: 'seln' }, `${n} ticked`),
    h('button', { class: 'btn small', onclick: () => { b.circuits.forEach((c) => { if (!presets.skipByDefault(c)) SEL.ids.add(c.id); }); render(); } }, 'Select all'),
    n ? h('button', { class: 'btn small', onclick: () => { SEL.ids.clear(); render(); } }, 'Clear') : null,
    n ? h('button', { class: 'btn small', onclick: () => { let k = 0; for (const c of b.circuits) if (SEL.ids.has(c.id) && !isSpare(c)) { const was = isSpare(c); Object.assign(c, makeSpare(c)); descChanged(c, was); k++; } changed(); SEL.ids.clear(); SEL.board = null; toast(`Marked ${k} way${k === 1 ? '' : 's'} spare`); render(); } }, 'Mark spare') : null,
    h('button', { class: 'btn small primary', disabled: n ? null : true, onclick: () => applyDialog(cert, b) }, 'Apply…'),
    h('button', { class: 'btn small', onclick: () => { SEL.board = null; SEL.ids.clear(); render(); } }, 'Done'));
}
function circuitCards(cert, b, bi) {
  if (!b.circuits.length) return h('div', { class: 'empty' }, 'No circuits yet. Tap “+ Circuit”, or scan the board.');
  if (!b.id) b.id = 'b' + Math.random().toString(36).slice(2, 9);
  b.circuits.forEach((c) => { if (!c.id) c.id = 'c' + Math.random().toString(36).slice(2, 9); });
  const selecting = SEL.board === b.id;
  return h('div', {}, selecting ? selectBar(cert, b) : h('div', { class: 'btns' }, h('button', { class: 'btn small', onclick: () => { SEL.board = b.id; SEL.ids.clear(); render(); } }, 'Select circuits to change together')), b.circuits.map((c, ci) => {
    const res = checkCircuit(c, ctxFor(cert, b));
    const cls = isSpare(c) ? 'spare' : res.worst || (c.zs ? 'ok' : '');
    const dev = isSpare(c) ? spareLine(c, (deviceById(c.device) || {}).label ? deviceById(c.device).label.split(' ')[0] : (c.bs || '')) : `${ocpdShort(c, true)} ${devShortLabel(deviceById(c.device) || deviceFromBs(c.bs)) || c.bs || ''} · ${c.live || '–'}/${c.cpc || '–'} mm²${res.maxZs != null ? ` · max Zs ${res.maxZs}` : ''}`;
    const tick = selecting ? h('input', { type: 'checkbox', class: 'seltick', checked: SEL.ids.has(c.id) ? true : null, 'aria-label': 'Tick circuit ' + c.num, onclick: (e) => e.stopPropagation(), onchange: (e) => { if (e.target.checked) SEL.ids.add(c.id); else SEL.ids.delete(c.id); render(); } }) : null;
    return h(selecting ? 'label' : 'a', { class: 'ccard ' + cls + (selecting ? ' selecting' + (SEL.ids.has(c.id) ? ' ticked' : '') : ''), href: selecting ? null : `#/cert/${cert.id}/b/${bi}/c/${ci}` },
      h('div', { class: 'hd' }, tick, h('span', { class: 'no' }, numLabel(cert, b, c)), h('span', { class: 'ds' }, c.desc || 'No description'), res.worst ? h('span', { class: 'pill ' + res.worst }, res.worst === 'red' ? 'Check' : 'Look') : null),
      h('div', { class: 'dv' }, dev), isSpare(c) ? null : summary(c, res),
      res.worst ? h('div', { class: 'note', style: 'margin-top:4px;color:' + (res.worst === 'red' ? '#c62828' : '#a86a00') }, Object.values(res.flags).find((f) => f.level === res.worst).msg) : null);
  }));
}

// ---------- One circuit (portrait) ----------
route(/^\/cert\/([^/]+)\/b\/(\d+)\/c\/(\d+)$/, async (id, bi, ci) => {
  const cert = await openCert(id); if (!cert) return notFound('certificate');
  const b = cert.boards[+bi]; if (cert.type === 'MW' || !b) return notFound('board', { back: '#/cert/' + id, backLabel: 'Back to the certificate', inWhat: 'this certificate' });
  const c = b.circuits[+ci]; if (!c) return notFound('circuit', { back: `#/cert/${id}/b/${bi}`, backLabel: `Back to ${b.ref || 'the board'}`, inWhat: b.ref || 'this board' });
  const base = `#/cert/${id}/b/${bi}`;
  circuitEditor({ cert, c, ctx: () => ctxFor(cert, b), back: base, title: `Circuit ${numLabel(cert, b, c)}`,
    prev: +ci > 0 ? `${base}/c/${+ci - 1}` : null, next: +ci < b.circuits.length - 1 ? `${base}/c/${+ci + 1}` : null,
    extra: [
      h('button', { class: 'btn small', title: 'Device, cable and method go to the next way (not the description or test results)', onclick: () => { const ni = copyToNextWay(b.circuits, +ci); changed(); toast('Copied to way ' + b.circuits[ni].num); go(`${base}/c/${ni}`); } }, 'Copy to next way'),
      h('button', { class: 'btn small', onclick: () => { { const was = isSpare(c); Object.assign(c, makeSpare(c)); descChanged(c, was); } changed(); render(); } }, 'SPARE / N/A'),
    ],
    more: [
      h('button', { class: 'btn small', onclick: () => copyCircuitDialog(cert, b, +bi, +ci, base) }, 'Copy circuit'),
      h('button', { class: 'btn small', onclick: async () => { const t = await pickTemplate(); if (t) { Object.assign(c, applyTemplate(c, t)); changed(); render(); } } }, 'Template'),
      h('button', { class: 'btn small warn', onclick: async () => { if (await askDelete(b, +ci)) go(base); } }, withIcon('trash', 'Delete')),
    ] });
});
route(/^\/cert\/([^/]+)\/mwc$/, async (id) => {
  const cert = await openCert(id); if (!cert) return notFound('certificate');
  circuitEditor({ cert, c: cert.mw.circuit, ctx: () => ({ earthing: cert.mw.earthing, zdb: cert.mw.zdb }), back: `#/cert/${id}/s/mwC`, title: 'Minor works circuit', mw: true,
    extra: [h('button', { class: 'btn small', onclick: async () => { const t = await pickTemplate(); if (t) { Object.assign(cert.mw.circuit, applyTemplate(cert.mw.circuit, t)); changed(); render(); } } }, 'Template')] });
});
// v0.12: confirm then delete one circuit (later sequential numbers move down one).
async function askDelete(b, ci) {
  const c = b.circuits[ci]; const k = laterSequential(b, ci);
  const what = [c.desc, c.zs ? 'its test results' : ''].filter(Boolean).join(' and ');
  const msg = (what ? `This removes ${what}. ` : '') + (k ? `Circuit${k > 1 ? 's' : ''} ${+c.num + 1}${k > 1 ? '\u2013' + (+c.num + k) : ''} will be renumbered down one.` : '');
  if (!(await confirmBox(`Delete circuit ${c.num || ci + 1}?`, msg, 'Delete', 'warn'))) return false;
  deleteCircuitAt(b, ci); changed(); toast(`Circuit ${c.num || ci + 1} deleted`); return true;
}
function renumberIfSequential(b) { if (b.circuits.every((c, i) => !c.num || /^\d+$/.test(c.num))) b.circuits.forEach((c, i) => (c.num = String(i + 1))); }
async function pickTemplate() {
  let chosen = null;
  await modal('Circuit template', h('div', { class: 'list' }, TEMPLATES.map((t) => h('button', { class: 'row', onclick: () => { chosen = t; document.querySelector('.modal-bg').remove(); } }, h('div', { class: 'main' }, h('div', { class: 't' }, t.name))))), [{ label: 'Cancel', value: null }]);
  return chosen;
}

// v0.11: leaving a circuit page remembers its device combination as a preset (if new).
// v0.45: only on a real leave (the next page may already have drawn), and quietly: no pop-up.
let leaving = null;
function leaveCircuit(now) {
  const L = leaving; if (!L || L.hash === now) return; leaving = null;
  (async () => { const l = await presets.load(); const r = presets.remember(l, L.c); if (r.added) await presets.save(l); })().catch(() => {});
}
addEventListener('hashchange', () => leaveCircuit(location.hash));
function presetPicker(c, after, cert) {
  const autoFillOcpd = (x) => autoFill0(x, { board: boardOf(cert, x) });
  const box = h('div', { class: 'presetbox' });
  const draw = async () => {
    const list = presets.shown(await presets.load()); const cur = c.noDevice ? null : presets.presetFrom(c); const k = cur && presets.keyOf(cur);
    const match = k && list.find((p) => presets.keyOf(p.fields) === k);
    box.style.display = list.length || cur ? '' : 'none';
    fill(box, h('div', { class: 'phd' }, h('span', {}, 'Device presets'), list.length ? h('a', { href: '#/settings/presets', class: 'note' }, 'Manage') : null),
      list.length ? h('div', { class: 'chips presets' }, list.slice(0, 12).map((p) => h('button', { class: 'chip' + (match && match.id === p.id ? ' on' : ''), type: 'button', title: 'Fill the device boxes', onclick: async () => {
        const ch = presets.applyPreset(c, p); for (const k of Object.keys(c.autoF || {})) if (k in (p.fields || {}) && !(presets.RCD_KEYS.includes(k) && !presets.ownRcd(p.fields))) delete c.autoF[k]; if (!presets.ownRcd(p.fields)) presets.releaseUpstreamRcd(c, p.fields); ch.push(...autoFillOcpd(c)); await presets.used(p.id); changed(); toast(ch.length ? `Filled the device from \u201c${p.name}\u201d (cable and readings left alone)` : 'Already set like that'); after(); } }, p.name)))
        : null,
      cur && !match ? h('div', { class: 'note presetauto' }, 'This device is saved as a preset when you leave the circuit. ', h('button', { class: 'linkbtn savepreset', type: 'button', onclick: async () => { const l = await presets.load(); const r = presets.remember(l, c); if (r.deleted) { const p = l.find((x) => presets.keyOf(x.fields) === k); Object.assign(p, { deleted: false, updatedAt: new Date().toISOString(), uses: 1 }); } await presets.save(l); draw(); } }, 'Save now'))
        : cur && match ? h('div', { class: 'note presetsaved' }, '\u2713 Saved as a preset') : null);
  };
  draw(); box.redraw = draw; return box;
}
// v0.47.0: 'Which RCD' on a board with two (or more) of the same RCD (split load): RCD 1 / RCD 2 / RCD 3.
// Optional c.rcdNo; blank = the only one. Shown on MCB / fuse lines with RCD details.
function whichRcd(cert, c) {
  const box = h('div', { class: 'whichrcd' });
  const draw = () => { const d = deviceById(c.device) || deviceFromBs(c.bs); const b = boardOf(cert, c);
    const realIdn = String(c.rcdIdn ?? '').trim() && !/^n\/?a$/i.test(String(c.rcdIdn).trim());
    const many = b && (b.circuits || []).filter((x) => { const dx = deviceById(x.device) || deviceFromBs(x.bs); return !(dx && dx.rcd) && String(x.rcdIdn ?? '').trim() && !/^n\/?a$/i.test(String(x.rcdIdn).trim()); }).length > 1;
    if ((d && d.rcd) || !realIdn || (!many && boardHasRcd(b) && !String(c.rcdNo || '').trim())) return fill(box); // shown on boards with RCCBs in them
    const cur = String(c.rcdNo || '').trim();
    fill(box, h('div', { class: 'note', style: 'margin:8px 0 4px' }, 'Which RCD (split-load board with two the same)'),
      h('div', { class: 'chips' }, [['', 'Only one'], ['1', 'RCD 1'], ['2', 'RCD 2'], ['3', 'RCD 3']].map(([v, t]) => h('button', { type: 'button', class: 'chip' + (cur === v ? ' on' : ''), 'aria-pressed': String(cur === v), onclick: () => { if (cur === v) return; if (v) { c.rcdNo = v; typed(c, 'rcdNo'); } else delete c.rcdNo; changed(); draw(); } }, t)))); };
  draw(); box.redraw = draw; return box;
}
// v0.47.0: EV charger (722) and battery (Chapter 57) prompts: chips that write the line into Remarks.
function notePrompts(cert, c, after) {
  const box = h('div');
  const draw = () => {
    const parts = [];
    if (isEvCircuit(c)) {
      const miss = evMissing(c, boardCtx(cert, boardOf(cert, c)).earthing);
      parts.push(h('div', { class: 'notice ' + (miss.length ? 'amber' : 'info') + ' evnotes' }, h('div', {}, h('b', {}, 'EV charger (Section 722): '), miss.length ? 'say how ' + [miss.includes('dc') ? 'DC faults are covered (722.531.3.101)' : '', miss.includes('pen') ? 'an open PEN is covered on PME (722.411.4.1)' : ''].filter(Boolean).join(' and ') + '. Tap to add it to Remarks.' : '\u2713 DC fault and PEN protection noted.'),
        h('div', { class: 'chips', style: 'margin-top:6px' }, EV_NOTES.map((n) => h('button', { type: 'button', class: 'chip' + (c.remarks && String(c.remarks).includes(n.text) ? ' on' : ''), onclick: () => { if (noteDone(c, n) && String(c.remarks || '').includes(n.text)) return; if (!noteDone(c, n)) { addNote(c, n); toast('Added to Remarks'); } after(); draw(); } }, n.label)))));
    }
    const bat = isBatteryCircuit(c) || (circuitFedBySource(c) && ((cert.otherSources || []).some((o) => /battery/i.test(o.type || ''))));
    if (bat) parts.push(h('div', { class: 'notice info battnotes' }, h('div', {}, h('b', {}, 'Battery (BS 7671 A4:2026, Chapter 57): '), 'tap to add to Remarks.'),
      h('div', { class: 'chips', style: 'margin-top:6px' }, GEN_NOTES.map((n) => h('button', { type: 'button', class: 'chip' + (noteDone(c, n) ? ' on' : ''), onclick: () => { if (noteDone(c, n)) return; addNote(c, n); toast('Added to Remarks'); after(); draw(); } }, n.label)))));
    fill(box, parts);
  };
  draw(); box.redraw = draw; return box;
}
const isAutoBs = (c) => !String(c.bs || '').trim() || !!(c.autoF && c.autoF.bs === c.bs) || !!deviceFromBs(c.bs); // a standard number is replaced by the new device's
function rcdHint(c, cert) {
  const parts = [];
  if (isEvCircuit(c)) parts.push('EV charger: Type B RCBO, or Type A with a 6 mA RDC-DD (Section 722).');
  const d = String((c && c.desc) || '').toLowerCase();
  if (pointKind(c) === 'socket') {
    parts.push(/outdoor|garden|outside|garage|external|patio|caravan/.test(d)
      ? 'Outdoor-capable sockets: Type A (or F / B), not Type AC.'
      : 'Type A is the usual pick for socket circuits that may supply outdoor equipment.');
  }
  const idn = Number(String((c && c.rcdIdn) || '').replace(',', '.'));
  if (idn >= 100) parts.push('S-type (time-delayed) if this RCD is upstream of a 30 mA device.');
  else if (idn === 30 || String((c && c.rcdIdn) || '') === '30') {
    const b = (cert && cert.boards || []).find((x) => (x.circuits || []).includes(c));
    if (b && String(b.rcdIdn || '') && Number(b.rcdIdn) > 30) parts.push('The board’s upstream RCD should be S-type (time-delayed) ahead of this 30 mA device.');
  }
  return parts;
}
function spurEditor(c, after) {
  const box = h('div', { class: 'spurlist', 'data-spurs': '1' });
  const draw = () => {
    const list = circuitSpurList(c);
    const tot = diagramPointTotal(c);
    const pc = pointCount(c);
    const named = namedLoadKind(c);
    const note = roomPointsNote(c);
    const rows = list.map((s) => h('div', { class: 'spurrow', 'data-sid': s.id },
      h('label', { class: 'f' }, h('span', {}, 'Device'), h('select', { onchange: (e) => { updateSpur(c, s.id, { device: e.target.value }); if (!spurNeedsLoad(e.target.value)) updateSpur(c, s.id, { load: '' }); changed(); draw(); after(); } },
        SPUR_DEVICES.map(([k, lab]) => h('option', { value: k, selected: s.device === k ? true : null }, lab)))),
      spurNeedsLoad(s.device) ? h('label', { class: 'f' }, h('span', {}, 'It feeds'), h('select', { 'data-spurload': '1', onchange: (e) => { updateSpur(c, s.id, { load: e.target.value }); changed(); draw(); after(); } },
        h('option', { value: '' }, '— pick —'), spurLoadsFor(s.device).map(([k, lab]) => h('option', { value: k, selected: s.load === k ? true : null }, lab)))) : null,
      spurNeedsLoad(s.device) && s.load === 'other' ? h('label', { class: 'f' }, h('span', {}, 'Named'), h('input', { value: s.other || '', placeholder: 'e.g. gate motor', onchange: (e) => { updateSpur(c, s.id, { other: e.target.value }); changed(); after(); } })) : null,
      // v0.48: an FCU/SFCU (v0.48.1: or a DP switch) can sit in the ring/radial itself (cable through it), not only on a spur
      canSitInRing(s.device) ? h('label', { class: 'f' }, h('span', {}, 'Where'), h('select', { 'data-spurplace': '1', onchange: (e) => { updateSpur(c, s.id, { place: e.target.value }); changed(); draw(); after(); } },
        h('option', { value: '', selected: !spurInRing(s) ? true : null }, 'Spur off a socket/JB'),
        h('option', { value: 'in', selected: spurInRing(s) ? true : null }, isRingC(c) ? 'In the ring' : 'In the radial'))) : null,
      spurInRing(s) ? h('label', { class: 'f' }, h('span', {}, 'Position'), h('select', { 'data-spurafter': '1', onchange: (e) => { updateSpur(c, s.id, { after: e.target.value }); changed(); draw(); after(); } },
        spurAfterOptions(c).map((o) => h('option', { value: o.value, selected: (s.after || '') === o.value ? true : null }, o.label))))
        : h('label', { class: 'f' }, h('span', {}, 'From'), h('select', { onchange: (e) => { updateSpur(c, s.id, { from: e.target.value }); changed(); draw(); after(); } },
        spurFromOptions(c).map((o) => h('option', { value: o.value, selected: (s.from || '') === o.value ? true : null }, o.label)))),
      h('button', { class: 'btn tiny', type: 'button', 'aria-label': 'Remove this spur', onclick: () => { removeSpur(c, s.id); changed(); draw(); after(); } }, 'Remove'),
      h('p', { class: 'note' }, spurLabel(s, c))));
    const hints = [];
    if (note) hints.push(h('p', { class: 'note' }, note));
    if (tot > 0 && (!pc.known || pc.n !== tot)) hints.push(h('div', { class: 'btns' }, h('button', { class: 'btn small', type: 'button', onclick: () => { setPointsToDiagramTotal(c); changed(); draw(); after(); } }, 'Set points to ' + tot)));
    if (named && !pc.known) hints.push(h('div', { class: 'btns' }, h('button', { class: 'btn small', type: 'button', 'data-drawnamed': '1', onclick: () => { c.points = '1'; changed(); draw(); after(); } }, 'Draw 1 × ' + (KIND_ONE[named] || named))));
    fill(box,
      h('div', { class: 'phd' }, h('span', {}, 'Spurs on this circuit')),
      h('p', { class: 'note' }, 'Each spur is its own item: pick the device, then what it feeds. The spur is taken from a socket on the ring or radial (or a junction box). An FCU or DP switch can instead sit in the ring or radial itself. A DP switch can feed any socket (single or double, switched or not, outdoor) or an appliance. Points served is left as you set it — use the button if you want the count to follow.'),
      rows,
      h('button', { class: 'btn small', type: 'button', 'data-addspur': '1', onclick: () => { addSpur(c, { device: 'socket' }); changed(); draw(); after(); } }, '+ Add a spur'),
      hints);
  };
  draw(); box.redraw = draw; return box;
}
function circuitEditor({ cert, c, ctx, back, title, prev, next, extra = [], more = [], mw = false }) {
  const autoFillOcpd = (x) => autoFill0(x, { board: boardOf(cert, x) });
  leaveCircuit(location.hash); leaving = { c, hash: location.hash };
  // v0.35.2: type chips; an S type ticks the S-type box (unless that tick was set by hand)
  // v0.45: one S-type control. The S chip sets the type ('A S') and the S-type flag (rcdS) together;
  // an older circuit with only the flag ticked shows the chip on.
  const cTypeChips = rcdTypeChips(() => (c.rcdS && !isSType(c.rcdType) ? formatRcdType(parseRcdType(c.rcdType).wave, true) : c.rcdType), (v) => { c.rcdType = v; typed(c, 'rcdType'); if (inputs.rcdType) inputs.rcdType.value = v; c.rcdS = isSType(v); typed(c, 'rcdS'); changed(); refresh(); });
  const typeTyped = () => { if (!!c.rcdS !== isSType(c.rcdType)) { c.rcdS = isSType(c.rcdType); typed(c, 'rcdS'); } cTypeChips.redraw(); };
  const pBox = presetPicker(c, () => render(), cert); let wrBox = null, npBox = null; // v0.47.0
  const flagEls = {}; const inputs = {};
  const noDevBox = h('div');
  // v0.50.0 (EICR): a red reading here can be recorded as an observation in one tap (prefilled, code editable)
  const obsBox = h('div', { class: 'obsfromred' });
  const drawObs = (res) => { if (mw || cert.type !== 'EICR') return fill(obsBox); const b = boardOf(cert, c); const bi = cert.boards.indexOf(b);
    const reds = Object.entries(res.flags || {}).filter(([, f]) => f && f.level === 'red').map(([field, f]) => obsSuggestion({ cert, b, bi, c, field, flag: f })).filter(Boolean);
    fill(obsBox, reds.length ? h('div', { class: 'notice red', style: 'margin-top:10px' }, h('div', {}, h('b', {}, 'Outside the limits. '), 'On an EICR, record it as an observation:'),
      reds.map((o) => hasObsFor(cert, o.src) ? h('div', { class: 'note' }, '\u2713 In the observations: ' + o.text.split(':')[0])
        : h('div', { class: 'btns', style: 'margin-top:6px' }, h('button', { class: 'btn small', type: 'button', onclick: async () => { if (await addObsDialog(cert, o)) drawObs(checkCircuit(c, ctx())); } }, `+ Add as observation (${o.code}): ${o.text.split(':')[0]}`)))) : null); };
  const limBox = h('div', { class: 'limit' });
  let updHint = () => {};
  const setHead = () => {
    if (mw) return;
    const t = `Circuit ${numLabel(cert, boardOf(cert, c), c)}`;
    const h1 = document.querySelector('header.top h1'); if (!h1) return;
    const node = [...h1.childNodes].find((n) => n.nodeType === 3);
    if (node) node.textContent = t;
  };
  const refresh = () => {
    updHint();
    setHead();
    const res = checkCircuit(c, ctx()); drawObs(res);
    for (const [k, el] of Object.entries(flagEls)) {
      const f = res.flags[k]; el.wrap.className = 'fld ' + (f ? f.level : ''); el.msg.textContent = f ? f.msg : '';
    }
    const lim = limitZs(c, ctx());
    document.querySelectorAll('select[data-k]').forEach((sel) => { const o = sel.querySelector('.pick0'); if (o) o.textContent = autoNA(c, sel.dataset.k) ? 'N/A' : '— pick —'; sel.classList.toggle('autona', autoNA(c, sel.dataset.k)); });
    for (const [k, el] of Object.entries(inputs)) if (document.activeElement !== el && String(el.value) !== String(c[k] ?? '')) el.value = c[k] ?? ''; // v0.33.1: show values filled by the device picker
    for (const [k, el] of Object.entries(inputs)) { const na = autoNA(c, k); el.placeholder = na ? 'N/A' : ''; el.classList.toggle('autona', na); }
    fill(noDevBox, isSpare(c) ? h('label', { class: 'check nodev' }, h('input', { type: 'checkbox', checked: !!c.noDevice, onchange: (e) => { applyNoDevice(c, e.target.checked); changed(); drawDev(); refresh(); } }), 'No device fitted (the whole row shows N/A, still editable by hand)') : null);
    if (pBox.redraw) pBox.redraw(); if (wrBox && wrBox.redraw) wrBox.redraw(); if (npBox && npBox.redraw) npBox.redraw();
    fill(limBox, isSpare(c) ? 'Spare way: no limits apply.' : lim.value != null ? h('span', {}, 'Max Zs ', h('b', {}, fmtZs(lim.value) + ' Ω'), res.cold != null ? ` · 80% (cold reading) ${res.cold.toFixed(2)} Ω` : '', h('br'), h('span', { class: 'note' }, lim.source)) : 'Pick the device and rating to see the maximum Zs.');
  };
  const inp = (k, opts = {}) => {
    const fd = FIELD[k] || { label: opts.label, k };
    const input = h('input', { value: c[k] ?? '', inputmode: fd.num ? 'decimal' : null, oninput: (e) => { const was = isSpare(c); c[k] = e.target.value; typed(c, k); if (k === 'bs') { const d = deviceFromBs(c.bs); if (d) c.device = d.id; } if (k === 'bs' || k === 'rating') autoFillOcpd(c); if (k === 'rcdType') typeTyped(); if (k === 'desc' && descChanged(c, was) && inputs.irV) inputs.irV.value = c.irV ?? ''; changed(); refresh(); } });
    inputs[k] = input;
    const quick = [];
    if (k === 'irLL' || k === 'irLE') quick.push('>999');
    if (isTick(k)) quick.push('✓', '✗');
    if (fd.test || ['rcdBs', 'rcdType', 'rcdIdn', 'rcdRating', 'bka', 'points'].includes(k)) quick.push('N/A');
    const msg = h('div', { class: 'msg' });
    const wrap = h('div', { class: 'fld' }, h('div', { class: 'lab' }, h('span', {}, opts.label || fd.label), fd.col ? h('span', { class: 'col' }, 'col ' + fd.col) : null),
      h('div', { class: 'inrow' }, input, quick.map((q) => h('button', { class: 'q', onclick: () => { c[k] = c[k] === q ? '' : q; typed(c, k); input.value = c[k]; if (k === 'rcdType') cTypeChips.redraw(); changed(); refresh(); } }, q))), msg);
    flagEls[k] = { wrap, msg }; return wrap;
  };
  // Device chooser: fills BS (EN), offers types and ratings from the tables.
  const devBox = h('div'); let devMoreOpen = false; let askRcd = false; // v0.47.0: RCBO -> MCB with no board RCD: ask
  const drawDev = () => {
    const d = deviceById(c.device) || deviceFromBs(c.bs);
    if (d && c.device !== d.id) c.device = d.id;
    const ratings = d ? (ratingsFor(d.id, c.type).length ? ratingsFor(d.id, c.type) : ratingsFor(d.id)) : [];
    fill(devBox, 
      h('label', { class: 'f' }, h('span', {}, 'Protective device'), h('select', { disabled: c.noDevice ? true : null, title: c.noDevice ? 'Untick \u201cNo device fitted\u201d to pick a device' : null, onchange: (e) => { const nd = deviceById(e.target.value); if (!nd) return; const od = deviceById(c.device) || deviceFromBs(c.bs); releaseRcboRcd(c, od, nd); c.device = nd.id; askRcd = !!(od && od.rcd && !nd.rcd) && !boardHasRcd(boardOf(cert, c)); if (isAutoBs(c)) c.bs = nd.bs; if (nd.types.length && !nd.types.includes(c.type)) c.type = nd.types.length === 1 ? nd.types[0] : nd.types[0]; autoFillOcpd(c); changed(); drawDev(); refresh(); } },
        c.noDevice ? h('option', { value: '', selected: true }, 'N/A (no device fitted)') : h('option', { value: '' }, '— pick —'), c.noDevice ? null : DEVICES.map((x) => h('option', { value: x.id, selected: d && d.id === x.id ? true : null }, x.label)))), // v0.49.0: a spare with no device shows N/A, as the PDF does
      d && d.types.length > 1 ? h('div', { class: 'f', style: 'margin-bottom:10px' }, h('span', { class: 'note' }, 'Type (col 9)'), h('div', { class: 'chips' }, [['N/A', 'N/A'], ...d.types.map((t) => [t, t])].map(([v, lab]) => h('button', { class: 'chip' + ((v === 'N/A' ? autoNA(c, 'type') || /^n\/?a$/i.test(String(c.type || '')) : !autoNA(c, 'type') && c.type === v) ? ' on' : ''), type: 'button', onclick: () => { c.type = v; typed(c, 'type'); if (c.noDevice) c.noDevAuto = { ...(c.noDevAuto || {}) }; autoFillOcpd(c); changed(); drawDev(); refresh(); } }, lab)))) : null,
      ratings.length ? h('div', { class: 'f', style: 'margin-bottom:10px' }, h('span', { class: 'note' }, 'Rating, A (col 10)'), h('div', { class: 'chips' }, [['N/A', 'N/A'], ...ratings.map((r) => [String(r), String(r)])].map(([v, lab]) => h('button', { class: 'chip' + ((v === 'N/A' ? autoNA(c, 'rating') || /^n\/?a$/i.test(String(c.rating || '')) : !autoNA(c, 'rating') && String(c.rating) === v) ? ' on' : ''), type: 'button', onclick: () => { c.rating = v; typed(c, 'rating'); if (c.noDevice) c.noDevAuto = { ...(c.noDevAuto || {}) }; autoFillOcpd(c); changed(); drawDev(); refresh(); } }, lab)))) : inp('rating'),
      d && d.adj ? h('label', { class: 'f' }, h('span', {}, d.adj === 'mpcb' ? 'Magnetic trip, A (MPCB: about 13 × the top of the dial)' : 'Magnetic setting Im / Ii, A (MCCB: e.g. 10 × Ir)'), h('input', { inputmode: 'decimal', 'aria-label': 'Magnetic trip setting', value: c.im || '', oninput: (e) => { c.im = e.target.value.trim(); changed(); refresh(); } }), h('div', { class: 'note imnote' }, c.im ? `Max Zs = 230 × 0.95 ÷ ${c.im} A. Check the maker\u2019s setting.` : 'Gives the max Zs and the adiabatic check. Leave blank to type your own max Zs below.')) : null,
      // v0.25: optional MCCB earth fault settings (LSIG). When Ig is in, max Zs uses Ig.
      d && d.adj === 'mccb' ? [h('div', { class: 'grid2' },
        h('label', { class: 'f' }, h('span', {}, 'Earth fault setting Ig, A (optional)'), h('input', { inputmode: 'decimal', 'aria-label': 'Earth fault setting Ig', value: c.ig || '', oninput: (e) => { c.ig = e.target.value.trim(); changed(); refresh(); } })),
        h('label', { class: 'f' }, h('span', {}, 'Earth fault time tg, s (optional)'), h('input', { inputmode: 'decimal', 'aria-label': 'Earth fault time tg', value: c.tg || '', oninput: (e) => { c.tg = e.target.value.trim(); changed(); refresh(); } }))),
        h('div', { class: 'note imnote' }, c.ig ? `Earth faults trip on Ig, so max Zs = 230 × 0.95 ÷ ${c.ig} A (not Im).` : 'Only for MCCBs with earth fault protection (LSIG, the G setting). Leave blank if it hasn\u2019t got one.')] : null,
      h('div', { class: 'grid2' }, inp('bs'), inp('bka')),
      askRcd ? h('div', { class: 'notice amber askrcd' }, h('div', {}, h('b', {}, 'Is this MCB on an RCD? '), 'The RCBO\u2019s own RCD details were taken off.'),
        h('div', { class: 'btns', style: 'margin-top:6px' }, h('button', { class: 'btn small', type: 'button', onclick: () => { for (const k of ['rcdBs', 'rcdType', 'rcdIdn', 'rcdRating']) { c[k] = 'N/A'; typed(c, k); } c.rcdS = false; askRcd = false; changed(); drawDev(); refresh(); } }, 'No RCD: N/A'),
          boardOf(cert, c) ? h('button', { class: 'btn small', type: 'button', onclick: () => { askRcd = false; drawDev(); const r = document.querySelector('.rcdgrp input'); if (r) { r.scrollIntoView({ block: 'center' }); r.focus(); } } }, 'Yes: fill in its RCD') : null)) : null,
      limBox,
      // v0.45: rarely changed, so folded (opens by itself when something's set)
      h('details', { class: 'more devmore', open: devMoreOpen || Number(c.time) >= 5 || String(c.maxZsOverride || '').trim() ? true : null, ontoggle: (e) => { devMoreOpen = e.target.open; } },
        h('summary', {}, 'Disconnection time, own max Zs' + (Number(c.time) >= 5 ? ' · 5 s' : '') + (String(c.maxZsOverride || '').trim() ? ' · own ' + c.maxZsOverride + ' Ω' : '')),
        h('div', { class: 'f', style: 'margin:8px 0 10px' }, h('span', { class: 'note' }, 'Disconnection time'), h('div', { class: 'chips' }, [0.4, 5].map((t) => h('button', { class: 'chip' + (Number(c.time || 0.4) === t ? ' on' : ''), onclick: () => { c.time = t; changed(); drawDev(); refresh(); } }, t + ' s' + (t === 5 ? ' (distribution / >63 A)' : ' (final ≤63 A)'))))),
        h('label', { class: 'f' }, h('span', {}, 'Your own max Zs (e.g. maker\u2019s figure) — leave blank to use the table'), h('input', { inputmode: 'decimal', value: c.maxZsOverride || '', oninput: (e) => { c.maxZsOverride = e.target.value; changed(); refresh(); } }))));
  };
  drawDev();
  // Cable: type + size fill live and CPC; wiring type (col 3) and reference method (col 4) as drop-downs.
  const cableBox = h('div');
  const drawCable = () => {
    const pick = CABLE_PICKS[c.cable];
    const size = pick && c.cableSize != null ? String(c.cableSize) : '';
    const codeSel = (k, list, label, col) => {
      const known = list.some(([code]) => code === String(c[k] || ''));
      return h('div', { class: 'fld' }, h('div', { class: 'lab' }, h('span', {}, label), h('span', { class: 'col' }, 'col ' + col)),
        h('select', { 'aria-label': label, 'data-k': k, onchange: (e) => { c[k] = e.target.value === '__other' ? (known ? '' : c[k]) : e.target.value; changed(); drawCable(); refresh(); } },
          h('option', { value: '', class: 'pick0' }, autoNA(c, k) ? 'N/A' : '— pick —'), list.map(([code, name]) => h('option', { value: code, selected: String(c[k] || '') === code ? true : null }, `${code} – ${name}`)),
          !known && c[k] ? h('option', { value: c[k], selected: true }, `${c[k]} (as entered)`) : null));
    };
    const hintBox = h('div');
    updHint = () => {
    const hint = [];
    if (pick && pick.warn && pick.warn[size]) hint.push(h('div', { class: 'notice amber' }, pick.warn[size]));
    if (pick && pick.cpc === 'armour') hint.push(h('p', { class: 'note' }, '⚠ CPC is the steel armour: R1+R2 uses maker’s armour resistance (check your cable’s data sheet), and the armour must pass the adiabatic check (543.1.3).'));
    const cab = cableCheck(c);
    if (cab && cab.msg && !cab.level) hint.push(h('p', { class: 'note' }, cab.msg));
    const pc = pick && CABLES[pick.calc]; const len = lengthFromR1R2({ r1r2: c.r1r2, live: Number(c.live), cpc: pick && pick.cpc === 'armour' ? 'armour' : Number(c.cpc), cores: (pick && pick.cores) || (pc && pc.cores) || 2, rTable: pc && pc.rTable, ring: isRingLike(c) });
    if (len) hint.push(h('p', { class: 'note' }, `Your R1+R2 of ${c.r1r2} Ω is about ${len} m of this cable (at 20 °C)${isRingLike(c) ? ', as a ring (measured R1+R2 is a quarter of the loop)' : ''}.`));
    const ad = circuitAdiabatic(c, ctx());
    if (ad && ad.ok) hint.push(h('div', { class: 'resline ' + (ad.pass ? 'ok' : ad.pass === false ? 'bad' : 'na') }, h('b', {}, ad.pass ? '✓' : ad.pass === false ? '!' : '–'),
      h('div', {}, h('div', {}, `Adiabatic (543.1.3): CPC needs ${ad.smin} mm², it\u2019s ${ad.cpc} mm²`), h('div', { class: 'note' }, `Fault ${Math.round(ad.ifault)} A at Zs ${c.zs} Ω. ${ad.how} k ${ad.k} (${ad.kLabel}). S = √(${ad.i2t} A²s) ÷ ${ad.k}.${ad.armourNote || ''}`))));
    else if (ad && !ad.ok && ad.error && /Zs/.test(ad.error) && !/Need/.test(ad.error)) hint.push(h('p', { class: 'note' }, 'Adiabatic: ' + ad.error));
    fill(hintBox, hint);
    drawRing();
    };
    updHint();
    fill(cableBox,
      h('div', { class: 'grid2' },
        h('label', { class: 'f' }, h('span', {}, 'Cable'), h('select', { 'aria-label': 'Cable type', onchange: (e) => { c.cable = e.target.value; const p = CABLE_PICKS[c.cable]; if (p && !(String(c.cableSize) in p.sizes)) c.cableSize = ''; if (p && p.wiring && (!c.wiring || WIRING_TYPES.some(([w]) => w === c.wiring))) c.wiring = p.wiring; applyCable(c); changed(); drawCable(); refresh(); } },
          h('option', { value: '' }, '— type in sizes below —'), Object.entries(CABLE_PICKS).map(([k, p]) => h('option', { value: k, selected: c.cable === k ? true : null }, p.label)))),
        pick ? h('label', { class: 'f' }, h('span', {}, 'Size'), h('select', { 'aria-label': 'Cable size', onchange: (e) => { c.cableSize = e.target.value; applyCable(c); changed(); drawCable(); refresh(); } },
          h('option', { value: '' }, '— size —'), Object.entries(pick.sizes).map(([sz, cp]) => h('option', { value: sz, selected: size === sz ? true : null }, `${sz} mm²` + (cp === 'armour' ? ' + armour' : cp === 'none' ? ' (no CPC)' : ` / ${cp} mm² CPC`))))) : h('span')),
      h('div', { class: 'grid2' }, inp('live'), inp('cpc')),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: isRingLike(c), onchange: (e) => { c.ring = e.target.checked; changed(); drawCable(); refresh(); } }), 'Ring final circuit', h('span', { class: 'note' }, ' (shows the ring tests)')),
      codeSel('wiring', WIRING_TYPES, 'Type of wiring', 3), codeSel('ref', refMethodsFor(c), 'Reference method', 4),
      h('details', { class: 'fold more', 'data-factors': '1', open: [c.ambient, c.grouped, c.ci, c.i2t].some((x) => x != null && String(x).trim() !== '') ? true : null },
        h('summary', {}, 'Correction factors and maker I²t (optional)'),
        h('div', { class: 'foldin' },
          h('p', { class: 'note' }, 'Leave these blank and the schedule compares In to the tabulated It. Put a temperature, grouping or Ci in and it checks Iz after factors, the same way as the Check calculator.'),
          h('div', { class: 'grid2' },
            h('label', { class: 'f' }, h('span', {}, 'Hottest air around it'), h('select', { 'aria-label': 'Ambient temperature', onchange: (e) => { c.ambient = e.target.value; changed(); drawCable(); refresh(); } },
              h('option', { value: '' }, '— 30 °C (no factor) —'), AMBIENTS.map((n) => h('option', { value: String(n), selected: String(c.ambient || '') === String(n) ? true : null }, n + ' °C')))),
            h('label', { class: 'f' }, h('span', {}, 'Circuits grouped (including this one)'), h('input', { inputmode: 'decimal', value: c.grouped ?? '', placeholder: '1', onchange: (e) => { c.grouped = e.target.value.trim(); changed(); drawCable(); refresh(); } }))),
          h('label', { class: 'f' }, h('span', {}, 'Grouped how'), h('select', { disabled: !(Number(String(c.grouped || '').replace(',', '.')) > 1) || null, onchange: (e) => { c.grouping = e.target.value; changed(); drawCable(); refresh(); } },
            GROUPINGS.map(([k, lab]) => h('option', { value: k, selected: (c.grouping || 'bunched') === k ? true : null }, lab)))),
          h('label', { class: 'f' }, h('span', {}, 'Thermal insulation (Ci)'), h('select', { onchange: (e) => { c.ci = e.target.value; changed(); drawCable(); refresh(); } },
            h('option', { value: '' }, '— none (Ci 1.0) —'), CI_OPTIONS.map(([k, lab]) => h('option', { value: k, selected: String(c.ci || '') === String(k) ? true : null }, lab)))),
          h('label', { class: 'f' }, h('span', {}, 'Maker’s I²t (optional)'), h('input', { inputmode: 'decimal', value: c.i2t ?? '', placeholder: 'A²s', onchange: (e) => { c.i2t = e.target.value.trim(); changed(); drawCable(); refresh(); } }), h('span', { class: 'help' }, 'Leave blank for the app’s conservative let-through. If you put the breaker’s I²t in, the adiabatic check uses that.')))),
      hintBox);
  };
  // Ring final: r1 / rn / r2 boxes and the end-to-end check, only when ticked.
  const ringInputs = h('div', { class: 'grid3' }, inp('r1'), inp('rn'), inp('r2'));
  const ringBox = h('div');
  function drawRing() {
    const on = isRingLike(c);
    ringInputs.style.display = on ? '' : 'none';
    const hidden = !on && ['r1', 'rn', 'r2'].some((k) => String(c[k] || '').trim());
    if (!on) { fill(ringBox, hidden ? h('p', { class: 'note' }, `Ring readings hidden (r1 ${c.r1 || '–'}, rn ${c.rn || '–'}, r2 ${c.r2 || '–'}). Tick “Ring final circuit” to see them.`)
      : h('div', { class: 'grid3 ringna' }, ['r1', 'rn', 'r2'].map((k) => h('label', { class: 'f' }, h('span', {}, FIELD[k].short), h('input', { class: 'autona', placeholder: 'N/A', disabled: true, 'aria-label': FIELD[k].short + ': N/A, not a ring' })))),
        hidden ? null : h('p', { class: 'note' }, 'Not a ring final circuit, so r1, rn and r2 show and print N/A. Tick “Ring final circuit” to fill them in.')); return; }
    const rc = ringCheck(c, ctx());
    fill(ringBox, h('div', { class: 'ringchk' }, h('div', { class: 'ringhd' }, 'Ring final check'),
      rc.empty ? h('p', { class: 'note' }, 'Enter the end-to-end readings r1, rn and r2 and the app checks the ring.') :
      rc.items.map((it) => h('div', { class: 'resline ' + (it.pass === true ? 'ok' : it.pass === false ? 'bad' : 'na') }, h('b', {}, it.pass === true ? '✓' : it.pass === false ? '!' : '•'), h('div', {}, h('div', {}, it.text), it.sub ? h('div', { class: 'note' }, it.sub) : null))),
      h('p', { class: 'note' }, 'Rules of thumb from IET Guidance Note 3, not regulations.')));
  }
  drawCable();
  let rec = null;
  const mic = voiceSupported() ? h('button', { class: 'btn small', onclick: (e) => {
    const btn = e.currentTarget; if (rec) { rec.stop(); return; }
    btn.textContent = '● Listening…';
    rec = listen({ onResult: (said, vals) => {
      const keys = Object.keys(vals).filter((k) => !k.startsWith('_'));
      for (const k of keys) c[k] = vals[k];
      if (keys.length) { changed(); toast(`Heard “${said}” → ${keys.map((k) => (FIELD[k] ? FIELD[k].short : k) + ' ' + vals[k]).join(', ')}`, 4000); render(); }
      else toast(`Heard “${said}” — didn\u2019t spot a reading. Try “Zs nought point four two”.`, 4000);
      if (vals._next && next) go(next);
    }, onEnd: () => { rec = null; btn.textContent = 'Say readings'; }, onError: (err) => toast(err.message) });
  } }, 'Say readings') : null;
  const sect = (t, ...kids) => h('div', { class: 'card' }, h('h2', {}, t), kids);
  // v0.51.0: on a 3-phase board: which phase, and per-phase readings for a 3-phase circuit
  const bd = mw ? null : boardOf(cert, c); const on3 = !mw && boardIs3ph(cert, bd);
  const phBox = h('div'); const phReadBox = h('div');
  const drawPh = () => fill(phBox, on3 ? h('div', { class: 'f phasepick', style: 'margin-bottom:10px' }, h('span', { class: 'note' }, 'Phase (3-phase board)'),
    h('div', { class: 'chips' }, PHASES.map(([v, lab]) => h('button', { type: 'button', class: 'chip' + (c.ph === v ? ' on' : ''), 'aria-pressed': String(c.ph === v), onclick: () => { c.ph = c.ph === v ? '' : v; changed(); drawPh(); drawPhRead(); setHead(); } }, lab))),
    c.ph ? h('p', { class: 'note phprint' }, `Prints as ${numLabel(cert, bd, c)} (way number on its phase).`) : h('p', { class: 'note phprint' }, 'Pick a phase and it prints as way + phase, e.g. 1L1.')) : null);
  const drawPhRead = () => fill(phReadBox, on3 && isTP(c) ? h('div', { class: 'rcdgrp phread' }, h('div', { class: 'phd' }, h('span', {}, 'Per phase (3-phase circuit)')),
    PH_READ.map(([k, lab]) => h('div', { class: 'grid3' }, ['L1', 'L2', 'L3'].map((p) => h('label', { class: 'f' }, h('span', {}, `${lab} ${p} (\u03a9)`),
      h('input', { value: c[k + p] ?? '', inputmode: 'decimal', 'aria-label': `${lab} ${p}`, oninput: (e) => { c[k + p] = e.target.value; applyPhaseMax(c, k); changed(); refresh(); } }))))),
    h('p', { class: 'note' }, 'The highest of the three fills the schedule\u2019s (R1 + R2) and Zs boxes. All three print on the board\u2019s continuation sheet.')) : null);
  drawPh(); drawPhRead();
  const hasAfdd = ['afddBs', 'afddType', 'afddRating'].some((k) => String(c[k] || '').trim());
  page(title, h('div', { class: 'circuitpage' },
    h('div', { class: 'circuit-scroll' },
    // v0.45: the two most used buttons, the rest under "More"
    h('div', { class: 'btns circtools' }, extra,
      (more.length || mic) ? h('details', { class: 'more circmore' }, h('summary', {}, 'More'),
        h('div', { class: 'btns' }, more, mic),
        mic ? h('p', { class: 'note voicenote' }, 'Voice entry uses Google\u2019s speech service: what you say is sent to Google to turn it into text. Typing never leaves this device.') : null) : null),
    // v0.14: the RCD boxes (cols 13-16) sit with the protective device, before the cable.
    sect('Circuit details', h('div', { class: 'grid2' }, inp('num'), inp('points')), phBox, inp('desc'), noDevBox, pBox, devBox,
      h('div', { class: 'rcdgrp' }, h('div', { class: 'phd' }, h('span', {}, 'RCD (if any)')),
        h('div', { class: 'grid2' }, inp('rcdBs'), inp('rcdType'), inp('rcdIdn'), inp('rcdRating')), cTypeChips, rcdHint(c, cert).map((tx) => h('p', { class: 'note rcdhint' }, tx)), mw ? null : (wrBox = whichRcd(cert, c))),
      // v0.32: optional AFDD details (printed on the Minor Works form, which has the boxes). v0.45: folded.
      h('details', { class: 'rcdgrp more afddmore', open: hasAfdd ? true : null }, h('summary', { class: 'phd' }, h('span', {}, 'AFDD (if any)')),
        h('div', { class: 'grid3' }, inp('afddBs', { label: 'AFDD BS (EN)' }), inp('afddType', { label: 'AFDD type' }), inp('afddRating', { label: 'AFDD rating (A)' }))),
      mw ? h('div', { class: 'rcdgrp' }, h('div', { class: 'phd' }, h('span', {}, 'SPD (if any)')),
        h('div', { class: 'grid2' }, inp('spdBs', { label: 'SPD BS (EN)' }), inp('spdType', { label: 'SPD type' }))) : null,
      bidiBox(cert, () => circuitFedBySource(c), () => [c]),
      mw ? null : npBox = notePrompts(cert, c, () => { if (inputs.remarks) inputs.remarks.value = c.remarks || ''; changed(); refresh(); }),
      h('div', { class: 'phd cablehd' }, h('span', {}, 'Cable and wiring')),
      cableBox,
      mw ? null : spurEditor(c, () => { changed(); refresh(); })),
    sect('Test results', quickFillRow(c),
      ringInputs, h('div', { class: 'grid2' }, inp('r1r2'), inp('R2')), ringBox,
      inp('irV'), inp('irLL'), inp('irLE'), inp('pol'), phReadBox, inp('zs'), inp('rcdMs'), inp('rcdBtn'), inp('afddBtn'), inp('remarks'), obsBox),
    ),
    h('div', { class: 'circuitnav', role: 'navigation', 'aria-label': 'Circuits' }, prev ? h('a', { class: 'btn', href: prev }, '← Previous') : null, h('a', { class: 'btn', href: back }, 'All circuits'), next ? h('a', { class: 'btn primary', href: next }, 'Next →') : null)
  ), { back, sub: c.desc || '' });
  refresh();
}

// ---------- Landscape: the whole schedule as a table ----------
function scheduleTable(cert, b, bi) {
  const autoFillOcpd = (x) => autoFill0(x, { board: b });
  const cols = FIELDS.filter((f) => f.k !== 'maxZs');
  // v0.51.0: a 3-phase board gets a Phase column and per-phase (R1 + R2) and Zs columns (the form's own box takes the highest)
  const on3 = boardIs3ph(cert, b); const PHS = ['L1', 'L2', 'L3'];
  const phHead = (k) => (on3 && (k === 'R2' || k === 'zs') ? PHS.map((p) => h('th', { class: 'ph3' }, h('span', { class: 'n' }, '3ph'), (k === 'R2' ? 'R1+R2 ' : 'Zs ') + p)) : null);
  const head = h('tr', {}, h('th', { class: 'sl' }, h('span', { class: 'n' }, '1'), 'No.'), h('th', { class: 'sl2' }, h('span', { class: 'n' }, '2'), 'Description'),
    on3 ? h('th', { class: 'ph3' }, h('span', { class: 'n' }, '3ph'), 'Phase') : null,
    cols.slice(2).map((f) => [h('th', {}, h('span', { class: 'n' }, f.col), f.short), f.k === 'bka' ? h('th', {}, h('span', { class: 'n' }, '12'), 'Max Zs') : null, phHead(f.k)]), h('th', {}, ''));
  const body = h('tbody');
  b.circuits.forEach((c, ci) => {
    const cells = {}; let maxCell; let td0 = null;
    const upd = () => {
      const res = checkCircuit(c, ctxFor(cert, b));
      for (const [k, td] of Object.entries(cells)) { const f = res.flags[k]; td.className = (k === 'desc' ? 'desc sl2 ' : k === 'num' ? 'sl ' : '') + (f ? f.level : ''); td.title = f ? f.msg : ''; }
      const lim = limitZs(c, ctxFor(cert, b)); maxCell.firstChild.placeholder = isSpare(c) ? (autoNA(c, 'maxZs') ? 'N/A' : '') : lim.value != null ? fmtZs(lim.value) : '?';
      maxCell.firstChild.classList.toggle('autona', autoNA(c, 'maxZs'));
      for (const [k, td] of Object.entries(cells)) { const el = td.firstChild; const na = autoNA(c, k); el.placeholder = na ? 'N/A' : ''; el.classList.toggle('autona', na); if (k === 'irV' && document.activeElement !== el) el.value = c.irV ?? ''; }
      td0 && td0.classList.toggle('spare', isSpare(c));
    };
    const cell = (f) => {
      // v0.33.2: the circuit number opens that way's own page (Enter or click); other boxes stay typeable here.
      if (f.k === 'num') { const td = h('td', { class: 'sl', 'data-k': 'num', style: 'min-width:38px' }, openWayButton(cert, bi, ci, c)); cells.num = td; return td; }
      const i = h('input', { value: c[f.k] ?? '', inputmode: f.num ? 'decimal' : null, 'aria-label': `Circuit ${c.num} ${f.label}`, oninput: (e) => { const was = isSpare(c); c[f.k] = e.target.value; typed(c, f.k); if (f.k === 'desc') descChanged(c, was); if (f.k === 'bs') { const d = deviceFromBs(c.bs); if (d) c.device = d.id; } if (f.k === 'bs' || f.k === 'rating' || f.k === 'type') { const ch = autoFillOcpd(c); for (const k of ch) { const el = e.target.closest('tr').querySelector(`td[data-k="${k}"] input`); if (el) el.value = c[k]; } } changed(); upd(); }, ondblclick: isTick(f.k) ? (e) => { c[f.k] = c[f.k] === '✓' ? '' : '✓'; e.target.value = c[f.k]; changed(); upd(); } : null });
      const td = h('td', { class: f.k === 'desc' ? 'desc sl2' : f.k === 'num' ? 'sl' : '', style: f.k === 'desc' ? 'min-width:150px' : f.k === 'remarks' ? 'min-width:160px' : 'min-width:' + (f.tick ? 40 : /^(bs|rcdBs)$/.test(f.k) ? 66 : 52) + 'px', 'data-k': f.k }, i);
      cells[f.k] = td; return td;
    };
    // v0.51.0: 3-phase cells
    const phSel = () => h('td', { class: 'ph3', 'data-k': 'ph' }, h('select', { 'aria-label': `Circuit ${c.num} phase`, onchange: (e) => { c.ph = e.target.value; changed(); render(); } }, h('option', { value: '' }, '–'), PHASES.map(([v]) => h('option', { value: v, selected: c.ph === v ? true : null }, v === '3P' ? 'L1-L3' : v))));
    const phCells = (k) => { if (!on3 || (k !== 'R2' && k !== 'zs')) return null; const key = k === 'R2' ? 'r1r2' : 'zs';
      return PHS.map((p) => h('td', { class: 'ph3', 'data-k': key + p, style: 'min-width:52px' }, h('input', { value: c[key + p] ?? '', inputmode: 'decimal', disabled: isTP(c) ? null : true, placeholder: isTP(c) ? '' : '–', title: isTP(c) ? '' : 'For a 3-phase circuit (Phase L1-L3)', 'aria-label': `Circuit ${c.num} ${key === 'zs' ? 'Zs' : 'R1+R2'} ${p}`,
        oninput: (e) => { c[key + p] = e.target.value; if (applyPhaseMax(c, key)) { const el = e.target.closest('tr').querySelector(`td[data-k="${key}"] input`); if (el) el.value = c[key]; } changed(); upd(); } }))); };
    maxCell = h('td', { class: 'calc', title: 'From the BS 7671 tables. Type your own figure to override.' }, h('input', { value: c.maxZsOverride || '', inputmode: 'decimal', 'aria-label': `Circuit ${c.num} maximum Zs (Ω)`, style: 'color:var(--brand);font-weight:600', oninput: (e) => { c.maxZsOverride = e.target.value; changed(); upd(); } }));
    body.append(td0 = h('tr', { class: isSpare(c) ? 'spare' : '' }, cols.map((f) => [cell(f), f.k === 'desc' && on3 ? phSel() : null, f.k === 'bka' ? maxCell : null, phCells(f.k)]),
      h('td', { class: 'act' }, h('button', { title: 'Open', tabindex: -1, onclick: (e) => { saveTableScroll(`${cert.id}/${bi}`, e.currentTarget.closest('.tablewrap')); go(wayHref(cert.id, bi, ci)); } }, '✎'), h('button', { title: 'Copy row', tabindex: -1, onclick: () => { b.circuits.splice(ci + 1, 0, copyCircuit(c, b.circuits.length + 1)); renumberIfSequential(b); changed(); render(); } }, '⧉'), h('button', { title: 'Spare', tabindex: -1, onclick: () => { { const was = isSpare(c); Object.assign(c, makeSpare(c)); descChanged(c, was); } changed(); render(); } }, '∅'), h('button', { title: 'Delete circuit', class: 'del', tabindex: -1, onclick: async () => { if (await askDelete(b, ci)) render(); } }, icon('trash', { size: 16 })))));
    upd();
  });
  const tbl = h('table', { class: 'sched' }, h('thead', {}, head), body); autoFitTable(tbl); // v0.35.3: boxes grow to fit
  const wrap = h('div', { class: 'tablewrap' }, tbl);
  restoreTableScroll(`${cert.id}/${bi}`, wrap);
  return h('div', {}, wrap,
    h('p', { class: 'note' }, `Zdb ${b.zdb || '–'} Ω · PFC ${b.ipf || '–'} kA · Earthing ${cert.supply.earthing}. Red = over the limit, amber = worth a look ${mouseHelp()} `, CHECK_NOTE));
}
// v0.33.2: remember where the table was scrolled so "back" from a circuit lands in the same place.
const TABLE_SCROLL = new Map();
export function saveTableScroll(key, wrap, win = typeof window !== 'undefined' ? window : null) {
  TABLE_SCROLL.set(key, { y: win ? win.scrollY : 0, top: wrap ? wrap.scrollTop : 0, left: wrap ? wrap.scrollLeft : 0 });
}
export function takeTableScroll(key) { const v = TABLE_SCROLL.get(key) || null; TABLE_SCROLL.delete(key); return v; }
function restoreTableScroll(key, wrap) {
  const v = takeTableScroll(key); if (!v) return;
  const apply = () => { wrap.scrollTop = v.top; wrap.scrollLeft = v.left; window.scrollTo(0, v.y); };
  requestAnimationFrame(() => { apply(); requestAnimationFrame(apply); });
}
export function wayHref(certId, bi, ci) { return `#/cert/${certId}/b/${bi}/c/${ci}`; }
function openWayButton(cert, bi, ci, c) {
  return h('button', { type: 'button', class: 'wayopen', title: `Open circuit ${c.num || ci + 1}`, 'aria-label': `Open circuit ${c.num || ci + 1}${c.desc ? ' ' + c.desc : ''}`,
    onclick: (e) => { saveTableScroll(`${cert.id}/${bi}`, e.currentTarget.closest('.tablewrap')); go(wayHref(cert.id, bi, ci)); } },
    h('span', { class: 'wn' }, numLabel(cert, cert.boards[bi], c) || String(ci + 1)), h('span', { class: 'wc', 'aria-hidden': 'true' }, '›'));
}

// ---------- Scan the consumer unit (one or more photos) ----------
// 1. Add photos in board order (a two-row board: one photo per row is fine, or
//    one photo with a box drawn round each row). 2. Optionally draw a box round
//    each row of breakers. 3. Read. 4. Check every way next to its own crop of
//    the photo, fix anything flagged, then add. The photos are kept with the job.
route(/^\/cert\/([^/]+)\/b\/(\d+)\/scan$/, async (id, bi) => {
  const cert = await openCert(id); if (!cert) return notFound('certificate');
  const b = cert.boards[+bi]; if (cert.type === 'MW' || !b) return notFound('board', { back: '#/cert/' + id, backLabel: 'Back to the certificate', inWhat: 'this certificate' });
  const box = h('div');
  const status = h('div', { class: 'note' });
  const parts = []; // { file, url, bmp, rects: [] }
  let rows = null; const numOpts = { order: 'main', dir: 'ltr', manual: null };
  const ocr = () => import('./ocr.js');
  const addPhotos = async (capture) => {
    const fs = await pickFile({ accept: 'image/*', capture, multiple: !capture }); if (!fs || !fs.length) return;
    const { loadPhoto } = await ocr();
    for (const f of fs) parts.push({ file: f, url: URL.createObjectURL(f), bmp: await loadPhoto(f), rects: [] });
    rows = null; drawStart();
  };
  // Thumbnail of a photo with its boxes drawn on.
  const thumb = (p, maxW = 600) => {
    const s = Math.min(1, maxW / p.bmp.width); const c = h('canvas', { width: Math.round(p.bmp.width * s), height: Math.round(p.bmp.height * s), class: 'scanthumb' });
    const g = c.getContext('2d'); g.drawImage(p.bmp, 0, 0, c.width, c.height);
    g.lineWidth = 3; g.font = 'bold 22px sans-serif';
    (p.rects.length ? p.rects : p.autoRects || []).forEach((r, i) => { g.strokeStyle = p.rects.length ? '#ffb300' : '#4fc3f7'; g.strokeRect(r.x * s, r.y * s, r.w * s, r.h * s); g.fillStyle = g.strokeStyle; g.fillText(String(i + 1), r.x * s + 6, r.y * s + 24); });
    return c;
  };
  const drawStart = () => fill(box,
    h('div', { class: 'card' },
      h('p', {}, 'Photograph the consumer unit with the cover on, as straight-on as you can. For a two-row board take one photo per row (or one photo and draw a box round each row). Get close enough that B32 / C16 and the model numbers are sharp.'),
      h('p', { class: 'note' }, 'Read on this device, no internet needed. The photos are saved with this job (and go to Drive with its backup). You check every way before anything is added.'),
      h('div', { class: 'btns full' }, h('button', { class: 'btn primary', onclick: () => addPhotos(true) }, parts.length ? '+ Take another photo' : 'Take photo'), h('button', { class: 'btn', onclick: () => addPhotos(false) }, 'From gallery'))),
    parts.map((p, i) => h('div', { class: 'card scanpart' },
      h('div', { class: 'rowhead' }, h('b', {}, `Photo ${i + 1}`), h('span', { class: 'note' }, p.rects.length ? ` · ${p.rects.length} row box(es)` : ' · whole photo (rows found automatically)')),
      thumb(p),
      h('div', { class: 'btns' },
        h('button', { class: 'btn small primary', onclick: () => cropper(p) }, p.rects.length ? 'Edit row boxes' : 'Draw row boxes'),
        h('button', { class: 'btn small', title: 'Turn the photo a quarter turn clockwise', onclick: async () => { const { turnBitmap, turnRect } = await ocr(); const W = p.bmp.width, H = p.bmp.height; p.bmp = await turnBitmap(p.bmp, 90); p.rects = p.rects.map((r) => turnRect(r, 90, W, H)); p.autoRects = null; p.turned = ((p.turned || 0) + 90) % 360; rows = null; drawStart(); } }, 'Turn \u21bb'),
        i > 0 ? h('button', { class: 'btn small', onclick: () => { parts.splice(i - 1, 0, parts.splice(i, 1)[0]); drawStart(); } }, '↑ Earlier') : null,
        h('button', { class: 'btn small warn', onclick: () => { parts.splice(i, 1); drawStart(); } }, 'Remove')))),
    parts.length ? h('div', { class: 'stick' }, h('button', { class: 'btn primary', onclick: read }, `Read ${parts.length} photo(s)`)) : null,
    status);

  // Draw boxes round rows of breakers. Drag on the photo; each box = one row, in order.
  const cropper = (p) => {
    const W = Math.min(window.innerWidth - 24, 1200); let zoom = 1;
    const cv = h('canvas', { class: 'cropcv' }); const wrap = h('div', { class: 'cropwrap' }, cv);
    let drag = null;
    const scale = () => (W * zoom) / p.bmp.width;
    const paint = () => {
      const s = scale(); cv.width = Math.round(p.bmp.width * s); cv.height = Math.round(p.bmp.height * s);
      const g = cv.getContext('2d'); g.drawImage(p.bmp, 0, 0, cv.width, cv.height); g.lineWidth = 3; g.font = 'bold 22px sans-serif';
      p.rects.forEach((r, i) => { g.strokeStyle = g.fillStyle = '#ffb300'; g.strokeRect(r.x * s, r.y * s, r.w * s, r.h * s); g.fillText(`Row ${i + 1}`, r.x * s + 6, r.y * s + 24); });
      if (drag) { g.strokeStyle = '#4fc3f7'; g.setLineDash([8, 6]); g.strokeRect(Math.min(drag.x0, drag.x1), Math.min(drag.y0, drag.y1), Math.abs(drag.x1 - drag.x0), Math.abs(drag.y1 - drag.y0)); g.setLineDash([]); }
    };
    const pos = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    cv.addEventListener('pointerdown', (e) => { if (!drawMode) return; e.preventDefault(); cv.setPointerCapture(e.pointerId); const [x, y] = pos(e); drag = { x0: x, y0: y, x1: x, y1: y }; });
    cv.addEventListener('pointermove', (e) => { if (!drag) return; const [x, y] = pos(e); drag.x1 = x; drag.y1 = y; paint(); });
    cv.addEventListener('pointerup', () => {
      if (!drag) return; const s = scale(); const r = { x: Math.min(drag.x0, drag.x1) / s, y: Math.min(drag.y0, drag.y1) / s, w: Math.abs(drag.x1 - drag.x0) / s, h: Math.abs(drag.y1 - drag.y0) / s }; drag = null;
      if (r.w > 40 && r.h > 20) p.rects.push(r); paint(); info();
    });
    let drawMode = true; const modeBtn = h('button', { class: 'btn small' });
    const setMode = (m) => { drawMode = m; cv.style.touchAction = m ? 'none' : 'auto'; modeBtn.textContent = m ? '✋ Move/scroll' : '✏️ Draw'; };
    modeBtn.onclick = () => setMode(!drawMode); setMode(true);
    const infoEl = h('p', { class: 'note' }); const info = () => (infoEl.textContent = p.rects.length ? `${p.rects.length} row box(es). Rows are read in the order you drew them.` : 'Drag a box round the first row of breakers (just the breakers; the labels underneath are read automatically).');
    fill(box, h('div', { class: 'card' }, infoEl,
      h('div', { class: 'btns' }, modeBtn,
        h('button', { class: 'btn small', onclick: () => { zoom = zoom === 1 ? 2 : zoom === 2 ? 3 : 1; paint(); } }, 'Zoom'),
        h('button', { class: 'btn small', onclick: () => { p.rects.pop(); paint(); info(); } }, 'Undo'),
        h('button', { class: 'btn small', onclick: () => { p.rects = []; paint(); info(); } }, 'Clear'))),
      wrap,
      h('div', { class: 'stick' }, h('button', { class: 'btn primary', onclick: () => { rows = null; drawStart(); } }, 'Done')));
    paint(); info();
  };

  async function read() {
    const { readBoard } = await ocr();
    fill(box, h('div', { class: 'card' }, h('p', {}, 'Reading the board… this can take a minute for a big board.'), status));
    try {
      rows = await readBoard(parts, (f, msg) => (status.textContent = `${msg} ${Math.round(f * 100)}%`));
      status.textContent = ''; settleSpdMcb(rows);
      for (const r of rows) { r.ways.forEach((w) => (w.keep = !w.maybeSpd)); placeCrops(r); }
      review();
    } catch (e) { status.textContent = 'Couldn\u2019t read the photos: ' + e.message + (navigator.onLine === false && /load the reader/i.test(e.message || '') ? ' Board scan downloads in the background the first time the app is online (about 4 MB): connect once, then it works with no signal.' : ''); drawStart(); }
  }
  // Each way gets its own slice of the photo (breaker + the label strip below).
  const placeCrops = (r) => {
    const ws = r.ways, R = r.rect; const pitch = Math.max(r.pitch || R.w / Math.max(1, ws.length), R.h * 0.25); // v0.47.1: never a sliver (few words read: pitch guessed small)
    ws.forEach((w, i) => {
      if (w.crop) return;
      const left = i ? (ws[i - 1].cx + w.cx) / 2 : w.cx - pitch / 2, right = i < ws.length - 1 ? (ws[i + 1].cx + w.cx) / 2 : w.cx + pitch / 2;
      const lb = r.labelRects && r.labelRects.length ? Math.max(...r.labelRects.map((x) => x.y + x.h)) - R.y : 0;
      w.crop = { x: Math.max(0, left), y: R.y, w: Math.max(10, right - left), h: Math.max(R.h * 1.9, lb + pitch * 0.1) };
    });
    for (const o of r.board) if (!o.crop) { const ww = pitch * (o.wide ? 2 : 1); o.crop = { x: Math.max(0, o.cx - ww / 2), y: R.y, w: ww, h: R.h * 1.4 }; }
  };
  const cropImg = (p, c) => { const bm = p.bmp; const r = { x: c.x, y: c.y, w: Math.min(c.w, bm.width - c.x), h: Math.min(c.h, bm.height - c.y) }; const s = Math.min(1, 170 / r.h); const cv = h('canvas', { width: Math.max(1, Math.round(r.w * s)), height: Math.max(1, Math.round(r.h * s)), class: 'waycrop' }); cv.getContext('2d').drawImage(bm, r.x, r.y, r.w, r.h, 0, 0, cv.width, cv.height); cv.onclick = () => modal('Close-up', (() => { const z = Math.min(2, (window.innerWidth - 60) / r.w, 520 / r.h); const big = h('canvas', { width: Math.round(r.w * z), height: Math.round(r.h * z), style: 'max-width:100%' }); big.getContext('2d').drawImage(bm, r.x, r.y, r.w, r.h, 0, 0, big.width, big.height); return big; })(), [{ label: 'Close', value: true }]); return cv; };
  const blankWay = (crop) => ({ kind: 'way', type: 'B', rating: '', rcbo: false, idn: '', desc: '', sure: false, why: 'Type it in', keep: true, crop });

  // v0.13: show / redraw the box the labels are read from (green), with each sticker found (dashed).
  function labelBoxEditor(r) {
    const p = parts[r.part]; const R = r.rect; const lb0 = r.labelBox || { x: R.x, y: R.y + R.h, w: R.w, h: R.h * 2 };
    const view = { x: Math.max(0, Math.min(R.x, lb0.x) - 20), y: Math.max(0, Math.min(R.y, lb0.y) - 20) };
    view.w = Math.min(p.bmp.width - view.x, Math.max(R.x + R.w, lb0.x + lb0.w) - view.x + 40); view.h = Math.min(p.bmp.height - view.y, Math.max(R.y + R.h, lb0.y + lb0.h) - view.y + R.h);
    const W = Math.min(window.innerWidth - 24, 1200); const s = W / view.w;
    const cv = h('canvas', { class: 'cropcv', width: Math.round(view.w * s), height: Math.round(view.h * s), style: 'touch-action:none;max-width:100%' });
    let lbox = { ...lb0 }, drag = null, moved = false;
    const T = (q) => [(q.x - view.x) * s, (q.y - view.y) * s, q.w * s, q.h * s];
    const paint = () => { const g = cv.getContext('2d'); g.drawImage(p.bmp, view.x, view.y, view.w, view.h, 0, 0, cv.width, cv.height);
      g.lineWidth = 3; g.strokeStyle = '#4fc3f7'; g.strokeRect(...T(R)); g.strokeStyle = '#22c55e'; g.lineWidth = 4; g.strokeRect(...T(lbox));
      if (!moved) { g.setLineDash([6, 4]); g.lineWidth = 2; g.strokeStyle = '#16a34a'; (r.labelRects || []).forEach((q) => g.strokeRect(...T(q))); g.setLineDash([]); }
      if (drag) { g.strokeStyle = '#ffb300'; g.setLineDash([8, 6]); g.strokeRect(Math.min(drag.x0, drag.x1), Math.min(drag.y0, drag.y1), Math.abs(drag.x1 - drag.x0), Math.abs(drag.y1 - drag.y0)); g.setLineDash([]); } };
    const pos = (e) => { const b2 = cv.getBoundingClientRect(); return [(e.clientX - b2.left) * (cv.width / b2.width), (e.clientY - b2.top) * (cv.height / b2.height)]; };
    cv.addEventListener('pointerdown', (e) => { e.preventDefault(); cv.setPointerCapture(e.pointerId); const [x, y] = pos(e); drag = { x0: x, y0: y, x1: x, y1: y }; });
    cv.addEventListener('pointermove', (e) => { if (!drag) return; const [x, y] = pos(e); drag.x1 = x; drag.y1 = y; paint(); });
    cv.addEventListener('pointerup', () => { if (!drag) return; const q = { x: view.x + Math.min(drag.x0, drag.x1) / s, y: view.y + Math.min(drag.y0, drag.y1) / s, w: Math.abs(drag.x1 - drag.x0) / s, h: Math.abs(drag.y1 - drag.y0) / s }; drag = null; if (q.w > 40 && q.h > 20) { lbox = q; moved = true; } paint(); });
    const st = h('p', { class: 'note' });
    fill(box, h('div', { class: 'card' }, h('p', {}, 'Green box = where the labels are read from (blue = the breakers, dashed = each sticker found). If it missed the stickers, drag a new box round all of them (above or below the breakers), then tap Read labels.'), st),
      h('div', { class: 'cropwrap' }, cv),
      h('div', { class: 'stick' }, h('button', { class: 'btn', onclick: () => review() }, 'Cancel'), h('button', { class: 'btn primary', onclick: async () => {
        st.textContent = 'Reading labels\u2026'; const { relabelRow } = await ocr(); const n = await relabelRow(p.bmp, r, lbox); r.ways.forEach((w) => (w.crop = null)); placeCrops(r); toast(`${n} label(s) found`); review(); } }, 'Read labels')));
    paint();
  }
  function review() {
    const total = () => rows.reduce((n, r) => n + r.ways.filter((w) => w.keep).length, 0);
    let n0 = b.circuits.length;
    const seq = orderRows(rows, numOpts);
    const side = mainSide(rows);
    const numbering = rows.length ? h('div', { class: 'card' },
      h('b', {}, 'Numbering (all rows go on this board)'),
      h('p', { class: 'note' }, `Circuit ${n0 + 1} = ${numOpts.dir === 'main' ? 'the breaker next to the main switch' : 'the left-hand breaker'} on ${rows.length > 1 ? 'the first row below' : 'this row'}, then on along the row${rows.length > 1 ? ' and on to the next row' : ''}.`),
      h('div', { class: 'chips' }, h('button', { class: 'chip' + (numOpts.dir === 'main' ? ' on' : ''), onclick: () => { numOpts.dir = 'main'; review(); } }, side === 'right' ? 'From the main switch (right to left)' : 'From the main switch'),
        h('button', { class: 'chip' + (numOpts.dir === 'ltr' ? ' on' : ''), onclick: () => { numOpts.dir = 'ltr'; review(); } }, 'Left to right')),
      rows.length > 1 ? h('div', { class: 'list' }, seq.map((x, k) => h('div', { class: 'row' }, h('div', { class: 'main' }, h('div', { class: 't' }, `${k + 1}. Photo ${x.row.part + 1}${parts[x.row.part].rects.length > 1 || (parts[x.row.part].autoRects || []).length > 1 ? ' row ' + (x.row.row + 1) : ''}${mainRow(rows) === x.row ? ' (main switch row)' : ''}`)),
        k > 0 ? h('button', { class: 'btn tiny', onclick: () => { const m = seq.map((y) => rows.indexOf(y.row)); [m[k - 1], m[k]] = [m[k], m[k - 1]]; numOpts.manual = m; review(); } }, '\u2191 Earlier') : null))) : null) : null;
    const wayCard = (r, w, i) => {
      const p = parts[r.part]; const num = ++n0;
      return h('div', { class: 'card waycard' + (w.keep ? '' : ' off') + (w.sure ? '' : ' unsure') },
        w.crop ? cropImg(p, w.crop) : null,
        h('div', { class: 'wayform' },
          h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: w.keep, onchange: (e) => { w.keep = e.target.checked; review(); } }), h('b', {}, `Circuit ${w.keep ? num : '–'}`),
            w.sure ? h('span', { class: 'note' }, ' ✓ ' + (w.why || '')) : h('span', { class: 'flag' }, ' check: ' + (w.why || 'not sure'))),
          h('div', { class: 'chips' }, ['B', 'C', 'D'].map((t) => h('button', { class: 'chip' + (w.type === t ? ' on' : ''), onclick: () => { w.type = t; w.sure = true; review(); } }, t)),
            h('input', { class: 'rating', value: w.rating, inputmode: 'numeric', placeholder: 'A', 'aria-label': 'Rating A', oninput: (e) => { w.rating = e.target.value.replace(/\D/g, ''); w.sure = true; } }), h('span', {}, 'A'),
            h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!w.rcbo, onchange: (e) => { w.rcbo = e.target.checked; if (w.rcbo && !w.idn) w.idn = '30'; review(); } }), 'RCBO'),
            w.rcbo ? h('select', { onchange: (e) => (w.idn = e.target.value) }, ['10', '30', '100', '300'].map((v) => h('option', { value: v, selected: (w.idn || '30') === v ? true : null }, v + 'mA'))) : null),
          h('input', { value: w.desc || '', placeholder: 'Description (e.g. Downstairs sockets)', oninput: (e) => { w.desc = e.target.value; w.descTyped = true; } }),
          w.labelFrom === 'sticker' && w.desc ? h('span', { class: 'note' }, 'Label read from the sticker') : null,
          h('div', { class: 'btns' }, h('button', { class: 'btn tiny', onclick: () => { const c = w.crop ? { ...w.crop, x: w.crop.x + w.crop.w / 2 } : null; r.ways.splice(i + 1, 0, blankWay(c)); review(); } }, '+ way after'))));
    };
    fill(box,
      h('div', { class: 'notice amber' }, `Check every way against its photo (tap a photo to zoom). Flagged ones weren\u2019t clear. Nothing is added until you tap “Add”.`),
      numbering,
      seq.map(({ row: r, ways: wsq }) => h('div', {},
        h('h2', { class: 'sec' }, `Photo ${r.part + 1}${parts[r.part].rects.length > 1 || (parts[r.part].autoRects || []).length > 1 ? ' · row ' + (r.row + 1) : ''}: ${r.ways.length} way(s)`),
        parts[r.part].turned ? h('p', { class: 'note' }, 'The photo was sideways, so it was turned upright to read it.') : null,
        !r.ways.length ? h('div', { class: 'notice red' }, 'No breaker markings could be read here. Split the row into ways below and type them in next to each photo slice.') : null,
        h('div', { class: 'btns' }, h('button', { class: 'btn small', onclick: async () => {
          const inp = h('input', { inputmode: 'numeric', value: String(r.ways.length || 12) });
          const v = await modal('How many ways in this row?', inp, [{ label: 'Cancel', value: false }, { label: 'Split', value: true, cls: 'primary' }]);
          const nn = parseInt(inp.value, 10); if (!v || !(nn > 0 && nn <= 40)) return;
          const { splitSlots } = await import('./cuscan.js');
          const old = r.ways; r.ways = splitSlots(r.rect, nn).map((c) => { const cx = c.x + c.w / 2; const hit = old.find((w) => w.cx >= c.x && w.cx < c.x + c.w); return hit ? { ...hit, crop: { ...c, h: r.rect.h * 1.9 } } : { ...blankWay({ ...c, h: r.rect.h * 1.9 }), cx }; }); review();
        } }, 'Split into N equal ways'), r.ways.length ? h('button', { class: 'btn small', onclick: () => labelBoxEditor(r) }, r.labelRects && r.labelRects.length ? `Labels: ${r.labelRects.length} found \u00b7 adjust box` : 'No labels found \u00b7 draw label box') : null),
        wsq.map(({ w, i }) => wayCard(r, w, i)),
        r.board.map((o, oi) => h('div', { class: 'card waycard board' + (o.kind === 'other' ? ' unsure' : '') },
          o.crop ? cropImg(parts[r.part], o.crop) : null,
          h('div', { class: 'wayform' },
            h('b', {}, o.kind === 'main' ? 'Not a circuit: main switch' + (o.rating ? ` (${o.rating}A)` : '') : o.kind === 'rccb' ? `Not a circuit: RCCB${o.rating ? ' ' + o.rating + 'A' : ''}${o.idn ? ' ' + o.idn + 'mA' : ''} (goes in the board\u2019s RCD)` : o.kind === 'spd' ? 'Not a circuit: surge protector (SPD)' : o.kind === 'spdmcb' ? `Not a circuit: ${(o.type || 'B') + (o.rating || '')} MCB protecting the SPD` : 'Not added: unknown device'),
            h('span', { class: o.kind === 'other' || o.kind === 'spd' && o.why && /looks like/.test(o.why) ? 'flag' : 'note' }, (o.kind === 'other' || /looks like/.test(o.why || '') ? 'check: ' : '') + (o.why || '')),
            h('div', { class: 'btns' }, h('button', { class: 'btn tiny', onclick: () => { r.board.splice(oi, 1); const w = { ...o, kind: 'way', type: 'B', rating: '', rcbo: false, sure: false, why: 'You said this is a circuit: type it in', keep: true }; const at = r.ways.findIndex((x) => x.cx > o.cx); r.ways.splice(at < 0 ? r.ways.length : at, 0, w); review(); } }, 'It\u2019s a circuit'))))))),
      h('div', { class: 'stick' }, h('button', { class: 'btn', onclick: () => drawStart() }, 'Back to photos'), h('button', { class: 'btn primary', disabled: !total(), onclick: add }, `Add ${total()} circuit(s)`)));
  }

  async function add() {
    const { toCircuit } = await import('./cuscan.js');
    let n = b.circuits.length, added = 0;
    for (const { row: r, ways: wsq } of orderRows(rows, numOpts)) for (const { w } of wsq) { if (!w.keep) continue; const c = blankCircuit(++n); w.num = String(n); Object.assign(c, toCircuit(w)); if (/spare/i.test(w.desc || '')) { const was = isSpare(c); Object.assign(c, makeSpare(c)); descChanged(c, was); } b.circuits.push(c); added++; }
    // Keep the photos with the job (they go to Drive with the job's backup).
    if (cert.jobId) {
      for (const [i, p] of parts.entries()) {
        if (p.savedId) continue;
        const blob = await shrinkImage(p.file, 3000, 0.85);
        const fid = db.newId(); await db.put('files', { id: fid, jobId: cert.jobId, kind: 'photo', name: `board-${(b.ref || 'DB').replace(/[^\w-]+/g, '')}-${i + 1}-${Date.now()}.jpg`, blob, caption: `Consumer unit ${b.ref || ''} photo ${i + 1}`.replace(/\s+/g, ' '), createdAt: new Date().toISOString(), version: 1, source: 'scan' });
        p.savedId = fid;
      }
    }
    // v0.45.1: the main switch it spotted fills that board's blank main switch rating (board 1: the certificate's section)
    const ms = rows.flatMap((r) => r.board).find((o) => o.kind === 'main' && o.rating); if (ms) mainFromScan(cert, +bi, { ...ms, bs: ms.bs || '60947-3' }); // v0.47.1: a main switch isolator is BS EN 60947-3 (blank box only)
    // v0.47.1: an RCCB it spotted fills the board's blank RCD boxes (then its MCB circuits pick it up); an SPD it read as Type 2 ticks T2 if no type is ticked.
    scanBoardExtras(b, rows.flatMap((r) => r.board)); fillBoardRcd(b, isSpare);
    const sm = rows.flatMap((r) => r.ways).find((w) => w.spd && w.keep); if (sm && !b.spdDevice) b.spdDevice = `${sm.type || 'B'}${sm.rating || ''} MCB (circuit ${sm.num || ''})`.replace(' (circuit )', '');
    changed(); await flush();
    toast(`Added ${added} circuit(s)${cert.jobId ? ' · photos saved with the job' : ''}`); go(`#/cert/${id}/b/${bi}`);
  }
  drawStart();
  page('Scan consumer unit', box, { back: `#/cert/${id}/b/${bi}`, sub: b.ref });
});
// v0.29: say it the mouse way on a computer, the touch way on a phone.
export const scheduleHelp = (mouse) => mouse ? '(hover over a cell to see why). Double-click a tick column for ✓.' : '(hold a finger on a cell to see why). Double-tap a tick column for ✓.';
function mouseHelp() { return scheduleHelp(typeof matchMedia === 'function' && matchMedia('(hover: hover) and (pointer: fine)').matches); }

// v0.31 (Mac): Enter moves to the next box like Tab (Shift+Enter goes back) in the
// schedule table and the circuit page; the row buttons are skipped by Tab; a box you
// move into has its text selected so you can just type over it.
export function nextBox(from, back = false) {
  const scope = from.closest('main'); if (!scope) return null;
  const all = [...scope.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([disabled]):not([readonly]), select')].filter((e) => e.offsetParent !== null);
  return all[all.indexOf(from) + (back ? -1 : 1)] || null;
}
if (typeof document !== 'undefined') {
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
    const t = e.target; if (!t || !(t.tagName === 'INPUT' || t.tagName === 'SELECT') || /checkbox|radio|button|submit/.test(t.type)) return;
    if (!t.closest('table.sched, .ceditor, main.circuit') && !/\/c\/\d+$|\/mwc$/.test(location.hash)) return;
    if (t.closest('.modal-bg')) return;
    const nx = nextBox(t, e.shiftKey); if (!nx) return;
    e.preventDefault(); nx.focus(); if (nx.select) try { nx.select(); } catch {}
  });
  document.addEventListener('focusin', (e) => { const t = e.target; if (t && t.tagName === 'INPUT' && t.closest('table.sched') && t.select) try { t.select(); } catch {} });
}
