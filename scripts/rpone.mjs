import fs from 'fs';
const BASE = 'https://raceside.vercel.app'; const want = process.env.ARG || '';
const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date());
const j = await (await fetch(`${BASE}/api/yearstate?k=rpcards:day:${day}&t=${Date.now()}`)).json();
const races = (j.state && j.state.races) || {}; const r = Object.values(races).find(x => x.time === want);
if (!r) { console.log(JSON.stringify({ none: want, have: Object.values(races).map(x => x.time) })); process.exit(0); }
const s = fs.readFileSync('rpspot.html', 'utf8'); const core = s.slice(s.indexOf('const esc ='), s.indexOf('// ---------- RENDER'));
const f = new Function('window', 'a', 'b', core + ';const race=parseAnyCard(a);const st=parseStats(b);const A=analyse(race,st);return {name:race.name,forecast:(race.forecast||"").slice(0,200),rows:A.out.map(x=>({n:x.r.name,odds:x.r.odds||null,seq:x.seq,or:x.r.or,rpr:x.r.rprAdj,form:x.r.form.length}))};');
let res; try { res = f({}, r.a, r.b || ''); } catch (e) { res = { err: e.message }; } const i = r.a.indexOf('J:');
console.log(JSON.stringify({ aLen: r.a.length, bLen: (r.b || '').length, res, head: r.a.slice(0, 700), sample: r.a.slice(Math.max(0, i - 200), i + 900), tail: r.a.slice(-300) }, null, 1));
