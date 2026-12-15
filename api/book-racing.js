// GET /api/book-racing → today's and tomorrow's GB/IRE races with declared runners.
// Source: RACESIDE's upcoming endpoint (The Racing API). All racing bets are taken at SP;
// the price carried here is a guide only.
const BASE = process.env.RACING_BASE || 'https://raceside.vercel.app';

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

export default async function handler(req, res) {
  try {
    const r = await fetch(BASE + '/api/upcoming');
    if (!r.ok) throw new Error('racing feed ' + r.status);
    const j = await r.json();
    const by = {};
    for (const x of j.rides || []) {
      if (!x.hid || !x.date || !x.course || !x.t) continue;
      const id = x.date + '|' + x.course + '|' + x.t;
      const race = by[id] || (by[id] = {
        id, date: x.date, t: x.t, off: offIso(x.date, x.t), course: x.course, name: x.rname || '',
        dist: x.dist || '', going: x.going || '', cls: x.rclass || '', hcap: x.rtype === 'Handicap', type: x.rtype || '', runners: [],
      });
      race.runners.push({ hid: x.hid, h: x.h, num: x.num, dr: x.dr, sk: x.sk, j: x.jockey, tr: x.trainer, form: x.form, g: x.d });
    }
    const races = Object.values(by).filter((x) => x.off);
    races.forEach((x) => x.runners.sort((a, b) => (parseInt(a.num, 10) || 99) - (parseInt(b.num, 10) || 99)));
    races.sort((a, b) => (a.off < b.off ? -1 : a.off > b.off ? 1 : a.course.localeCompare(b.course)));
    res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=180');
    return res.status(200).json({ ok: true, at: j.at || new Date().toISOString(), races });
  } catch (e) {
    return res.status(502).json({ ok: false, error: String(e.message || e) });
  }
}
