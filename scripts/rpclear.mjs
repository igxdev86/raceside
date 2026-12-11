const BASE = 'https://raceside.vercel.app';
const day = process.env.ARG || new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date());
const r = await fetch(`${BASE}/api/yearstate?k=rpcards:day:${day}&t=${Date.now()}`); const j = await r.json();
console.log('got', JSON.stringify(j).slice(0, 200));
const rec = (j && j.state) || {}; rec.races = rec.races || {}; const before = Object.keys(rec.races).length;
for (const k of Object.keys(rec.races)) if (/testby|^race-/.test(k)) delete rec.races[k];
rec.ts = Date.now();
const up = await fetch(`${BASE}/api/yearstate?k=rpcards:day:${day}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(rec) });
console.log('clear', up.status, 'before', before, 'after', Object.keys(rec.races).length);
