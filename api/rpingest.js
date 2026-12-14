// RACESIDE — rpingest: receives one Racing Post card (Pro Card text + Stats text) from the
// "Send to Spotlight" bookmarklet running in Ryan's own logged-in browser, and parks it under
// rpcards:day:YYYY-MM-DD so Spotlight can pick it up. No automated login, no scraping of its own.
// Body is sent as text/plain (a JSON string) so the cross-origin POST needs no CORS preflight.

const KEY = 'rs-send-7q2x';   // shared with the bookmarklet; personal use only

function supa() { const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_KEY; if (!url || !key) return null; return { url: url.replace(/\/$/, ''), key }; }
const cors = res => { res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS'); res.setHeader('Access-Control-Allow-Headers', 'Content-Type'); };

async function readBody(req) {
  if (req.body != null) { if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch { return null; } } if (typeof req.body === 'object') return req.body; }
  let raw = ''; try { for await (const c of req) raw += c; } catch { return null; } try { return JSON.parse(raw); } catch { return null; }
}

export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  const s = supa(); if (!s) return res.status(200).json({ ok: false, error: 'no store' });
  const headers = { apikey: s.key, Authorization: `Bearer ${s.key}`, 'Content-Type': 'application/json' };
  const dayKey = d => `rpcards:day:${d}`;
  const readDay = async d => { try { const r = await fetch(`${s.url}/rest/v1/rs_kv?k=eq.${encodeURIComponent(dayKey(d))}&select=v`, { headers }); const rows = await r.json(); return (rows && rows[0] && rows[0].v) || { races: {}, ts: 0 }; } catch { return { races: {}, ts: 0 }; } };

  if (req.method === 'GET') {
    const d = String(req.query.day || new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date()));
    const rec = await readDay(d); return res.status(200).json({ ok: true, day: d, races: Object.keys(rec.races || {}).length, rec });
  }
  if (req.method !== 'POST') return res.status(405).json({ ok: false });

  const b = await readBody(req);
  if (!b || b.key !== KEY) return res.status(200).json({ ok: false, error: 'bad key' });
  const rawCard = String(b.card || '').slice(0, 80000), rawStats = String(b.stats || '').slice(0, 80000);
  // work out what each page really is: a card has J: lines, a stats page has BY TRAINER / BY JOCKEY
  const isCard = t => /(^|\n)\s*J:\s*(\n|$)/.test(t), isStats = t => /BY TRAINER|BY JOCKEY/.test(t);
  const card = isCard(rawCard) ? rawCard : '';
  const stats = isStats(rawStats) ? rawStats : (isStats(rawCard) && !isCard(rawCard) ? rawCard : '');
  if (!card && !stats) return res.status(200).json({ ok: false, error: 'that page is not a Racing Post card - open the Pro Card tab and press again' });
  // day + a stable id from the racecard URL when present, else from the title/time
  let day = String(b.day || '').match(/\d{4}-\d{2}-\d{2}/)?.[0];
  const href = String(b.href || '');
  const m = href.match(/\/racecards\/\d+\/([a-z0-9-]+)\/(\d{4}-\d{2}-\d{2})\/(\d+)/i);
  if (m && !day) day = m[2];
  if (!day) day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date());
  const tm = (b.title || card).match(/\b(\d{1,2}:\d{2})\b/); const crsM = (b.title || '').match(/\d{1,2}:\d{2}\s+([A-Za-z' -]+?)(?:\s*\(|\s+Racecard|$)/);
  const id = m ? `${m[1]}-${m[3]}` : `${(tm && tm[1]) || 'race'}-${(crsM && crsM[1] || 'x').trim().toLowerCase().replace(/[^a-z]/g, '').slice(0, 10)}`;

  const rec = await readDay(day); rec.races = rec.races || {};
  // merge with what is already held for this race, so a press on the Stats tab never wipes the card (and the other way round)
  const hasForm = t => /(^|\n)FORM\s*\n/.test(t) && !/Loading form/i.test(t); const prev = rec.races[id] || {}; const prevA = isCard(prev.a || '') ? prev.a : '';
  rec.races[id] = { title: String(b.title || prev.title || '').slice(0, 300), a: (card && !(hasForm(prevA) && !hasForm(card))) ? card : (prevA || card), b: stats || prev.b || '', href, time: (tm && tm[1]) || prev.time || '', course: (crsM && crsM[1] || '').trim() || prev.course || '', ts: Date.now() };
  rec.ts = Date.now();
  // prune to the most recent 60 cards so the row can't grow forever
  const ids = Object.keys(rec.races); if (ids.length > 60) { ids.sort((x, y) => rec.races[x].ts - rec.races[y].ts).slice(0, ids.length - 60).forEach(k => delete rec.races[k]); }
  try {
    const up = await fetch(`${s.url}/rest/v1/rs_kv`, { method: 'POST', headers: { ...headers, Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify({ k: dayKey(day), v: rec }) });
    if (!up.ok) { const t = await up.text().catch(() => ''); return res.status(200).json({ ok: false, error: 'store ' + up.status, body: t.slice(0, 160) }); }
  } catch (e) { return res.status(200).json({ ok: false, error: String(e && e.message || e) }); }
  const R = rec.races[id];
  if (!R.a) return res.status(200).json({ ok: false, error: 'Got the STATS for ' + R.time + ' ' + R.course + ' but not the card. Tap the Pro Card tab and press the button again' });
  return res.status(200).json({ ok: true, day, id, time: R.time, course: R.course + (R.b ? '' : ' (card only - no stats found)'), cardLen: R.a.length, statsLen: R.b.length, total: Object.keys(rec.races).length });
}
