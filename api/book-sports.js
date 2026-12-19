// FIVEFOLD — other sports, from The Odds API (the-odds-api.com). Key: env var ODDS_API_KEY.
//   GET /api/book-sports                     → upcoming events (next 48h) with UK head-to-head prices
//   GET /api/book-sports?scores=key1,key2    → results for those sport keys (last 3 days)
//   GET /api/book-sports?status=1            → quota used / remaining, and which sports are in season (status=all lists every active sport)
// Events carry `sport` (the category, e.g. Cricket) and `deal`: true if a ticket can use them (we can get a result), false if shown only.
//
// Every odds call costs 1 credit per sport and every results call costs 2, so responses are cached hard.
// Tune with env vars: ODDS_SPORTS_MAX (default 140 sports per refresh), ODDS_CACHE_SECS (default 300 = 5 minutes).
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
const ICON = { cricket: '🏏', golf: '⛳', mma: '🥊', boxing: '🥊', rugbyunion: '🏉', lacrosse: '🥍', soccer: '⚽', americanfootball: '🏈', basketball: '🏀', icehockey: '🏒', baseball: '⚾', rugbyleague: '🏉', aussierules: '🏉', handball: '🤾', tennis: '🎾' };

async function call(path) {
  const key = process.env.ODDS_API_KEY;
  const r = await fetch(HOST + path + (path.includes('?') ? '&' : '?') + 'apiKey=' + key);
  const quota = { remaining: r.headers.get('x-requests-remaining'), used: r.headers.get('x-requests-used'), last: r.headers.get('x-requests-last') };
  if (!r.ok) { const e = new Error('odds api ' + r.status); e.status = r.status; e.quota = quota; throw e; }
  return { data: await r.json(), quota };
}
async function inSeason() {
  const { data, quota } = await call('/v4/sports/');          // free
  const live = {}, group = {}, extra = [], outright = [];
  data.forEach((s) => {
    if (!s.active) return;
    group[s.key] = s.group; live[s.key] = s.title;
    if (/^politics/.test(s.key)) return;                      // sport only
    if (s.has_outrights) outright.push(s.key);                // tournament winner markets (golf and the like)
    else if (!usable(s.key)) extra.push(s.key);               // sports we can show but cannot settle yet (no results feed): cricket, boxing, MMA…
  });
  const keys = SCORED.filter((k) => live[k] && !outright.includes(k)).concat(Object.keys(live).filter((k) => k.startsWith('soccer_') && usable(k) && !outright.includes(k)));
  return { keys, extra, outright, titles: live, group, quota, all: data.filter((x) => x.active).map((x) => ({ key: x.key, group: x.group, title: x.title, outrights: !!x.has_outrights })) };
}
// The sport a league belongs to, in the words a UK betting site uses.
const SPORT = { Soccer: 'Football', 'Mixed Martial Arts': 'MMA', 'Aussie Rules': 'Aussie rules', 'Ice Hockey': 'Ice hockey', 'American Football': 'American football', 'Rugby League': 'Rugby league', 'Rugby Union': 'Rugby union' };
const sportName = (g) => { const b = String(g || 'Other').replace(/ Outrights?$/i, ''); return SPORT[b] || b; };
const iso = (ms) => new Date(ms).toISOString().slice(0, 19) + 'Z';
const med = (a) => { a.sort((x, y) => x - y); return a[Math.floor((a.length - 1) / 2)]; };   // lower-middle price across bookmakers

