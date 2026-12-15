// Builds drawcast.json: one compact row per flat race (stalls drawn) over the last 365 days, with the stall of every runner in finishing order.
// Incremental like fs47: keeps days already built, fetches the missing ones, always refreshes the last 3 days.
import fs from 'fs';
const base = 'https://raceside.vercel.app'; const FILE = 'drawcast.json'; const DAYS = +(process.env.ARG || 365);
const ukd = off => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date(Date.now() - off * 86400000));
let data = { built: '', days: {} }; try { data = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch {}
const want = []; for (let i = 1; i <= DAYS; i++) { const d = ukd(i); if (!data.days[d] || i <= 3) want.push(d); }
const get = async d => { for (let k = 0; k < 3; k++) { try { const r = await fetch(`${base}/api/priceday?v=10&date=${d}`, { signal: AbortSignal.timeout(30000) }); if (r.ok) return (await r.json()).races || []; } catch {} await new Promise(r => setTimeout(r, 1500)); } return null; };
const pack = rc => { const rs = (rc.runners || []).filter(x => x && x.pos); const dr = x => { const n = parseInt(x.dr); return n > 0 ? n : 0; };
  const fin = rs.filter(x => /^\d+$/.test(String(x.pos))).sort((a, b) => +a.pos - +b.pos); if (fin.length < 3) return null; const drawn = rs.filter(x => dr(x) > 0); if (drawn.length < rs.length * 0.8 || !dr(fin[0]) || !dr(fin[1]) || !dr(fin[2])) return null;
  const dnf = rs.filter(x => !/^\d+$/.test(String(x.pos))); const sp = x => Number(x.d) > 1 ? +(Number(x.d) - 1).toFixed(2) : 0;
  return [rc.t, rc.course, rc.dist ?? null, rc.going || '', rc.rclass || '', /handicap|h'cap|\bhcap\b/i.test(rc.name || '') ? 1 : 0, +Number(rc.csf || 0).toFixed(2), +Number(rc.trc || 0).toFixed(2), fin.map(dr), dnf.map(dr).filter(Boolean), [sp(fin[0]), sp(fin[1]), sp(fin[2])]]; };
let done = 0, failed = 0; const q = want.slice();
const work = async () => { while (q.length) { const d = q.shift(); const rcs = await get(d); if (rcs == null) { failed++; continue; } data.days[d] = rcs.map(pack).filter(Boolean); done++; } };
await Promise.all([work(), work(), work(), work(), work(), work()]);
const keep = new Set(); for (let i = 1; i <= DAYS; i++) keep.add(ukd(i)); for (const d of Object.keys(data.days)) if (!keep.has(d)) delete data.days[d];
data.built = new Date().toISOString(); data.rows = Object.values(data.days).reduce((a, r) => a + r.length, 0);
fs.writeFileSync(FILE, JSON.stringify(data));
console.error(`drawcast: fetched ${done} days (${failed} failed), ${Object.keys(data.days).length} days, ${data.rows} rows, ${(fs.statSync(FILE).size / 1e6).toFixed(2)} MB`);
