(function(){
'use strict';
/* ============================================================================
   FIVEFOLD
   A ticket = five random picks. One "entry" costs £2; a ticket can carry 1–25
   entries on the same five picks.

   Every pick has a cash prize, fixed when the ticket is issued:
       prize per entry = decimal odds × RATE   (capped at PICK_CAP)
   RATE starts at BASE_RATE and is lowered for NEW tickets only when a series
   has paid out, or is exposed to, more than its fund. Sold tickets never change.

   Adding a sport: add one adapter to SPORTS (feed, events, pick, want, score).
   ========================================================================== */
var ENTRY = 2, START_BAL = 100, PRICES = [2, 5, 10, 20, 50];
var BASE_RATE = 0.20;          // £ per 1.0 of decimal odds, per entry. A 4.5 (7/2) winner pays 90p per entry.
var MIN_RATE = 0.05;           // the rate offered to new tickets never goes below this
var PICK_CAP = 50;             // most one pick can pay, per entry
var WIN_CHANCE = 0.85;         // assumed chance of a pick winning = WIN_CHANCE / odds (used to estimate exposure)
/* Series: entries are sold in fixed batches, like an instant-win game. */
var SERIES_SIZE = 5000;                                   // entries per series
var DECK = [[100, 5], [25, 20], [5, 100], [1, 300], [0.5, 1075], [0.2, 3500]];   // [instant prize £, how many in a series]
var FUND_PCT = 0.5;                                       // share of a series' entry value set aside for pick prizes

var $ = function(id){ return document.getElementById(id); };
var esc = function(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); };
var r2 = function(n){ return Math.round(n * 100) / 100; };
var gbp = function(n){ return '£' + r2(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ','); };
var cash = function(n){ return n >= 1 ? (n % 1 === 0 ? '£' + n.toLocaleString('en-GB') : gbp(n)) : Math.round(n * 100) + 'p'; };
var ord = function(n){ var v = n % 100, s = ['th', 'st', 'nd', 'rd']; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
var rnd = function(a){ return a[Math.floor(Math.random() * a.length)]; };
var store = {
  get: function(k, d){ try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch(e){ return d; } },
  set: function(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch(e){} }
};
var fmtK = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' });
var fmtT = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit' });
var fmtD = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', weekday: 'short', day: 'numeric', month: 'short' });
var dayKey = function(ms){ return fmtK.format(new Date(ms)); };
var dayName = function(k){ return k === dayKey(Date.now()) ? 'Today' : k === dayKey(Date.now() + 864e5) ? 'Tomorrow' : fmtD.format(new Date(k + 'T12:00:00Z')); };
var started = function(iso){ return new Date(iso).getTime() <= Date.now(); };
var norm = function(s){ return String(s || '').toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9]/g, ''); };

/* ---------- sport adapters ----------
   events(json)  → [{ id, k, day, start, title, sub, sels:[{ id, label, price }] }]   (price = decimal odds, required)
   pick(ev, sel) → the pick stored on the ticket (must carry k, pick, title, start, odds)
   want(p, q)    → add what /api/book-results needs for this pick to q
   score(p, res) → null while unsettled, else { res:'won'|'lost'|'void', note }                 */
