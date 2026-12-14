// Side by side: Racing Post form rows from a saved card v the racing API's results for the same runs.
import fs from 'fs';
const BASE = 'https://raceside.vercel.app'; const [day, tm] = (process.env.ARG || '2026-12-11|11:20').split('|'); const nn = s => String(s || '').toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z]/g, '');
const s = fs.readFileSync('rpspot.html', 'utf8'); const core = s.slice(s.indexOf('const esc ='), s.indexOf('// ---------- RENDER'));
const j = await (await fetch(`${BASE}/api/yearstate?k=rpcards:day:${day}&t=${Date.now()}`)).json(); const r = Object.values((j.state && j.state.races) || {}).find(x => x.time === tm);
if (!r) { console.log(JSON.stringify({ none: tm })); process.exit(0); }
const race = new Function('window', 'a', core + ';return parseAnyCard(a);')({}, r.a);
const MO = { Jan: '01', Feb: '02', Mar: '03', Apr: '04', May: '05', Jun: '06', Jul: '07', Aug: '08', Sep: '09', Oct: '10', Nov: '11', Dec: '12' }; const iso = d => { const m = String(d).match(/^(\d{1,2})([A-Z][a-z]{2})(\d{2})$/); return m ? `20${m[3]}-${MO[m[2]]}-${m[1].padStart(2, '0')}` : null; };
const dates = [...new Set(race.runnersList.flatMap(x => x.form.map(f => iso(f.date))).filter(Boolean))]; const byDate = {};
const q = dates.slice(); const work = async () => { while (q.length) { const d = q.shift(); try { byDate[d] = (await (await fetch(`${BASE}/api/priceday?v=10&date=${d}`)).json()).races || []; } catch { byDate[d] = null; } } }; await Promise.all([work(), work(), work(), work()]);
let rows = 0, found = 0, rprBoth = 0, rprSame = 0, tsBoth = 0, tsSame = 0, orBoth = 0, orSame = 0, apiNoRpr = 0; const miss = [], diff = [], dR = [], dT = [];
for (const x of race.runnersList) for (const f of x.form) { const d = iso(f.date); rows++; const rcs = byDate[d]; let hit = null; for (const rc of rcs || []) { const m = (rc.runners || []).find(z => nn(z.h) === nn(x.name)); if (m) { hit = { ...m, course: rc.course }; break; } }
  if (!hit) { miss.push(`${x.name} ${f.date} ${f.cond}`); continue; } found++;
  if (hit.rpr == null) apiNoRpr++; if (f.rpr != null && hit.rpr != null) { rprBoth++; if (f.rpr === hit.rpr) rprSame++; else diff.push(`${x.name} ${f.date} RPR rp ${f.rpr} api ${hit.rpr}`); dR.push(hit.rpr - f.rpr); }
  if (f.ts != null && hit.ts != null) { tsBoth++; if (f.ts === hit.ts) tsSame++; else diff.push(`${x.name} ${f.date} TS rp ${f.ts} api ${hit.ts}`); dT.push(hit.ts - f.ts); }
  if (f.or != null && hit.ofr != null) { orBoth++; if (f.or === hit.ofr) orSame++; else diff.push(`${x.name} ${f.date} OR rp ${f.or} api ${hit.ofr}`); } }
console.log(JSON.stringify({ race: race.time + ' ' + race.course, runners: race.runnersList.length, rpRuns: rows, foundInApi: found, apiRunsWithoutRpr: apiNoRpr, rpr: `${rprSame}/${rprBoth} identical`, ts: `${tsSame}/${tsBoth} identical`, or: `${orSame}/${orBoth} identical`, rprGaps: dR, tsGaps: dT, missing: miss, differences: diff.slice(0, 25) }, null, 1));
