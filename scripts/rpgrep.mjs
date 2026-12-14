// ARG = regex; show where it appears in today's sent cards
const BASE = 'https://raceside.vercel.app'; const rx = new RegExp(process.env.ARG || 'forecast', 'i');
const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date());
const j = await (await fetch(`${BASE}/api/yearstate?k=rpcards:day:${day}&t=${Date.now()}`)).json(); const out = [];
for (const r of Object.values((j.state && j.state.races) || {})) { const i = (r.a || '').search(rx); const k = (r.b || '').search(rx); out.push({ t: r.time, c: r.course, aLen: (r.a || '').length, loading: /Loading form/i.test(r.a || ''), inCard: i >= 0 ? r.a.slice(Math.max(0, i - 60), i + 260) : null, inStats: k >= 0 ? r.b.slice(Math.max(0, k - 40), k + 200) : null }); }
console.log(JSON.stringify(out, null, 1));