var SPORTS = {
  r: {
    name: 'Racing', icon: '🏇', feed: '/api/book-racing',
    events: function(j){
      return (j.races || []).map(function(r){
        return { id: r.id, k: 'r', day: r.date, start: r.off, title: r.t + ' ' + r.course,
          sub: [r.name, r.runners.length + ' runners'].filter(Boolean).join(' · '), ref: { date: r.date, course: r.course, t: r.t },
          sels: r.runners.filter(function(x){ return x.g > 1; }).map(function(x){ return { id: x.hid, label: (x.num ? x.num + '. ' : '') + x.h, price: x.g }; }) };
      }).filter(function(e){ return e.sels.length > 1; });
    },
    pick: function(ev, s){ return { k: 'r', hid: s.id, odds: s.price, pick: s.label, title: ev.title, date: ev.ref.date, course: ev.ref.course, t: ev.ref.t, start: ev.start }; },
    want: function(p, q){ q.dates[p.date] = 1; },
    score: function(p, res){
      var day = (res.races || []).filter(function(r){ return r.date === p.date; }), run = null;
      day.forEach(function(r){ r.runners.forEach(function(x){ if (x.hid === p.hid) run = x; }); });
      if (!run) {
        var same = day.filter(function(r){ return norm(r.course) === norm(p.course) && String(r.off).replace(/^0/, '') === String(p.t).replace(/^0/, ''); })[0];
        if (same && same.runners.length) return { res: 'void', note: 'Non-runner' };
        if (Date.now() - new Date(p.start).getTime() > 48 * 36e5) return { res: 'void', note: 'No result' };
        return null;
      }
      var pos = parseInt(run.pos, 10);
      return { res: pos === 1 ? 'won' : 'lost', note: (pos >= 1 ? ord(pos) : (run.pos || 'Unplaced')) };
    }
  },
  f: {
    name: 'Football', icon: '⚽', feed: '/api/book-football',
    events: function(j){
      return (j.matches || []).map(function(m){
        return { id: m.id, k: 'f', home: m.home, away: m.away, day: dayKey(new Date(m.ko).getTime()), start: m.ko, title: m.home + ' v ' + m.away, sub: fmtT.format(new Date(m.ko)) + ' · ' + m.comp,
          sels: [{ id: 'H', label: m.home + ' to win', price: m.px.H }, { id: 'D', label: 'Draw', price: m.px.D }, { id: 'A', label: m.away + ' to win', price: m.px.A }].filter(function(s){ return s.price > 1; }) };
      }).filter(function(e){ return e.sels.length === 3; });
    },
    pick: function(ev, s){ return { k: 'f', ev: ev.id, sel: s.id, odds: s.price, pick: s.label, title: ev.title, start: ev.start }; },
    want: function(p, q){ q.matches[p.ev] = 1; },
    score: function(p, res){
      var m = (res.matches || []).filter(function(x){ return x.id === p.ev; })[0]; if (!m) return null;
      if (m.status === 'postponed' || m.status === 'cancelled') return { res: 'void', note: 'Postponed' };
      if (m.status !== 'finished' || m.h == null || m.a == null) return null;
      var w = p.sel === 'H' ? m.h > m.a : p.sel === 'A' ? m.a > m.h : m.h === m.a;
      return { res: w ? 'won' : 'lost', note: 'Finished ' + m.h + '–' + m.a };
    }
  }
  ,
  o: {
    name: 'Other sports', icon: '🏀', feed: '/api/book-sports',
    events: function(j){
      return (j.events || []).map(function(e){
        return { id: e.id, k: 'o', cat: e.cat === 'f' ? 'f' : 'o', home: e.home, away: e.away, day: dayKey(new Date(e.start).getTime()), start: e.start, title: e.home + ' v ' + e.away, icon: e.icon,
          sub: fmtT.format(new Date(e.start)) + ' · ' + e.league, ref: { sk: e.sk, icon: e.icon },
          sels: e.sels.filter(function(x){ return x.price > 1; }) };
      }).filter(function(e){ return e.sels.length > 1; });
    },
    pick: function(ev, s){ return { k: 'o', ev: ev.id, sk: ev.ref.sk, icon: ev.ref.icon, hasDraw: ev.sels.some(function(x){ return x.id === 'Draw'; }) ? 'Draw' : '', sel: s.id, odds: s.price, pick: s.label, title: ev.title, start: ev.start }; },
    want: function(p, q){ q.sports[p.sk] = 1; },
    score: function(p, res){
      var r = (res.sports || []).filter(function(x){ return x.id === p.ev; })[0];
      if (!r) return Date.now() - new Date(p.start).getTime() > 72 * 36e5 ? { res: 'void', note: 'No result' } : null;
      if (!r.done) return null;
      if (r.winner === 'Draw' && p.sel !== 'Draw') return { res: /Draw/.test(p.hasDraw || '') ? 'lost' : 'void', note: 'Tied ' + r.score };
      return { res: r.winner === p.sel ? 'won' : 'lost', note: 'Finished ' + r.score };
    }
  }
};
var KEYS = Object.keys(SPORTS);

/* ---------- state ---------- */
var S = { tab: 'play', mode: store.get('ff_mode', 'all'), price: store.get('ff_price', 2), when: 'today',
  bal: store.get('h5_bal', START_BAL), tickets: store.get('h5_packs', []).filter(function(p){ return p.mine; }),
  credits: store.get('ff_credits', 0), series: store.get('ff_series', {}),
  events: null, last: {}, err: false, open: {}, openE: {}, fresh: null };
if (PRICES.indexOf(S.price) < 0) S.price = 2;
if (S.mode !== 'all' && !SPORTS[S.mode]) S.mode = 'all';
var save = function(){ store.set('h5_bal', S.bal); store.set('h5_packs', S.tickets); store.set('ff_mode', S.mode); store.set('ff_price', S.price); store.set('ff_credits', S.credits); store.set('ff_series', S.series); };
var entries = function(t){ return (t.price || ENTRY) / ENTRY; };
var valueOf = function(odds, rate){ return Math.min(PICK_CAP, r2(odds * rate)); };      // £ per entry

