// =====================================================================
// bondsched.js — v0.51.0: the bonding schedule.
// Main protective bonding to each service ticked in Section J, with where it
// connects, its continuity reading and its own "verified" tick, plus the
// supplementary bonding list (v0.5). Optional and additive:
//   cert.mainBond = { Water: { loc, r, ok }, Gas: {...}, Oil, Steel, Lightning, Other }
// Material and csa come from Section J (a service's own csa, else the main bonding csa).
// =====================================================================
import { get, BOND_SERVICES, bondTicked, bondCsaFor, bondNone } from './certmodel.js';

export const MAIN_SVCS = [...BOND_SERVICES, ['Other', 'other']];
const s = (v) => String(v ?? '').trim();
export const mainBondOf = (cert, svc) => ((cert && cert.mainBond) || {})[svc] || {};
export function setMainBond(cert, svc, k, v) {
  cert.mainBond = cert.mainBond && typeof cert.mainBond === 'object' ? cert.mainBond : {};
  cert.mainBond[svc] = { ...(cert.mainBond[svc] || {}), [k]: v };
}
export function mainBondRows(cert) {
  if (!cert || bondNone(cert)) return [];
  return MAIN_SVCS.filter(([svc]) => bondTicked(cert, svc)).map(([svc, name]) => {
    const o = mainBondOf(cert, svc);
    return { svc, name: svc === 'Other' ? 'To other: ' + s(get(cert, 'parts.bondOther')) : 'To ' + name, loc: s(o.loc), r: s(o.r),
      ok: typeof o.ok === 'boolean' ? o.ok : !!get(cert, 'parts.bondOk'), material: s(get(cert, 'parts.bondMat')), csa: bondCsaFor(cert, svc) };
  });
}
// Only worth its own page when something beyond Section J is recorded.
export const mainBondUsed = (cert) => mainBondRows(cert).some((r) => r.loc || r.r);
export const MAIN_BOND_HIGH = 0.5; // Ω: a sound bond reads a few hundredths
