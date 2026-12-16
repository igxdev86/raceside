// GET /api/book-racing → today's and tomorrow's GB/IRE races with declared runners and a guide price.
// Calls The Racing API directly (env: RACING_API_USERNAME / RACING_API_PASSWORD), with retries.
// The Racing API is slow and sometimes answers with nothing, so an empty result is never cached:
// we serve the last good card instead, and tell the app when we have none.

export const config = { maxDuration: 30 };
let lastGood = null;      // survives between requests while this function instance stays warm

// "4:30" on a racecard is 4:30pm UK time. Returns the UTC instant as ISO.
function offIso(date, t) {
  const m = String(t || '').match(/^(\d{1,2}):(\d{2})/);
  if (!m || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  let h = +m[1]; if (h < 10) h += 12;
  const [y, mo, d] = date.split('-').map(Number);
  const guess = Date.UTC(y, mo - 1, d, h, +m[2]);
  const p = {};
  new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
    .formatToParts(new Date(guess)).forEach((x) => { p[x.type] = x.value; });
  const asLondon = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute);
  return new Date(guess - (asLondon - guess)).toISOString();
}
const londonDate = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date(ms));
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

function guide(r) {       // Ladbrokes when they have priced the horse, else best of market
  let best = null, lad = null;
  for (const o of r.odds || []) {
    const d = Number(o.decimal);
    if (isNaN(d) || d <= 1) continue;
    if (!best || d > best) best = d;
    if (String(o.bookmaker || o.book || o.name || '').toLowerCase().includes('ladbrokes') && (!lad || d > lad)) lad = d;
  }
  return lad || best;
}
const isNR = (x) => x.non_runner === true || x.non_runner === 1 || /^(true|1|yes|nr)$/i.test(String(x.non_runner == null ? '' : x.non_runner).trim()) ||
  String(x.number == null ? '' : x.number).trim().toUpperCase() === 'NR';

async function cards(day, auth) {
  for (let attempt = 0; attempt < 3; attempt++) {
    for (const tier of ['standard', 'basic', 'free']) {
      try {
        const r = await fetch(`https://api.theracingapi.com/v1/racecards/${tier}?day=${day}`, { headers: { Authorization: auth, Accept: 'application/json' } });
        if (r.status === 429) break;                       // rate limited: wait and retry the lot
        if (!r.ok) continue;                               // tier not on this plan: try the next one
        const j = await r.json();
        if (j && Array.isArray(j.racecards)) return j.racecards;
      } catch (e) { /* network blip: retry */ }
    }
    await sleep(900 * (attempt + 1));
  }
  return null;                                             // null = could not get an answer (not "no racing")
}

export default async function handler(req, res) {
  const user = process.env.RACING_API_USERNAME, pass = process.env.RACING_API_PASSWORD;
  if (!user || !pass) return res.status(200).json({ ok: false, error: 'no-credentials' });
  const auth = 'Basic ' + Buffer.from(`${user}:${pass}`).toString('base64');
  const now = Date.now(), dates = { today: londonDate(now), tomorrow: londonDate(now + 864e5) };
  const got = await Promise.all(['today', 'tomorrow'].map((d) => cards(d, auth)));
  const races = [];
  ['today', 'tomorrow'].forEach((day, i) => (got[i] || []).forEach((rc) => {
    if (!['gb', 'ire'].includes(String(rc.region || '').toLowerCase())) return;
    const date = String(rc.date || '').slice(0, 10) || dates[day], t = rc.off_time || rc.off || '';
    const off = offIso(date, t); if (!off || !rc.course) return;
    const runners = (rc.runners || []).filter((x) => !isNR(x) && x.horse_id).map((x) => {
      const num = String(x.number == null ? '' : x.number).trim(), dr = String(x.draw == null ? '' : x.draw).trim(), g = guide(x);
      return { hid: x.horse_id, h: x.horse || '', num: num && num.toUpperCase() !== 'NR' ? num : null, dr: dr && dr !== '0' ? dr : null, sk: x.silk_url || null,
        j: x.jockey || '', tr: x.trainer || '', form: String(x.form || '').slice(-6), g: g ? Math.round(g * 100) / 100 : null };
    }).filter((x) => x.g);
    if (runners.length < 2) return;
    runners.sort((a, b) => (parseInt(a.num, 10) || 99) - (parseInt(b.num, 10) || 99));
    races.push({ id: date + '|' + rc.course + '|' + t, date, t, off, course: rc.course, name: String(rc.race_name || '').slice(0, 60), dist: rc.distance_f || rc.distance || '',
      going: rc.going || '', cls: String(rc.race_class || '').replace(/^Class\s*/i, ''), hcap: /handicap/i.test(rc.race_name || ''), type: rc.type || rc.race_type || '', runners });
  }));
  races.sort((a, b) => (a.off < b.off ? -1 : a.off > b.off ? 1 : a.course.localeCompare(b.course)));

  const complete = got[0] !== null && got[1] !== null;
  if (races.length && complete) {
    lastGood = { at: new Date().toISOString(), races };
    res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=900');   // serve the last good card at once while a fresh one is fetched
    return res.status(200).json({ ok: true, at: lastGood.at, races });
  }
  res.setHeader('Cache-Control', 'no-store');              // never let the CDN hold on to a bad answer
  if (races.length) return res.status(200).json({ ok: true, at: new Date().toISOString(), partial: true, races });
  if (lastGood) return res.status(200).json({ ok: true, at: lastGood.at, stale: true, races: lastGood.races.filter((r) => new Date(r.off).getTime() > now) });
  return res.status(200).json({ ok: false, error: complete ? 'no-racing' : 'racing-feed-not-answering' });
}