// Tickets from earlier versions (points and milestones) are moved onto cash values at the base rate.
S.tickets.forEach(function(t){
  if (!t.price) t.price = ENTRY;
  if (t.rate) return;
  if (t.done) {                                   // finished under the old rules: keep what it was due
    if (!t.settled) { t.settled = true; t.prize = t.due || t.prize || 0; S.bal = r2(S.bal + t.prize); }
    t.old = true; t.won = t.prize || 0; return;
  }
  t.rate = BASE_RATE; t.won = 0;
  t.picks.forEach(function(p){
    if (!p.odds) p.odds = p.price || p.g || 5;
    p.val = valueOf(p.odds, t.rate);
    if (p.res === 'won') { p.paid = r2(p.val * entries(t)); t.won = r2(t.won + p.paid); S.bal = r2(S.bal + p.paid); }
    else if (p.res === 'void') { p.paid = r2(t.rate * entries(t)); t.won = r2(t.won + p.paid); S.bal = r2(S.bal + p.paid); }
  });
});

/* ---------- series, fund and the rate for the next ticket ---------- */
function seriesOf(day){
  var s = S.series[day];
  if (!s || s.sold >= SERIES_SIZE) s = S.series[day] = { n: s ? s.n + 1 : 1, sold: 0, left: DECK.map(function(d){ return d[1]; }) };
  return s;
}
function peekSeries(day){ var s = S.series[day]; return s && s.sold < SERIES_SIZE ? s : { n: s ? s.n + 1 : 1, sold: 0 }; }
// Takes one entry out of the current series and returns its instant prize (drawn without replacement).
function takeEntry(day){
  var s = seriesOf(day), r = Math.random() * (SERIES_SIZE - s.sold), i = 0;
  while (i < DECK.length - 1 && r >= s.left[i]) { r -= s.left[i]; i++; }
  s.left[i]--; s.sold++;
  return DECK[i][0];
}
// What the series has paid on picks, plus what it expects to pay on picks still to run.
function exposure(key){
  var x = 0;
  S.tickets.forEach(function(t){ if (t.series !== key || !t.rate) return; var n = entries(t);
    t.picks.forEach(function(p){ x += p.res ? (p.paid || 0) : p.val * n * Math.min(1, WIN_CHANCE / p.odds); }); });
  return x;
}
// The rate a ticket bought right now would get. Full rate while the series is inside its fund;
// if results have run against us, new tickets get a lower rate until the series is back on track.
function rateNow(day){
  var s = peekSeries(day), key = day + '#' + s.n;
  var over = exposure(key) - FUND_PCT * s.sold * ENTRY;                 // > 0 means ahead of the fund
  var room = FUND_PCT * (SERIES_SIZE - s.sold) * ENTRY;                 // fund still to come from unsold entries
  if (over <= 0 || room <= 0) return over > 0 ? MIN_RATE : BASE_RATE;
  var expected = BASE_RATE * 5 * WIN_CHANCE * (SERIES_SIZE - s.sold);   // what unsold entries would cost at the full rate
  var afford = FUND_PCT * (SERIES_SIZE - s.sold) * ENTRY - over;        // what we can afford them to cost
  return Math.max(MIN_RATE, Math.min(BASE_RATE, Math.floor(BASE_RATE * afford / expected * 100) / 100));
}

