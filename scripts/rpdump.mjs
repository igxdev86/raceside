const BASE = 'https://raceside.vercel.app';
const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date());
const j = await (await fetch(`${BASE}/api/yearstate?k=rpcards:day:${day}&t=${Date.now()}`)).json();
const r = Object.values((j.state && j.state.races) || {})[0];
// find the first runner block and print a generous window
const a = r.a; const i = a.search(/Thesoldiersminit/i);
console.log('=== CARD around first runner (idx ' + i + ') ===');
console.log(JSON.stringify(a.slice(Math.max(0, i - 400), i + 1200)));
console.log('=== first 900 chars ===');
console.log(JSON.stringify(a.slice(0, 900)));
