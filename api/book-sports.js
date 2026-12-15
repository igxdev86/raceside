// FIVEFOLD — other sports, from The Odds API (the-odds-api.com). Key: env var ODDS_API_KEY.
//   GET /api/book-sports                     → upcoming events (next 48h) with UK head-to-head prices
//   GET /api/book-sports?scores=key1,key2    → results for those sport keys (last 3 days)
//   GET /api/book-sports?status=1            → quota used / remaining, and which sports are in season
//
// Every odds call costs 1 credit per sport and every results call costs 2, so responses are cached hard.
// Tune with env vars: ODDS_SPORTS_MAX (default 80 sports per refresh), ODDS_CACHE_SECS (default 300 = 5 minutes).
// Football (soccer_*) leagues are included too: world football, open right up to kick-off.

export const config = { maxDuration: 30 };
const HOST = 'https://api.the-odds-api.com';

// Only sports The Odds API publishes results for — a pick we cannot settle is no use. In priority order.
const SCORED = [
  'americanfootball_nfl', 'basketball_nba', 'icehockey_nhl', 'baseball_mlb', 'basketball_euroleague',
  'americanfootball_ncaaf', 'basketball_ncaab', 'rugbyleague_nrl', 'aussierules_afl', 'basketball_nbl',
  'icehockey_sweden_hockey_league', 'handball_germany_bundesliga', 'basketball_wnba', 'americanfootball_cfl',
  'icehockey_sweden_allsvenskan', 'americanfootball_ufl', 'basketball_wncaab', 'americanfootball_ncaaf_fcs',
  'tennis_atp_us_open', 'tennis_wta_us_open', 'tennis_atp_canadian_open', 'tennis_wta_canadian_open',
  'tennis_atp_cincinnati_open', 'tennis_wta_cincinnati_open', 'tennis_atp_shanghai_masters', 'tennis_atp_china_open',
  'tennis_wta_china_open', 'tennis_wta_wuhan_open', 'tennis_atp_vienna_open', 'tennis_atp_swiss_indoors',
  'tennis_atp_japan_open', 'tennis_atp_washington_open', 'tennis_wta_washington_open', 'tennis_wta_guadalajara_open',
  'tennis_wta_monterrey_open', 'tennis_wta_ningbo_open', 'tennis_wta_pan_pacific_open', 'tennis_wta_singapore_open',
];
const NO_SCORES = ['soccer_africa_cup_of_nations', 'soccer_concacaf_gold_cup', 'soccer_fifa_world_cup_winner'];
const usable = (k) => SCORED.includes(k) || (k.startsWith('soccer_') && !NO_SCORES.includes(k));
const ICON = { soccer: '⚽', americanfootball: '🏈', basketball: '🏀', icehockey: '🏒', baseball: '⚾', rugbyleague: '🏉', aussierules: '🏉', handball: '🤾', tennis: '🎾' };

async function call(path) {
  const key = process.env.ODDS_API_KEY;
  const r = await fetch(HOST + path + (path.includes('?') ? '&' : '?') + 'apiKey=' + key);
  const quota = { remaining: r.headers.get('x-requests-remaining'), used: r.headers.get('x-requests-used'), last: r.headers.get('x-requests-last') };
  if (!r.ok) { const e = new Error('odds api ' + r.status); e.status = r.status; e.quota = quota; throw e; }
  return { data: await r.json(), quota };
}
async function inSeason() {
  const { data, quota } = await call('/v4/sports/');          // free
  const live = {}; data.forEach((s) => { if (s.active && !s.has_outrights) live[s.key] = s.title; });
  return { keys: SCORED.filter((k) => live[k]).concat(Object.keys(live).filter((k) => k.startsWith('soccer_') && usable(k))), titles: live, quota };
}
const iso = (ms) => new Date(ms).toISOString().slice(0, 19) + 'Z';
const med = (a) => { a.sort((x, y) => x - y); return a[Math.floor((a.length - 1) / 2)]; };   // lower-middle price across bookmakers

