const BASE = 'https://raceside.vercel.app';
const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date());
const j = await (await fetch(`${BASE}/api/yearstate?k=rpcards:day:${day}&t=${Date.now()}`)).json();
const r = Object.values((j.state && j.state.races) || {})[0];
console.log(JSON.stringify({ a: r.a, b: r.b }));
