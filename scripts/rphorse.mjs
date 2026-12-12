// ARG "YYYY-MM-DD|Horse Name": find the sent card holding that horse, rebuild the totals rows and both leader boards.
import fs from 'fs';
const BASE = 'https://raceside.vercel.app'; const [day, horse] = (process.env.ARG || '').split('|'); const nn = s => String(s || '').toLowerCase().replace(/[^a-z]/g, '');
const s = fs.readFileSync('rpspot.html', 'utf8');
const core = s.slice(s.indexOf('const esc ='), s.indexOf('// ---------- RENDER')) + '\n' + s.slice(s.indexOf('const FILTERS ='), s.indexOf('function drawTotals() {'));
const pool = {};
for (const k of [`rpcards:day:${day}`, `rpspot:day:${day}`]) { try { const j = await (await fetch(`${BASE}/api/yearstate?k=${k}&t=${Date.now()}`)).json(); Object.entries((j.state && j.state.races) || {}).forEach(([id, r]) => { if (r.a && nn(r.a).includes(nn(horse))) pool[k + '/' + id] = r; }); } catch {} }
const hit = Object.values(pool).sort((x, y) => ((y.a || '') + (y.b || '')).length - ((x.a || '') + (x.b || '')).length)[0];
if (!hit) { console.log(JSON.stringify({ none: horse, day })); process.exit(0); }
const f = new Function('window', 'a', 'b', core + `;const txt=a+"\\n"+b;const race=parseAnyCard(txt);const A=analyse(race,parseStats(txt));const T=totRows(A);
 const show=FILTERS.filter(([k])=>T.some(t=>totVal(t,k)!=null));const P=new Map(T.map(t=>[t,{v1:0,v2:0,firsts:[],seconds:[],ranks:{}}]));let used=0;
 show.forEach(([k,l])=>{const u=[...new Set(T.map(t=>totVal(t,k)).filter(v=>v!=null))].sort((x,y)=>LOWBEST[k]?x-y:y-x);if(u.length<2)return;used++;T.forEach(t=>{const v=totVal(t,k);if(v==null)return;const pos=u.indexOf(v);const o=P.get(t);o.ranks[l]=(pos+1)+'/'+u.length;if(pos===0){o.v1++;o.firsts.push(l)}if(pos===1)o.seconds.push(l);o.v2+=Math.max(0,5-pos)})});
 return {race:{time:race.time,course:race.course,name:race.name,date:race.date},used,rows:T.map(t=>({name:t.x.r.name,odds:t.x.r.odds||null,note:t.x.r.oddsNote||'',seq:t.x.seq,avg:t.avg,x1:t.x1,rpr:t.rpr,ts:t.ts,or:t.or,score:t.x.score,tags:t.x.tags.map(z=>z[0]),...P.get(t)}))};`);
const res = f({}, hit.a, hit.b || '');
let result = null; try { const j = await (await fetch(`${BASE}/api/priceday?v=6&date=${day}`)).json(); const rc = (j.races || []).find(r => (r.runners || []).some(x => nn(x.h) === nn(horse))); if (rc) result = { t: rc.t, course: rc.course, name: rc.name, runners: rc.runners.filter(x => x.pos).sort((a, b) => (+a.pos || 99) - (+b.pos || 99)).map(x => ({ pos: x.pos, h: x.h, sp: x.d })) }; } catch {}
console.log(JSON.stringify({ res, result }, null, 1));
