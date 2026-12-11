const BASE = 'https://raceside.vercel.app';
const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date());
const j = await (await fetch(`${BASE}/api/yearstate?k=rpcards:day:${day}&t=${Date.now()}`)).json();
const races = (j.state && j.state.races) || {};
const out = Object.entries(races).map(([id, r]) => ({ id, time: r.time, course: r.course, aLen: (r.a || '').length, bLen: (r.b || '').length, aHasPro: /RPR:|OR:|Pro Card/.test(r.a || ''), bHasStats: /BY TRAINER|BY JOCKEY/.test(r.b || ''), aLooksLikeStats: /BY TRAINER|BY JOCKEY/.test(r.a || '') && !/RPR:/.test(r.a || ''), href: r.href }));
console.log(JSON.stringify(out, null, 1));
