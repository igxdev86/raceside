// GET /api/book-results?dates=2026-12-15,2026-12-16&matches=mt_1,mt_2
// → racing results (finishing positions + SP) for those dates and football scores for those matches.
// The bet slip settles from this.
const RBASE = process.env.RACING_BASE || 'https://raceside.vercel.app';
const FBASE = process.env.FOOTBALL_BASE || 'https://soccerboom.vercel.app';

const londonDate = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date(ms));
const trim = (race) => ({
  date: String(race.date || '').slice(0, 10), course: race.course || '', off: race.off || race.off_time || '',
  runners: (race.runners || []).map((x) => ({ hid: x.horse_id, h: x.horse, pos: String(x.position == null ? '' : x.position), sp: x.sp || '', spd: parseFloat(x.sp_dec) || null })),
});
const gbire = (race) => { const g = String(race.region || '').toLowerCase(); return !g || ['gb', 'ire'].includes(g); };

async function racingDay(date) {
  const today = londonDate(Date.now());
  if (date === today) {
    const r = await fetch(RBASE + '/api/tra?path=/v1/results/today');
    if (!r.ok) return [];
    const j = await r.json();
    return (j.results || []).filter(gbire).map(trim).filter((x) => !x.date || x.date === date).map((x) => ({ ...x, date }));
  }
  const out = [];
  for (let skip = 0; skip < 150; skip += 50) {
    const r = await fetch(RBASE + `/api/tra?path=/v1/results&start_date=${date}&end_date=${date}&region=gb&region=ire&limit=50&skip=${skip}`);
    if (!r.ok) break;
    const j = await r.json();
    (j.results || []).forEach((x) => out.push(trim(x)));
    if (skip + 50 >= (Number(j.total) || 0)) break;
  }
  return out;
}

async function match(id) {
  const r = await fetch(FBASE + '/api/tsa?path=' + encodeURIComponent('/football/matches/' + id));
  if (!r.ok) return null;
  const m = (await r.json()).data;
  if (!m) return null;
  const sc = m.score || {};
  return { id, status: m.status, h: sc.home == null ? null : +sc.home, a: sc.away == null ? null : +sc.away };
}

export default async function handler(req, res) {
  const dates = String(req.query.dates || '').split(',').filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).slice(0, 5);
  const ids = String(req.query.matches || '').split(',').filter((d) => /^mt_\w{1,24}$/.test(d)).slice(0, 40);
  try {
    const [days, ms] = await Promise.all([
      Promise.all(dates.map((d) => racingDay(d).catch(() => []))),
      Promise.all(ids.map((id) => match(id).catch(() => null))),
    ]);
    res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=120');
    return res.status(200).json({ ok: true, at: new Date().toISOString(), races: [].concat(...days), matches: ms.filter(Boolean) });
  } catch (e) {
    return res.status(502).json({ ok: false, error: String(e.message || e) });
  }
}