/* ---------- dealing ---------- */
var TODAY = function(){ return dayKey(Date.now()); };
// Everything a ticket could be drawn from: events today and tomorrow that have not started.
function avail(mode){
  var t = TODAY(), tm = dayKey(Date.now() + 864e5);
  return (S.events || []).filter(function(e){ return (e.day === tm || (e.day === t && S.when !== 'tomorrow')) && !started(e.start) && (mode === 'all' || (e.cat || e.k) === mode); });
}
function pool(day, mode){ return avail(mode).filter(function(e){ return e.day === day; }); }
// What the chosen day itself has on offer (what the counts and the Events tab show).
function listed(mode){ var d = S.when === 'tomorrow' ? dayKey(Date.now() + 864e5) : TODAY(); return avail(mode).filter(function(e){ return e.day === d; }); }
function todayLeft(mode){ var t = TODAY(); return (S.events || []).filter(function(e){ return e.day === t && !started(e.start) && (mode === 'all' || (e.cat || e.k) === mode); }).length; }
// The day a ticket bought now belongs to (its series), or null if five picks cannot be drawn.
function dealDay(mode){ return avail(mode).length >= 5 && (S.when === 'tomorrow' || todayLeft(mode) > 0) ? TODAY() : null; }
// Spread n picks across the sports in the list, one event at a time, never the same event twice.
function spread(list, n){
  var by = {}, chosen = [];
  list.forEach(function(e){ var c = e.cat || e.k; (by[c] = by[c] || []).push(e); });
  var ks = KEYS.filter(function(k){ return by[k]; });
  for (var i = 0; chosen.length < n && ks.length; i++) {
    var k = ks[i % ks.length], l = by[k];
    if (!l.length) { ks.splice(i % ks.length, 1); i--; continue; }
    chosen.push(l.splice(Math.floor(Math.random() * l.length), 1)[0]);
  }
  return chosen;
}
// Today's events first. If fewer than five are left today, use them all and top up from tomorrow.
// If the player chose Tomorrow, avail() has already left today's events out.
function deal(day, mode){
  var all = avail(mode), t = TODAY();
  var now = all.filter(function(e){ return e.day === t; }), later = all.filter(function(e){ return e.day !== t; });
  var chosen = now.length >= 5 ? spread(now, 5) : now.concat(spread(later, 5 - now.length));
  return chosen.map(function(e){ return SPORTS[e.k].pick(e, rnd(e.sels)); }).sort(function(a, b){ return a.start < b.start ? -1 : 1; });
}
function buy(){
  var sub = $('sub'); sub.className = 'sub';
  var day = dealDay(S.mode);
  if (!day) { sub.className = 'sub err'; sub.textContent = 'No tickets available for that choice right now — not enough events left.'; return; }
  var m = S.price / ENTRY, free = Math.min(S.credits, m), cost = (m - free) * ENTRY;
  if (S.bal < cost) { sub.className = 'sub err'; sub.textContent = 'Not enough demo balance. Add demo funds under Account.'; return; }
  var picks = deal(day, S.mode); if (picks.length < 5) return;
  var rate = rateNow(day), n = S.tickets.length + 1, ser = seriesOf(day).n, inst = 0;
  for (var i = 0; i < m; i++) inst += takeEntry(day);
  picks.forEach(function(p){ p.val = valueOf(p.odds, rate); });
  var t = { id: 'm' + Date.now() + '-' + n, day: day, at: Date.now(), name: 'Ticket #' + n, mine: true, price: S.price, cash: cost, free: free,
    series: day + '#' + ser, mode: S.mode, rate: rate, picks: picks, inst: r2(inst), shown: false, won: 0, done: false };
  S.tickets.unshift(t);
  S.credits -= free;
  S.bal = r2(S.bal - cost);
  S.fresh = t.id; S.open = {}; S.open[t.id] = true; S.tab = 'account';
  save(); render(); window.scrollTo(0, 0);
}

/* ---------- settlement: each pick pays as soon as its result is in ---------- */
function apply(res){
  var changed = false;
  S.tickets.forEach(function(t){
    if (t.done || !t.rate) return;
    var n = entries(t);
    t.picks.forEach(function(p){
      if (p.res || !SPORTS[p.k]) return;
      var o = SPORTS[p.k].score(p, res); if (!o) return;
      p.res = o.res; p.note = o.note;
      p.paid = o.res === 'won' ? r2(p.val * n) : o.res === 'void' ? r2(valueOf(1, t.rate) * n) : 0;    // a void pick pays as a winner at odds of 1.0
      t.won = r2((t.won || 0) + p.paid); S.bal = r2(S.bal + p.paid); changed = true;
    });
    if (t.picks.every(function(p){ return p.res; })) {
      t.done = true; changed = true;
      if (t.picks.length === 5 && t.picks.every(function(p){ return p.res === 'won'; })) {       // all five win: entry fee back
        t.bonus = t.price; t.won = r2((t.won || 0) + t.bonus); S.bal = r2(S.bal + t.bonus);
      }
    }
  });
  if (changed) { save(); render(); }
}
function refresh(){
  var q = { dates: {}, matches: {}, sports: {} }, any = false;
  S.tickets.forEach(function(t){ if (t.done) return; t.picks.forEach(function(p){
    if (p.res || !started(p.start) || !SPORTS[p.k]) return; SPORTS[p.k].want(p, q); any = true; }); });
  if (!any) return;
  var d = Object.keys(q.dates), m = Object.keys(q.matches), sp = Object.keys(q.sports), calls = [];
  if (sp.length) calls.push('/api/book-sports?scores=' + sp.join(','));
  if (d.length || m.length) for (var i = 0; i < Math.max(1, Math.ceil(m.length / 40)); i++) calls.push('/api/book-results?dates=' + (i ? '' : d.join(',')) + '&matches=' + m.slice(i * 40, i * 40 + 40).join(','));
  Promise.all(calls.map(function(u){ return fetch(u).then(function(r){ return r.json(); }).catch(function(){ return {}; }); })).then(function(rs){
    var res = { races: [], matches: [], sports: [] };
    rs.forEach(function(r){ if (r && r.ok) { res.races = res.races.concat(r.races || []); res.matches = res.matches.concat(r.matches || []); res.sports = res.sports.concat(r.results || []); } });
    apply(res);
  });
}
function load(){
  Promise.all(KEYS.map(function(k){
    return fetch(SPORTS[k].feed).then(function(r){ return r.json(); }).then(function(j){ return j.ok ? SPORTS[k].events(j) : null; }).catch(function(){ return null; });
  })).then(function(lists){
    var all = [], ok = false;
    lists.forEach(function(l, i){
      var k = KEYS[i];
      if (l && (l.length || !S.last[k])) S.last[k] = l;      // a failed or empty refresh never wipes what we had
      if (S.last[k]) { ok = true; all = all.concat(S.last[k]); }
    });
    // the same football match can arrive from both feeds: keep the first, drop the copy
    var seen = [], key = function(x){ return norm(x).replace(/^(fc|afc|cd|ca|sc|ac|as|ud|rc)/, '').slice(0, 5); };
    all = all.filter(function(e){
      if ((e.cat || e.k) !== 'f') return true;
      var t = new Date(e.start).getTime(), h = key(e.home), a = key(e.away);
      if (seen.some(function(s){ return Math.abs(s.t - t) < 36e5 && (s.h === h || s.a === a); })) return false;
      seen.push({ t: t, h: h, a: a }); return true;
    });
    if (ok) S.events = all.sort(function(a, b){ return a.start < b.start ? -1 : 1; });
    if (S.events && !S.whenSet && S.when === 'today' && !todayLeft('all')) S.when = 'tomorrow';      // nothing left today: start on Tomorrow
    S.err = !ok && !S.events; render();
  });
}

