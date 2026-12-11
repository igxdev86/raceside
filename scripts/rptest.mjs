// Round-trip test for /api/rpingest: POST a sample card, read it back, and confirm Spotlight's path sees it.
const BASE = 'https://raceside.vercel.app';
const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date());
const card = `14:05 Testby (AW) Racecard\nPro Card\n1 (3) Test Horse\nJ: A Jockey\nT: A Trainer\n9/2\nOR: 80 TS: 70 RPR: 85\nForm 1-2-3`;
const stats = `STATS\nBY TRAINER\nLAST 14 DAYS\nA Trainer\n2-10\n20%\n+5.00\nBY JOCKEY\nLAST 14 DAYS\nA Jockey\n3-12\n25%\n+1.00`;
const out = {};
try {
  const r = await fetch(`${BASE}/api/rpingest`, { method: 'POST', body: JSON.stringify({ key: 'rs-send-7q2x', href: `/racecards/99/testby/${day}/999999`, title: `14:05 Testby (AW) Racecard`, card, stats }) });
  out.post = { status: r.status, body: await r.json() };
} catch (e) { out.post = { err: String(e) }; }
try { const r = await fetch(`${BASE}/api/rpingest?day=${day}`); out.getIngest = await r.json(); } catch (e) { out.getIngest = { err: String(e) }; }
try { const r = await fetch(`${BASE}/api/yearstate?k=rpcards:day:${day}&t=${Date.now()}`); const j = await r.json(); out.getYearstate = { races: Object.keys((j.state && j.state.races) || {}), sample: j.state && j.state.races && Object.values(j.state.races)[0] && { time: Object.values(j.state.races)[0].time, course: Object.values(j.state.races)[0].course, aLen: (Object.values(j.state.races)[0].a || '').length } }; } catch (e) { out.getYearstate = { err: String(e) }; }
// bad key must be refused
try { const r = await fetch(`${BASE}/api/rpingest`, { method: 'POST', body: JSON.stringify({ key: 'wrong', card: 'RPR: 1' }) }); out.badKey = await r.json(); } catch (e) { out.badKey = { err: String(e) }; }
console.log(JSON.stringify(out, null, 1));
