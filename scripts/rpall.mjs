import fs from 'fs';
const BASE = 'https://raceside.vercel.app';
const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date());
const j = await (await fetch(`${BASE}/api/yearstate?k=rpcards:day:${day}&t=${Date.now()}`)).json();
const races = (j.state && j.state.races) || {};
const s = fs.readFileSync('rpspot.html', 'utf8'); const core = s.slice(s.indexOf('const esc ='), s.indexOf('// ---------- RENDER'));
const out = {};
for (const [id, r] of Object.entries(races)) {
  let res;
  try { const f = new Function('a', 'b', core + ';const race=parseAnyCard(a);return {time:race.time,course:race.course,runners:race.runnersList.length,aPro:/RPR:|OR:/.test(a),aLen:a.length,bStats:/BY TRAINER/.test(b||\"\")};'); res = f(r.a, r.b || ''); }
  catch (e) { res = { err: e.message }; }
  out[id] = { storedTime: r.time, storedCourse: r.course, ...res };
}
console.log(JSON.stringify(out, null, 1));
