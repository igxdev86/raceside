// LUCKY SLIP — the game rules the server runs: which events a slip can be drawn from, drawing five selections, and scoring results.
// The same rules as fivefold/app.js (the page still uses its copy to draw the event list), but nothing the page says is trusted:
// the server reads the feeds itself, draws the selections itself and settles from the results feeds itself.
const KEYS = ['r', 'f', 'o'];
export const WINDOWS = { '30m': 30, '1h': 60, '12h': 720, '24h': 1440 };
const START_BUFFER_MS = 2 * 60e3;        // feeds are cached for a few minutes, so nothing starting within 2 minutes goes on a slip

const fmtK = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' });
const norm = (s) => String(s || '').toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9]/g, '');
const ord = (n) => { const v = n % 100, s = ['th', 'st', 'nd', 'rd']; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
const rnd = (a) => a[Math.floor(Math.random() * a.length)];

const SPORTS = {
  r: {
    feed: '/api/book-racing',
    events: (j) => (j.races || []).map((r) => ({ id: r.id, k: 'r', start: r.off, title: r.t + ' ' + r.course, ref: { date: r.date, course: r.course, t: r.t },
      sels: (r.runners || []).filter((x) => x.g > 1).map((x) => ({ id: x.hid, label: (x.num ? x.num + '. ' : '') + x.h, price: x.g })) })).filter((e) => e.sels.length > 1),
    // Each racing selection is issued with up to two reserves: the two shortest-priced other runners in the race at that moment.
    // If the selection is a non-runner, the first reserve that runs takes its place and pays its own prize (worked out from its own price).
    pick: (ev, s) => ({ k: 'r', hid: s.id, odds: s.price, pick: s.label, title: ev.title, date: ev.ref.date, course: ev.ref.course, t: ev.ref.t, start: ev.start,
      reserves: ev.sels.filter((x) => x.id !== s.id).sort((a, b) => a.price - b.price).slice(0, 2).map((x) => ({ hid: x.id, label: x.label, odds: x.price })) }),
    want: (p, q) => { q.dates[p.date] = 1; },
    score: (p, res) => {
      const day = (res.races || []).filter((r) => r.date === p.date), late = Date.now() - new Date(p.start).getTime() > 48 * 36e5;
      const NR = /^(nr|n\/r|non[- ]?runner|wd|withdrawn)$/i;
      const find = (hid) => { let run = null; day.forEach((r) => r.runners.forEach((x) => { if (x.hid === hid && !NR.test(String(x.pos || '').trim())) run = x; })); return run; };
      const judge = (run) => {
        const pos = parseInt(run.pos, 10);
        if (!(pos >= 1) && !run.pos) return late ? { res: 'lost', note: 'Unplaced' } : null;       // listed but no finishing position yet: wait
        return { res: pos === 1 ? 'won' : 'lost', note: pos >= 1 ? ord(pos) : (run.pos || 'Unplaced') };
      };
      const run = find(p.hid);
      if (run) return judge(run);
      const same = day.filter((r) => norm(r.course) === norm(p.course) && String(r.off).replace(/^0/, '') === String(p.t).replace(/^0/, ''))[0];
      if (same && same.runners.length) {                                                        // the race was run without our horse: a non-runner
        const rs = p.reserves || [];
        for (let i = 0; i < rs.length; i++) {
          const rr = find(rs[i].hid);
          if (rr) { const o = judge(rr); return o ? { res: o.res, note: 'Reserve ran: ' + o.note, sub: i } : null; }
        }
        return { res: 'void', note: 'Non-runner' };                                              // no reserve ran either
      }
      return late ? { res: 'void', note: 'No result' } : null;                                   // race abandoned, or no result within 48 hours
    },
  },
  f: {
    feed: '/api/book-football',
    events: (j) => (j.matches || []).map((m) => ({ id: m.id, k: 'f', home: m.home, away: m.away, start: m.ko, title: m.home + ' v ' + m.away,
      sels: [{ id: 'H', label: m.home + ' to win', price: m.px.H }, { id: 'D', label: 'Draw', price: m.px.D }, { id: 'A', label: m.away + ' to win', price: m.px.A },
        { id: 'BY', label: 'Both teams to score', price: m.px.BY }, { id: 'BN', label: 'Both teams not to score', price: m.px.BN },
        { id: 'O2.5', label: 'Over 2.5 goals', price: m.px['O2.5'] }, { id: 'U2.5', label: 'Under 2.5 goals', price: m.px['U2.5'] }].filter((s) => s.price > 1) }))
      .filter((e) => ['H', 'D', 'A'].every((id) => e.sels.some((s) => s.id === id))),
    pick: (ev, s) => ({ k: 'f', ev: ev.id, sel: s.id, odds: s.price, pick: s.label, title: ev.title, start: ev.start }),
    want: (p, q) => { q.matches[p.ev] = 1; },
    score: (p, res) => {
      const late = Date.now() - new Date(p.start).getTime() > 72 * 36e5;
      const m = (res.matches || []).filter((x) => x.id === p.ev)[0]; if (!m) return late ? { res: 'void', note: 'No result' } : null;
      if (m.status === 'postponed' || m.status === 'cancelled') return { res: 'void', note: 'Postponed' };
      if (m.status !== 'finished' || m.h == null || m.a == null) return late ? { res: 'void', note: 'Not completed' } : null;   // abandoned or never finished within 72 hours
      const g = m.h + m.a, w = p.sel === 'H' ? m.h > m.a : p.sel === 'A' ? m.a > m.h : p.sel === 'BY' ? m.h > 0 && m.a > 0 : p.sel === 'BN' ? !(m.h > 0 && m.a > 0) : p.sel === 'O2.5' ? g > 2.5 : p.sel === 'U2.5' ? g < 2.5 : m.h === m.a;
      return { res: w ? 'won' : 'lost', note: 'Finished ' + m.h + '–' + m.a };
    },
  },
  o: {
    feed: '/api/book-sports',
    events: (j) => (j.events || []).map((e) => ({ id: e.id, k: 'o', cat: e.cat === 'f' ? 'f' : 'o', nodeal: e.deal === false || !!e.outright, home: e.home, away: e.away, start: e.start,
      title: e.outright ? e.league : e.home + ' v ' + e.away, ref: { sk: e.sk, icon: e.icon }, sels: (e.sels || []).filter((x) => x.price > 1) })).filter((e) => e.sels.length > 1),
    pick: (ev, s) => ({ k: 'o', ev: ev.id, sk: ev.ref.sk, icon: ev.ref.icon, hasDraw: ev.sels.some((x) => x.id === 'Draw') ? 'Draw' : '', sel: s.id, odds: s.price, pick: s.label, title: ev.title, start: ev.start }),
    want: (p, q) => { q.sports[p.sk] = 1; },
    score: (p, res) => {
      const r = (res.sports || []).filter((x) => x.id === p.ev)[0];
      if (!r) return Date.now() - new Date(p.start).getTime() > 72 * 36e5 ? { res: 'void', note: 'No result' } : null;
      if (!r.done) return null;
      if (r.winner === 'Draw' && p.sel !== 'Draw') return { res: /Draw/.test(p.hasDraw || '') ? 'lost' : 'void', note: 'Tied ' + r.score };
      return { res: r.winner === p.sel ? 'won' : 'lost', note: 'Finished ' + r.score };
    },
  },
};

async function getJSON(url, ms) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(url, { signal: c.signal }); return r.ok ? await r.json() : null; } catch (e) { return null; } finally { clearTimeout(t); }
}

