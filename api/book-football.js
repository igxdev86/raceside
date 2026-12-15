// GET /api/book-football → upcoming football matches with fixed prices, grouped per match.
// Source: the GOALRUSH/soccerboom pool endpoint (TheStatsAPI, Bet365 prices). Key stays over there.
const BASE = process.env.FOOTBALL_BASE || 'https://soccerboom.vercel.app';
const LINES = ['1.5', '2.5', '3.5'];

export default async function handler(req, res) {
  try {
    const r = await fetch(BASE + '/api/pool?days=3');
    if (!r.ok) throw new Error('football feed ' + r.status);
    const j = await r.json();
    const by = {};
    for (const s of j.pool || []) {
      if (!s.match || !(s.price > 1)) continue;
      if (s.market === 'Total goals' && !LINES.includes(String(s.sel).slice(1))) continue;
      const m = by[s.match] || (by[s.match] = { id: s.match, home: s.home, away: s.away, ko: s.ko, comp: s.comp, px: {} });
      m.px[s.sel] = Math.round(s.price * 100) / 100;
    }
    const matches = Object.values(by).filter((m) => m.px.H && m.px.D && m.px.A)
      .sort((a, b) => (a.ko < b.ko ? -1 : a.ko > b.ko ? 1 : a.home.localeCompare(b.home)));
    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
    return res.status(200).json({ ok: true, at: j.generated || new Date().toISOString(), matches });
  } catch (e) {
    return res.status(502).json({ ok: false, error: String(e.message || e) });
  }
}
