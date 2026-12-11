// Can the runner see racingpost.com at all, and what does the racecards index look like?
const d = process.env.ARG || new Date().toISOString().slice(0, 10);
const out = {};
for (const u of [`https://www.racingpost.com/racecards/${d}`, 'https://www.racingpost.com/']) {
  try { const r = await fetch(u, { headers: { 'Accept-Language': 'en-GB,en;q=0.9' }, redirect: 'follow' });
    const t = await r.text(); const links = [...new Set((t.match(/\/racecards\/\d+\/[a-z0-9-]+\/\d{4}-\d{2}-\d{2}\/\d+/g) || []))];
    out[u] = { status: r.status, len: t.length, title: (t.match(/<title>([^<]*)/) || [])[1], cf: /cf-chl|challenge-platform|Just a moment/i.test(t), links: links.slice(0, 8), nlinks: links.length }; }
  catch (e) { out[u] = { err: String(e) }; }
}
console.log(JSON.stringify(out, null, 1));