export default async function handler(req, res) {
  if (!process.env.ODDS_API_KEY) return res.status(200).json({ ok: false, error: 'no-key', note: 'Set ODDS_API_KEY on the Vercel project and redeploy.' });
  try {
    if (req.query.status) {
      const s = await inSeason();
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).json({ ok: true, quota: s.quota, inSeason: s.keys, showOnly: s.extra, outrights: s.outright, all: req.query.status === 'all' ? s.all : undefined,
        perRefresh: Math.min(s.keys.length + s.extra.length + s.outright.length, +(process.env.ODDS_SPORTS_MAX || 140)), cacheSecs: +(process.env.ODDS_CACHE_SECS || 300) });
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
    const max = +(process.env.ODDS_SPORTS_MAX || 140), now = Date.now(), events = [], used = [];
    let quota = s.quota;
    // Three kinds of call: sports a ticket can use (results available), sports shown for information only, and outright markets.
    const jobs = s.keys.map((k) => ({ k, kind: 'deal' })).concat(s.extra.map((k) => ({ k, kind: 'show' })), s.outright.map((k) => ({ k, kind: 'out' }))).slice(0, max);
    // six at a time: the provider turns away bursts, and a turned-away call would drop that sport from the page
    for (let i = 0; i < jobs.length; i += 6) {
      await Promise.all(jobs.slice(i, i + 6).map(async ({ k, kind }) => {
        let r;
        const days = kind === 'deal' ? 2 : 7;
        const url = kind === 'out'
            ? `/v4/sports/${k}/odds/?regions=uk,us,eu&markets=outrights&oddsFormat=decimal`       // outrights are thinly priced in the UK feed, so take every region
            : `/v4/sports/${k}/odds/?regions=uk&markets=h2h&oddsFormat=decimal&commenceTimeFrom=${iso(now)}&commenceTimeTo=${iso(now + days * 24 * 36e5)}`;
        try {
          try { r = await call(url); } catch (e1) { if (e1.status === 401 || e1.status === 422) throw e1; await new Promise((ok) => setTimeout(ok, 1200)); r = await call(url); }
        } catch (e) { quota = e.quota || quota; return; }
        quota = r.quota;
        if (!r.data || !r.data.length) return;                // empty responses are free
        used.push(k);
        const soccer = k.startsWith('soccer_'), base = { sk: k, sport: sportName(s.group[k]), league: s.titles[k] || k, icon: ICON[k.split('_')[0]] || '🏅' };
        for (const ev of r.data.slice(0, kind === 'deal' ? 60 : kind === 'show' ? 14 : 2)) {
          const px = {}, mk = kind === 'out' ? 'outrights' : 'h2h';
          (ev.bookmakers || []).forEach((b) => (b.markets || []).forEach((m) => { if (m.key === mk) (m.outcomes || []).forEach((o) => { if (o.price > 1) (px[o.name] = px[o.name] || []).push(o.price); }); }));
          const names = Object.keys(px), price = (n) => Math.round(med(px[n]) * 100) / 100;
          if (kind === 'out') {
            // a tournament: every runner with a price, shortest first. Shown only; a ticket cannot take one.
            if (names.length < 3 || new Date(ev.commence_time).getTime() < now - 6 * 24 * 36e5) continue;
            // a real winner market adds up to a little over 100%. Far more means the feed has sent some other market: leave it out.
            if (names.reduce((t, n) => t + 1 / price(n), 0) > 2.2) continue;
            events.push(Object.assign({ id: ev.id, cat: 'o', deal: false, outright: true, start: ev.commence_time, home: base.league, away: '' }, base,
              // only runners most bookmakers price: one stray quote would otherwise put a wrong favourite at the top
              { sels: names.filter((n) => px[n].length >= Math.max(1, Math.ceil(Math.max(...names.map((x) => px[x].length)) / 2))).map((n) => ({ id: n, label: n, price: price(n), books: px[n].length })).sort((a, b) => a.price - b.price).slice(0, 40) }));
            continue;
          }
          if (!px[ev.home_team] || !px[ev.away_team]) continue;
          // Football is three-way (home, draw, away). Other sports go on tickets only when priced two-way, because results
          // include overtime, so a three-way price would not match how we settle. Anything else is still shown, marked not for tickets.
          const fits = soccer ? names.length === 3 && !!px.Draw : names.length === 2;
          if (kind === 'deal' && soccer && !fits) continue;
          const order = [ev.home_team].concat(px.Draw ? ['Draw'] : [], [ev.away_team]);
          events.push(Object.assign({ id: ev.id, cat: soccer ? 'f' : 'o', deal: kind === 'deal' && fits, start: ev.commence_time, home: ev.home_team, away: ev.away_team }, base,
            { sels: order.map((n) => ({ id: n, label: n === 'Draw' ? 'Draw' : n + ' to win', price: price(n) })) }));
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
