// What the Ticker sees right now: every card for today, whether it has form, and what the engine makes of it.
import fs from 'fs';
const BASE = 'https://raceside.vercel.app'; const nN = s => String(s || '').toLowerCase().replace(/\s*\(.*?\)/g, '').replace(/[^a-z]/g, '');
const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date());
const s = fs.readFileSync('rpspot.html', 'utf8'); const cut = (a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); return s.slice(i, j); };
const src = cut('const esc =', '// ---------- RENDER') + '\n' + cut('const FILTERS =', 'function drawTotals() {') + '\n' + cut('const FRX =', 'let LIVEX') + '\nreturn { parseAnyCard, parseStats, analyse, totRows, boardOf, frX };';
globalThis.fetch = (orig => (u, o) => String(u).startsWith('/') ? orig(BASE + u, o) : orig(u, o))(globalThis.fetch);
let L, err = null; try { L = new Function('window', src)({}); } catch (e) { err = 'engine: ' + e.message; }
const j = await (await fetch(`${BASE}/api/yearstate?k=rpcards:day:${day}&t=${Date.now()}`)).json(); const up = await (await fetch(`${BASE}/api/upcoming`)).json(); const live = {}; (up.rides || []).forEach(x => { if (Number(x.d) > 1) live[nN(x.h)] = Number(x.d) - 1; });
const out = [];
for (const r of Object.values((j.state && j.state.races) || {})) { const o = { t: r.time, c: r.course, aLen: (r.a || '').length, bLen: (r.b || '').length, form: /(^|\n)FORM\s*\n/.test(r.a || ''), loading: /Loading form/i.test(r.a || ''), fc: /Betting Forecast/.test(r.a || ''), sent: new Date(r.ts).toISOString().slice(11, 16) };
  if (L) { try { const txt = r.a + '\n' + (r.b || ''); const race = L.parseAnyCard(txt); o.runners = race.runnersList.length; o.withNo = race.runnersList.filter(x => x.no).length; o.withForm = race.runnersList.filter(x => x.form && x.form.length).length; race.runnersList.forEach(x => { const v = live[nN(x.name)]; if (v) x.odds = L.frX(v); }); o.priced = race.runnersList.filter(x => x.odds).length; const B = L.boardOf(L.totRows(L.analyse(race, L.parseStats(txt)))); o.board = B.length; o.spreads = B.filter(b => b.spread != null).length; o.top = B.slice().sort((a, b) => b.p2 - a.p2).slice(0, 2).map(b => b.t.x.r.name + ' ' + b.p2); } catch (e) { o.err = e.message; } }
  out.push(o); }
console.log(JSON.stringify({ err, n: out.length, out }, null, 1));
