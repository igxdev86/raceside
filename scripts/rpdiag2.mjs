const BASE = 'https://raceside.vercel.app';
const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date());
const out = {};
// authoritative rpcards content (rpingest reads the supabase key directly)
try { const j = await (await fetch(`${BASE}/api/rpingest?day=${day}`)).json(); out.ingest = { races: Object.keys((j.rec && j.rec.races) || {}) }; } catch (e) { out.ingest = { err: String(e) }; }
// does yearstate resolve the rpcards key, or fall through to yearstate:v1?
try { const j = await (await fetch(`${BASE}/api/yearstate?k=rpcards:day:${day}&t=${Date.now()}`)).json(); const s = j.state || {}; out.ysRpcards = { topKeys: Object.keys(s).slice(0, 6), hasRaces: !!s.races, racesIds: Object.keys(s.races || {}) }; } catch (e) { out.ysRpcards = { err: String(e) }; }
// integrity of the real year store
try { const j = await (await fetch(`${BASE}/api/yearstate?k=yearstate:v1&t=${Date.now()}`)).json(); const s = j.state || {}; out.yearstateV1 = { topKeys: Object.keys(s).slice(0, 8), hasStrayRaces: Object.prototype.hasOwnProperty.call(s, 'races') }; } catch (e) { out.yearstateV1 = { err: String(e) }; }
console.log(JSON.stringify(out, null, 1));
