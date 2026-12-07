# Handoff notes

Status: live is **v0.51.1 beta** (https://mattytattie.github.io/sparky/, commit 93e323a, live 7 Dec 2026 14:14:23 GMT: circuit list above Board details, pre-PDF items listed, circuit header 4L1-L3, 3-phase tick wraps and sits higher, tidy PDF viewer filename). Android: latest APK is still Zs Pro v6 (0.51.0) at https://github.com/MattyTattie/sparky/releases/download/app-v6/ZsPro-0.51.0.apk (web-only release; same package and key). Light live check: 103/103 app files match, every-screen-opens 46 routes 0 errors no sideways scroll, old + v0.49 + v0.51.1 backups load. Evidence: /workspace/polish-review/zspro-v0511/live/livecheck511.json. Tests: tests/v511.test.mjs.
Was: live is **v0.51.0 beta** (https://mattytattie.github.io/sparky/, commit 0d94410, live 30 Nov 2026 18:28 GMT: bonding schedule, board continuation sheet, 3-phase columns, 3-phase numbering 1L1 / 4L1-L3). Android: latest APK is Zs Pro v6 (0.51.0) at https://github.com/MattyTattie/sparky/releases/download/app-v6/ZsPro-0.51.0.apk. The app is called Zs Pro; repo, data keys, cache prefix and Android package still say sparky on purpose (see RENAME.md).
Run the tests with `node --test tests/*.test.mjs tests/*.test.js` (plain `node --test tests/` doesn't work on Node 24). PDF tests find jsPDF's Node build through tests/jspdf-node.cjs; if it's missing it runs tests/setup-jspdf.sh (npm, into tests/.jspdf, git-ignored).

Open points
- Pick the final name: change `APP_NAME` in js/config.js, plus manifest.json and the
  index.html title. Drive folder: `DRIVE_ROOT`.
- Publishing: new repo under MattyTattie (e.g. `sparky`), Pages from main. Add the Pages
  URL to the Google OAuth client's JavaScript origins. It's the same origin as Hearth,
  so nothing new is needed unless the app moves to a new domain.
  Run ./check-private.sh first.
- Limits to double-check against the book: fuse tables (BS 88-2, BS 88-3, BS 3036,
  BS 1362) were taken from two secondary sources that agree; cable ratings, volt drop
  mV/A/m and the Ca/Cg factors were written from memory of Appendix 4; BS 3871 is a
  legacy table (not in BS 7671).
- OCR: tested on a real two-row FuseBox RCBO board (see v0.2 below). The right-hand end of a
  row (glare/angle) still often needs typing; those ways are flagged "check".
- Voice entry needs Chrome's online speech service on most Android phones.
- Not built yet: emailing straight from the app (deliberately left out: you share the PDF yourself).
  (Bonding schedule, board continuation sheet and 3-phase columns: built in v0.51.0.)

## v0.2 (board scanner fix)
- Scanner rewritten (js/ocr.js, js/cuscan.js, scan screen in js/schedule.js):
  - Reads each row from the full-resolution photo, scaled so breaker text is a good size,
    with two passes per row (contrast-stretched + local threshold for glare), plus fallbacks.
  - Several photos per board (in order) and an optional "draw a box round each row" step
    with zoom; without boxes, rows are found automatically.
  - Markings B6/B32/C16/"B 32", 30mA, RCBO, and FuseBox RTA model codes (RTA0 kA rating mA
    curve) vote together; common misreads (832→B32, 520→B20) count only as guesses.
  - Label strips under the breakers are read sideways and spell-fixed.
  - Main switch / isolator and SPD (orange) are shown as "Not a circuit", never added
    as circuits; unknown devices right of the main switch are flagged, not guessed.
  - Review shows every way next to its own photo crop; unsure ones say "check: …".
    "+ way after" and "Split into N equal ways" for typing by hand.
- Scan photos are now saved with the job (and back up to Drive). Before, they were never saved.
- Backups run one at a time per job (js/filerules.js serialPerKey), and moving between pages
  inside one certificate no longer triggers an auto-backup. This caused duplicate chart PDFs in Drive.
- Charts are stored as kind 'chart' and a remade chart replaces the old record (findOldPdf).
- Labels: on the real test board, OVEN / COMBI OVEN land on top-row ways 2 and 3, which the owner
  confirmed is right (strips sit offset by perspective; matching is by nearest x, no tweak needed).
  Other labels can land one way off; the review crops make that easy to spot.
- Tests: tests/cuscan.test.mjs. Service worker cache: sparky-v0.2.

## v0.3 (17 Oct 2026, built locally, NOT pushed)
- **Import results file** (job → certificate → "Earlier results" → Import results file). Reads a `{app:'sparky', kind:'results', format:1}` JSON file, previews it, then MERGES by circuit: it matches on circuit number when the description and device rating agree, otherwise on a unique description. It only fills blank boxes; any different values are listed and only taken if you tick them. It never deletes circuits or photos. Code: js/importres.js (logic, tested), js/importui.js (preview). The backup format is unchanged; cert.imports records each import.
- restoreDriveJob no longer overwrites a newer local job record.
- **Calculator overhaul** (js/calc.js, js/calcui.js): device/curve/rating chips feed max Zs; radial / ring (load at a point ÷4, spread ÷8); ring Iz ≥ 20 A only for ≥2.5 mm² on 30/32 A (433.1.204); ambient 20–60 °C; 3-core SWA with the 3rd core or the armour as CPC; design Zs = Ze + R1+R2(20 °C) × 1.2/1.28; expected R1+R2; a "where the numbers come from" list.
- **Circuit page**: cable picker (6242Y 1–16 mm² auto-fills live/CPC; 6243Y; 2-/3-core SWA, armour → CPC 'SWA'); wiring (col 3) and reference method (col 4) drop-downs (they keep unknown values as entered); amber flag when In > cable It (rings excepted); implied length from R1+R2. RCD rating auto-fill from the RCBO is unchanged.
- **Flagged data (shown in the UI notes too):**
  - 20 °C uses the Table 4B1 25 °C factor.
  - Method D: no air-ambient factor.
  - Armour resistance is from the maker (Anixter BS 5467), not BS 7671.
  - 6243Y 2.5 mm² CPC: makers differ (1.0 or 1.5), so the app fills 1.0.
  - 3-core SWA is rated with the 2-core single-phase columns.
  - The armour uses the same hot multiplier as the conductors (conservative).
- Cache sparky-v0.3, APP_VERSION 0.3 beta. Tests: `node --test tests/` (49 pass).

## v0.4 (18 Oct 2026, built on branch `v0.4`, NOT pushed / not live)
- **New look** (restyle 7ff61ca) merged. Cache `sparky-v0.4.0`, APP_VERSION `0.4.0 beta`, manifest theme `#2952ff`. The Android app's splash and status bar stay navy until the APK is rebuilt (the TWA loads the live site, so no new APK is needed for anything else).
- **Calculators** now have tabs: "Size it" (`#/calc/size`, js/calcsize.js), "Check it" (`#/calc/check`, the v0.3 calculator), "Solar / battery" (`#/calc/dc`, js/calcdc.js). `#/calc` opens the last tab used.
- **Sums** in new plain modules with tests: js/design.js (adiabatic, fault clearing time, sizer), js/dc.js (DC), js/reminders.js (next inspection, .ics). `node --test tests/` → 73 pass.
- **Ring check** (checks.js `ringCheck`), shown on the circuit page when "Ring final circuit" is ticked; r1/rn/r2 boxes are hidden otherwise (the readings are kept, and a note says they're hidden).
- **Adiabatic** (checks.js `circuitAdiabatic`): from the measured Zs; amber flag on the CPC box if it fails.
- **Copy** circuit (to this board or another, readings optional) and copy a whole board (templates.js `copyBoard`).
- **Observation library**: 54 entries in inspections.js `OBSERVATIONS` (with `cat`), picker `pickObservation()` in certui.js.
- **PDF viewer**: js/pdfview.js with pdf.js 4.10.38 in vendor/pdfjs (Apache-2.0; renamed .mjs → .js so any server sends the right type). Works offline.
- **Reminders**: optional job fields `nextInspection` (yyyy-mm-dd) and `remindOff`. No change to the backup format: older backups restore fine.
- Screenshots: `python3 tests/screens_v04.py /workspace/sparky-shots/v0.4` (server on :8765).

### v0.4 — values to check (Matthew)
- **Adiabatic method** (the app's own simplification, on the safe side):
  - fault current I = 230 V ÷ Zs (measured or design Zs at the end of the circuit);
  - MCB/RCBO in the instantaneous region: t = 0.1 s, but capped at the energy-limiting class 3 let-through for the breaking capacity (BS EN 60898-1 Annex ZA; ≤16 A: 15k/25k/35k/70k A²s at 3/4.5/6/10 kA; 20–32 A: 18k/32k/45k/90k). ⚠ Typed in from memory: check the class 3 table or the maker's I²t. Because it's a worst case, low-Zs circuits near the board (e.g. 2.5/1.5 on B20/B32 below about 0.42 Ω) show amber; the maker's real let-through is usually much lower.
  - fuses: time read off a straight log-log line through the Table 41.2 (0.4 s) and 41.4 (5 s) points, never less than 0.1 s;
  - RCD fault protection (TT): 300 ms (500 ms for S-type).
- **k values**: 115 (PVC core/bunched), 143 (XLPE core; separate PVC CPC), 176 (separate XLPE), steel armour 51 (PVC SWA) / 46 (XLPE SWA). Tables 54.2–54.4.
- **Armour areas** (maker's data, BS 5467): 2-core 16/17/21/23/26/31/42/46 mm² and 3-core 17/19/23/24/29/33/46/52 mm² for 1.5–35 mm². ⚠ Check against the cable data sheet.
- **Singles (6491X)**: Table 4D1A methods A/B/C (checked against published copies). Volt drop 25/35 mm² uses 1.80/1.30 mV/A/m (Table 4D1B z values, from memory).
- **6243Y** rated with the T&E Table 4D5 figures.
- **Ci** options: Table 52.2 short lengths 50/100/200/400 mm = 0.88/0.78/0.63/0.51, and 0.5 for 0.5 m or more.
- **Sizer**: In = next standard rating ≥ Ib; B by default, C suggested for motors; volt drop 3% lighting, 5% other; Ze default 0.35 Ω (TN-C-S); ring = 30/32 A, 2.5 mm²+, Iz ≥ 20 A (433.1.204). No diversity, 3-phase or harmonics.
- **Ring volt drop on the circuit page**: OSG assumption of 20 A at the far point + 12 A spread round the ring, using the loop length worked out from r1 (copper 7.41 mΩ/m for 2.5 mm²).
- **DC**: copper ρ 0.017241 Ω·mm²/m at 20 °C, α 0.00393; ratings from Table 4D1A col 6 (70 °C) / 4E1A col 6 (90 °C), both checked; PV cable Iz ≥ 1.25 × Isc; string fuses when 3+ strings are in parallel, 1.5–2.4 × Isc and ≤ the panel's max series fuse; battery fuse ≥ 1.25 × max continuous current, cable ≥ fuse. gPV and battery fuse size lists are typical makers' ranges.
- **Observation codes** are suggested wordings/codes (in the spirit of Electrical Safety First BPG4). Regs worth a look: 421.1.7 (AFDD), 536.4.203 (mixed devices), 701.512.3 (socket-outlets 2.5 m from zone 1), 514.14.1 (mixed colours notice).

## v0.5 (19 Oct 2026, built on branch `v0.5`, NOT pushed / not live)
- **Security** (mirrors Hearth v15.0): pdf.js `isEvalSupported: false`; voice note under the mic buttons ("Voice entry uses Google's speech service…"); CSP `<meta>` in index.html. Tested under the CSP: Google sign-in script loads (real GSI script fetched in WebKit), mocked sign-in + Drive restore (Chromium + WebKit), pdf.js viewer + worker, Tesseract OCR (wasm), PDF making. Rollback = delete the CSP meta tag. Sparky does not use the Drive Picker, so it is not in the CSP (add `https://docs.google.com` script/frame if a picker is ever added; frame-src already has it).
- **Restore from Drive**: sign-in is asked for straight inside the tap (Safari/Chrome on Mac block it otherwise); a message box under the buttons explains every outcome (signing in, still waiting after 12 s, pop-up blocked, sign-in cancelled/denied, Google unreachable, no backups, download/read error with the error text, per-job failures). Mock: `python3 tests/restore_mock.py chromium|webkit ok|empty|blocked|never|gsifail` (`SHOTS=dir` for phone screenshots).
- **Supplementary bonding** (EIC + EICR section after the boards): optional `cert.bonding = [{id, location, parts, csa, material, reading, verified}]` and `cert.bondingNA`. Printed as a "SCHEDULE OF SUPPLEMENTARY BONDING" continuation sheet after the schedules (the IET model forms have no dedicated bonding schedule; listed in Section J / H "continuation sheets"). Old certificates/backups without it are fine.
- **PDF layout**: js/pdfkit.js `wrap()` only breaks at spaces / after hyphens; `field()` shrinks the value (to 6 pt), then the label, then 2 mini-lines, then "…"; multi-line fields grow. `tests/pdf_overlap.py` checks word boxes for overlaps/off-page (0 on the stress and sample PDFs). Footer: form note left, "CertNo · Page X of Y" right; logo mark if no logo.
- **Page order** (EIC/EICR): certificate → (observations continued) → schedule of inspections → ALL circuit-details sheets → ALL test-results sheets → bonding → guidance. Each schedule sheet: "DB/CU: ref (location) · Sheet x of y (continuation)", cert number, Page X of Y. 16 circuits per sheet (`PER_SHEET`), row height fitted to the page. Observations paginate with "SECTION K: OBSERVATIONS (continued)".
- **3-phase sizer** ("Size it"): Single-phase 230 V (default) / Three-phase 400 V. Ib = P/(√3·400·pf); cables 4-core SWA PVC/XLPE and singles (3-phase); volt drop as % of 400 V; Zs and adiabatic phase–earth (230 V); device triple-pole "(TP)"; rings blocked on 3-phase. "Check it" tab is still single-phase only.
- **Polish**: js/icons.js (Lucide-style inline SVG, ISC), bottom nav (Jobs / Calculators / Customers / Settings), icon back button, tiles on list rows, empty states (`emptyState()`), skeleton rows (`skeleton()`), press states; all animation off under prefers-reduced-motion. Buttons get icons automatically by label (`BTN_ICONS` in app.js).
- Cache `sparky-v0.5.0`, APP_VERSION `0.5.0 beta`. `node --test tests/` → 82 pass. Screens: `python3 tests/screens_v05.py`, `python3 tests/screens_polish.py after`, `node tests/stress_pdf.mjs <dir>`.
- **Android app v2**: /workspace/sparky-android/output/Sparky-v2.apk (versionCode 2, versionName 0.5.0), status bar #2952FF, white splash and nav bar, same key (SHA-256 C8:14:…:8B:57). See sparky-android/BUILD-NOTES.txt.
- Known: in Playwright's WebKit (a private/ephemeral profile) IndexedDB can't store PDF Blobs, so "View PDF" fails there (same in v0.4). Real Safari in normal mode is fine; Safari private browsing would hit it — the toast now says so instead of "null".

### v0.5 — values to check (Matthew)
- **⚠ 3-phase tables are typed in from memory**, check against BS 7671 Appendix 4 before trusting:
  - 4-core SWA 70 °C PVC (Table 4D4A/4D4B, 3/4-core): mV/A/m 25 / 15 / 9.5 / 6.4 / 3.8 / 2.4 / 1.5 / 1.1 for 1.5–35 mm²; method C 18 / 25 / 33 / 42 / 58 / 77 / 102 / 125 A; method D 18 / 24 / 30 / 38 / 50 / 64 / 82 / 98 A.
  - 4-core SWA 90 °C XLPE (Table 4E4A/4E4B): mV/A/m 27 / 16 / 10 / 6.8 / 4.0 / 2.5 / 1.65 / 1.15; method C 23 / 31 / 42 / 53 / 73 / 94 / 124 / 154 A; method D 21 / 28 / 36 / 44 / 58 / 75 / 96 / 115 A.
  - Singles 3-phase (Table 4D1A/4D1B, 3 or 4 cables): 1–35 mm² mV/A/m 38 / 25 / 15 / 9.5 / 6.4 / 3.8 / 2.4 / 1.55 / 1.15 (single-phase × 0.866); method A 10.5 / 13.5 / 18 / 24 / 31 / 42 / 56 / 73 / 89; B 12 / 15.5 / 21 / 28 / 36 / 50 / 68 / 89 / 110; C 14 / 18 / 25 / 33 / 43 / 59 / 79 / 104 / 129 A.
  - 4-core armour (maker's data, BS 5467): area 18 / 20 / 24 / 35 / 40 / 46 / 62 / 68 mm², resistance 9.5 / 7.9 / 6.8 / 4.0 / 3.6 / 3.2 / 2.3 / 2.0 mΩ/m. ⚠ Check the data sheet.
- **Bonding**: the amber note shows above 0.5 Ω; PDF note quotes Reg 544.2 (2.5 mm² Cu mechanically protected, else 4 mm²) and 415.2.2 (R ≤ 50 V / Ia; RCD: Ia = IΔn). Bonding schedule placement as a continuation sheet — OK?
- **Worked examples** (sizer, 3-phase): 22 kW 40 m 4-core SWA C → 32 A B (TP), 4 mm²; 11 kW pf 0.85 XLPE SWA → 20 A C, 1.5 mm²; 30 kW 60 m singles B → 50 A, 10 mm².

## v0.6 (19 Oct 2026, built on branch `v0.6`, NOT pushed / not live)
- **Calculators → DC** (tab renamed from "Solar / battery"): sub-tabs `#/calc/dc/pv` (the v0.4 Solar / battery checks, unchanged) and `#/calc/dc/plan` (new DC system planner). `#/calc/dc` opens the last one used (`sparky.dcsub`).
- **Sums**: js/dcplan.js (plain, tested in tests/v06.test.mjs) — `planDC(inputs)`, `sizeRun()`, `partsList()`, `planText()`. Reuses dc.js `dcCableSize`, `pvString`, `coldVoc`. UI: js/calcdcplan.js. PDF: js/dcplanpdf.js (same Kit as certificates; checked with tests/pdf_overlap.py).
- **Saved with a job**: optional `job.dcPlans = [{id, name, savedAt, inputs, summary}]` on the job record (goes into job.json with the job, so Drive backup/restore carry it; old jobs/backups don't have it and are fine; older app versions ignore it). Optional PDF saved as an ordinary `files` record (kind 'pdf', `dcPlanId`), so it shows in Saved PDFs and backs up like any PDF. Job page shows a "DC system plans" card (Open / Delete). Planner inputs on the phone: localStorage `sparky.dcplan1`.
- No new external scripts or connections: CSP unchanged. Cache `sparky-v0.6.0`, APP_VERSION `0.6.0 beta`. `node --test tests/` → 94 pass. Screens: `python3 tests/screens_v06.py` (server on :8765).

### v0.6 — values to check (Matthew)
- **Cable ratings**: two singles clipped direct, 30 °C. Tri-rated / marine 90 °C uses BS 7671 Table 4E1A col 6; 70 °C PVC uses Table 4D1A col 6 (same tables as the v0.4 DC calc). Ambient (Table 4B1): 90 °C 35/40/45/50 °C = 0.96/0.91/0.87/0.82; 70 °C = 0.94/0.87/0.79/0.71. "Bundled" = ×0.7 (Table 4C1, 3 circuits bunched). Smallest size 1.5 mm². Thin-wall automotive (FLRY) not covered (maker-rated).
- **Volt drop**: copper at 70 °C, out and back, % of nominal 12/24/48 V. Loads 3% (10% if ticked); main/inverter/charger runs pick 1/2/3% (default 2%); fuse box feed 1%; DC-DC input 5% of the vehicle voltage (the charger boosts; makers' tables often allow a smaller cable).
- **Fuses**: ≥ 1.25 × current (peak for loads); cable rated ≥ fuse ÷ factors. Blade ≤ 30 A, then MIDI (≤ 200 A for chargers ≤ 125 A), MEGA, ANL; LiFePO4 main = Class T (≤ 400 A in the list). ⚠ Ranges typed in as typical: blade 1–30; MIDI 30–200; MEGA 40–500; ANL 35–500; Class T 100–400.
- **Battery**: Ah = daily Wh ÷ V × days ÷ usable (LiFePO4 80%, AGM/lead 50% default). Inverter DC current = W ÷ (low volts × 0.9): low volts 11.5 V per 12 V LiFePO4, 11.0 V lead/AGM. 230 V loads' daily energy ÷ 0.9. Inverter idle draw not counted.
- **Inverter size**: Σ 230 V loads × 1.25 → next of 150/300/500/600/800/1000/1200/1500/2000/2500/3000/3500/4000/5000 W; surge note only.
- **MPPT**: solar W ÷ V × 1.25 → next of 10/15/20/30/35/40/45/50/60/70/85/100 A. Cold Voc as the PV checks (default −10 °C, −0.29 %/°C); "auto" series = most in series with cold Voc ≤ 95% of the MPPT max. Hot Vmp check: series × Vmp × (1 − 0.35% × 45) ≥ charge V + 5 V. Solar yield ⚠ rough: W × 4 h (summer) / 0.7 h (winter) × 0.8.
- **DC-DC**: suggestion ≤ battery Ah × 0.5 (LiFePO4) / 0.2 (AGM) / 0.15 (lead) and ≤ ¼ of the alternator (120 A assumed if blank) → ⚠ rules of thumb. Input current = A × 14.4 V ÷ (13 V × 0.9). Mains charger suggestion ≈ 0.15–0.2 × Ah.
- **Main**: Imain = max(everything on: inverter + DC load peaks, all chargers together). Shunt ≥ main fuse (100/300/500/1000/2000 A); isolator ≥ main fuse continuous (100/150/250/300/350/500/600 A); busbars ≥ main fuse (100/150/250/300/600/1000 A). Chassis bond ≥ DC-DC input cable, 16 mm² min.
- **Quick-pick loads** (12 V typical): LED lights 24 W 5 h; compressor fridge 45 W (60 W peak) 8 h; water pump 60 W 0.3 h; USB/12 V sockets 30 W (120 W peak) 3 h; diesel heater 30 W (120 W start) 8 h; roof fan 24 W 4 h; laptop 65 W 2 h (230 V); low-watt kettle 1000 W 0.1 h (230 V).
- **Standards quoted**: BS EN 1648-2 (motor caravans, 12 V d.c.), BS EN 1648-1 (caravans), BS 7671 Section 721 (caravans and motor caravans, 230 V), BS EN ISO 10133 / 13297 (small craft d.c. / a.c.). 3% / 10% volt drop described as "the usual marine rule". No regulation numbers quoted.
- **Worked example** (VAN_EXAMPLE, 12 V 200 Ah LiFePO4, 400 W solar (2 × 200 W, Voc 24.3), 30 A DC-DC, 1500 W inverter, fridge, lights, pump, diesel heater, laptop, low-watt kettle, 2 days at 80%): 993.5 Wh/day = 82.8 Ah; needs 207 Ah (200 Ah ≈ 1.9 days, flagged); inverter 144.9 A → 200 A MEGA, 50 mm² (1.49% over 1.5 m); MPPT 100 V / 45 A, 2 in series, cold Voc 53.5 V; main 166.9 A → 225 A Class T, 50 mm²; 250 A isolator, 300 A shunt, 250 A busbars; DC-DC in 36.9 A → 50 A MIDI, 16 mm² over 5 m; out 40 A MIDI, 6 mm²; fuse box feed 30 A MIDI, 10 mm²; loads 1.5–2.5 mm² on 3–15 A blades.

## v0.16 (20 Oct 2026, branch `v0.16`, NOT pushed)
- Settings: one **Sync** card (connected as, status chip, Sync on/off switch, Sync now / Sign in, Disconnect with a confirm: turns sync off and signs out of Google, deletes nothing). "More" fold: Back up all jobs now, Restore from Drive, and the old "back up a job when I leave it" tick (only shown if it was already on). The leave-a-job backup in app.js now only runs when sync is OFF (sync already pushes every change). `profile.autoBackup` kept as is.
- Settings: one **Files** card (`#files`): Save backup file, Restore from file, Import extra details, Import results file (asks which EIC/EICR first, newest first, then the file; same importui.js preview).
- Certificate page: "Earlier results" card removed (certui.js).
- PDF: pdfkit `field()` now wraps a typed multi-line value line by line on growing fields (address pushes Postcode / the next row down); one-line fields join lines with commas; `t()` never draws a raw newline. Before, jsPDF drew the `\n` lines on top of the next row (Section E, EICR/MW addresses, install address + postcode).
- PDF order: `scheduleOrder(cert)` in pdf.js — board by board: DB1 circuit details sheets, DB1 test results sheets, then DB2 … (v0.5–v0.15 printed every board's circuit details, then every board's test results).
- No format change. Cache sparky-v0.16.0, APP_VERSION 0.16.0 beta. `node --test tests/` → 145 pass (tests/v16.test.mjs). PDFs: `node tests/pdf_v16.mjs <dir>` (multi-line addresses + 2 boards; overlap checker 0, was 45 on v0.15). Shots: `python3 tests/screens_v16.py <dir>` (fake Drive from sync_mock.py).

## v0.15 (20 Oct 2026, branch `v0.15`, NOT pushed)
- js/importjob.js (pure, tested): readImportFile (job.json / backup / {cert} / bare cert), mergeCert (fill empty only; arrays of objects matched by id then MATCH key: boards.ref, circuits.num, otherSources.make, bonding.location, observations.item; unmatched added; nothing removed; false/''/null/[] count as empty, so ticks are set but never cleared), planImport (cert by id then number; forceCertId on a cert page), counts, finish (updatedAt, version+1, imports[] {kind:'extra'}), opLabel/addDetail. Never merged: ids, timestamps, version, drive/sync fields, imports, photoIds, sigs; at cert level also jobId, number, type, status, amendedTo. Job/customer/files/presets in the file are ignored.
- js/importextra.js: route `#/import-extra` (preview → Import/Cancel). Buttons: Settings card and certificate "Earlier results" card. Saves with db.put + touchJob (sync picks it up).
- testlist.js `stepDone(c, step)` used by progress (R1+R2 / IR / RCD real-value rules; autoNA kept).
- No format change: only an optional `cert.imports` entry. Cache sparky-v0.15.0, APP_VERSION 0.15.0 beta. `node --test tests/` → 142 pass (tests/v15.test.mjs). Shots: `python3 tests/screens_v15.py <dir> <fake import json>`.

## v0.14 (19 Oct 2026, branch `v0.14`, NOT pushed)
- schedule.js circuitEditor: RCD group (.rcdgrp) moved into Circuit details after devBox; "Cable and wiring" heading before cableBox. boardTools: big "Test across circuits" link (.bigtest).
- js/testlist.js (pure, tested): TEST_STEPS (r1r2, ring, ir, pol, zs, rcd; dead then live), rowMode (skip spares / non-rings), quickFor, progress, fillEmpty (never overwrites). js/testacross.js: route `#/cert/<id>/b/<bi>/t/<step>`, uses checkCircuit/limitZs for flags. Imported in main.js.
- Other sources: optional `cert.otherSources = [{id, type, typeOther?, make, kw, isolation, ref, notes}]` (only printed/needed when supply.otherSources is ticked). certmodel: SOURCE_TYPES, blankSource, sourceRows, sourcesMissing, sourcesOk (SUPPLY doneIf). certui: sourcesSection under the Supply fields; stateLine lists what's missing. pdf.js: sourcesSheet after the bonding schedule, SRC_PER_PAGE 4, sourceSheetCount in contSheets, "(incl. … other sources of supply)".
- Cache sparky-v0.14.0, APP_VERSION 0.14.0 beta. `node --test tests/` → 135 pass (tests/v14.test.mjs). Shots: `python3 tests/screens_v14.py <dir>`; PDF: `node tests/pdf_sources_v14.mjs <dir>`.
- Note: `node --check` on these files does NOT check ES module syntax; use `node --input-type=module --check < file.js`.

## v0.11 (19 Oct 2026, branch `v0.11`, NOT pushed)
- js/presets.js: PRESET_KEYS, presetFrom/keyOf/nameFor/applyPreset/wouldOverwrite/shown/mergePresets/remember, load/save/mergeIn/used (meta 'devicePresets' = { list }), bulkApply, skipByDefault, BULK_FIELDS.
- backup.js: exportAll includes meta.devicePresets; importAll merges it; job.json gets optional devicePresets; applyRemote + sync pull merge it.
- schedule.js: presetPicker on the circuit editor, auto-remember on leaving a circuit (one hashchange listener), select mode + applyDialog on the board page. app.js: #/settings/presets.
- Tests: tests/v11.test.mjs, tests/screens_v11.py.

## v0.10 (19 Oct 2026, branch `v0.10`, NOT pushed)
- templates.js: isSpareCircuit, autoNA(c, k), DEVICE_KEYS, descChanged (500 V IR default cleared on spare / put back), makeSpare now only sets desc 'SPARE'. checks.isSpare = isSpareCircuit. New optional circuit field `noDevice`.
- pdf.js scheduleRows: auto N/A cells { v: 'N/A', auto: true } → AUTO_GREY [170,170,170] in tableGrid.
- schedule.js: placeholders + .autona class in the editor and landscape table, "No device fitted" tick on spares, code selects show N/A.
- certmodel/certui: field type 'heading' (never required). G/J reordered with IET headings.
- Tests: tests/v10.test.mjs, tests/screens_v10.py, tests/pdf_spare_v10.mjs.

## v0.9 (19 Oct 2026, built on branch `v0.9`, NOT pushed / not live)
- Sync: js/syncmerge.js (pure: planJob, needsPush, conflictCopy, deviceLabel, newestTime), js/sync.js (status listeners, schedule, init/connect/disconnect/syncNow, pull, conflict notices), db.onPut hook, backup.applyRemote (shared with Restore from Drive), backupJobNow re-reads the job before saving (edits during upload stay "changed since") and records job.syncSavedAt.
- New optional fields: job.syncSavedAt, job.conflictOf, job.conflictAt; job.json gets optional "device". Meta keys sync.config / sync.deleted / sync.conflicts (device-only). Backup file format unchanged.
- Pull asks Drive for job.json files modified since the last pull (drive.file scope: only files the app made).
- Check it 3-phase: calcui.js (phase seg), calc.sizeCable({ uo }) for % of 400 V.
- Max demand: js/maxdemand.js (sums), js/calcmd.js (#/calc/md and #/calc/md/<certId>); field option `action` in certui field().
- Look: v0.9 block at the end of styles.css; statsStrip on the jobs page.
- Tests: tests/v09.test.mjs; tests/sync_mock.py (two browsers, one fake Drive); tests/screens_v09.py, tests/screens_v09_look.py.
### v0.9 — to check
- 3-phase tables (cables.js swa4/swa4X/singles3, from memory of Appendix 4) — now also used by Check it.
- Diversity rules in maxdemand.js (OSG Appendix A Table A2 from memory): cooking 10 A + 30% (+5 A socket), heating 10 A + 50%, immersion 100%, showers 100/100/25%, sockets 100% largest + 40% others, lighting 66%, EV 100%.

## v0.8 (19 Oct 2026, built on branch `v0.8`, NOT pushed / not live)
- certmodel.js: fields take showIf/hideIf (key or (cert)=>bool), opt (not needed for the dot), dflt (tick inferred from data), placeholder, hint, indent, redraw. visible(), neededFields(), missingFields(); sectionDone uses them. PARTS has doneIf (a bonded service or bondNone).
- pdf.js particularsSection: N/A for hidden boxes; per-service csa three to a line.
- inspections.js: EIC_HELP / EICR_HELP (screen only). certui.js: helpLine, stateLine, Back + Next (.secnav).
- Tests: tests/v08.test.mjs (incl. overlap check on G/J variants); screenshots: tests/screens_v08.py.
### v0.8 — to check
- Reg numbers on the EIC section H help lines: 551.6/551.7, Section 411, 416, 412/413/414, 411.3.3/411.3.4/Section 415, Chapter 46/Section 537, Chapter 55, Section 514, Section 701, Part 7, Chapter 82.
- Typical sizes quoted in EICR help (16 mm² earthing / 10 mm² bonding on most PME homes; IPX4/IPX5 in bathroom zones; IP2X/IP4X top).

## v0.7 (19 Oct 2026, built on branch `v0.7`, NOT pushed / not live)
- **Layout/UX rework of the calculators. Sums unchanged** (all v0.3–v0.6 tests pass with the same values).
- **Calculators home** (`#/calc`): big cards with one line each: Size a cable & breaker (`#/calc/size`), Check a circuit (`#/calc/check`), Ring final check (`#/calc/ring`, new screen using the same `ringCheck()` as the circuit page), Solar string & battery checks (`#/calc/dc/pv`), DC system planner (`#/calc/dc/plan`). The last one used (`sparky.calclast`) shows at the top as "Carry on". The old tabs are gone (`calcTabs`/`dcSubTabs` return null); old links still work.
- **Shared look** (js/calckit.js): short input cards, a helper line and unit on each field, advanced fields under "More options" (the summary line shows the values in use), answer card at the top (big result + pass/fail chips), details folded ("How it worked it out", "Every size", "Where the numbers come from"). Fold open/closed state is kept for the session (`sessionStorage sparky.fold`). Amber banners say what's wrong and what to do.
- **DC planner wizard** (js/calcdcplan.js): `#/calc/dc/plan/<system|loads|charging|inverter|cables|results>`, progress stepper (tap any step), Back/Next bar, live "Wh a day · battery" pill. Same inputs object (localStorage `sparky.dcplan1`, `job.dcPlans[].inputs`); two optional UI keys added: `_off` (values kept when a switch is turned off) and `_have` ("I already have one" choice). Older versions ignore them. Opening a saved plan from a job goes straight to Results.
- **Kit you already have**: battery (battAh), MPPT (**new optional `mpptA`**: blank = picked as before; set = used, with a warning if it's under solar W ÷ V × 1.25), DC-DC (dcdcA, pre-filled with the suggestion), mains charger (shoreA, pre-filled), inverter (invW).
- **Results**: "What you need" card (battery, inverter, MPPT, DC-DC, mains charger, main fuse, main cable, isolator & shunt); warning banners with what to do; **Connections, in order** (js/dcwire.js `connections()`: every link with cable mm², red/black, length, fuse type + rating + where it sits, volt drop; only kit that's in the plan); **wiring diagram** (`wiringModel()` → inline SVG on screen, same model drawn with the Kit in the PDF; "Make it bigger" zoom); folded Cables & fuses, Parts list, Why, Safety notes; Share or save. Share-as-text adds the connections after the v0.6 text.
- **PDF**: Connections section after the summary, then the wiring diagram (own page if there isn't room at ≥ 0.33 scale), then the parts list etc. `tests/pdf_overlap.py` → 0.
- Assumptions shown on the connections (not new sums): the negative battery → shunt → − busbar cable is the main cable size and length; chassis bond 0.5 m; PV cable 4 mm² when the panel figures aren't filled in (as the v0.6 parts list).
- Cache `sparky-v0.7.0`, APP_VERSION `0.7.0 beta`. `node --test tests/` → 98 pass (94 old + 4 new in tests/v07.test.mjs). Screens: `python3 tests/screens_v07.py [outdir] [after|before] [baseurl]` (`VIEW=1280x800` for Mac width).

## v0.25 (Zs Pro)
- Renamed to **Zs Pro** (APP_NAME, manifest, title, PDFs). Repo, URL, DB name, `sparky.*`
  keys, APP_SLUG, DRIVE_ROOT ('Sparky jobs') and the backup format are unchanged.
  The Android TWA name lives outside the repo (sparky-android/project/twa-manifest.json):
  not changed; needs an APK rebuild.
- New navy "Zs / PRO" icon: `python3 make_icons.py` (Inter paths via fontTools, rounded to whole units).
- Google token renews quietly on a sync-button tap when it has under 10 min left (as Hearth).
- "Load spread evenly along the run" (radial only): volt drop on half the length.
- MCCB LSIG: optional Ig/tg on circuits, calculators and presets. Max Zs uses Ig when set
  (Uo × 0.95 ÷ Ig); adiabatic uses tg. Settings print in the schedule Remarks.
- Presets: no "used N×", most recent first then name; Im/Ig/tg saved (old keys unchanged);
  MCCB/MPCB presets never carry RCD fields.
- Parts used per job (js/parts.js, js/partspdf.js, #/job/<id>/parts): from the EICs (or
  EICRs if no EIC); spares with no device left out; Share text or PDF (job name + cert no. only).
- "Setting up a new phone? Restore from Google Drive" on an empty jobs page and in Settings › Sync.
- 3-phase flex in Check a circuit: H07RN-F, tri-rated, SY/CY. 3183Y has no 3-phase figures: a note says so.

## v0.26.0 beta (branch v0.26-equipment-sync, not merged)
- **Test equipment**: Settings → Test instruments, each with tags (the 6 IET boxes + PFC/Other, tag only). Certs (EIC/EICR/MW) pick one per test (`cert.instrumentIds`, optional); text still in `cert.instruments`. MW Section D prints a "Test instruments used" line (`mwInstruments`). No calibration dates printed. Pure code in `js/instruments.js`.
- **Quiet renewal**: `quietRefresh` on open/visible/focus, stops after a blocked popup; sync every 5 min while visible (`POLL_EVERY`). Known account shows "Tap to sync" instead of "Sign in".
- **Settings sync**: `settings.json` in the Sparky root folder; profile/logo, mysig, instruments; per-key last-write-wins with `sync.settingsStamps`; an empty side never wins (`js/settingsync.js`). Saves go through `saveSetting()`.
- **Job delete**: `js/jobdelete.js` bins the Drive folder (queued offline) and writes a tombstone. Other devices remove a job whose Drive copy is trashed/missing (`planGone`, checked every 15 min); a job with unsynced edits is kept and re-uploaded (updatedAt bumped so it beats the tombstone). Errors other than not-found never delete.
- **Max demand**: per-line working, group totals when lines combine, optional names, − / + steppers updating in place (scroll held).
- Tests: `node --test tests/` (250), `tests/sync_v26.py`, `tests/screens_v26.py`.

## v0.27.0 beta — desktop layout (branch v0.27-desktop)
- `desktop.css` (loaded after dark.css, cached by the SW) — every rule is inside `@media (min-width: 900px)`; phones are unchanged (tests/v27.test.js checks no unscoped rules).
- `page()` in js/app.js: on 900px+ (`DESK` media query, re-renders when crossing it) the nav renders on every page as a left sidebar with logo, version and "+ New job"; job/cert pages (not `wide` ones) get `aside.jobpane` with the job list, current job highlighted; `/calc/*` gets `main.calcpage` (inputs left, answer card sticky right).
- Content column max 1180px (940px beside the job list). Cards with 3+ fields go 2 columns; textareas full width. Schedule of test results uses the existing landscape table, full width.
- Shots: `tests/screens_v27.py` (1440x900, 1280x800, plus 412 phone check).

## v0.28.0 beta — desktop polish + max demand by kind (branch v0.28-desktop-polish)
- Desktop (900px+, `body.desk`, all in desktop.css): plain toolbar header (no gradient, no duplicate logo), 14px base, flat 1px panels with 6px radius, 32px controls, quiet chips/pills, dense lists, brand accent bar on the current sidebar item.
- Jobs home on desktop is a sortable table (`js/jobtable.js`: `jobRows`, `sortRows`; columns job, customer, address, certificates, status, updated). Click a header to sort; rows open the job (Enter works too).
- Max demand (all widths): one box per kind (`kindBoxes()` in maxdemand.js), with the kind's working and rule, compact rows (name, − qty +, value, ×, per-line after-diversity share) and "+ Add another size". Adding a kind that's already there adds a row to its box. Stored state unchanged (`sparky.md1` list of lines).
- Shots: `tests/screens_v28.py OUT [BASE] [phone]` (pass the main build's URL + `phone` to diff the phone layout).

## v0.34.0 (26 Oct 2026, branch `v0.34.0-calcs-fixes`, NOT merged / not live)
- Cg (Table 4C1) rounds UP to the next column between listed numbers (11 → the 12 column 0.45, 13 → 0.41, 17 → 0.38); `cgFor` in cables.js.
- Ci is not applied for reference methods A and 100–103 (`methodHasInsulation`, `effectiveCi`); both calculators grey the picker ("N/A (Ci not used)") with the note "This method already allows for thermal insulation". Saved Ci is ignored for those methods.
- BS 3036 ring (30/32 A, 2.5 mm²+): when 433.1.204 applies the 0.725 factor is not applied on top (`factorFor` in calc.js/design.js).
- Table 4D1A singles method A 2.5 mm² checked: 20 A is correct; unchanged.
- EIC Section I: new installation → placeholder/hint, PDF prints grey "N/A – new installation"; "Move to the description on page 1" button. Long Section I moves wholly to a portrait continuation sheet after the schedules ("See continuation sheet…"); Section J stays on page 2 and lists "Section I comments".
- Bidirectional "Add note" (EIC/EICR) writes to the affected circuits' Remarks (MW unchanged).
- Board: "Copy to another job" (circuits + readings by default; scan photos not copied). Also on the landscape/desktop schedule view.
- Desktop: Esc closes the top overlay (photos, forms, dialogs) via backnav.js.
- Tests: tests/v340.test.mjs. Screens: tests/screens_v340.py → /workspace/sparky-shots/v0.34.0.

## v0.35.0 beta (branch v0.35.0-dc-solar, NOT live)
- Section I hint/button/toast point to "Section B, Description and extent of the installation".
- Preset labels: breaker only ("B50 MCB · 6 kA"); RCD text only on RCBOs; no doubled S.
- 45 A MCB/RCBO B/C/D (Zs 0.97/0.49/0.24 @0.4 s, 0.49 D @5 s, from 230×0.95÷Ia) everywhere via MAX_ZS.
- button.switch single knob CSS; DC-DC wording "charges your second (leisure) battery from the alternator while you drive".
- DC-DC alternator share warning (>50%, note 25–50%, 120 A assumed); smart alternator (Euro 6) trigger wire in plan/parts/diagram.
- Charger settings follow battery type (chargeProfile). Solar cable volt drop; series/parallel/custom layout; cold Voc warning.
- Parts list PDF (View/Share). Planner wiring diagram extended: layout, string fuses, PV isolator, cold Voc pill, mm²·A labels, red over-limit, inverter DC isolator + AC out, wrapped text (no '…').
- Battery kWh beside Ah everywhere (nominal 12.8 V/12 V LiFePO4, 12 V lead/AGM); kWh entry (battUnit/battKwh).
- No loads: no null days; inverter-only prompts for use. acKwh (÷0.9), inverter idle (invIdle, default 0.8% of rating min 8 W, invHours default 24; van example 4 h).
- Runtime table at 100/75/50/25% inverter load (Results + PDF).
- Tests: tests/v350.test.mjs; shots: tests/screens_v350.py → /workspace/sparky-shots/v0.35.0.

## v0.43.7 — Abbreviated socket names, every socket drawn; commando removed (live 31 Oct 2026)
- 'skts', 'skt', 'sckt(s)', 'socs' circuits are sockets: socket symbols, ring/radial drawing and the socket room editor.
- Socket circuits draw every socket (up to 40) instead of '+ N more'; other loads still cap at 10.
- Commando (BS EN 60309) sockets removed at Matthew's request; any commando/commandoA fields in old certs are ignored.

## v0.43.6 — Commando (BS EN 60309) sockets per room (live 31 Oct 2026)
- Socket rooms get an optional Commando stepper (0-6) with a 16 A / 32 A choice (default 16 A, blue 230 V). New optional fields commando, commandoA; old certs unchanged.
- Diagram: industrial socket symbol with the same angled feed, doubled base and a 16A/32A tag (IP when outdoors); key entry 'Industrial socket BS EN 60309, 16 A (blue, 230 V)' / 32 A. Counted in points.

## v0.43.5 — Sockets per room on the diagram (live 31 Oct 2026)
- Socket circuits take rooms: doubles, singles (0-10), spurs (single socket or FCU) per room, Copy last room, outdoor rooms marked IP. All fields optional; old certs unchanged.
- Rings drawn as a real ring: one leg out of the MCB, in and out of each room box, back to the breaker; plain rings as a hairpin. Zero crossings.
- Sockets drawn layout-style (BS EN 60617): cable comes in at an angle to the base; spurs tee off on the same row when there is room.

## v0.43.4 — Diagram stress-test fixes (live 30 Oct 2026)
Stress-tested with a made-up 4-board, 70-circuit cert (tests/stress-cert.json, tests/v20_stress.test.mjs). Fixes: one RCD heading per RCD per board (RCBOs/MCBs ungrouped), circuits in way order inside each RCD and groups ordered by lowest way; plain lighting circuits draw the switch in line before the lights; points "0" shows 0 (blank unchanged); diagram.singles drawn as a spur branch off the ring. No data format changes. Tests: tests/v4304_stressfix.test.mjs.

## v0.43.3 — Diagram deep review, easier rooms menu, board supply (live 30 Oct 2026)
PDF: circuits taller than a page split at a clear gap (never clipped); board/RCD headings kept with their first circuit. Sub-mains no "Add points" note; legacy room counts ignored; Points split only when totals agree.
Rooms menu: Prev/Next circuit, Copy last room, Needs attention count badge + top link. Light-switch fan dashed line starts at the switch. No wiring explanation sentences or room cable tags on the drawing (cable list keeps them).
Every board starts with a boxed heading; extra boards show their source: Meter tail connector block / Switch fuse / Sub-main (optional board.supplyKind, one-tap chips on board details; old "Henley"/"Origin" text maps). Heater/radiator/towel-rail symbol (Rad/Rail); FCU points on a named load drawn as 13A FCU isolator + load; isolator labels centred.

## v0.43.2 — Fan line, rooms menu tidy, plain coil wording (live 30 Oct 2026)
- Room fan feed is one continuous line from the room feed (box margin), clear of the notes; circuit Points line reads e.g. '8 x lights + 1 x fan'.
- Switches and rooms: this circuit's rooms first ('On this circuit (feed order)'), then 'Add a room', rooms on other circuits behind 'Show rooms on other circuits (n)'; junk room names (old room counts like '5') ignored.
- Plain wording: Needs attention 'Circuit N: choose which circuit feeds the contactor coil'; diagram note 'Choose which circuit feeds the coil'.
- No data format changes.

## v0.43.1 — JB lanes, CCU/FCU, job-page diagram, Needs attention, room fans (live 30 Oct 2026)
- Switch-fed rooms get nested JB lanes (no crossing tails); cooker control unit (CCU) isolator; FCU isolators drawn in line with short labels (13A SFCU / FCU), heaters as the load.
- Wiring diagram opens from a row on the job page (card removed from the cert page).
- Needs attention card on the diagram page: tappable warnings (coil circuit, rooms vs points) and one-tap points fixes.
- Symbol guesser covers common fixed loads (dishwasher, washer/dryer, solar PV, battery/inverter, gate motor, heat pump, intruder alarm, boiler, UFH...); a sub-main draws no load, only "Feeds DBx".
- Desktop draws the diagram at the real page width; out-of-limits breaker box is thick in print so it reads in greyscale; time-clock KM tag clear of A2.
- Optional room extractor fans (roomList item fans 0-2, fanCtl humidistat|timer|switch|isolator), drawn feed -> %RH/T/ISO box -> fan; fans count as points.
- No data format changes (new fields optional).

## v0.43.0 — Diagram rows, isolators, horizontal runs, room tick-list (live 30 Oct 2026)
- Room boxes: each switch group is one row (switches left, its lights to the right, wrapping).
- JB-to-switch rooms each get their own cable lane and C label from the circuit JB.
- New socket (dome, earth, lead; twin = two strokes) and FCU (box, fuse, flex tail) symbols;
  pointKind treats fcu/fused/spur/towel/heater as FCU.
- Local isolator per circuit (circuit.diagram.isolator {type, rating}: 20A/45A DP, switched/
  unswitched FCU, rotary), drawn as a disconnector; added to the key.
- Non-room circuits run left to right: feed, contactor, isolator, loads; wider gaps,
  conductors drawn dark and joined to the symbol edges (screen and PDF).
- Switches and rooms editor: one tick-list of rooms (job rooms, common rooms, Other…), rooms on
  other circuits greyed "on circuit N"; each ticked room is a compact ~150px row (Lights and
  switch steppers, switch-type and wiring segmented bars). Same roomList data format.

## v0.42.0 — Diagram switches: each switch its own lights, level 2-way rows, IEC contactor (live 30 Oct 2026)
- Rooms: each 1-way switch (or 2-way pair) controls its own lights, split evenly (3 on 2 = 2 + 1);
  optional room `split` [n, ...] overrides. JB-to-switch feed loops switch to switch. Loop-in and JB
  rooms drop to each group's switch. 2-way pairs + intermediates sit on one level row; switched live
  comes from the far switch. `switchGroups()` in js/wiring.js.
- Contactor: IEC 60617 NO contact in line on the feed, KM1/KM2 per board (`controlTags`); control
  circuit draws time clock (TC) / relay and coil A1/A2. Key: contact, coil, time clock. Heavier coil link.
- No coil supply: 'Coil supply: N/A' grey + on-screen hint 'Set the coil circuit in Controlled by'.
- 'Hot water', HW, boost, cylinder guess immersion. Tests: tests/v420_switches.test.mjs.

## v0.41.0 — Diagram pro: cable/breaker labels, sub-boards, flags, readings popup, cable list, templates, title block, tidy-up, contactor refs (live 30 Oct 2026)
- Every circuit shows cable size, type and breaker ('2.5/1.5mm² T&E · B32') with a cable label C1, C2…; the PDF adds a cable list (no lengths).
- Sub-boards drawn from 'Supplied from' (feedInfo in wiring.js); blank or mismatched links are amber dashed, never guessed. Outbuildings marked.
- Red flags (Zs over max, low IR, slow RCD, polarity) and amber missing points on the drawing; legend on screen, subtle in the PDF.
- Tap a circuit/room for a readings popup with Edit and 'See circuit N' (contactor cross-refs both ways).
- Diagram templates in settings key 'diagramTemplates' (js/diagrampro.js), built-in 'JB to each switch'. Not in the cert.
- PDF title block on each diagram sheet; optional cert.diagramRev (default A). Tidy up button cleans room layouts.
- Item 10 skipped at Matthew's request. Tests: tests/v410_pro.test.mjs.

## v0.40.0 — Room picker, switch-fed JB, arrange room boxes (live 30 Oct 2026)
'Switches and rooms' now picks one circuit from a dropdown (defaults to the first lighting circuit). Each room: name from a list (used in this job first, common UK rooms, Other… to type), lights −/+, tap-to-choose switch type and count, wiring Loop-in / Junction box / JB to switch then lights; big '+ Add next room'. New optional roomList wiring value 'jb-switch': ONE shared circuit JB with a cable to each switch-fed room's first switch, switch to lights, light to light (other rooms still daisy-chain); key entry. Arrange room boxes (drag by handle or arrows, snaps into slots) saves optional circuit.diagram.layout.order; Reset layout removes it; screen and PDF follow. Room boxes are lighting only (socket circuits keep rooms text + singles). Cache sparky-v0.40.0. Version-pinned tests widened to 0.4x. 467/467 node tests.

## v0.39.0 — Lighting rooms, IEC-style symbols, twin/single sockets (live 30 Oct 2026)
Lighting circuits can list rooms (optional circuit.diagram.roomList): each room drawn in its own box with lights, loop-in ceiling roses or JB, switch drops, 2-way strappers and intermediates, feed daisy-chained room to room; rooms editor in 'Switches and rooms'. Point symbols redrawn closer to BS EN 60617 (socket semicircle on bar, switch levers 1-way/2-way/intermediate, FCU fuse, immersion element, detector triangle, SPD box to earth, contactor key matches drawing). Sockets draw as twins by default; optional circuit.diagram.singles (−/+ in 'Switches and rooms') draws that many singles; key shows Twin socket / Socket (single). Cache sparky-v0.39.0. Version-pinned tests widened to 0.39.x. 462/462 node tests.

## v0.38.0 — Wiring diagram (live 30 Oct 2026)
Auto single-line wiring diagram from the cert (EIC/EICR whole board, MWC just the circuit): supply/earthing, main switch, RCD grouping, breakers, cable, points-served symbols (sockets, lights, alarms, immersion, EV, fan, FCU, SPD as load off its MCB), spares squashed to one line, default supply fuse/location hidden. MWC "Spur added" (count, socket/FCU). Per-circuit "Controlled by" (contactor / time clock / relay, coil circuit, dashed links). Auto 1-way switches + optional 2-way/intermediate and rooms. Symbol key on PDF; optional PDF pages. Wiring diagram card on the job's main page; tap a circuit to edit; on-screen "Add points served" hint. Cache sparky-v0.38.0. Version-pinned tests widened to 0.38.x. 454/454 node tests.

## v0.43.8 beta (branch dp-switch-socket, NOT live)
- Socket rooms: two counts, "DP + skt" (`dpsw`) and "DP + sw skt" (`dpsws`), 0-4 each. Each is a DP switch IN the ring/radial (same angled V feed as a socket, after the room's sockets in feed order) with a single socket spurred off its top: unswitched, or switched (switch stroke on the dome). Key entries for both. Count towards room socket total; copied by "Copy last room". Old certs load as 0.
- Tests: tests/v4308_dpswitch.test.mjs. Shots: /workspace/polish-review/diagram/v35-dpbigger/ui.py. DP symbol and its socket drawn ~28% bigger than a socket, with a longer spur lead between them; DP rooms get extra height (S*1.65).
- Symbols (BS EN 60617 / IEC 60617 part 11, all one size): socket = half-circle with the lead into its curved side + earth bar (11-13-04); twin = two outlets on one bar (11-13-03 form 2); switched = slanted switch line with end tick (11-13-06); DP switch = switch circle + lever with two ticks (11-14-04). Sockets switched by default; room field `unsw` = unswitched count (doubles first, then singles). Key names: Twin/Single socket (switched/unswitched). Shots: /workspace/polish-review/diagram/v36-samesymbol/ui.py.

## v0.43.9 — UK chart socket symbols (branch uk-socket-symbols, not live)
- Socket-outlets now match Matthew's UK location chart: dome-up half circle on a base line with a short stem to the cable; twin = two; switched adds slanted stroke + tick. DP switch (circle, lever, two ticks) spurs to the same outlet symbol. Same size in SVG, PDF and key.
- Extra clearance below the cable for hanging outlets; spur start moved left (no crossings).
- v38 rework (after "doesn't look right"): outlets ~2x bigger (dome radius = light circle), twin = two separate outlets with a gap, cable W-dips only to each stalk top; bigger DP switch (circle, lever, 2 ticks) with long spur; wider socket spacing, taller rooms, DP headroom only on its row; key icon column fits the twin. Style checked against UK CAD legends (refs in polish-review/diagram/ref/uk-cad).
- v39 (Matthew: "make the sockets look like sockets"): sockets are now front-view UK 13 A faceplates (`plate()`): rounded plate, earth hole vertical on top, L/N horizontal below, a rocker per switched outlet; twin = one wide plate with two pin sets. DP switch = square plate with rocker marked DP, inline, long spur up and over to a single faceplate. Same drawing in SVG, PDF and key. Test counts rocker rects.
- v40 ("both rockers inboard"): twin switched plates put both rockers in the middle between the pin sets; rockers bigger, square outline with a shaded half (`rocker()`), also on the DP plate; key DP cable meets the plate sides.
- v41 ("size and position of the switch"): small narrow rockers at the top of the plate, level with the earth pin, inboard with a gap between them and from the pins (as a real MK/BG twin, ref/uk-cad/real-twin.jpg); pins lower and outboard; twin plate 2.2H wide, single 1.15H; DP plate has a larger centred rocker and clear DP.
- v42 (faceplate style for accessories): single-socket rocker moved inboard next to the pins. New `facePlate()`: DP switch (big centred rocker, neon, DP), FCU (fuse carrier + flex outlet), SFCU (adds rocker + neon), flex/cable outlet plate (new point kind `flex`: "flex outlet"/"cable outlet"), CCU (wide plate, COOKER DP rocker + switched socket). Isolators drawn with isoPlateV/isoPlateH (no rotation); key splits FCU/SFCU (isosfcu). Old isoSym kept only for swfuse (board feed switch fuse). Tests updated for plate rects.
- v43: one 'Unswitched fused connection unit (FCU)' key entry (room spur + isolator merged); DP/COOKER text larger; FCU/SFCU flex outlet now optional — drawn only when the circuit description contains 'flex' (iso.flex), key adds '… with flex outlet' entries only when used. Room spurs never show flex.

## v0.44.1 — PUBLISHED 2 Nov 2026 (Matthew: "Yes, and just publish it")
- Controllers on control circuits: `circuit.diagram.controllers = [{ type: hive|shelly|timeclock|other|none, name?, contactors: [{ circuits: ['7'], label? }] }]` (wiring.js `CONTROLLER_KINDS`, `controllersOf`, `isControlCircuit`, `migrateControllers`, `boardTags`).
- Editor (`controllersEditor` in certui.js): "+ Add controller" picker, a box per controller with ✕, contactors KM1, KM2… each with ✕, "+ Pick a circuit it switches…" dropdown (picked circuits listed with ✕) and an optional free-text label. On control circuits the room tick boxes and "Other items" are hidden (other circuits keep them).
- Migration: old Shelly/km items and "Controlled by" links read through `controllersOf`; first edit saves the list and removes shelly/km from items (other items kept).
- Diagram: one cable down from the control MCB, a branch per controller: controller box → contactor(s) stacked → "Switches circuit N desc, label" (wraps). Switched circuits print "Switched by contactor KMn (see control circuit N)". Hive symbol = same devBox as Shelly. KM numbers run across the board.
- Tests: tests/v441_controllers.test.mjs; v382/v410/v440 control tests updated to the branch layout. Shots: /workspace/polish-review/diagram/v44-1.

## v0.44.0 — PUBLISHED 2 Nov 2026 (Matthew: "Go for it, but don't send screenshots and just publish it")
- Room tick boxes on every circuit: non-light/non-socket circuits use `roomsEditor(..., 'other')`; rooms hold only `items`. `itemRoomsOf(c)` + `itemRoomsSection` draw a room box per room, feed down the left and through each room's items.
- Any item on any circuit: optional `items = { kind: count }` (ITEM_KINDS in wiring.js: sockets, DP+socket, FCU, SFCU, flex, light, fan, heater, cooker, shower, immersion, EV, alarm, appliance, km contactor, shelly) on any room (light/socket rooms too) and on the circuit itself ("Other items on this circuit"). Drawn with `chain()`: one cable into each item and on to the next, wrapping under itself (no crossings). `itemsEditor` / `cleanItems` in certui.js.
- Control circuits: no more KM boxes with A1/A2 + separate point circles. One cable from the breaker into (time clock / relay), any Shelly, then KM1, on into KM2 … (`devBox` km/shelly/relay, same 2r height). Points on a control circuit (point/appliance kind) are the coils, so no generic points drawn. Key: "Contactor (KM): control cable in, then on to the next", "Shelly smart relay".
- Fan in a JB→switch room drops straight down that room's own cable lane to the fan row (no run along first); a room with no lights turns straight down.
- Outdoor socket IP marking: white "IP" on a small blue badge on the plate's bottom-right corner (`ipMark`), also in the key.
- Tests: tests/v440_items.test.mjs; v420 test no longer expects A1/A2/TC text. Shots (not sent): /workspace/polish-review/diagram/v44.

## v0.44.2 (branch only, not published)
- Control circuit editor is one ordered list in wiring order (SFCU, FCU, isolator, Shelly, Hive, time clock, other, contactor). Up/down arrows plus drag on the handle, and an X to remove. Nothing is fixed in place, and the diagram draws in exactly this order. Saved as `diagram.chain`. `migrateChain` moves v0.44.1 controllers, SFCU/FCU/Shelly/KM items and the old "Controlled by" links into it.
- KM numbers come from `kmNumbers` (counted across the whole board), so the editor and the diagram always match.
- Symbols: Shelly and Hive are plain labelled boxes. The contactor is a 60617 coil with its KM tag. The switched-circuit contact is drawn straight in line.
- Every circuit editor now uses `whatsOn`: one list per room, a big "+ Add" picker with icons, +/- counts, reorder, and an X to remove. The old roomsEditor, itemsEditor and controllersEditor are unused and can be removed later.
- Tests: tests/v442_chain.test.mjs.

## v0.44.3 (branch only)
- Compact editors. On the control circuit, each supply item or controller gets one box that holds its contactors (`kmRow`). ↑ ↓ ✕ sit inline as 38px `tinyBtn`s. The "Switches circuit" text is full width in ink colour.
- Room cards and item rows are on one line: icon, label, −n+, ↑ ↓, ✕. Dark mode: symbol icons sit on a white chip, and the cards use var(--card).
- Key: every symbol is drawn at the origin, then `fitCell` scales and centres it into a fixed 1.7S×1.4S cell. Labels start at the same x and are vertically centred. The same shapes go to the PDF.

### v0.44.3b: blind-review fixes (branch only, not published)
- Ring room boxes grow to hold every socket row; rooms with nothing in them are not drawn (circuitLines filters them).
- Room-circuit contactor contact now the same inline contact (turned down the feed), no dashed link; the "via contactor" note sits tight under/next to its contact.
- One SFCU key entry (chain SFCU folds into it); flex variant drawn with the same plate.
- Sub-main circuit: Points says "Sub-main to DB2"; the sub-board draws its main switch (isolator) under the sub-main line.
- Rad/Rail label per circuit (rooms too), bigger; Alarm label on alarms; rows with labels get headroom.
- Control circuit Points = contactor coils drawn; each coil has a neutral return stub (N).
- Fan-only lighting room: no "No lights set" gap.
- Plain ring: rows balanced and left-aligned; socket cable runs straight over each plate with one drop.
- CCU "COOKER" caption under the plate, readable.
- Editors: spur type toggle under the Spur line; contactor rows compact (chips + picker and label side by side, captions always shown).
- Tests: tests/v443b_review.test.mjs.

## v0.44.4 (live 2 Nov 2026)
- Local switch / isolator: header summary updates live and after reload (e.g. "Switched FCU 13A"); inner labels are "Type" and "Rating". The label "Local isolator" is now "Local switch / isolator" in the editor, diagram, key and PDF (data field `diagram.isolator` unchanged).
- "Add to circuit" picker tiles: colours moved to CSS. Dark = dark boxes, white text; light = white boxes, near-black text. Dark rule hand-added to dark.css and tools/dark-manual.css (gen-dark.py is out of step with hand edits; don't re-run blindly).
- No load guessing (owner: "Don't guess, I'll pick"): item-type circuits (not lighting, sockets, rooms, control) draw only picked items; no implied FCU from names; Points line says "point(s)". A single picked load kind draws inline after the local switch (soloItem). Old certs that relied on the guess draw the circuit with no load. Removing the last item keeps `items: {}`.
- Tests: tests/v444_iso_picker.test.mjs; older guess-based tests updated. Cache sparky-v0.44.4.

## v0.44.5 (live 2 Nov 2026)
- New items Hob, Oven, Combi oven (item keys `hob`, `oven`, `combi`; nothing else in the stored format changed). Own symbols in the Cooker box style: hob = two rings; oven = handle bar over a door window; combi = oven window with a microwave zigzag. Grey "Hob" / "Oven" / "Combi" labels above on the diagram/PDF (not on picker icons); key entries Hob / Oven / Combi oven. Cooker unchanged. A single picked one draws inline (SOLO_OK).
- Tests: tests/v445_cooking.test.mjs. Cache sparky-v0.44.5.

## v0.44.6 (PUBLISHED 3 Nov 2026, Matthew: "Make live")
- Grey labels above Immersion, Cooker, Shower (like Rad). Slots widen to fit each label, so neighbours never collide (LOAD_LAB / labW in wiring.js).
- New items: Hybrid inverter (`hybinv`), DC rotary isolator (`dciso`), AC rotary isolator (`aciso`), PV panels (PV array) (`pvarray`), Battery (home storage) (`battery`; with a hybrid inverter on the circuit it hangs below the inverter on its DC side, label beside it). Own box-style symbols; labels Inverter / DC iso / AC iso / PV; AC/DC marked inside the isolator. Picker, diagram, PDF, key. Only drawn when picked.
- Room summaries never show 0 counts (sockets and lighting rooms); full names: "1 double socket", "2 single sockets".
- "View PDF" button at the foot of the Wiring diagram screen: diagram-only PDF (pdf.js diagramOnlyPdf, same drawDiagramPdf), opened in the app's PDF viewer (Share / print), same as certificate PDFs.
- Tests: tests/v446_labels_solar.test.mjs, tests/v446_diagram_pdf.test.mjs. Cache sparky-v0.44.6.

## v0.44.7 (PUBLISHED 3 Nov 2026, Matthew: 'Go live')
- Items editor: each item's icon + full name on its own line; controls beneath, right-aligned, in fixed slots (- n + | ↑ | ↓ | ✕) with a blank slot where an arrow can't go, so every row lines up. Rooms' item lists share it.
- Drag: big ≡ grip on each movable item (pointer events with capture + pointercancel, works in the Android app); the row follows the finger with a shadow, a blue line shows where it lands. Arrows kept.
- Adding solar items puts them in wiring order from the board (insertKind in wiring.js): AC iso → Inverter → DC iso → PV. Already-placed items are never moved; everything else goes on the end.
- Diagram: with a hybrid inverter, its DC side is one trunk down from the inverter with parallel branches: one string per DC iso (max 3, labelled MPPT 1..3 when more than one), each to its own PV; extra PVs go on the last string; then the battery branch. No series DC isolators.
- Tests: tests/v447_strings_order.test.mjs. Cache sparky-v0.44.7.

## v0.44.8 — PUBLISHED 3 Nov 2026 (Matthew: 'Go live')
- Solar wiring: every MPPT string and the battery now has its own separate cable from its own point on the inverter's bottom edge (down, then across). No shared vertical bus, no junction dots. The first branch leaves furthest right so no cables cross (screen and PDF).
- Tests: tests/v448_own_cables.test.mjs (one drop per branch, no dots, no crossings; 2 and 3 strings + battery, screen W380 and PDF W560).

## v0.37.0 beta — PUBLISHED 30 Oct 2026, main 6180334 (Matthew said go live): polish-intuitive
Continue button, "On the IET form" lines, on-site section order (screen only), simpler PDF card, issued prompt after sharing, red readings setting (on by default), setup card, single Add certificate, fairer progress, level circuit boxes. Cache sparky-v0.37.0. (Note restored 9 Nov 2026 from an uncommitted edit on the old v0.36.5 checkout.)

## v0.45.0 beta — PUBLISHED 9 Nov 2026 13:48 GMT, main 605886d (Matthew: 'Go live' 13:47)
Cache sparky-v0.45.0. No change to data or sync formats.
Fixes
- checks.js limitZs: on TT only a real IΔn (`num(rcdIdn) > 0`) or an RCD device gives the 50 V / IΔn figure. "N/A" in the RCD boxes used to give 1667 Ω (no red flag, and the PDF printed 1667).
- checks.js: RCD time ">300" (tester stopped) is red when the number is at or over the limit ("Over 300 ms: it didn't trip…"). IR "<1" (or "<0.5" at 250 V) is red when the number is at or under the minimum ("Under 1 MΩ: below…").
- Presets: remembered when you really leave a circuit (hash differs from the one it opened on), quietly. The old hashchange listener fired after the next circuit had drawn, so opening a circuit popped "Saved … as a device preset". Card shows "✓ Saved as a preset" or "saved when you leave the circuit · Save now".
- Continue button: display flex, so the text sits in the middle.
- SPD "operational status confirmed": full width when there's no "Not operational" box (EIC/MW).
- certdelete.js: flushTrash runs one at a time and every queue change goes through editQueue/queueTrash, so a delete during a flush can't wipe a queued folder id (sync_v26 step 4 failed about 1 in 5).
Streamlining
- Circuit page: Copy to next way + SPARE / N/A up top; Copy circuit, Template, Delete, Say readings under "More". Disconnection time + own max Zs folded under the max Zs box (opens itself when 5 s or an own figure is set). AFDD folded (opens itself when filled). One S-type control: the S chip sets rcdType 'x S' and rcdS together; the old tick is gone (an older circuit with only rcdS shows the chip on).
- Board page: Test across / + Circuit / Scan first, then Board details (open only on a new board: no circuits and no Zdb), then circuits. "Fill the empty boxes on every circuit:" chips only once there are circuits.
- Certificate page: "Test across circuits" button (first board with circuits; not MW). One "Share PDF" (the email share: subject and message filled in; mailto fallback), View PDF, Circuit chart. Tick "Add the wiring diagram to the PDF".
- Wiring diagram: off in the PDF unless ticked. `diagramInPdf` = `cert.diagramPdf === true`. Same per-certificate field as before, so existing jobs follow the new default; one where he'd switched it off and on again (true) keeps it.
- Jobs page: no gear up top (Settings is in the bottom bar). New job: Phone, Email, Notes under "More details" (opens itself if a saved customer fills them).
- Wording: "On the IET form: schedules" (formRef in certmodel.js), "1 circuit has a reading / 2 circuits have readings".
Tests
- New tests/v450.test.mjs. Updated for the new diagram default: v05, v380 (diagram ticked on). v313 regex for the SPD row.
- tests/jspdf-node.cjs + tests/setup-jspdf.sh replace the hard-coded /workspace/sparky-work/npm path (old path still used if it's there).
- restore_mock.py clicks #restore-new (or opens More for the small button). sync_v26.py also skips the "Zs Pro" root folder.
- Shots: /workspace/polish-review/zspro-next/{before,after} (shots.py, interact.py).
Android: TWA versionCode 5 / versionName 0.45.0, same package io.github.mattytattie.sparky and key, so it installs over the old app. Released 9 Nov as GitHub release app-v5 (asset ZsPro-0.45.0.apk, sha256 e8884d16…4554). See /workspace/sparky-android/BUILD-NOTES.txt.

## v0.45.1 (PUBLISHED 9 Nov 2026 14:19 GMT, commit b0a474b)
- DB2 and later boards: board details now have a "Main switch" block, the same boxes as DB1's (location, BS, poles, current, voltage, "breaker or fuse" and "is an RCD" ticks that show more boxes). Stored in optional `board.main` (same keys as `cert.parts` ms fields). Shared via `mainSwitchFields(pre)` in certmodel.js.
- Parts list lists every board's main switch (js/boardmain.js). A BS EN 60947-3 switch that isn't a breaker or RCD reads "Main switch: 100 A DP isolator (BS EN 60947-3)" (DB1 too).
- Board photo scan fills that board's blank main switch rating (never overwrites).
- Parts list says "No main switch listed: add it in DB2's board details" (link) when a board has none.
- Web-only. No APK rebuild needed. Tests: tests/v451.test.mjs (616 pass).

## v0.45.2 (PUBLISHED 9 Nov 2026 15:28 GMT, commit 9f71143, live 15:39 GMT)
- PDF (EIC and EICR): a later board's main switch (board.main) prints as one extra line in its circuit details header: BS, poles, current, voltage, then breaker / RCD details if ticked, else its location. Only when filled in; DB1 and older certificates print exactly as before (sample PDF text identical).
- DB1's board details: "Main switch: 100 A DP isolator (BS EN 60947-3). Entered in Earthing, bonding and main switch." (link). Blank: "not filled in yet. Add it in …".
- Board page: the Board details card now has the same 12px gap above it as the other blocks (it was touching the fill chips).
- Web-only. No APK rebuild needed. Tests: tests/v452.test.mjs (621 pass).

## v0.45.3 (PUBLISHED 9 Nov 2026 17:18 GMT with v0.46.0, commit 0a24da9)
- Wiring diagram (screen and PDF): no separate "Main switch" box between Meter and DB1. Each board block shows its main switch under its title: DB1 from the certificate's main switch section ("Main switch: 100 A, 2-pole, BS EN 60947-3"; blank = "Main switch: not recorded" in the light N/A grey, as the old box showed N/A); DB2+ from board.main, only when filled in. A sub-main board with a blank main switch keeps the old "Main switch: isolator" on its supply line; when filled in, that suffix goes (the block line says what it is). wiring.js msDetail / boardMainLine.
- DB1 'Supplied from' chips (same look as the other boards'): "Meter" (default) / "Meter via connector block". The connector block button stores board 1's supplyKind = 'tails' (an existing optional key; "Meter" deletes it). Never guessed from DB1's text, so old jobs draw exactly as before (diagram SVG byte-identical). When on, the diagram (screen + PDF) draws the connector block on the main chain between Meter and DB1 ("Meter tail connector block: feeds DB1 and DB2" when other boards are on tails; those boards say "(the same block as DB1)"), and it's in the key. Not added to the parts list (it lists protective devices only, and one block feeding several boards would double-count).
- Web-only. No APK rebuild needed. Tests: tests/v453.test.mjs, tests/v453b_tails.test.mjs (630 pass).

## v0.46.0 (PUBLISHED 9 Nov 2026 17:18 GMT, commit 0a24da9, live 17:22 GMT; includes v0.45.3)
- Check certificate (js/certcheck.js checkCert): runs before every certificate PDF (View/Share) and from a "Check certificate" button in the PDF card. Groups: Needs fixing (red circuit flags from checkCircuit, e.g. Zs over max, IR below minimum, RCD too slow; EICR overall Satisfactory with a C1/C2), Still to fill in (each unfinished section with its missing fields, same rules as the section dots), Worth checking (FI with Satisfactory, Unsatisfactory with no C1/C2, coded observation with no text). Each line links to the place to fix it. "Go back" / "Make PDF anyway"; never blocks. Diagram-only PDF isn't checked.
- Quick fill on a circuit's Test results (js/quickfill.js): Ring / Radial / Lights. Empty boxes only: IR 500 V, >999, >999, polarity ✓, R2 N/A, RCD test button ✓ (or N/A + trip time N/A when no RCD), AFDD button N/A when no AFDD; Ring ticks "Ring final circuit", Radial/Lights untick it (so r1/rn/r2 show N/A). Typed values that differ are listed with Cancel / Only empty boxes / Replace these too. "Undo <name>" button puts back exactly what was there.
- Same RCD trip time (js/rcdreuse.js): on Test across circuits, RCD step, one card per shared RCD (groupCircuits rule, 2+ circuits, RCBOs left out). One time box, circuits ticked (untick ones on another identical RCD), "Apply to ticked circuits"; typed times listed with Cancel / Only empty ones / Replace; Undo.
- No new stored fields (only existing circuit keys, and c.ring which already existed). DB name, section ids, backup/sync format unchanged. Web-only, no APK rebuild. Tests: tests/v460.test.mjs (645 pass).

## v0.47.0 beta (PUBLISHED 9 Nov 2026 19:43 GMT, commit fd5bf77, live 19:43 GMT; Matthew: "Go live with v0.47.0")
Fixes all 19 findings from the fake 4-DB EIC walk-through (/workspace/polish-review/eic-walkthrough/findings.md).
New optional fields only (old jobs open and print unchanged): board.earthing ('TT'), board.ra, board.elType,
board.elLocation, circuit.rcdNo ('1'/'2'/'3', which RCD on a split-load board). No DB, key or backup format change.
- TT per board (checks.js boardCtx/boardIsTT): Table 41.5 + RA × IΔn ≤ 50 V, amber if no RCD; prints in the board
  header, section G (by board) and the diagram (earth symbol). All ctx builders use boardCtx.
- RCD main switch = the board RCD: one set of boxes (main switch's, with type + S chips, field type 'rcdtype'),
  mirrored into board.rcd* (boardmain.js mirrorMainRcd / liftBoardRcdToMain / boardRcdView). PDF row keeps location.
- Parts list: one line per physical RCD (BS/IΔn/rating/rcdNo, S ignored), RCD main switch is one "Main switch:" line,
  SPD device line, meter tail connector block line (once), "Circuit 8" singular, it.label for "RCD 1: …".
- Templates: ring final sets ring:true, "Ring final: sockets", cable picker; template device boxes recorded in autoF
  so RCBO→MCB refills from the board RCD; releaseRcboRcd for older circuits; "Is this MCB on an RCD?" prompt.
- Board RCD S carries down (syncBoardS) + amber on mismatch; S trip window used when type says S.
- Chips are radio-like (no clear on second tap); optional chips get a small Clear.
- Generation: "Fed by:" row on the schedule, diagram board line + "Source:" on the circuit; battery chips (570.6.2.2,
  570.6.7.203 / PAS 63100). EV chips (722.531.3.101, 722.411.4.1) + amber check in checkCircuit.
- "Use my details (blanks only)" on signatory sections (certmodel fillPeopleBlanks).
- Signature capped/fitted on page 1; max Zs fmtZs (1667 not 1667.00; own figure as typed); "(outbuilding)" only on
  sub-main/TT boards; empty board not "Section complete"; section letters per cert type; DB1 OCPD blank → N/A.
Tests: tests/v470.test.mjs. Walk-through re-run: /workspace/polish-review/eic-walkthrough-v0470/.
Live check 9 Nov 19:5x GMT: https://mattytattie.github.io/sparky/sw.js serves sparky-v0.47.0 (Pages deploy 19:43:15–19:43:40 GMT,
last-modified 19:43:34 GMT); headless 390px smoke on live: app opens (0.47.0 beta, cache sparky-v0.47.0), cert opens, DB2 TT max Zs 1667,
PDF builds (7 pages), no page errors. Web-only: no APK rebuild (ZsPro-0.45.0.apk still current).

## v0.47.1 beta (PUBLISHED 9 Nov 2026, commit b93e775 (branch v0.47.1), pushed 20:38:35 GMT, live 20:39:21 GMT; Matthew: "Go live with v0.47.1")
Board photo scan fixes from Matthew's DB2 Garo photo ("I tried uploading this to db2, didn't work"; 20:08 GMT).
The real photo never reached the box: reproduced with a drawn stand-in of the same board (polish-review/garo-scan/).
What went wrong on v0.47.0: (1) a sideways photo (breakers top to bottom) read almost nothing: 2 blank "Couldn't read
the rating" ways, no main switch; (2) even upright, the 63A 300mA RCCB was taken for a second main switch (63A, no curve
marking) and merged into the 100A isolator, so the board RCD was lost; nothing filled the board's RCD or SPD boxes.
- ocr.js: uprightPhoto(): if the quick whole-photo read finds little breaker text (<8 items), also read the photo turned
  90 and -90 and keep the clearly better one (p.turned). Boxes drawn round a sideways row that read nothing: the same,
  with the boxes turned (turnRect). Real upright photos read exactly as before (top/bottom row + crops checked).
- cuscan.js: RCCB/DCCB/RCD/61008 words, or mA + >=25A with no curve marking and no RCBO word = kind 'rccb' (the board's
  RCD, not a circuit, never merged into the main switch). 60947 = main switch (bs 60947-3); 61643 / Imax / "SPD T2" =
  SPD (Type 2 when Imax or T2 read); GARO and DCB (Garo MCB) count as breaker faces.
- Scan review: "Not a circuit: RCCB 63A 300mA (goes in the board's RCD)", note when the photo was turned, "Turn ↻" button
  on each photo. On Add: board RCD boxes (all blank only) get BS EN 61008 + rating + IΔn (+ type if read), MCB circuits
  pick it up (fillBoardRcd); SPD read as Type 2 ticks T2 if no SPD type ticked; main switch BS 60947-3 if blank.
Then Matthew's real photo (polish-review/garo-scan/matthew-db2-real.jpg, NOT in the repo): live v0.47.0 gave one "B6" way and
nothing else. Second round (same branch):
- turnScore also counts maker/face words and clearly read words; turn when clearly better (his photo: 0 vs 10).
- Garo prints are at the top and bottom of each device: an auto-found row that reads little is read again 6x taller, full
  width, also in two halves (split), with the quick read's clear words (conf >= 80, e.g. "100A") added as hints.
- OCR spellings: In=63A, =300mA / ~300mA, IEC80947-3 (60947), Tmax/Emax/T2imax (Imax, T2), ~275V (Uc) = SPD.
- A 2-module RCCB's Test / mA / In=63A columns join the RCCB (only RCD-ish print; an unread MCB beside it stays a way).
  Adjacent SPD items join into one. Main+main join keeps the bigger rating.
- Add: main switch BS EN 60947-3 goes in a blank box even if not read (review says "put in if blank: check").
- Scan crops never slivers (min width 0.25 x row height).
Result on his photo: B50 MCB circuit (on the board RCD), main switch 100 A BS EN 60947-3, RCD BS EN 61008 63 A 300 mA,
SPD T2. Other photos (top/bottom row, crops, fakes) read exactly as live. Tests: tests/v471.test.mjs with
tests/fixtures-garo-db2-words.json (OCR words off his photo, no image) (679 pass).
Live check 9 Nov ~20:40 GMT: https://mattytattie.github.io/sparky/sw.js serves sparky-v0.47.1 (last-modified 20:39:02 GMT).
Headless 390px smoke on live: app opens (0.47.1 beta, cache sparky-v0.47.1), cert opens, PDF builds (7 pages), no page errors.
Matthew's real DB2 photo scanned on LIVE (fake job, DB2): turned upright; B50 MCB circuit on the board RCD; main switch 100 A
BS EN 60947-3; RCD BS EN 61008 63 A 300 mA; SPD T2. Web-only: no APK rebuild (ZsPro-0.45.0.apk still current).

## v0.48.0 beta (PUBLISHED 14 Nov 2026, main e10d4ea, live ~08:15 GMT (sw.js serves sparky-v0.48.0); Matthew: "go live"; built 13–14 Nov)

Matthew said "go for it" on the open 10 Nov list and the 13 Nov calculator + diagram audit (faults, upgrades, and the two items added at the end). APP_VERSION `0.48.0 beta`, SW cache `sparky-v0.48.0`. Live stays v0.47.1 until he says go live. **Update 14 Nov: now live (see the live smoke at the end of this section).**

What changed (optional fields only; DB name `sparky-certs`, storage keys and backup/sync/export format unchanged; old backups still load):

- **No device fitted / spare:** presets are not highlighted; Type and Rating have an N/A chip (Rating chips still appear when Type is N/A); `applyNoDevice` writes N/A on the whole row (device boxes + test results), still editable by hand; leftover B / 3 A / 500 V on already-ticked old certs (no `noDevAuto`) display as N/A until the next edit. Optional `c.noDevAuto`.
- **Device presets:** identical-looking B50 chips merge (`clean()` strips leftover RCD from MCBs that have no own RCD); `distinguishName()` labels real differences.
- **Diagram ring vs radial:** `isRingC` uses the same rule as the schedule tick (`isRingCircuit`). Kitchen sockets, 32 A 2.5 mm², tick OFF, draws as a radial; upstairs 32 A 4 mm², tick ON, no "ring" in the name, draws as a ring.
- **Schedule cable check:** optional ambient / grouping / Ci on the circuit (`c.ambient`, `c.grouped`, `c.grouping`, `c.ci`) → Iz after factors, same sums as Check. 6 mm² T&E method C at 55 °C: It 47 A, Ca 0.61, Iz 28.67 A, amber vs 32 A. With no factors, the old "before correction factors" In-vs-It wording is unchanged. Folded "Correction factors and maker I²t (optional)" on the circuit page.
- **Name-based load symbols:** cooker, shower, EV, immersion, heater (and hybrid inverter) are drawn from the description when points are blank, without writing `c.points`. Forgiving: case-insensitive, extra words ignored, typos/abbrevs (`showr`, `elec shower`, `cookr`, `imm`, `EV` / `car charger`). A user item list always wins, even if emptied. Generic "N × points" stays text-only.
- **Prev / All / Next bar at 390px:** the circuit page is a flex column (`.circuitpage` / `.circuit-scroll` / `body.circedit`); the bar is a real footer, always visible, and does not cover rating chips or RCD fields at 390px or 1440px. `pagein` no longer uses `transform` (that had made `position:fixed` stick to `main` on phones).
- **Comma decimals:** shared `dec()` in `js/calc.js` (re-exported from `calckit.js`) in every calculator UI and in the core sums (`sizeCable`, `voltDrop`, `designCurrent`, `lengthFromR1R2`, etc.). `9,5` kW and Ze `0,35` work.
- **Check calculator:** full Table 52.2 Ci picker; **"Use on a circuit"** (cable + device only, never test results — same plan as Size).
- **Table 4B1:** 90 °C Ca at 25 °C is 1.04 (√((90−25)/(90−30)) = 1.0408), same as the 20 °C column. 70 °C at 25 °C stays 1.03.
- **`lengthFromR1R2`:** ring-aware (measured R1+R2 on a ring is loop/4, so length = radial × 4) and comma-safe; the circuit page shows the hint on rings too.
- **"Single-phase 230 V"** at ≤420px stacks as one full-width chip, no orphan "V".
- **Maker I²t:** optional (`c.i2t`) on Check, Size, and the circuit fold; `adiabatic({ makerI2t })` uses it when given, otherwise the conservative default.
- **Diagram "Share as PNG"** next to View PDF (`#diagrampngbtn`).
- **Cable labels:** `C3 (circuit 5)` so drawing-order C-numbers sit next to the circuit number.
- **Short RCD hints:** EV Type B / 6 mA RDC-DD (Section 722); Type A for sockets (outdoor wording if the description mentions outdoor); S-type if IΔn ≥ 100 or the board is upstream of 30 mA.
- **Spurs on rings and radials:** each spur is its own item (`c.diagram.spurList`: device + what it feeds — FCU → boiler/extractor/heater/towel rail, single/double socket, cooker hood, light, etc.). The diagram takes each spur from a socket on the ring or radial (spread across sockets, or stacked from one if there are more spurs than sockets), then runs to the spur device and the load it feeds. Optional per-spur "From: Socket N / Junction box" (default: next socket). If the circuit has no socket items (e.g. a radial of FCUs), the spur comes from a JB on the cable. Points served is left as Matthew set it, with a hint and an optional "Set points to N".

Tests: `node --test tests/*.test.mjs tests/*.test.js` — 692 pass, including new `tests/v480.test.mjs` (old-backup `parseBackup`/`planRestore`/`normaliseCert`, ring/radial, Iz after factors, forgiving symbols, spurs, applyNoDevice, presets, maker I²t, Ca 1.04, commas). Headless Chromium at 390px and 1440px on a fake 4-DB EIC (no customer data). Diagram and EIC PDFs: 0 overlaps (`tests/pdf_overlap.py`). Source backup before the work: `/workspace/polish-review/zspro-v0480/sparky-app-v0.47.1-HEAD-04d85b9.tar.gz`. Screenshots: `/workspace/polish-review/zspro-v0480/shots/` and `/workspace/polish-review/zspro-v0480/for-matthew/`.
Follow-up (same evening, still local, not published): (1) A leftover "Rail" caption on a towel-rail spur sat on the spur row above (Kitchen: over the Single socket). Spur rows now draw the device and then what it feeds, with no "Rail"/"Rad" caption — the row label is enough. The same check was run on every device + load combo. (2) The hint "Spurs add up to 2, but Points served says 4" was wrong: Points served already counts the ring/radial sockets. It now says "Points served: 4 + 2 spurs = 6?" and offers "Set points to 6" only when that total does not already match, and never auto-writes. After Set, an optional `diagram.pointsIncludeSpurs` keeps the ring drawing the original 4 sockets (not 6).

Follow-up (Matthew: "The line from the spur doesn't come from a socket"): circuit-level spurs no longer drop from the left feeder under the sockets. Each spur's line starts at the bottom of a socket faceplate on the ring or radial. Multiple spurs are spread across different sockets; extras stack under a socket when there are fewer sockets than spurs. An optional `s.from` (`''` | `'1'`… | `'jb'`, omitted when empty) picks a socket or a junction box; the default is the next socket (bottom-row first on a multi-row ring). A circuit with spurs but no sockets (e.g. a radial of FCUs) gets a JB on the cable and the spur leaves that. Same on screen and in the PDF, at 390px and 1440px; PDF overlaps 0. Old backups still load (`from` is optional). Version stays 0.48.0. Not pushed.

Tests after this follow-up: 695 pass (`tests/v480.test.mjs` covers socket-origin drops, stacking, `from=3`, and the JB fallback). Screenshots opened and checked: `/workspace/polish-review/zspro-v0480/for-matthew/1-diagram-rings-spurs-cooker-390.png`, `/workspace/polish-review/zspro-v0480/for-matthew/1-diagram-rings-spurs-1440.png`, `/workspace/polish-review/zspro-v0480/for-matthew/6-diagram-pdf-page1.png` (and `/workspace/polish-review/zspro-v0480/pdf/diagram-v480.pdf`, `/workspace/polish-review/zspro-v0480/pdf/diag-new-1.png`). Raw captures: `/workspace/polish-review/zspro-v0480/shots/390/01-diagram-viewport.png`, `01-diagram-full.png`, `/workspace/polish-review/zspro-v0480/shots/1440/01-diagram-viewport.png`.

Follow-up 2 (Matthew, 390 screenshot: "Single" label drawn through the hanging single-socket faceplate, and a stray horizontal tick on the drop above it): a hanging spur socket no longer draws the ring's through-cable (`symbol(..., { hang: true })`), so there is no stub. Every spur label now sits to the right of its symbol, level with it (centred on the faceplate for a hanging socket), the same for every device/load. Groups are placed right-most first; a group whose labels would reach a group to its right drops below it, so drops pass left of everything already drawn. Auto spurs use the bottom socket row only (so a drop never crosses another socket); "From: Socket N" on an upper ring row routes down the channel between columns. `tests/pdf_overlap.py` now also flags text over symbol shapes (small white faceplates/boxes) on WIRING DIAGRAM sheets, and checks `.svg` screen dumps; it flags the old PDF ("Single" over the plate). `tests/shape_overlap.mjs` does the same on `layout()` shapes, plus a hanging-socket tick check. Diagram + EIC PDFs and the 390/1440 screen SVGs: 0 overlaps. All device × load combos, stacked (2 sockets, 3 spurs), JB fallback and upper-row routing checked. Tests: 696 pass. Zooms: `/workspace/polish-review/zspro-v0480/for-matthew/1b-spur-zoom-390.png`, `6b-spur-zoom-pdf.png`, `8-spur-cases-stack-jb-combos-390.png`. Not pushed.

Follow-up 3 (14 Nov, Matthew approved: "FCU in the ring"; still local v0.48.0, not pushed): a spur item whose device is an FCU or SFCU can now sit IN the ring or radial instead of being spurred off it. Data: optional `s.place = 'in'` and `s.after` (`'0'` = before socket 1, `'N'` = after socket N, omitted = at the end) on `c.diagram.spurList` items. `updateSpur` drops both when the device is no longer an FCU/SFCU or the place is cleared; `addSpur` ignores `place` for other devices. Editor (`spurEditor` in js/schedule.js): for FCU/SFCU a **Where** select ("Spur off a socket/JB" / "In the ring" or "In the radial", by `isRingC`). When in the ring, a **Position** select (`spurAfterOptions`) replaces From. Diagram (js/wiring.js): `inRingSeq()` splices `fcuin`/`sfcuin` pseudo-kinds into the run in `ringPlain` (hairpin rings) and the horizontal radial. `symbol()` draws them as the FCU/SFCU faceplate under the cable with a drop into the top, like a socket. Anchors go to `inAnchors` (not `sockAnchors`, so socket numbering and "From: Socket N" are unchanged). `circuitSpurSection` hangs only the load off the FCU plate (channel route from an upper ring row), label to the right ("Unswitched FCU in the ring → Boiler"). No JB is added for in-ring items. Rooms layouts (ringRooms etc.) have no in-ring slot yet: the item falls back to a normal spur from the socket it sits after (still drawn once, labelled "in the ring"). Points: `roomPointsNote` says "Points served: 8 + 1 spur + 1 FCU in the ring = 10?". The total is unchanged (the FCU is one point) and Set points works as before. Old items: byte-identical `layout()` output vs 9c88410 on the old seed. Tests: 703 pass (new `tests/v480_fcu_ring.test.mjs`). `hangingSocketTicks` now ignores square FCU plates, whose through-cable is by design. Diagram + EIC PDFs (seed now has an FCU in the downstairs ring after socket 6 and an SFCU at the end of the upstairs ring) and the 390/1440 screen SVGs: 0 overlaps. Screenshots: `/workspace/polish-review/zspro-v0480/for-matthew/9-fcu-in-ring-390.png`, `9b-fcu-in-ring-editor-390.png`; raw `/workspace/polish-review/zspro-v0480/shots/1440/09-fcu-zoom.png`, PDF raster `/workspace/polish-review/zspro-v0480/pdf/diag-fcu-1.png`/`-2.png`. Version stays 0.48.0 / sparky-v0.48.0.

Follow-up 4 (14 Nov, Matthew: "Can we do something so we know that where the lines cross that they aren't actually connected"; still local v0.48.0, not pushed): standard drawing convention for cables, as a post-process in `layout()` (js/wiring.js, `markCrossings(shapes, F)`, exported), run on every head/board/rcd/circuit block just before the key is built, so it applies to every circuit type and is identical on screen (SVG) and in the PDF.
- **Hop-overs:** an axis-aligned horizontal and vertical cable crossing in both interiors (not within 0.6 px of either end, both ≥ 8 px, not inside a symbol). The vertical is split and bridged with an 8-segment semicircle bulging right; radius max(2.6, 0.3·F). Arc segments carry `hop: true`. Crossings closer than one hop share one. No hop if it would run past the line's own end. Idempotent.
- **Junction dots:** a filled `circle` with `dot: true`, r = max(0.15·F, 0.95·line width), in the line's colour, where ≥ 3 distinct solid cable directions meet and at least one line ends there.
  - Stubs shorter than 6 px don't count (a socket's drop into its plate), and nor do through-bars under 12 px (a coil's N terminal).
  - Dashed lines don't count (switch wires, links not recorded), nor do `sym: true` lines (earthSym).
  - Points inside or within ~4.5 px of a small symbol (rect ≤ 60×50 or circle) are skipped, so a line ending at a symbol terminal gets no dot. Room boxes are not symbols.
- **Key:** `xhop` 'Lines crossing, not connected' and `xdot` 'Connected', drawn with the same helper, shown only when the diagram has one.
- **Where dots land on the fixtures:** breaker tees off the board/RCD bus, supply-chain box tees, the time clock split to coils, room feeder tees, JB splits, an MW "spur added" tee off the ring. Hops land on spur drops crossing the ring return, the lighting feeder crossing JB runs, and the MW spur crossing the ring return.
- **Caveat:** only horizontal/vertical lines are considered (diagonals are symbol details). In the PDF fixture the key grows by one row, so the cable list now ends on page 5.
- **Tests:** 709 pass (new `tests/v480_crossings.test.mjs`). `tests/v431_ccu.test.mjs` now looks only at the circuit block and ignores `dot` circles (the key has line samples now). `pdf_overlap.py` (0 on diagram + EIC PDFs and the 390/1440 SVGs) checks text vs text/rects, so arcs and dots don't trip it.
- **Screenshots:** `/workspace/polish-review/zspro-v0480/for-matthew/10-crossings-390.png` (same ring/FCU zoom as shot 9), `10b-crossings-1440.png`, `10c-crossings-pdf-page1.png`, `10d-crossings-pdf-zoom.png`, `10e-crossings-key-390.png`. Version stays 0.48.0 / sparky-v0.48.0.

**LIVE 14 Nov 2026 ~08:15 GMT, main e10d4ea** (Matthew: "go live"). Live smoke ran 14 Nov ~08:17–08:19 GMT against https://mattytattie.github.io/sparky/ in headless Chromium at 390 and 1440, using fake seed data only (no Drive). Script and captures: `/workspace/polish-review/v0480-live/` (`smoke.py`, `smoke.json`, screenshots, PDFs). All PASS at both widths:
- **New service worker:** controller is `/sparky/sw.js`. Caches are only `sparky-v0.48.0`.
- **Version:** `0.48.0 beta` (module, Settings and sidebar).
- **Console:** 0 page errors, 0 console errors.
- **Old backup:** a v0.18-shaped backup (no new fields) restores through `importAll` (3 records). The cert opens, and its old FCU spur draws as an ordinary spur.
- **Diagram:** spurs (Single socket, SFCU → Towel rail), FCU in the ring (downstairs, after socket 6) and SFCU in the ring (upstairs). Key has "Lines crossing, not connected" and "Connected". 3 hops and 11 junction dots.
- **Spare way:** the schedule row is N/A all the way across, and the circuit page has its N/A chips. The certificate PDF's spare row is N/A too.
- **Calculators:** Check, Size, Ring, MD, Fault, DC/PV and Symbols all render with no errors. Comma decimals work (ring length from 0,195 = 40 m; dec('9,5') = 9.5).
- **PDF:** the certificate (16 pp) and diagram-only PDFs are made by the live code. `tests/pdf_overlap.py` finds 0 overlaps on both PDFs and both screen SVGs. View PDF opens the viewer.
- **Cosmetic, not a regression:** at 390 the PDF viewer header wraps a long file name over several lines. v0.47.1 did the same.

## v0.48.1 beta (LIVE 14 Nov 2026: main d367cb7, live sw.js serves sparky-v0.48.1 from 08:59:57 GMT)
APP_VERSION `0.48.1 beta`, SW cache `sparky-v0.48.1`. Two items from NIGGLES "After v0.48.0". No change to the DB name, storage keys, section ids or backup/sync/export format. Only new optional values on `c.diagram.spurList` items.

1. **Sockets in line** (js/wiring.js). Every socket faceplate (double/single, switched/unswitched, outdoor IP) is now centred on its cable, with the cable running into one side and out of the other, like the DP switch. This applies on every layout: hairpin rings (`ringPlain`/`hairpin`), the horizontal radial, rooms rings (`ringRooms`), rooms radials (`sockRoomsSection`), item rooms (`chain`), room spur rows, the ring/radial "singles" spur rows, and the Minor Works new-spur row.
   - `loadR` for sockets is now exactly the plate's half-width, so cables meet the plate edges.
   - `symbol(..., { hang: true })` keeps the old "fed into the top" drawing for sockets at the end of a spur drop.
   - `plateBot(k, S, cy, hang)` and `ipMark(..., hang)` know both positions.
   - In-ring FCU/SFCU (`fcuin`/`sfcuin`) and the new `dpin` are drawn the same way, in line (`IN_KINDS`).
   - The old room DP counts (`dpu`/`dps`): the DP is in line and its socket now sits in line at the end of the up-and-over spur.
   - **Hairpin:** the LAST row's sockets (and in-ring FCU/DP) sit on the lower leg (`hairpin` returns `sy`), so a spur dropped off the bottom of a socket crosses nothing.
   - **Rooms ring:** when the circuit has spur-list items, the last room's last row sits on the way back (`onRet`) for the same reason.
   - Room boxes and row pitches have been tightened for the centred plates.
   - The spur drop into a spur device (FCU/DP) now stops at the plate's top edge instead of running under its face.
2. **DP switches on the spur list** (js/wiring.js, js/schedule.js).
   - New devices: `dp20` "20 A DP switch" and `dp45` "45 A DP switch" (`DP_DEVICES`, `isDpDevice`).
   - They work like the FCU: Where (spur off a socket/JB, or in the ring/radial via `canSitInRing`) and Position/From.
   - It feeds (`DP_LOADS` via `spurLoadsFor(device)`): single/double, switched/unswitched, outdoor single/double (IP), washing machine, dishwasher, tumble dryer, fridge/freezer, boiler, cooker, oven, hob, immersion, heater, towel rail, extractor, other.
   - `updateSpur` drops a load the new device can't feed (e.g. DP → FCU with a socket load).
   - Drawing:
     - a DP faceplate (`dpsw`) on the drop, or `dpin` in line in the run
     - a socket load hangs off the DP's bottom, fed into its top (IP badge for outdoor)
     - cooker/oven/hob/immersion use their symbols; the other appliances use the fixed-appliance box
   - Label, e.g. "20 A DP switch in the ring → Single socket (switched)".
   - Key entry "DP switch (20 A / 45 A)".
   - Points: one point per item, as before. `roomPointsNote` says e.g. "Points served: 6 + 1 spur + 1 FCU + 1 DP switch in the ring = 9?".
   - Old room counts `dpsw`/`dpsws` are unchanged (still "DP + socket" in the room editor and drawn as above).

Checkers:
- New `linesThroughPlates()` in tests/shape_overlap.mjs: no cable may run across a faceplate.
- The IP badge caption is allowed on its own plate in shape_overlap.mjs and in tests/pdf_overlap.py (PDF and SVG). AC/DC have been added to the caption list.

Tests:
- 719 pass.
- New file: tests/v481.test.mjs.
- Updated for the new geometry: v480_fcu_ring (FCU in line), v480_crossings (bottom-row spur drop has no hop) and the editor regex.
- The version check has moved from v480 to v481.

Overlap checks:
- Diagram + EIC PDFs: 0 overlaps.
- 390 SVG: 1 false positive, from the SVG checker's rough text-width guess on the key label "Single socket (unswitched)". The real render is clear.
- All sample fixtures at 360/390/1100/1440/560: 0 text/plate/tick issues.

Fake data only. Artefacts:
- Screenshots: `/workspace/polish-review/zspro-v0481/for-matthew/` (1 rooms ring, 2 hairpin ring with FCU + DP in the ring, 3 DP "It feeds" editor, 4 PDF page 1).
- PDF seed: `/workspace/polish-review/zspro-v0481/make-pdf.mjs`.
- Screenshot script: `/tmp/shot481app.py` (copy in the polish-review folder).

Follow-up (14 Nov 2026):
- Up-drawn loads (ringPlain in wiring.js):
  - `ups` is built from the in-ring items plus "from" socket spurs that are not on the last row.
  - `drawUp()` stacks the device, then the load, above the row, using the socket symbol option `{up:true}`.
  - Labels are bounded by the turn verticals and the next up item.
  - Each row's top gap grows by `extra[k]`.
  - Items in `upDone` are skipped by circuitSpurSection.
- Key: when both are used, the two DP entries are merged into "DP switch (local isolator, or 20 A / 45 A on the ring or a spur)".
- Tests:
  - New test in tests/v481.test.mjs covering 8- and 14-point hairpins, which must have zero hops and no overlaps.
  - The v480_crossings test now asserts 0 hops.

Not done:
- Rooms layouts still draw an in-ring FCU/DP as a spur off the socket it sits after.
- "From socket N" in an upper room is not honoured; those spurs come off the last room.

Live smoke (14 Nov 2026, about 09:05 GMT; 390 and 1440 viewports, fake seed data only), all checks pass. Results are in /workspace/polish-review/v0481-live/ (smoke.py, extra.py, smoke.json, extra.json, screenshots, PDFs):
- Service worker and cache sparky-v0.48.1; version 0.48.1 beta is shown in Settings.
- No page errors and no console errors.
- An old backup restores (3 records) and its diagram still shows the FCU as a spur.
- Sockets are drawn inline.
- The in-ring DP and FCU are drawn, and the rooms layout's DP + switched socket is drawn.
- The key has one merged DP entry and no "Local switch / isolator" entry.
- The DP's load on the top hairpin row is drawn upward (above the row, below the title text).
- Seed diagram: 0 hops and 12 dots. A synthetic crossing check of markCrossings drew a hop and a dot.
- The spare way shows N/A.
- All 8 calculators load with no errors.
- The View PDF viewer opens (16 pages).
- pdf_overlap.py: 0 overlaps on both PDFs at both sizes. The 390 SVG has one known false positive, in the key text.

## v0.48.2 beta (LIVE 19 Nov 2026: main 7a2aade pushed 19:37:26 GMT; live sw.js serves sparky-v0.48.2 from 19:38:00 GMT; Matthew: "Go live")

Rooms layouts (js/wiring.js):
- roomRun / roomRuns: in-ring FCU / SFCU / DP spurs are set into the rooms' runs. "After socket N" counts sockets across the rooms in drawn order, with a DP + socket counting as a socket, so it matches spurAfterOptions / spurFromOptions (roomSocketTotal). Room "spurs" counts are left out.
- ringRooms and sockRoomsSection (radial):
  - In-line items are drawn with symbol(kind 'fcuin' / 'sfcuin' / 'dpin').
  - Loads and spurs off them, or "From socket N" in that room, go UP through the shared upPrep / drawUpAt (moved out of ringPlain).
  - Each row's gap grows by extra[k]; ids are added to upDone.
  - Only the last room's last row drops down (circuitSpurSection, as before), and only when that crosses nothing.
- ordAnchors: socket N's anchor for circuitSpurSection, so a down-drop from socket N in the last room uses the editor's numbering.
- upLabels: on each row, labels run right up to the next item. If that leaves too little room, the item's stem is lengthened so it and its label stand above everything to its right (including DP + socket stacks, passed as fixed obstacles). Used by the hairpin too.
- Fixed: the last room's return row now draws the drop from the row above when that room has 3 or more rows.
- The editor is unchanged. The "Where" and "Position" dropdowns already work for rooms circuits.

Tests:
- tests/v482.test.mjs (5 tests): version and SW cache; rooms ring in line with items in the right box; start, end and two-row rooms; radial rooms; numbering; old data.
- The version check moved out of v481.test.mjs.
- Full suite 724 pass, 0 fail. Overlap sweep 0 bad blocks. pdf_overlap.py: 0 overlaps on the PDFs.
- Headless 390 and 1440 on localhost: SW sparky-v0.48.2, no page or console errors, the old backup loads, calculators OK, View PDF opens.

Review files: /workspace/polish-review/zspro-v0482/
- for-matthew/1-rooms-ring-fcu-dp-upper-spur-390.png
- for-matthew/3-rooms-spur-editor-390.png
- for-matthew/4-pdf-diagram-rooms-ring.png
- smoke/
- pdf/
- scripts: r482.mjs, r482b.mjs, shot482app.py, smoke-local.py, make-pdf.mjs

Not done: see NIGGLES (room "spurs" counts are not numbered; a second spur from the same socket falls back).

Live smoke (19 Nov 2026, about 19:40 GMT; 390 and 1440 viewports, fake seed data only), all checks pass. Results are in /workspace/polish-review/v0482-live/:
- Service worker and cache sparky-v0.48.2; version 0.48.2 beta is shown.
- No page errors and no console errors.
- An old backup restores (3 records) and its FCU still draws as a spur.
- Rooms ring: the in-ring FCU and the spur from socket 2 are drawn in the Hall box, the in-ring DP in the Utility box, and the towel-rail spur below the last room.
- 0 hops; 12 dots on the seed diagram.
- Hairpin DP still drawn upward; one merged DP key entry.
- The spare way shows N/A.
- All 8 calculators load with no errors.
- The View PDF viewer opens (17 pages).
- pdf_overlap.py: 0 overlaps on both PDFs at both sizes.

## v0.50.0 beta (LIVE 23 Nov 2026: main 966def1 pushed 21:49 GMT; live sw.js serves sparky-v0.50.0 from 21:49:57 GMT; Matthew 23 Nov 21:47: "publish zs pro update". Built from Matthew 19 Nov 22:18 "fix everything and implement ideas" on NIGGLES Audit 2)
Item-by-item: NIGGLES "Audit 2 (19 Nov 2026, v0.49.0)". Evidence: /workspace/polish-review/zspro-v0500/.
- New modules:
  - js/feed.js `parseFeed(text, boards, selfBi)`: the one "Supplied from" parser (DB1 circuit 9, DB1/9, DB1 - 9, DB 1, Circuit 9 of DB1, DB1 c9). Used by checks.feedOf, wiring.feedInfo and the board page picker. The picker writes plain text ("DB1 circuit 9"), so nothing new is stored.
  - js/rcdways.js: optional `board.rcdWays` ("1-6") and `board.rcd2` {rcdBs, rcdType, rcdIdn, rcdRating, ways}. `rcdForWay` → board/1/2/none; `rcdCoverFull` is the one sentence used by the board page, PDF row and diagram. ocpdfill.standardFor fills N/A on uncovered ways and rcdNo 1/2 (auto, FILL_KEYS).
  - js/obsfrom.js: EICR "Add as observation" suggestions (text, reg, suggested code, location). Optional `observation.src` ("bi/way/field") stops duplicates.
- Check certificate (js/certui.js): count line, board filter, groups (fix open), per-item "Add as observation" on EICR, "Fix next ›" walk bar (setTopBar in app.js). Pre-PDF title "Before the PDF goes out".
- Board line (schedule.js boardLine): separate notices for no Zs / no way number / red circuits; green tick only when nothing is red.
- Diagram cables are numbered by way (C5, C5.2, DB2 C1; R1… for runs with no circuit). Supply shows PFC, not Ipf.
- cableCheck: BS 3036 In ≤ 0.725 × Iz (433.1.202); ring needs Iz ≥ 20 A (433.1.204). Fuse cards read "20 A Rewirable fuse BS 3036".
- notFound(what, {back, backLabel, inWhat, title, note}) for out-of-range boards/circuits, MW board links, unknown MD/scan routes.
- Desktop mouse (≥ 900 px, pointer: fine): buttons/chips 36 px; touch stays 44 px.
- Lighten:
  - sw.js: app cache `sparky-v0.50.0` (100 files, bump per release as before) + vendor cache `sparky-vendor-1` (fonts, jsPDF, pdf.js, Tesseract; bump ONLY when a vendor file changes). Install fetches the app + fonts + jsPDF; the page posts 'fillVendor' (idle, on 'online', on controllerchange) and the SW fills the rest in the background (resumable). Only the Tesseract core the device can run (WebAssembly.validate SIMD). Vendor files are copied from old sparky-* caches before activate deletes them.
  - build-sw.sh writes FILES (app) and VENDOR. Keep running it before each release.
  - main.js lazy-loads the screen modules (setLazyScreens/loadScreens; route miss → load, then idle preload). All routes are precached, so offline is unaffected.
  - Font: fonts/inter-latin.woff2 (replaces .woff).
  - Settings shows "Works offline: everything, including board scan and View PDF ✓" or "downloading in the background".
  - Minify skipped (Pages serves main with no build step; see NIGGLES).
- Measured (measure/measure500.json, 1.6 Mbps/150 ms/4× CPU): update 6.9 MB → 0.60 MB; install 6.91 MB (offline-ready 36 s) → 1.26 MB app (9 s) + 4.6 MB background; DCL 3.57 → 2.21 s; JS on home 72 → 41; storage 14.5 → 10.7 MB. Offline after update and after install: all screens, cold deep link, View PDF, OCR OK.
- Backup format unchanged (format 1, same keys; new fields optional). Old backup → v0.50.0 OK; v0.49.0 backup → v0.50.0 OK; v0.50.0 backup (split board, rcd2, obs.src) → LIVE v0.49.0 in a throwaway profile: 8 records, all pages open, PDFs build, optional fields kept, no errors (backup/backup500.json).
- Caveat: v0.49.0 opening a v0.50.0 split board refills its N/A ways with the board RCD (auto values) until v0.50.0 opens it.
- Tests: 757 pass (17 new in tests/v500.test.mjs; version regexes widened; cable-label tests updated). Crawl 390/1440/empty: 0 errors, no sideways scroll. pdf_overlap 0 on EIC/EICR/MW. v0.49.0 features rechecked (retest490/).
- Live smoke (23 Nov 2026 ~21:50–22:07 GMT; fresh throwaway profiles, fake data only, no Drive; /workspace/polish-review/zspro-v0500/live/): all passed.
  - All 112 cached files (100 app + 11 vendor + sw.js) on live match local byte for byte; the app shows 0.50.0 beta.
  - Crawl of 54 routes at 390/1440 (+ empty): 0 console/page errors, no sideways scroll, nothing clipped (1440 table.sched "over" is the in-wrapper scroll, as before).
  - Feature walk at 390 and 1440: BS 3036 0.725 flag; EICR red notice + Add as observation (Check certificate and circuit page; "✓ In the observations" survives reload, obs.src stored); RCD covers ways + RCD 2 (board note, parts RCD 1/RCD 2, PDF rows); Supplied-from picker (warns "DB1 has no circuit 9"); Check certificate counts, board filter, Fix next walk; pre-PDF "Before the PDF goes out"; diagram C1…C11, DB2 C1, PFC (no Ipf); not-found for board 99, circuit 99, MD, MW board; buttons 36–38 px at 1440, 44+ px at 390.
  - PDFs (EIC/EICR/MW) built on live: pdf_overlap 0 on all three.
  - Offline after a fresh live install (app 100 + vendor 9 cached): every screen, cold deep link, View PDF, OCR all work.
  - Real update: v0.49.0 installed on the live origin (local TLS copy of 25c4d36 mapped to mattytattie.github.io), then reopened against live: updated to 0.50.0 in ~4 s, update bar shown, vendor copied (only the new woff2 font downloaded), fake job kept; offline after update: every screen, View PDF and OCR work.
  - Backups: old v0.18-shaped backup and the v0.49.0 backup load into live v0.50.0; v0.50.0 export keeps rcdWays/rcd2/obs.src.
- (Done) Go-live checklist: push main, wait for Pages, check live sw.js says sparky-v0.50.0, smoke update from v0.49.0 in a throwaway profile (vendor cache copied, ~0.6 MB), offline check.

## v0.49.0 beta (LIVE 19 Nov 2026: main 25c4d36 pushed 21:19 GMT; live sw.js serves sparky-v0.49.0 from ~21:20 GMT; Matthew: "Go live". Built from Matthew 19 Nov 20:24 "Fix everything" on the NIGGLES Audit (19 Nov 2026))
Fixes every audit item; see NIGGLES "Audit (19 Nov 2026)" for the item-by-item list. Evidence: /workspace/polish-review/zspro-v0490/.
- Board RCD settle: js/boardrcd.js `settleBoardRcds(cert)` (idempotent).
  - Runs on every read of certs in js/db.js (all/get/byJob), in certificatePdf/diagramOnlyPdf, in checkCert (on a clone) and in partsForJob (on clones).
  - It is not run on put, so typing on the circuit editor is never fought.
  - Order per board: liftBoardRcdToMain/mirrorMainRcd, then strip template 61009/62423 RCD boxes from MCB/fuse circuits when the board has its own RCD (auto-filled boxes only, via releaseRcboRcd), then fillBoardRcd and syncBoardS.
- New optional field `board.upRcd` (true = protected by an RCD further up).
  - js/checks.js `feedOf`/`upstreamRcd` read Supplied from ("DB1 circuit 10" or "DB1"). `ttRcdFor` picks the RCD for the TT limit (Table 41.5).
  - It's ignored by v0.48.2 and kept through its restore.
- Overload (In > Iz) is red with reg 433.1.1. Check certificate has a "Worth a look" group for amber items.
- Way order: `outOfWayOrder`/`sortByWay` in js/templates.js. This is an explicit button: the stored order is what the screen, PDF and diagram use.
- `notFound(what)` in js/app.js is used by every route that loads a job, cert or customer.
- Tap sizes: styles.css v0.49.0 blocks (touch or < 900 px). desktop.css (pointer: coarse) for touch desktops.
- Backup format unchanged (format 1, same keys).
  - Old v0.18-shaped backup → v0.49.0: OK.
  - v0.49.0 backup → LIVE v0.48.2 in a throwaway profile: restored 8 records, all pages open, PDF builds, no errors, upRcd kept (backup/backup490.json).
- Tests: 740 pass (16 new in tests/v490.test.mjs; older source-grep tests updated for the new wording/levels).
- Checks:
  - crawl at 390/1440/empty: 0 errors, no sideways scroll, nothing clipped (1440 table.sched "over" is the in-wrapper scroll, as before);
  - pdf_overlap.py 0 on the EIC/EICR/MW PDFs.
- Live smoke (19 Nov 2026 ~21:25 GMT; fresh throwaway profiles, fake data only, no Drive; /workspace/polish-review/zspro-v0490/live/live490.json): all passed.
  - All 109 cached files on live match local byte for byte. sw.js serves sparky-v0.49.0 and the app shows 0.49.0 beta.
  - At 390 and 1440: no console or page errors.
  - With the fake job, opened and never-opened boards give the same Check certificate, parts list, RCD boxes and PDF text (EIC, EICR, MW).
    - DB1 MCB circuits show 61008 63 A; there are no phantom 61009 RCDs.
    - The parts list shows one RCD 63 A 30 mA (61008) covering 1, 2, 3, 5, 6 and 11.
  - The DB4 "RCD upstream in DB1 circuit 10" button works: the Zs flag clears, the limit is 1667 Ω and upRcd is stored.
  - Not-found pages show for job, cert, cert board, customer and unknown links.
  - PDFs build with 0 overlaps.
  - The old backup restores 3 records; its spare shows N/A and its PDF builds.


## v0.50.1 beta (BUILT LOCALLY 30 Nov 2026, not live; wait for Matthew to say go live)
Two fixes from the 27 Nov 2026 read-only review (NIGGLES "Next update"). Evidence: /workspace/polish-review/zspro-v0501/for-matthew/.
- **Ring finals are no longer guessed from the description.** A circuit is a ring only when "Ring final circuit" is ticked, or r1/rn/r2 have been filled in. Tick off is definitive. `isRingCircuit` in js/templates.js (used by isRingLike, isRingC, auto N/A of r1/rn/r2, the circuit page checkbox, Check certificate, schedule, PDFs, diagram). cableCheck no longer treats a 30/32 A 2.5 mm² circuit named like "Kitchen sockets" as a ring. Case: 32 A on 2.5 mm² method C, "Kitchen sockets", tick off → red, 32 A > 27 A (Reg 433.1.1); tick on → passes on 433.1.204 (Iz ≥ 20 A).
- **TT max Zs for any IΔn.** `rcdMaxZs` in js/limits.js applies the Table 41.5 rule (50 V ÷ IΔn) to every IΔn, not only 30/100/300/500 mA. The printed table figures are unchanged (30 mA = 1667 Ω, 100 = 500, 300 = 167, 500 = 100). A 10 mA RCBO on TT with Zs 200 Ω passes (max 5000 Ω) and does not show "needs an RCD". limitZs in js/checks.js feeds the circuit page, Check certificate, schedule and PDFs.
- Version: APP_VERSION `0.50.1 beta`, service worker cache `sparky-v0.50.1`. Vendor cache, DB name, section ids, sync v3 and backup format 1 are unchanged.
- Tests: tests/v501.test.mjs (the two cases plus Check certificate / auto N/A). Existing ring/TT tests updated (calc_v03, v184, v480, v500 method 103 now sets ring: true). Targeted run: 114 pass (v501, checks, limits, calc_v03, v184, v450, v470, v480, v490, v500). Quick every-screen-opens smoke: 42 routes at 390, 0 page/console errors, no sideways scroll. Backup-loads: old v0.18-shaped backup restores 3 records and its pages open; v0.49.0 backup restores 8 records and its pages open; export stays format 1, app sparky.
- Screenshots (390 wide, phone): 01-ring-unticked-red.png, 02-ring-ticked-pass.png, 03-tt-10ma-pass.png (stitched: Max Zs 5000 Ω + IΔn 10 mA, then Zs 200 with no red).
- Not pushed. Go-live later: push main, wait for Pages, check live sw.js says sparky-v0.50.1, smoke the update from v0.50.0.

## v0.50.1 LIVE (30 Nov 2026 14:04 GMT, commit 7b8015d)
Ring only when ticked or r1/rn/r2 filled; TT max Zs = 50 V / IΔn for any IΔn. Live check: 122/122 files match, version 0.50.1 shown, cache sparky-v0.50.1, 0 console errors.

## v0.51.0 beta (LIVE 30 Nov 2026 18:28 GMT, commit 0d94410; Android v6 released)
From Matthew 30 Nov "Yes everything" (the usage-hour list). Evidence: /workspace/polish-review/zspro-v0510/.
- Bonding schedule (js/bondsched.js). Section "Bonding schedule" (id still `bonding`) now has Main protective bonding at the top: one card per service ticked in section J (water, gas, oil, structural steel, lightning, other), with where it connects, continuity (Ω) and its own verified tick. Material and csa come from section J. Optional `cert.mainBond = { Water: { loc, r, ok }, ... }`. When any location or reading is filled, the PDF sheet becomes SCHEDULE OF PROTECTIVE BONDING (main table, then supplementary). Supplementary-only keeps the old SCHEDULE OF SUPPLEMENTARY BONDING sheet. The IET A4:2026 forms have no general bonding schedule (only the medical-location one on p21), so it's a continuation sheet listed in Section J/H.
- Board continuation sheet: optional `board.contNotes`. It prints SCHEDULE OF TEST RESULTS – CONTINUATION SHEET after that board's test results, with per-phase readings of its 3-phase circuits and the notes. The Section J/H count includes it ("incl. bonding and test results").
- 3-phase (js/threephase.js). Optional `board.threePhase` (unset = on when supply is 3-phase), `circuit.ph` (L1/L2/L3/3P) and `circuit.r1r2L1..3` / `zsL1..3`. The circuit page has phase chips, plus per-phase (R1+R2) and Zs for a 3P circuit; the highest fills the form's col 21/27. The landscape table gets Phase + per-phase columns. Numbering (Matthew 30 Nov): single-phase boards print plain 1, 2, 3; a 3-phase board prints way number + phase, counted per phase in schedule order (1L1 2L1 3L1 1L2 …, or 1L1 1L2 1L3 2L1 … if listed way by way). A circuit on all three phases takes the next way free on all three: "4L1-L3". Display only (threephase.js wayLabels/numLabel), worked out while the board keeps the app's plain 1..n numbers; hand-typed numbers are kept, with the phase added. Shows on cards, the table, the circuit title, the test-across list, the PDFs and the continuation sheet. "Copy to next way" keeps the phase (1L1 → 2L1). Copies and new-job copies clear per-phase readings. The IET schedule itself has no per-phase columns (only "Phase sequence" confirmed), so per-phase readings go on the continuation sheet.
- Not changed: DB name, section ids, sync v3, backup v1 (all new fields optional). Not done: phase labels in Check certificate messages and on the wiring diagram (they still say "circuit 4").
- Tests: full suite 770/770 (new tests/v510.test.mjs + tests/sample510.mjs). Fixed old ring-diagram test fixtures (v4305) that relied on the description guess removed in v0.50.1, and widened the version regexes. Smoke: 44 routes at 390, 0 errors, no sideways scroll. PDF builds in the browser. Backup: old-format, v0.49 and a v0.51.0 export (round trip keeps mainBond / ph / zsL2 / contNotes) all load. pdf_overlap 0 on EIC and EICR 3-phase samples.
- Android v6: /workspace/sparky-android/output/ZsPro-0.51.0.apk (copy in polish-review/zspro-v0510/apk/), versionCode 6, same package and key. Released as app-v6 (https://github.com/MattyTattie/sparky/releases/tag/app-v6). See sparky-android/BUILD-NOTES.txt.
- LIVE check 30 Nov 2026 ~18:39 GMT: 94 app files byte-match commit 0d94410; live sw.js cache sparky-v0.51.0; 0.51.0 shown; smoke at 390 and 1366 (home, settings, new) with 0 console errors. Script: /workspace/polish-review/zspro-v0510/livecheck.py.