// Every event a slip could be drawn from right now. A feed that does not answer is simply left out.
export async function loadEvents(base) {
  const lists = await Promise.all(KEYS.map(async (k) => { const j = await getJSON(base + SPORTS[k].feed, 12000); try { return j && j.ok ? SPORTS[k].events(j) : []; } catch (e) { return []; } }));
  let all = [].concat(...lists);
  const seen = [], key = (x) => norm(x).replace(/^(fc|afc|cd|ca|sc|ac|as|ud|rc)/, '').slice(0, 5);   // the same football match can arrive from two feeds
  all = all.filter((e) => {
    if ((e.cat || e.k) !== 'f') return true;
    const t = new Date(e.start).getTime(), h = key(e.home), a = key(e.away);
    if (seen.some((s) => Math.abs(s.t - t) < 36e5 && (s.h === h || s.a === a))) return false;
    seen.push({ t, h, a }); return true;
  });
  return all;
}

// Five selections, one per event, spread across the sports, each drawn at random. Returns null when five cannot be drawn.
export function deal(events, mode, when) {
  const now = Date.now(), end = now + (WINDOWS[when] || 1440) * 60e3;
  const list = events.filter((e) => { const t = new Date(e.start).getTime(); return !e.nodeal && t > now + START_BUFFER_MS && t <= end && (mode === 'all' || (e.cat || e.k) === mode); });
  const by = {}, chosen = [];
  list.forEach((e) => { const c = e.cat || e.k; (by[c] = by[c] || []).push(e); });
  const ks = KEYS.filter((k) => by[k]);
  for (let i = 0; chosen.length < 5 && ks.length; i++) {
    const k = ks[i % ks.length], l = by[k];
    if (!l.length) { ks.splice(i % ks.length, 1); i--; continue; }
    chosen.push(l.splice(Math.floor(Math.random() * l.length), 1)[0]);
  }
  if (chosen.length < 5) return null;
  return chosen.map((e) => SPORTS[e.k].pick(e, rnd(e.sels))).sort((a, b) => (a.start < b.start ? -1 : 1));
}

// Look up results for these selections (each is the stored pick data) and return what can be settled: [{ i, res, note }].
export async function scorePicks(base, picks) {
  const q = { dates: {}, matches: {}, sports: {} };
  picks.forEach((p) => { if (SPORTS[p.k]) SPORTS[p.k].want(p, q); });
  const d = Object.keys(q.dates).filter(Boolean), m = Object.keys(q.matches).filter(Boolean), sp = Object.keys(q.sports).filter(Boolean), calls = [];
  for (let i = 0; i < sp.length; i += 20) calls.push(base + '/api/book-sports?scores=' + sp.slice(i, i + 20).join(','));
  for (let i = 0; i < Math.max(d.length ? 1 : 0, Math.ceil(d.length / 5)); i++) calls.push(base + '/api/book-results?dates=' + d.slice(i * 5, i * 5 + 5).join(','));
  for (let i = 0; i < m.length; i += 40) calls.push(base + '/api/book-results?matches=' + m.slice(i, i + 40).join(','));
  const res = { races: [], matches: [], sports: [] };
  (await Promise.all(calls.map((u) => getJSON(u, 15000)))).forEach((r) => {
    if (r && r.ok) { res.races = res.races.concat(r.races || []); res.matches = res.matches.concat(r.matches || []); res.sports = res.sports.concat(r.results || []); }
  });
  const out = [];
  picks.forEach((p, i) => { if (!SPORTS[p.k]) return; let o = null; try { o = SPORTS[p.k].score(p, res); } catch (e) { o = null; } if (o) out.push({ i, res: o.res, note: o.note, sub: o.sub == null ? null : o.sub }); });
  return out;
}

export const londonDay = (ms) => fmtK.format(new Date(ms));
export const _test = { SPORTS };
