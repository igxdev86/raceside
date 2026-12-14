// For one day: which sent cards have FORM rows, and how many form lines per runner.
const BASE = 'https://raceside.vercel.app'; const d = process.env.ARG;
const st = await (await fetch(`${BASE}/api/yearstate?k=rpcards:day:${d}&t=${Date.now()}`)).json();
const out = [];
for (const r of Object.values((st.state && st.state.races) || {})) { const a = r.a || ''; const i = a.search(/(^|\n)FORM\s*\n/); const runners = (a.match(/(^|\n)\s*J:\s*(\n|$)/g) || []).length; const formSecs = (a.match(/(^|\n)FORM\s*\n/g) || []).length; const dated = (a.match(/\n\d{1,2}[A-Z][a-z]{2}\d{2}\t/g) || []).length;
  out.push({ time: r.time, course: r.course, sent: new Date(r.ts).toISOString().slice(11, 16), len: a.length, runners, formSecs, formRows: dated, loading: /Loading form/i.test(a), stats: (r.b || '').length, sample: i >= 0 ? a.slice(i, i + 260) : a.slice(0, 0) }); }
out.sort((x, y) => String(x.time).localeCompare(String(y.time))); console.log(JSON.stringify(out));