/* ---------- ticket rendering ---------- */
function pickRow(p, t){
  var sp = { icon: p.icon || (SPORTS[p.k] || {}).icon || '★' }, n = entries(t), v = (p.val || 0) * n;
  var sc = p.res === 'won' ? '+' + gbp(p.paid) : p.res === 'lost' ? '£0' : p.res === 'void' ? '+' + gbp(p.paid || 0) : gbp(v);
  var lab = p.res === 'won' ? 'won' : p.res === 'lost' ? 'lost' : p.res === 'void' ? 'void' : 'if it wins';
  var when = (p.note ? p.note + ' · ' : (dayKey(new Date(p.start).getTime()) === dayKey(Date.now()) ? '' : 'Tomorrow · ') + (p.k === 'r' ? '' : fmtT.format(new Date(p.start)) + ' · ')) + p.title;
  return '<div class="pick ' + (p.icon === '⚽' ? 'f' : p.k) + ' ' + (p.res || '') + '"><span class="ic gloss">' + sp.icon + '</span>'
    + '<span class="tx"><b>' + esc(p.pick) + '</b><span>' + esc(when) + '</span></span>'
    + '<span class="sc num">' + sc + '<small>' + lab + '</small></span></div>';
}
function bonusAlive(t){ return !t.old && t.picks.length === 5 && t.picks.every(function(p){ return !p.res || p.res === 'won'; }); }
function promo(t){
  if (t.old) return '';
  var n = t.picks.filter(function(p){ return p.res === 'won'; }).length, amt = cash(t.price);
  if (t.bonus) return '<div class="promo hit"><i>★</i><div><b>All five won · ' + amt + ' back</b><span>Your entry fee has been paid back to your balance as a bonus.</span></div></div>';
  if (!bonusAlive(t)) return '<div class="promo dead"><i>★</i><div><b>All-five bonus is off</b><span>It needed all five picks to win. Your other picks still pay.</span></div></div>';
  return '<div class="promo"><i>★</i><div><b>All five win · get your ' + amt + ' back</b><span>' + (n ? n + ' of 5 won so far. Still on.' : 'Bonus on this ticket: land all five picks and we refund your entry fee on top of your prizes.') + '</span></div></div>';
}
function couldBox(t){
  if (t.old) return '<div class="could' + (t.won ? '' : ' flat') + '"><b>' + (t.won ? 'Won ' + gbp(t.won) : 'No win') + '</b><span>Settled under the earlier points rules.</span></div>';
  var n = entries(t), open = t.picks.filter(function(p){ return !p.res; });
  var left = open.reduce(function(a, p){ return a + p.val * n; }, 0) + (bonusAlive(t) && !t.done ? t.price : 0), won = t.won || 0, big, line, flat = false;
  if (t.done) { if (won) { big = 'Won ' + gbp(won); line = 'All five results are in. Paid to your balance.' + (t.bonus ? ' Includes your ' + gbp(t.bonus) + ' entry fee back.' : ''); } else { big = 'No win'; line = 'All five results are in. None of the picks won.'; flat = true; } }
  else if (won) { big = gbp(won) + ' won so far'; line = open.length + ' pick' + (open.length === 1 ? '' : 's') + ' still to run, worth up to ' + gbp(left) + ' more' + (bonusAlive(t) ? ', including your entry fee back' : '') + '.'; }
  else { big = 'Could win ' + gbp(left); line = (open.length === 5 ? 'That is all five picks winning, including your ' + gbp(t.price) + ' entry fee back.' : 'That is your ' + open.length + ' remaining pick' + (open.length === 1 ? '' : 's') + ' winning.') + ' Each pick pays on its own as soon as its result is in.'; }
  return '<div class="could' + (flat ? ' flat' : '') + '"><b>' + big + '</b><span>' + line + '</span></div>';
}
function ticketCard(t){
  var left = t.picks.filter(function(p){ return !p.res; }).length, m = entries(t), won = t.won || 0;
  var status = t.done ? (won ? 'Finished · won' : 'Finished · no win') : left + ' to run';
  var paid = t.cash != null && t.cash < t.price ? (t.cash ? gbp(t.cash) + ' paid + ' + t.free + ' free entr' + (t.free === 1 ? 'y' : 'ies') : 'Free entry') : '';
  return '<details class="pack' + (S.fresh === t.id ? ' new' : '') + '" data-t="' + esc(t.id) + '"' + (S.open[t.id] ? ' open' : '') + '><summary>'
    + '<span class="tsum"><small>' + esc(dayName(t.day)) + ' · ' + status + '</small><b>' + esc(String(t.name).replace('Your pack', 'Ticket')) + '</b></span>'
    + '<span class="money cost"><small>Cost</small><b>' + cash(t.price) + '</b></span>'
    + '<span class="money won"><small>Won</small><b>' + gbp(won) + '</b></span><span class="chev">›</span></summary><div class="tbody">'
    + '<div class="costbar"><span>This ticket cost</span><b class="num">' + gbp(t.price) + '<em>' + (m > 1 ? m + ' entries at £' + ENTRY : '1 entry') + (paid ? ' · ' + paid : '') + '</em></b></div>'
    + couldBox(t) + promo(t) + (t.old ? '' : t.picks.map(function(p){ return pickRow(p, t); }).join(''))
    + (t.inst == null ? '' : t.shown ? '<div class="inst done"><span>Instant prize' + (m > 1 ? 's (' + m + ' entries)' : '') + '</span><b>' + gbp(t.inst) + '</b></div>'
               : '<button class="inst" data-inst="' + esc(t.id) + '"><span>Reveal instant prize' + (m > 1 ? 's' : '') + '</span><span>★</span></button>')
    + '<div class="foot"><span>' + (t.done ? 'All results in' : left + ' of 5 still to run') + '</span><span>' + (t.series ? 'Series ' + t.series.split('#')[1] : '') + '</span></div></div></details>';
}

