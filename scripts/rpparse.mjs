import fs from 'fs';
const BASE = 'https://raceside.vercel.app';
const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date());
const j = await (await fetch(`${BASE}/api/yearstate?k=rpcards:day:${day}&t=${Date.now()}`)).json();
const races = (j.state && j.state.races) || {}; const r = Object.values(races)[0];
const s = fs.readFileSync('rpspot.html', 'utf8');
const core = s.slice(s.indexOf('const esc ='), s.indexOf('// ---------- RENDER'));
const f = new Function('a', 'b', core + ';const race=parseAnyCard(a);const st=parseStats(b);const A=analyse(race,st);return {time:race.time,course:race.course,name:race.name,runnersParsed:race.runnersList.length,withJockey:race.runnersList.filter(x=>x.jockey).length,withTrainer:race.runnersList.filter(x=>x.trainer).length,withOR:race.runnersList.filter(x=>x.or!=null).length,withRPR:race.runnersList.filter(x=>x.rprAdj!=null).length,withForm:race.runnersList.filter(x=>x.form&&x.form.length).length,statsTr:Object.keys(st.trainer).length,statsJk:Object.keys(st.jockey).length,statsHorse:Object.keys(st.horse).length,past:st.past.length,names:race.runnersList.map(x=>x.name)};');
let res; try { res = f(r.a, r.b); } catch (e) { res = { err: e.message, stack: e.stack.split('\n').slice(0,3) }; }
// how many horses does the card text actually mention (rough): count "J:" lines
const jcount = (r.a.match(/\bJ:/g) || []).length;
console.log(JSON.stringify({ stored: { aLen: r.a.length, bLen: r.b.length, jLines: jcount }, parsed: res }, null, 1));
