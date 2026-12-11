// one-off: clear a fake card out of today's rpcards queue
const BASE = 'https://raceside.vercel.app';
const day = process.env.ARG || new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date());
const r = await fetch(`${BASE}/api/yearstate?k=rpcards:day:${day}&t=${Date.now()}`); const j = await r.json();
const rec = (j && j.state) || { races: {} }; delete rec.races['testby-999999'];
const up = await fetch(`${BASE}/api/yearstate?k=rpcards:day:${day}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(rec) });
console.log('clear', up.status, 'left', Object.keys(rec.races).length);