/* ---------- tabs ---------- */
function modeChips(attr){
  return [['all', 'All sports']].concat(KEYS.map(function(k){ return [k, SPORTS[k].name]; })).map(function(o){
    var n = listed(o[0]).length;
    return '<button class="opt" ' + attr + '="' + o[0] + '" aria-pressed="' + (S.mode === o[0]) + '">' + (o[0] === 'all' ? '' : SPORTS[o[0]].icon + ' ') + esc(o[1])
      + '<small>' + (S.events ? (n >= 5 ? n + ' events' : n ? 'only ' + n + ' left' : S.when === 'tomorrow' ? 'none' : 'none left today') : '…') + '</small></button>'; }).join('');
}
function whenChips(){
  var t = TODAY(), tm = dayKey(Date.now() + 864e5), ev = (S.events || []).filter(function(e){ return !started(e.start); });
  var n = { today: ev.filter(function(e){ return e.day === t; }).length, tomorrow: ev.filter(function(e){ return e.day === tm; }).length };
  return [['today', 'Today'], ['tomorrow', 'Tomorrow']].map(function(o){
    return '<button class="opt" data-when="' + o[0] + '" aria-pressed="' + (S.when === o[0]) + '"' + (S.events && !n[o[0]] ? ' disabled' : '') + '>' + o[1]
      + '<small>' + (S.events ? (n[o[0]] ? n[o[0]] + ' events' : 'nothing left') : '…') + '</small></button>'; }).join('');
}
function priceChips(){ return PRICES.map(function(p){ return '<button class="opt" data-price="' + p + '" aria-pressed="' + (S.price === p) + '">£' + p + '</button>'; }).join(''); }
function renderPlay(){
  $('modes').innerHTML = modeChips('data-mode');
  $('prices').innerHTML = priceChips();
  $('whens').innerHTML = whenChips();
  var m = S.price / ENTRY, free = Math.min(S.credits, m), cost = (m - free) * ENTRY;
  var d = dealDay(S.mode), sub = $('sub'), ser = d ? peekSeries(d) : null, rate = d ? rateNow(d) : BASE_RATE;
  $('sumline').innerHTML = 'On a £' + S.price + ' ticket right now: a <b>2/1</b> winner pays <b>' + gbp(valueOf(3, rate) * m) + '</b>, a <b>7/2</b> winner <b>' + gbp(valueOf(4.5, rate) * m) + '</b>, a <b>10/1</b> winner <b>' + gbp(valueOf(11, rate) * m) + '</b>. '
    + 'Each pick pays on its own, and your ticket gets ' + (m > 1 ? m + ' instant prizes of up to £100 each.' : 'an instant prize of up to £100.')
    + (ser ? '<br><b>Series ' + ser.n + '</b> · ' + (SERIES_SIZE - ser.sold).toLocaleString('en-GB') + ' of ' + SERIES_SIZE.toLocaleString('en-GB') + ' entries left.' : '')
    + (free ? '<br>Using <b>' + free + ' free entr' + (free === 1 ? 'y' : 'ies') + '</b> from your account.' : '');
  $('promoHead').textContent = 'All five win · get your £' + S.price + ' back';
  $('buy').textContent = 'Get your ticket · ' + (cost ? '£' + cost : 'Free');
  $('buy').disabled = !d || S.bal < cost;
  if (!sub.classList.contains('err')) sub.textContent = S.err ? 'Feeds are not answering — try again in a minute.' : !S.events ? 'Loading today’s events…'
    : !d ? (S.when === 'today' && !todayLeft(S.mode) ? 'Nothing left today for that choice. Tap Tomorrow.' : 'No tickets available for that choice right now — not enough events left.') : S.bal < cost ? 'Not enough demo balance. Add demo funds under Account.'
    : 'Picks drawn from ' + (S.when === 'tomorrow' ? 'tomorrow’s events' : todayLeft(S.mode) >= 5 ? 'today’s events' : 'the ' + todayLeft(S.mode) + ' left today, topped up with ' + (5 - todayLeft(S.mode)) + ' from tomorrow') + '. Prizes are fixed the moment you buy.';
}
function renderEvents(){
  var d = TODAY(), list = listed(S.mode), m = S.price / ENTRY, rate = rateNow(d), last = '';
  var h = '<div class="lab">Which day</div><div class="opts">' + whenChips() + '</div><div class="lab">Show</div><div class="opts">' + modeChips('data-mode') + '</div>'
    + '<p class="note" style="margin:0 2px 16px">These are the events your picks can be drawn from, with what each selection would pay on a £' + S.price + ' ticket bought now. ' + (S.when === 'tomorrow' ? 'You have chosen tomorrow, so only tomorrow’s events are used.' : 'These are today’s events. If fewer than five are left, a ticket is topped up from tomorrow.') + ' Your choices here are the same as on the Play tab.</p>';
  if (!S.events) h += '<div class="state">Loading events…</div>';
  else if (!list.length) h += '<div class="state"><b>' + (S.when === 'tomorrow' ? 'Nothing listed for tomorrow yet' : 'Nothing left today') + '</b>' + (S.when === 'tomorrow' ? 'New events appear as they are priced up.' : 'Tap Tomorrow to see what is coming.') + '</div>';
  else list.forEach(function(e){
    if (e.day !== last) { last = e.day; h += '<h2>' + esc(dayName(e.day)) + ' · ' + list.filter(function(x){ return x.day === e.day; }).length + ' events</h2>'; }
    h += '<details class="ev ' + (e.cat || e.k) + '" data-e="' + esc(e.id) + '"' + (S.openE[e.id] ? ' open' : '') + '><summary><span class="ic gloss">' + (e.icon || SPORTS[e.k].icon) + '</span><span class="tx"><b>' + esc(e.title) + '</b><span>' + esc(e.sub) + '</span></span><span class="chev">›</span></summary>'
      + e.sels.map(function(s){ return '<div class="srow"><span>' + esc(s.label) + '</span><span>' + gbp(valueOf(s.price, rate) * m) + '</span></div>'; }).join('') + '</details>';
  });
  $('events').innerHTML = h;
}
function renderAccount(){
  var T = S.tickets, spent = 0, won = 0;
  T.forEach(function(t){ spent += t.cash != null ? t.cash : t.price; won += (t.won || 0) + (t.shown ? t.inst || 0 : 0); });
  var h = '<div class="stats"><div class="stat"><small>Balance</small><b class="num">' + gbp(S.bal) + '</b></div><div class="stat"><small>Free entries</small><b class="num">' + S.credits + '</b></div>'
    + '<div class="stat"><small>Spent</small><b class="num">' + gbp(spent) + '</b></div><div class="stat"><small>Won</small><b class="num">' + gbp(won) + '</b></div></div>'
    + '<button class="btn2" data-topup>Add £100 demo funds</button><button class="btn2" data-credit>Add a free entry (demo)</button><button class="btn2" data-reset>Clear my tickets</button>'
    + '<p class="note">Free entries come from the <a href="free-entry.html">postal route</a>. Each one is worth one £2 entry and is used automatically on your next ticket. In this demo the button above stands in for us processing a postcard.</p>';
  if (!T.length) h += '<div class="state" style="margin-top:22px"><b>No tickets yet</b>Get your first ticket on the Play tab.</div>';
  [['Open tickets', function(t){ return !t.done; }], ['Settled tickets', function(t){ return t.done; }]].forEach(function(g){
    var l = T.filter(g[1]); if (l.length) h += '<h2>' + g[0] + '</h2>' + l.map(ticketCard).join(''); });
  h += '<p class="note">Demo account: tickets and balance are kept on this device only. Sign-in, deposits and withdrawals arrive with the full launch.</p>';
  $('account').innerHTML = h;
}
function renderPrizes(){
  var m = S.price / ENTRY, d = dealDay(S.mode), rate = d ? rateNow(d) : BASE_RATE;
  var eg = [['Evens', 2], ['2/1', 3], ['7/2', 4.5], ['5/1', 6], ['10/1', 11], ['20/1', 21], ['50/1', 51]];
  var h = '<div class="lab">Ticket price</div><div class="opts">' + priceChips() + '</div>'
    + '<h2>What a winning pick pays</h2><div class="board">' + eg.map(function(r){
      return '<div class="rowb"><span class="nm"><b>' + r[0] + ' winner</b></span><span class="sc2 num">' + gbp(valueOf(r[1], rate) * m) + '</span></div>'; }).join('') + '</div>'
    + '<p class="note">Every pick on your ticket shows its own cash prize, set from its odds when the ticket is issued and never changed afterwards. Each of your five picks pays on its own, so you can win on one, some or all of them. '
    + 'The most one pick can pay is ' + cash(PICK_CAP) + ' per entry (' + gbp(PICK_CAP * m) + ' on a £' + S.price + ' ticket).</p>'
    + '<p class="note">Prizes for new tickets can go up or down from one ticket to the next. The figures above are what a ticket bought right now would get' + (rate < BASE_RATE ? ' — currently below the standard level' : '') + '.</p>'
    + '<h2>All-five bonus</h2><div class="promo" style="margin-top:0"><i>★</i><div><b>All five win · get your £' + S.price + ' back</b><span>If all five picks on a ticket win, we pay the ticket’s entry fee back to your balance as a bonus, on top of your pick prizes. A void pick does not count as a win.</span></div></div>'
    + '<h2>Instant prize on every entry</h2><div class="board">' + DECK.map(function(r){
      return '<div class="rowb"><span class="nm"><b>' + cash(r[0]) + '</b><span>' + r[1].toLocaleString('en-GB') + ' in every series of ' + SERIES_SIZE.toLocaleString('en-GB') + ' entries</span></span></div>'; }).join('') + '</div>'
    + '<p class="note">These are exact. Every series contains precisely this list of instant prizes, one per entry. A £' + S.price + ' ticket holds ' + m + ' entr' + (m === 1 ? 'y' : 'ies') + ', so ' + m + ' instant prize' + (m === 1 ? '' : 's') + '.</p>'
    + '<a class="btn2" href="rules.html">Full rules</a><a class="btn2" href="free-entry.html">Free entry route</a>';
  $('prizes').innerHTML = h;
}
function render(){
  $('bal').textContent = gbp(S.bal);
  ['play', 'events', 'account', 'prizes'].forEach(function(t){ $(t).hidden = S.tab !== t; });
  [].forEach.call(document.querySelectorAll('.tabs button'), function(b){ b.setAttribute('aria-selected', b.dataset.tab === S.tab); });
  if (S.tab === 'play') renderPlay(); else if (S.tab === 'events') renderEvents(); else if (S.tab === 'account') renderAccount(); else renderPrizes();
  S.fresh = null;
}