export default async function handler(req, res) {
  if (!process.env.ODDS_API_KEY) return res.status(200).json({ ok: false, error: 'no-key', note: 'Set ODDS_API_KEY on the Vercel project and redeploy.' });
  try {
    if (req.query.status) {
      const s = await inSeason();
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).json({ ok: true, quota: s.quota, inSeason: s.keys, perRefresh: Math.min(s.keys.length, +(process.env.ODDS_SPORTS_MAX || 80)), cacheSecs: +(process.env.ODDS_CACHE_SECS || 300) });
    }

    if (req.query.scores) {
      const keys = String(req.query.scores).split(',').filter((k) => /^[a-z0-9_]+$/.test(k) && usable(k)).slice(0, 20);
      const out = []; let quota = null;
      await Promise.all(keys.map(async (k) => {
        try {
          const r = await call(`/v4/sports/${k}/scores/?daysFrom=3`); quota = r.quota;
          for (const g of r.data || []) {
            if (!g.completed || !g.scores) continue;
            const sc = {}; g.scores.forEach((x) => { sc[x.name] = parseFloat(x.score); });
            const h = sc[g.home_team], a = sc[g.away_team];
            if (isNaN(h) || isNaN(a)) continue;
            out.push({ id: g.id, done: true, winner: h > a ? g.home_team : a > h ? g.away_team : 'Draw', score: h + '–' + a });
          }
        } catch (e) { quota = e.quota || quota; }
      }));
      res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=300');
      return res.status(200).json({ ok: true, at: new Date().toISOString(), quota, results: out });
    }

    const s = await inSeason();
    const max = +(process.env.ODDS_SPORTS_MAX || 80), now = Date.now(), events = [], used = [];
    let quota = s.quota;
    const keys = s.keys.slice(0, max);
    for (let i = 0; i < keys.length; i += 12) {
      await Promise.all(keys.slice(i, i + 12).map(async (k) => {
        let r;
        try { r = await call(`/v4/sports/${k}/odds/?regions=uk&markets=h2h&oddsFormat=decimal&commenceTimeFrom=${iso(now)}&commenceTimeTo=${iso(now + 48 * 36e5)}`); }
        catch (e) { quota = e.quota || quota; return; }
        quota = r.quota;
        if (!r.data || !r.data.length) return;                // empty responses are free
        used.push(k);
        const soccer = k.startsWith('soccer_');
        for (const ev of r.data.slice(0, 60)) {
          const px = {};
          (ev.bookmakers || []).forEach((b) => (b.markets || []).forEach((m) => { if (m.key === 'h2h') (m.outcomes || []).forEach((o) => { if (o.price > 1) (px[o.name] = px[o.name] || []).push(o.price); }); }));
          const names = Object.keys(px);
          // Football is three-way (home, draw, away). Everything else is two-way only: results include overtime,
          // so a three-way price would not match how we settle.
          if (!px[ev.home_team] || !px[ev.away_team] || (soccer ? names.length !== 3 || !px.Draw : names.length !== 2)) continue;
          events.push({ id: ev.id, sk: k, cat: soccer ? 'f' : 'o', league: s.titles[k] || k, icon: ICON[k.split('_')[0]] || '🏅', start: ev.commence_time, home: ev.home_team, away: ev.away_team,
            sels: [ev.home_team].concat(soccer ? ['Draw'] : [], [ev.away_team]).map((n) => ({ id: n, label: n === 'Draw' ? 'Draw' : n + ' to win', price: Math.round(med(px[n]) * 100) / 100 })) });
        }
      }));
    }
    events.sort((a, b) => (a.start < b.start ? -1 : 1));
    const secs = +(process.env.ODDS_CACHE_SECS || 300);
    res.setHeader('Cache-Control', `s-maxage=${secs}, stale-while-revalidate=600`);
    return res.status(200).json({ ok: true, at: new Date().toISOString(), quota, sports: used, events });
  } catch (e) {
    return res.status(200).json({ ok: false, error: String(e.message || e), quota: e.quota || null });
  }
}
