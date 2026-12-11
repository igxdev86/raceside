const BASE = 'https://raceside.vercel.app';
const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date());
const get = async k => (await (await fetch(`${BASE}/api/yearstate?k=${k}&t=${Date.now()}`)).json()).state;
const put = async (k, v) => (await fetch(`${BASE}/api/yearstate?k=${k}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(v) })).status;
const out = {};
// 1) strip the stray races key from yearstate:v1 (only if it genuinely is the year store)
let y = await get('yearstate:v1');
if (y && y.D && Object.prototype.hasOwnProperty.call(y, 'races')) { delete y.races; out.yv1 = { status: await put('yearstate:v1', y), stripped: true }; }
else out.yv1 = { skipped: true, hasD: !!(y && y.D), hasRaces: !!(y && y.races) };
// verify
const y2 = await get('yearstate:v1'); out.yv1.nowHasRaces = !!(y2 && Object.prototype.hasOwnProperty.call(y2, 'races')); out.yv1.stillHasD = !!(y2 && y2.D);
// 2) remove testby from rpcards:day (only if it looks like the rpcards store)
let c = await get(`rpcards:day:${day}`);
if (c && c.races && !c.D) { const before = Object.keys(c.races).length; delete c.races['testby-999999']; out.rpcards = { status: await put(`rpcards:day:${day}`, c), before, after: Object.keys(c.races).length }; }
else out.rpcards = { skipped: true, looksWrong: !!(c && c.D) };
const c2 = await get(`rpcards:day:${day}`); out.rpcards.nowIds = Object.keys((c2 && c2.races) || {});
console.log(JSON.stringify(out, null, 1));
