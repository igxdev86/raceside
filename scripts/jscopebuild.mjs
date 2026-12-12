// Builds jscope.json: for the last 92 days, every race as the list of jockeys in finishing order.
// The Jockey Scope page works out head-to-heads from this in the browser. Incremental: keeps days already built, refreshes the last 3.
import fs from 'fs';
const base = 'https://raceside.vercel.app'; const FILE = 'jscope.json'; const DAYS = +(process.env.ARG || 92);
const ukd = off => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date(Date.now() - off * 86400000));
let data = { built: '', jk: {}, days: {} }; try { data = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch {}
data.jk = data.jk || {}; data.days = data.days || {};
const nn = s => String(s || '').toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z]/g, '');
const want = []; for (let i = 1; i <= DAYS; i++) { const d = ukd(i); if (!data.days[d] || i <= 3) want.push(d); }
const get = async d => { for (let k = 0; k < 3; k++) { try { const r = await fetch(`${base}/api/priceday?v=6&date=${d}`, { signal: AbortSignal.timeout(25000) }); if (r.ok) return (await r.json()).races || []; } catch {} await new Promise(r => setTimeout(r, 1500)); } return null; };
const pack = rc => { const rs = (rc.runners || []).filter(x => x && x.jockey && x.pos); if (rs.length < 2) return null;
  const key = x => { const k = x.jid ? String(x.jid) : 'n:' + nn(x.jockey); data.jk[k] = String(x.jockey).replace(/\s*\(\d+\)\s*$/, '').trim(); return k; };
  const fin = rs.filter(x => /^\d+$/.test(String(x.pos))).sort((a, b) => +a.pos - +b.pos).map(key); const dnf = rs.filter(x => !/^\d+$/.test(String(x.pos))).map(key);
  if (fin.length + dnf.length < 2) return null; return [rc.t, rc.course, fin, dnf]; };
let done = 0, failed = 0; const q = want.slice();
const work = async () => { while (q.length) { const d = q.shift(); const rcs = await get(d); if (rcs == null) { failed++; continue; } data.days[d] = rcs.map(pack).filter(Boolean); done++; } };
await Promise.all([work(), work(), work(), work(), work(), work()]);
const keep = new Set(); for (let i = 1; i <= DAYS; i++) keep.add(ukd(i)); for (const d of Object.keys(data.days)) if (!keep.has(d)) delete data.days[d];
const used = new Set(); Object.values(data.days).forEach(rs => rs.forEach(r => { r[2].forEach(k => used.add(k)); r[3].forEach(k => used.add(k)); })); for (const k of Object.keys(data.jk)) if (!used.has(k)) delete data.jk[k];
data.built = new Date().toISOString(); data.races = Object.values(data.days).reduce((a, r) => a + r.length, 0);
fs.writeFileSync(FILE, JSON.stringify(data));
console.error(`jscope: fetched ${done} days (${failed} failed), ${Object.keys(data.days).length} days, ${data.races} races, ${Object.keys(data.jk).length} jockeys, ${(fs.statSync(FILE).size / 1e6).toFixed(2)} MB`);