document.addEventListener('click', function(e){
  var t = e.target.closest('button'); if (!t) return;
  var d = t.dataset;
  if (t.id === 'buy') buy();
  else if (d.tab) { S.tab = d.tab; $('sub').className = 'sub'; render(); window.scrollTo(0, 0); if (d.tab === 'account') refresh(); }
  else if (d.mode) { S.mode = d.mode; $('sub').className = 'sub'; save(); render(); }
  else if (d.when) { S.when = d.when; S.whenSet = true; $('sub').className = 'sub'; render(); }
  else if (d.price) { S.price = +d.price; $('sub').className = 'sub'; save(); render(); }
  else if (d.inst) { var k = S.tickets.filter(function(p){ return p.id === d.inst; })[0]; if (k && !k.shown) { k.shown = true; S.bal = r2(S.bal + k.inst); save(); render(); } }
  else if ('credit' in d) { S.credits += 1; save(); render(); }
  else if ('topup' in d) { S.bal = r2(S.bal + 100); save(); render(); }
  else if ('reset' in d) { S.tickets = []; save(); render(); }
});
document.addEventListener('toggle', function(e){ var ds = e.target.dataset || {}; if (ds.t) S.open[ds.t] = e.target.open; if (ds.e) S.openE[ds.e] = e.target.open; }, true);

window.__ff = { S: S, SPORTS: SPORTS, apply: apply, deal: deal, dealDay: dealDay, rateNow: rateNow, exposure: exposure };
save(); render(); load(); refresh();
setInterval(function(){ load(); refresh(); }, 120000);
})();
