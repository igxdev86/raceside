(function(){
'use strict';
/* ============================================================================
   5 PICKS
   A ticket = five random picks. One "entry" costs £2; a ticket can carry 1–25
   entries on the same five picks.

   Every pick has a cash prize, fixed when the ticket is issued:
       prize per entry = decimal odds × RATE   (capped at PICK_CAP)
   RATE starts at BASE_RATE and is lowered for NEW tickets only when a series
   has paid out, or is exposed to, more than its fund. Sold tickets never change.

   Adding a sport: add one adapter to SPORTS (feed, events, pick, want, score).
   ========================================================================== */
var ACCT = !!window.FF_ACCOUNT;   // page uses real sign-in accounts: no play balance, sign in to buy
var ENTRY = 2, START_BAL = ACCT ? 0 : 100, PRICES = window.FF_PRICES || [2, 4, 10, 20, 50];   // whole entries only (a £2 entry each): every entry carries one instant prize
var BASE_RATE = 0.10;          // £ per 1.0 of decimal odds, per entry. A 4.5 (7/2) winner pays 45p per entry. Set for a 50% margin (Ryan, 15 Dec).
var MIN_RATE = 0.05;           // the rate offered to new tickets never goes below this
var PICK_CAP = 50;             // most one pick can pay, per entry
var WIN_CHANCE = 0.85;         // assumed chance of a pick winning = WIN_CHANCE / odds (used to estimate exposure)
/* Series: entries are sold in fixed batches, like an instant-win game. */
var SERIES_SIZE = 5000;                                   // entries per series
var DECK = [[100, 5], [25, 20], [5, 100], [1, 300], [0.5, 1075], [0.1, 3500]];   // [instant prize £, how many in a series]
var FUND_PCT = 0.23;                                      // share of a series' entry value set aside for pick prizes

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
        return { id: r.id, k: 'r', sport: 'Horse racing', league: r.course, day: r.date, start: r.off, title: r.t + ' ' + r.course,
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
        return { id: m.id, k: 'f', sport: 'Football', league: m.comp, home: m.home, away: m.away, day: dayKey(new Date(m.ko).getTime()), start: m.ko, title: m.home + ' v ' + m.away, sub: fmtT.format(new Date(m.ko)) + ' · ' + m.comp,
          // match result, then the goals markets when the feed prices them. A ticket still takes only one pick from a match.
          sels: [{ id: 'H', label: m.home + ' to win', price: m.px.H }, { id: 'D', label: 'Draw', price: m.px.D }, { id: 'A', label: m.away + ' to win', price: m.px.A },
            { id: 'BY', label: 'Both teams to score', price: m.px.BY }, { id: 'BN', label: 'Both teams not to score', price: m.px.BN },
            { id: 'O2.5', label: 'Over 2.5 goals', price: m.px['O2.5'] }, { id: 'U2.5', label: 'Under 2.5 goals', price: m.px['U2.5'] }].filter(function(s){ return s.price > 1; }) };
      }).filter(function(e){ return ['H', 'D', 'A'].every(function(id){ return e.sels.some(function(s){ return s.id === id; }); }); });
    },
    pick: function(ev, s){ return { k: 'f', ev: ev.id, sel: s.id, odds: s.price, pick: s.label, title: ev.title, start: ev.start }; },
    want: function(p, q){ q.matches[p.ev] = 1; },
    score: function(p, res){
      var m = (res.matches || []).filter(function(x){ return x.id === p.ev; })[0]; if (!m) return null;
      if (m.status === 'postponed' || m.status === 'cancelled') return { res: 'void', note: 'Postponed' };
      if (m.status !== 'finished' || m.h == null || m.a == null) return null;
      var g = m.h + m.a, w = p.sel === 'H' ? m.h > m.a : p.sel === 'A' ? m.a > m.h : p.sel === 'BY' ? m.h > 0 && m.a > 0 : p.sel === 'BN' ? !(m.h > 0 && m.a > 0) : p.sel === 'O2.5' ? g > 2.5 : p.sel === 'U2.5' ? g < 2.5 : m.h === m.a;
      return { res: w ? 'won' : 'lost', note: 'Finished ' + m.h + '–' + m.a };
    }
  }
  ,
  o: {
    name: 'Other sports', icon: '🏀', feed: '/api/book-sports',
    events: function(j){
      return (j.events || []).map(function(e){
        return { id: e.id, k: 'o', cat: e.cat === 'f' ? 'f' : 'o', sport: e.cat === 'f' ? 'Football' : e.sport || 'More sports', league: e.league, nodeal: e.deal === false, outright: !!e.outright, home: e.home, away: e.away, day: dayKey(new Date(e.start).getTime()), start: e.start, title: e.outright ? e.league : e.home + ' v ' + e.away, icon: e.icon,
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
function sportKey(x){
  var sk = x.sk || (x.ref && x.ref.sk) || '';
  if (x.k === 'r') return 'racing';
  if (x.k === 'f' || /^soccer/.test(sk)) return 'football';
  var p = sk.split('_')[0];
  return ({ rugbyleague: 'rugby', rugbyunion: 'rugby', aussierules: 'rugby', boxing: 'combat', mma: 'combat' })[p] || p || 'other';
}
function icon(key, emoji){ var m = window.FF_ICONS || {}; return m[key] || m.other || emoji; }
// The small sport icon used on chips, the sports bar and section titles. On pages that set FF_SLIPICONS it is the same paper-slip icon as everywhere else.
function chipIcon(key, emoji){ return window.FF_SLIPICONS ? '<span class="ic sm gloss s-' + key + '" aria-hidden="true">' + icon(key, emoji || '') + '</span>' : '<i class="mi">' + icon(key, emoji || '') + '</i>'; }

/* ---------- state ---------- */
var S = { book: 'all', bookOpen: {}, tab: 'play', mode: store.get('ff_mode', 'all'), price: store.get('ff_price', 2), when: '24h',
  bal: store.get('h5_bal', START_BAL), tickets: store.get('h5_packs', []).filter(function(p){ return p.mine; }),
  credits: store.get('ff_credits', 0), series: store.get('ff_series', {}),
  events: null, last: {}, err: false, open: {}, openE: {}, fresh: null };
if (PRICES.indexOf(S.price) < 0) S.price = 2;
if (ACCT) { S.tickets = []; S.credits = 0; S.bal = 0; S.signed = false; }   // account pages: balance and slips come from the server, never from this device
if (S.mode !== 'all' && !SPORTS[S.mode]) S.mode = 'all';
var save = function(){ if (ACCT) { store.set('ff_mode', S.mode); store.set('ff_price', S.price); return; }   // account pages keep nothing about money on the device
  store.set('h5_bal', S.bal); store.set('h5_packs', S.tickets); store.set('ff_mode', S.mode); store.set('ff_price', S.price); store.set('ff_credits', S.credits); store.set('ff_series', S.series); };
var entries = function(t){ return (t.price || ENTRY) / ENTRY; };
var total = function(t){ return r2((t.won || 0) + (t.shown ? t.inst || 0 : 0)); };              // everything this ticket has won so far, instant prize included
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
  if (ACCT) return S.srvRate || BASE_RATE;                            // account pages: the server sets the rate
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
// How soon the picks start. The player chooses a window; a ticket is drawn only from events starting inside it.
var WINDOWS = [['30m', 'Next 30 mins', 30], ['1h', 'Next hour', 60], ['12h', 'Next 12 hours', 720], ['24h', 'Next 24 hours', 1440]];
function windowMins(w){ var x = WINDOWS.filter(function(o){ return o[0] === (w || S.when); })[0] || WINDOWS[3]; return x[2]; }
function windowName(w){ var x = WINDOWS.filter(function(o){ return o[0] === (w || S.when); })[0] || WINDOWS[3]; return x[1].toLowerCase(); }
// Everything a ticket could be drawn from: events that have not started and start inside the window.
function avail(mode, w){
  var now = Date.now(), end = now + windowMins(w) * 60e3;
  return (S.events || []).filter(function(e){ var t = new Date(e.start).getTime(); return !e.nodeal && t > now && t <= end && (mode === 'all' || (e.cat || e.k) === mode); });   // nodeal = shown on the site but never drawn onto a ticket (no results feed for it)
}
function listed(mode){ return avail(mode); }
// The day a ticket bought now belongs to (its series), or null if five picks cannot be drawn.
function dealDay(mode){ return avail(mode).length >= 5 ? TODAY() : null; }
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
function deal(day, mode){
  return spread(avail(mode), 5).map(function(e){ return SPORTS[e.k].pick(e, rnd(e.sels)); }).sort(function(a, b){ return a.start < b.start ? -1 : 1; });
}
function buy(){
  var sub = $('sub'); sub.className = 'sub';
  var day = dealDay(S.mode);
  if (!day) { sub.className = 'sub err'; sub.textContent = 'Not enough events start in the ' + windowName() + ' for that choice. Try a longer window.'; return; }
  if (ACCT) {                                                           // account pages: the server draws, prices and saves the slip
    if (!S.signed) { location.href = window.FF_ACCOUNT_URL || 'account.html'; return; }
    if (S.busy) return;
    S.busy = true; $('buy').disabled = true; sub.textContent = 'Drawing your ' + TICKET.toLowerCase() + '…';
    srv({ action: 'slip_buy', price: S.price, mode: S.mode, when: S.when }).then(function(j){
      S.busy = false;
      if (!j.ok) { renderPlay(); sub.className = 'sub err'; sub.textContent = j.error || 'Something went wrong. Nothing was charged.'; return; }
      sync(j);
      var t = S.tickets.filter(function(x){ return x.id === j.slip; })[0]; if (!t) return;
      S.fresh = t.id; S.open = {}; render(); builder(false); ticketModal(t, true);
    }).catch(function(){ S.busy = false; renderPlay(); sub.className = 'sub err'; sub.textContent = 'No connection. Check your signal, then look in My account before trying again.'; });
    return;
  }
  var m = S.price / ENTRY, free = Math.min(S.credits, m), cost = (m - free) * ENTRY;
  if (S.bal < cost) { sub.className = 'sub err'; sub.textContent = (ACCT ? 'Not enough balance. Tap your balance at the top to add funds.' : 'Not enough demo balance. Add demo funds under Account.'); return; }
  var picks = deal(day, S.mode); if (picks.length < 5) return;
  var rate = rateNow(day), n = S.tickets.length + 1, ser = seriesOf(day).n, inst = 0;
  for (var i = 0; i < m; i++) inst += takeEntry(day);
  picks.forEach(function(p){ p.val = valueOf(p.odds, rate); });
  var t = { id: 'm' + Date.now() + '-' + n, day: day, at: Date.now(), name: 'Ticket #' + n, mine: true, price: S.price, cash: cost, free: free,
    series: day + '#' + ser, mode: S.mode, rate: rate, picks: picks, inst: r2(inst), shown: true, won: 0, done: false };
  S.tickets.unshift(t);
  S.credits -= free;
  S.bal = r2(S.bal - cost + t.inst);
  S.fresh = t.id; S.open = {};
  save(); render(); builder(false); ticketModal(t, true);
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
/* ---------- account pages: the server holds the balance, the slips and the results ---------- */
var TOKEN = null; try { TOKEN = ACCT ? localStorage.getItem('ls_token') : null; } catch (e) {}
function srv(body){ if (TOKEN) body.token = TOKEN; return fetch('/api/ls', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(function(r){ return r.json(); }); }
function sync(j){
  if (j.rate) S.srvRate = j.rate;
  if ('offer' in j) { S.offer = j.offer || 0; var ob = document.querySelector('.offerbar'); if (ob) { ob.hidden = !S.offer || !!S.signed; var on = ob.querySelector('[data-offer-n]'); if (on) on.textContent = S.offer; } }
  if (j.me) { S.signed = true; S.bal = j.me.wallet_p / 100; S.credits = j.me.credits || 0; store.set('ls_bal', S.bal); }
  if (j.slips) S.tickets = j.slips;
  render();
}
function pull(){
  return srv({ action: 'state' }).then(function(j){
    if (!j.ok) return;
    if (!j.me) { S.signed = false; S.bal = 0; S.tickets = []; if (TOKEN) { TOKEN = null; try { localStorage.removeItem('ls_token'); } catch (e) {} } }
    sync(j);
  }).catch(function(){});
}
function refresh(){
  if (ACCT) { pull(); return; }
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
// Events show as soon as any one feed answers (racing can be slow), and the last good list is kept on the
// device so a returning visitor sees events at once while fresh ones load.
function merge(final){
  var all = [], ok = false;
  KEYS.forEach(function(k){ if (S.last[k]) { ok = true; all = all.concat(S.last[k]); } });
  // the same football match can arrive from both feeds: keep the first, drop the copy
  var seen = [], key = function(x){ return norm(x).replace(/^(fc|afc|cd|ca|sc|ac|as|ud|rc)/, '').slice(0, 5); };
  all = all.filter(function(e){
    if ((e.cat || e.k) !== 'f') return true;
    var t = new Date(e.start).getTime(), h = key(e.home), a = key(e.away);
    if (seen.some(function(s){ return Math.abs(s.t - t) < 36e5 && (s.h === h || s.a === a); })) return false;
    seen.push({ t: t, h: h, a: a }); return true;
  });
  if (ok) S.events = all.sort(function(a, b){ return a.start < b.start ? -1 : 1; });
  S.err = !!final && !ok && !S.events;
  if (ok || final) render();
}
function load(){
  var left = KEYS.length;
  KEYS.forEach(function(k){
    fetch(SPORTS[k].feed).then(function(r){ return r.json(); }).then(function(j){ return j.ok ? SPORTS[k].events(j) : null; }).catch(function(){ return null; })
      .then(function(l){
        if (l && (l.length || !S.last[k])) S.last[k] = l;      // a failed or empty refresh never wipes what we had
        left--; merge(left === 0);
        if (left === 0 && S.events) store.set('ff_feed', { at: Date.now(), last: S.last });
      });
  });
}

/* ---------- ticket rendering ---------- */
function pickRow(p, t){
  var sp = { icon: p.icon || (SPORTS[p.k] || {}).icon || '★' }, n = entries(t), v = (p.val || 0) * n;
  var sc = p.res === 'won' ? '+' + gbp(p.paid) : p.res === 'lost' ? '£0' : p.res === 'void' ? '+' + gbp(p.paid || 0) : gbp(v);
  var lab = p.res === 'won' ? 'won' : p.res === 'lost' ? 'lost' : p.res === 'void' ? 'void' : 'if it wins';
  var when = (p.note ? p.note + ' · ' : started(p.start) ? 'Under way · ' : 'Starts ' + startsIn(p.start) + ' · ') + p.title;
  return '<div class="pick ' + (p.icon === '⚽' ? 'f' : p.k) + ' ' + (p.res || '') + '"><span class="ic gloss s-' + sportKey(p) + '">' + icon(sportKey(p), sp.icon) + '</span>'
    + '<span class="tx"><b>' + esc(p.pick) + '</b><span>' + esc(when) + '</span>'
    + (p.was ? '<em class="rsv">Reserve for non-runner ' + esc(p.was) + '</em>' : !p.res && p.reserves && p.reserves.length ? '<em class="rsv">Reserve' + (p.reserves.length > 1 ? 's' : '') + ': ' + esc(p.reserves.map(function(r){ return r.label; }).join(', ')) + '</em>' : '') + '</span>'
    + '<span class="sc num">' + sc + '<small>' + lab + '</small></span></div>';
}
function bonusAlive(t){ return !t.old && t.picks.length === 5 && t.picks.every(function(p){ return !p.res || p.res === 'won'; }); }
function potential(t){ var n = entries(t); return r2(t.picks.reduce(function(a, p){ return a + (p.res ? 0 : (p.val || 0) * n); }, 0) + (bonusAlive(t) && !t.done ? t.price : 0)); }
function stars(t){ return '<span class="stars" aria-label="' + t.picks.filter(function(p){ return p.res === 'won'; }).length + ' of 5 stars">' + t.picks.map(function(p){ return '<i class="' + (p.res === 'won' ? 'on' : p.res === 'void' ? 'void' : p.res ? 'off' : '') + '">★</i>'; }).join('') + '</span>'; }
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
  var left = open.reduce(function(a, p){ return a + p.val * n; }, 0) + (bonusAlive(t) && !t.done ? t.price : 0), won = total(t), big, line, flat = false, ip = t.shown && t.inst ? ' Includes your ' + gbp(t.inst) + ' instant prize.' : '';
  if (t.done) { if (won) { big = 'Won ' + gbp(won); line = 'All five results are in. Paid to your balance.' + (t.bonus ? ' Includes your ' + gbp(t.bonus) + ' entry fee back.' : ''); } else { big = 'No win'; line = 'All five results are in. Nothing won on this ticket.'; flat = true; } }
  else if (won) { big = gbp(won) + ' won so far'; line = open.length + ' pick' + (open.length === 1 ? '' : 's') + ' still to run, worth up to ' + gbp(left) + ' more' + (bonusAlive(t) ? ', including your entry fee back' : '') + '.'; }
  else { big = 'Could win ' + gbp(left); line = (open.length === 5 ? 'That is all five picks winning, including your ' + gbp(t.price) + ' entry fee back.' : 'That is your ' + open.length + ' remaining pick' + (open.length === 1 ? '' : 's') + ' winning.') + ' Each pick pays on its own as soon as its result is in.'; }
  return '<div class="could' + (flat ? ' flat' : '') + '"><b>' + big + '</b><span>' + line + (won ? ip : '') + '</span></div>';
}
function ticketCard(t){
  var left = t.picks.filter(function(p){ return !p.res; }).length, m = entries(t), won = total(t), pot = t.old || t.done ? 0 : potential(t);
  var status = t.done ? (won ? 'Finished · won' : 'Finished · no win') : left + ' to run';
  var paid = t.cash != null && t.cash < t.price ? (t.cash ? gbp(t.cash) + ' paid + ' + t.free + ' free entr' + (t.free === 1 ? 'y' : 'ies') : 'Free entry') : '';
  return '<details class="pack' + (S.fresh === t.id ? ' new' : '') + '" data-t="' + esc(t.id) + '"' + (S.open[t.id] ? ' open' : '') + '><summary>'
    + '<span class="tsum"><small>' + esc(dayName(t.day)) + ' · ' + status + '</small><b>' + esc(String(t.name).replace('Your pack', 'Ticket')) + '</b>' + (t.old ? '' : stars(t)) + (pot ? '<span class="worth">Could win <b>' + gbp(pot) + '</b>' + (won ? ' more' : '') + '</span>' : '') + '</span>'
    + '<span class="money cost"><small>Cost</small><b>' + cash(t.price) + '</b></span>'
    + '<span class="money won"><small>Won</small><b>' + gbp(won) + '</b></span><span class="chev">›</span></summary><div class="tbody">'
    + '<div class="costbar"><span>This ticket cost</span><b class="num">' + gbp(t.price) + '<em>' + (m > 1 ? m + ' entries at £' + ENTRY : '1 entry') + (paid ? ' · ' + paid : '') + '</em></b></div>'
    + couldBox(t) + promo(t) + (t.old ? '' : t.picks.map(function(p){ return pickRow(p, t); }).join(''))
    + (t.inst == null ? '' : t.shown ? '<div class="inst done' + (S.pop === t.id ? ' pop' : '') + '"><span>Instant prize' + (m > 1 ? 's (' + m + ' entries)' : '') + '</span><b>' + gbp(t.inst) + '</b></div>'
               : '<button class="inst" data-inst="' + esc(t.id) + '"><span>Reveal instant prize' + (m > 1 ? 's' : '') + '</span><span>★</span></button>')
    + '<div class="foot"><span>' + (t.done ? 'All results in' : left + ' of 5 still to run') + '</span><span>' + (t.series ? 'Series ' + t.series.split('#')[1] : '') + '</span></div></div></details>';
}

// Full-screen celebration when an instant prize is revealed: the amount pops in, confetti flies, then it clears itself.
function celebrate(amount){
  var old = document.querySelector('.popwin'); if (old) old.remove();
  var cols = ['#ffd21a', '#ff1f44', '#39b8ff', '#ffffff', '#2ee6a8', '#ff4fa3'], bits = '';
  for (var i = 0; i < 34; i++) bits += '<u style="--a:' + Math.round(360 / 34 * i + Math.random() * 10) + 'deg;--d:' + Math.round(110 + Math.random() * 150) + 'px;--c:' + cols[i % cols.length] + ';--t:' + (700 + Math.round(Math.random() * 600)) + 'ms"></u>';
  var el = document.createElement('div'); el.className = 'popwin'; el.setAttribute('role', 'status');
  el.innerHTML = '<div class="pw">' + bits + '<div class="pwball"><small>Instant prize</small><b>' + gbp(amount) + '</b><em>added to your balance</em></div></div>';
  document.body.appendChild(el);
  el.onclick = function(){ el.remove(); };
  setTimeout(function(){ el.classList.add('out'); }, 1900);
  setTimeout(function(){ if (el.parentNode) el.remove(); }, 2300);
}

// The pop-up a new ticket opens in: instant prize first (ball pops, confetti), then the five picks deal in underneath.
// Slot-style reveal (pages that set FF_SPIN): each of the five selections spins through other selections and lands, one after another.
// It is presentation only. The selections were already drawn and saved by the server before anything spins.
// The pop-up is one solid sheet: the page behind is pinned, the header and buttons never move, and every row is in place
// from the start so nothing shifts while it plays. "Demo again" re-deals inside the same sheet.
var SLOT_WAIT = 650, SLOT_FIRST = 1000, SLOT_STEP = 380, ROW_GAP = 330, TM = { timers: [], y: 0, locked: false };
function pagePin(on){
  var b = document.body;
  if (on && !TM.locked) { TM.y = window.pageYOffset || 0; TM.locked = true; b.style.position = 'fixed'; b.style.top = -TM.y + 'px'; b.style.left = '0'; b.style.right = '0'; b.style.width = '100%'; }
  else if (!on && TM.locked) { TM.locked = false; b.style.position = b.style.top = b.style.left = b.style.right = b.style.width = ''; window.scrollTo(0, TM.y); }
  document.documentElement.classList.toggle('modal-open', !!on);
}
function slotKeys(){
  var seen = {}, out = [];
  (S.events || []).forEach(function(e){ if (e.nodeal) return; var k = sportKey(e); if (!seen[k]) { seen[k] = 1; out.push(k); } });
  ['racing', 'football', 'basketball', 'americanfootball', 'other'].forEach(function(k){ if (!seen[k] && out.length < 5) { seen[k] = 1; out.push(k); } });
  return out;
}
function slotIcon(key){ return '<i class="scell"><span class="ic gloss s-' + key + '" aria-hidden="true">' + icon(key, '★') + '</span></i>'; }
function ticketModal(t, spin){
  spin = !!spin && !!window.FF_SPIN && !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  TM.timers.forEach(clearTimeout); TM.timers = [];
  var later = function(fn, ms){ TM.timers.push(setTimeout(fn, ms)); };
  var cols = ['#ffd21a', '#ff1f44', '#39b8ff', '#ffffff', '#2ee6a8', '#ff4fa3'], bits = '', m = entries(t), keys = slotKeys();
  for (var i = 0; i < 30; i++) bits += '<u style="--a:' + Math.round(360 / 30 * i + Math.random() * 10) + 'deg;--d:' + Math.round(30 + Math.random() * 90) + 'px;--c:' + cols[i % cols.length] + ';--t:' + (700 + Math.round(Math.random() * 600)) + 'ms"></u>';
  var el = document.querySelector('.tmodal:not(.bmodal)'), again = !!el;
  if (!el) { el = document.createElement('div'); el.className = 'tmodal'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Your new ticket'); }
  el.className = 'tmodal' + (again ? ' re' : '') + (spin ? ' spinning hasslots' : '');
  var slots = !spin ? '' : '<div class="slots" aria-hidden="true">' + t.picks.map(function(p, i){
      var n = 9 + i * 3, f = ''; for (var k = 0; k < n; k++) f += slotIcon(keys[Math.floor(Math.random() * keys.length)]);
      return '<div class="slot" data-slot="' + i + '" style="--n:' + n + ';--t:' + (SLOT_FIRST + i * SLOT_STEP) + 'ms;--w:' + SLOT_WAIT + 'ms"><div class="sstrip">' + f + slotIcon(sportKey(p)) + '</div></div>'; }).join('') + '</div>';
  el.innerHTML = '<div class="tsheet"><button class="tx-close" data-x="close" aria-label="Close">×</button>'
    + '<div class="thead"><small>' + (t.demo ? '<i class="demotag">Demo</i> ' + cash(t.price) + ' · nothing to pay' : esc(t.name) + ' · cost ' + cash(t.price)) + '</small></div>'
    + '<div class="tbody">'
    + '<div class="tinst"><div class="pw">' + bits + '<div class="pwball">★</div></div><div class="ti"><small>' + (t.demo ? 'Demo instant prize' : 'Instant prize') + (m > 1 ? 's' : '') + '</small><b>' + gbp(t.inst) + '</b><em>' + (t.demo ? 'what this entry would have won' : 'added to your balance') + '</em></div></div>'
    + slots
    + '<div class="tpicks"><div class="tcould"><b>Could win ' + gbp(potential(t)) + '</b><span>if all five win · includes your ' + cash(t.price) + ' back</span></div>'
    + t.picks.map(function(p){ return pickRow(p, t); }).join('') + '</div>'
    + (t.demo ? '<p class="tdemo">Demo only: real events and real prize amounts, but nothing is bought and nothing can be won.</p>' : '')
    + '</div>'
    + (t.demo ? '<div class="tbtns"><button class="again" data-x="real">Play for real</button><button class="mine" data-x="demo">Demo again</button></div></div>'
              : '<div class="tbtns"><button class="again" data-x="again">Buy another</button><button class="mine" data-x="mine">My tickets</button></div></div>');
  if (!again) document.body.appendChild(el);
  pagePin(true);
  var rows = [].slice.call(el.querySelectorAll('.tpicks .pick')), body = el.querySelector('.tbody');
  if (spin) {
    var ss = [].slice.call(el.querySelectorAll('.slot')), landed = 0, done = false;
    rows.forEach(function(r){ r.classList.add('veil'); });
    var reveal = function(){
      if (done) return; done = true;
      rows.forEach(function(r, i){ later(function(){
        r.classList.remove('veil'); r.classList.add('landed'); if (ss[i]) ss[i].classList.add('hit');
        if (i === rows.length - 1) later(function(){ el.classList.remove('spinning'); }, 260);
      }, 250 + i * ROW_GAP); });
    };
    var land = function(sl){
      if (sl.classList.contains('on')) return;
      sl.classList.add('on');
      var ic = sl.querySelector('.scell:last-child .ic'), ac = ic ? getComputedStyle(ic).getPropertyValue('--st').trim() : '';
      var i = +sl.getAttribute('data-slot'); if (ac) { sl.style.setProperty('--ac', ac); if (rows[i]) rows[i].style.setProperty('--ac', ac); }
      if (++landed === ss.length) reveal();
    };
    ss.forEach(function(sl, i){
      sl.querySelector('.sstrip').addEventListener('animationend', function(){ land(sl); });
      later(function(){ land(sl); }, SLOT_WAIT + SLOT_FIRST + i * SLOT_STEP + 400);   // safety net if the animation never reports back
    });
  }
  if (body) body.scrollTop = 0;
  var shut = function(){ TM.timers.forEach(clearTimeout); TM.timers = []; el.remove(); pagePin(false); };
  el.onclick = function(e){
    var x = e.target.closest('[data-x]');
    if (!x && e.target !== el) return;
    if (x && x.dataset.x === 'demo') { if (!demo()) shut(); return; }          // re-deal inside the same sheet
    shut();
    if (x && x.dataset.x === 'mine') { S.tab = 'account'; S.open[t.id] = true; render(); window.scrollTo(0, 0); }
    if (x && x.dataset.x === 'again') { S.tab = 'play'; render(); builder(true); }
    if (x && x.dataset.x === 'real') { if (ACCT && !S.signed) location.href = window.FF_ACCOUNT_URL || 'account.html'; else { S.tab = 'play'; render(); builder(true); } }
  };
}
// Demo: shows exactly what buying would show, on real events starting soon, at the real prize amounts for the chosen price.
// Nothing is bought, saved or paid. The demo instant prize is drawn with the same odds as a real entry.
function demo(){
  if (!S.events || !S.events.length) return false;
  var keepM = S.mode, keepW = S.when, picks = null;
  [[S.mode, S.when], ['all', S.when], ['all', '24h']].some(function(c){
    S.mode = c[0]; S.when = c[1]; var day = dealDay(S.mode); picks = day ? deal(day, S.mode) : null; return !!picks && picks.length === 5; });
  S.mode = keepM; S.when = keepW;
  if (!picks || picks.length < 5) return false;
  var rate = ACCT ? (S.srvRate || BASE_RATE) : BASE_RATE, m = S.price / ENTRY, inst = 0;
  for (var i = 0; i < m; i++) { var r = Math.random() * SERIES_SIZE, k = 0; while (k < DECK.length - 1 && r >= DECK[k][1]) { r -= DECK[k][1]; k++; } inst += DECK[k][0]; }
  picks.forEach(function(p){ p.val = valueOf(p.odds, rate); });
  ticketModal({ id: 'demo', demo: true, name: 'Demo', mine: false, day: TODAY(), at: Date.now(), price: S.price, cash: 0, free: 0, mode: S.mode, rate: rate, picks: picks, inst: r2(inst), shown: true, won: 0, done: false }, true);
  return true;
}

/* ---------- tabs ---------- */
function modeChips(attr){
  return [['all', 'All sports']].concat(KEYS.map(function(k){ return [k, SPORTS[k].name]; })).map(function(o){
    var n = listed(o[0]).length;
    return '<button class="opt" ' + attr + '="' + o[0] + '" aria-pressed="' + (S.mode === o[0]) + '">' + (o[0] === 'all' ? (window.FF_SLIPICONS ? chipIcon('other') + ' ' : '') : chipIcon({ r: 'racing', f: 'football', o: 'basketball' }[o[0]] || 'other', SPORTS[o[0]].icon) + ' ') + esc(o[1])
      + '<small>' + (S.events ? (n >= 5 ? n + ' events' : n ? 'only ' + n : 'none') : '…') + '</small></button>'; }).join('');
}
// A time window is only offered when it can fill a ticket (5 events). The longest one is always offered.
function windowOpen(o){ return !S.events || o[0] === WINDOWS[WINDOWS.length - 1][0] || avail(S.mode, o[0]).length >= 5; }
function fixWhen(){
  var cur = WINDOWS.filter(function(o){ return o[0] === S.when; })[0];
  if (cur && !windowOpen(cur)) S.when = WINDOWS.filter(function(o){ return o[2] > cur[2] && windowOpen(o); })[0][0];   // the window emptied: move up to the next one that works
}
function whenChips(){
  return WINDOWS.filter(windowOpen).map(function(o){
    var n = avail(S.mode, o[0]).length;
    return '<button class="opt" data-when="' + o[0] + '" aria-pressed="' + (S.when === o[0]) + '">' + o[1]
      + '<small>' + (S.events ? (n >= 5 ? n + ' events' : n ? 'only ' + n : 'none') : '…') + '</small></button>'; }).join('');
}
function priceChips(){ return PRICES.map(function(p){ return '<button class="opt" data-price="' + p + '" aria-pressed="' + (S.price === p) + '">£' + p + '</button>'; }).join(''); }
// The slip price controls (panel on Play and Events, floating bar): chips, the amount shown, and the stepper ends.
function paintStake(){
  [].forEach.call(document.querySelectorAll('.hprices'), function(el){ el.innerHTML = PRICES.map(function(p){ return '<button data-price="' + p + '" aria-pressed="' + (S.price === p) + '">£' + p + '</button>'; }).join(''); });
  [].forEach.call(document.querySelectorAll('[data-stake]'), function(el){
    el.textContent = '£' + S.price; if (S.popStake && el.tagName === 'OUTPUT') { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); } });
  [].forEach.call(document.querySelectorAll('[data-step]'), function(el){ var i = PRICES.indexOf(S.price) + (+el.dataset.step); el.disabled = i < 0 || i >= PRICES.length; });
}
function renderPlay(){
  $('modes').innerHTML = modeChips('data-mode');
  $('prices').innerHTML = priceChips();
  paintStake();
  $('whens').innerHTML = whenChips();
  var m = S.price / ENTRY, free = Math.min(S.credits, m), cost = (m - free) * ENTRY;
  var d = dealDay(S.mode), sub = $('sub'), ser = d ? peekSeries(d) : null, rate = d ? rateNow(d) : BASE_RATE;
  $('sumline').innerHTML = 'A <b>10/1</b> winner pays <b>' + gbp(valueOf(11, rate) * m) + '</b> · ' + (m > 1 ? m + ' instant prizes' : '1 instant prize') + ' up to £100'
    + (free ? '<br>Using <b>' + free + ' free entr' + (free === 1 ? 'y' : 'ies') + '</b> from your account.' : '');
  $('promoHead').textContent = 'All five win · get your £' + S.price + ' back';
  var out = ACCT && !S.signed;
  $('buy').textContent = out ? 'Sign in to get your ticket' : 'Get your ticket · ' + (cost ? '£' + cost : 'Free');
  $('buy').disabled = !out && (!d || S.bal < cost);
  if (!sub.classList.contains('err')) sub.textContent = out ? 'Sign in first. It takes a few seconds and there is no password.' : S.err ? 'Feeds are not answering — try again in a minute.' : !S.events ? 'Loading today’s events…'
    : !d ? (avail(S.mode).length ? 'Only ' + avail(S.mode).length + ' event' + (avail(S.mode).length === 1 ? ' starts' : 's start') : 'Nothing starts') + ' in the ' + windowName() + ' for that choice. A ticket needs five — try a longer window.' : S.bal < cost ? (ACCT ? 'Not enough balance. Tap your balance at the top to add funds.' : 'Not enough demo balance. Add demo funds under Account.')
    : 'All five picks start in the ' + windowName() + '. Prizes are fixed the moment you buy.';
}
function startsIn(iso){
  var m = Math.round((new Date(iso).getTime() - Date.now()) / 60e3);
  return m < 1 ? 'starting now' : m < 60 ? 'in ' + m + ' min' : m < 120 ? 'in 1 hr ' + (m - 60) + ' min' : 'in ' + Math.round(m / 60) + ' hrs';
}
/* ---------- sportsbook-style home ----------
   Only on pages that have <div id="book">. It lays today's events out like a betting site (sections per sport, a price on
   every selection), but nothing here can be backed: pressing any price opens the "how it works" pop-up instead. */
var LADDER = [[1,100],[1,50],[1,33],[1,20],[1,10],[1,8],[1,6],[1,5],[2,9],[1,4],[2,7],[3,10],[1,3],[4,11],[2,5],[4,9],[1,2],[8,15],[4,7],[8,13],[4,6],[8,11],[4,5],[5,6],[10,11],[1,1],[11,10],[6,5],[5,4],[11,8],[6,4],[13,8],[7,4],[15,8],[2,1],[9,4],[5,2],[11,4],[3,1],[10,3],[7,2],[4,1],[9,2],[5,1],[11,2],[6,1],[13,2],[7,1],[15,2],[8,1],[17,2],[9,1],[10,1],[11,1],[12,1],[14,1],[16,1],[18,1],[20,1],[22,1],[25,1],[28,1],[33,1],[40,1],[50,1],[66,1],[80,1],[100,1],[125,1],[150,1],[200,1],[250,1],[500,1]];
function fracOdds(dec){
  var x = dec - 1, best = LADDER[0], gap = 1e9;
  LADDER.forEach(function(f){ var g = Math.abs(Math.log(x / (f[0] / f[1]))); if (g < gap) { gap = g; best = f; } });
  return best[0] === best[1] ? 'Evs' : best[0] + '/' + best[1];
}
var TICKET = window.FF_TICKET || 'ticket';
// What the price buttons show: the cash a selection pays on a £2 ticket (default), or fractional odds with ?odds=1 in the address.
var SHOW_ODDS = /[?&]odds=1/.test(location.search);
var cashShort = function(v){ return v < 1 ? Math.round(v * 100) + 'p' : gbp(v); };
// Sports in the order a UK betting site lists them; anything else follows alphabetically.
var SPORT_ORDER = ['Horse racing', 'Football', 'Cricket', 'Golf', 'Rugby union', 'Rugby league', 'Tennis', 'Boxing', 'MMA', 'Darts', 'Snooker', 'Basketball', 'American football', 'Ice hockey', 'Baseball', 'Handball', 'Aussie rules'];
var sportOf = function(e){ return e.sport || (e.k === 'r' ? 'Horse racing' : (e.cat || e.k) === 'f' ? 'Football' : 'More sports'); };
function bookCard(e){
  var key = sportKey(e), sels = e.sels.slice(), open = !!S.bookOpen[e.id];
  var kind = e.k === 'r' || e.outright ? 'list' : sels.length >= 3 ? 'three' : 'two', show = kind === 'list' ? 4 : kind === 'three' ? 3 : 2;
  if (kind === 'list') sels.sort(function(x, y){ return x.price - y.price; });
  var vis = open ? sels : sels.slice(0, show), more = sels.length - show;
  var short = function(s){ return s.id === 'H' ? e.home : s.id === 'A' ? e.away : String(s.label).replace(/ to win$/, ''); };
  var when = e.outright ? 'Outright winner' : startsIn(e.start), rate = rateNow(TODAY());
  return '<div class="bev"><div class="bh"><span class="ic gloss s-' + key + '">' + icon(key, e.icon || SPORTS[e.k].icon) + '</span><span class="tx"><b>' + esc(e.title) + '</b><span>' + esc(when + (e.k === 'r' ? (e.sub ? ' · ' + e.sub : '') : e.league && !e.outright ? ' · ' + e.league : '')) + '</span></span></div>'
    + '<div class="ods ' + (kind === 'three' && !open ? 'n3' : 'n2') + '">' + vis.map(function(s){ return '<button class="od" data-od="' + esc(e.id) + '" data-sel="' + esc(s.id) + '"><small>' + esc(short(s)) + '</small><b>' + ((SHOW_ODDS || e.nodeal) ? fracOdds(s.price) : cashShort(valueOf(s.price, rate) * S.price / ENTRY)) + '</b></button>'; }).join('') + '</div>'
    + (more > 0 ? '<button class="bmore" data-bmore="' + esc(e.id) + '">' + (open ? 'Show fewer' : '+' + more + ' more') + '</button>' : '') + '</div>';
}
function renderBook(){
  var el = $('book'); if (!el) return;
  var up = (S.events || []).filter(function(e){ return e.outright || !started(e.start); }), by = {};
  up.forEach(function(e){ var n = sportOf(e); (by[n] = by[n] || []).push(e); });
  Object.keys(by).forEach(function(n){ by[n].sort(function(p, q){ return (p.outright ? 1 : 0) - (q.outright ? 1 : 0); }); });   // matches first, tournament winner markets after
  var names = Object.keys(by).sort(function(x, y){ var a = SPORT_ORDER.indexOf(x), b = SPORT_ORDER.indexOf(y); return (a < 0 ? 99 : a) - (b < 0 ? 99 : b) || (x < y ? -1 : 1); });
  if (S.book !== 'all' && !by[S.book]) S.book = 'all';
  var ic = function(n){ return n === 'all' ? icon('other', '') : icon(sportKey(by[n][0]), ''); }, keyOf = function(n){ return n === 'all' ? 'other' : sportKey(by[n][0]); };
  var nav = '<div class="bnav">' + ['all'].concat(names).map(function(n){ return '<button data-book="' + esc(n) + '" aria-pressed="' + (S.book === n) + '">' + chipIcon(keyOf(n)) + (n === 'all' ? 'All sports' : esc(n)) + (n === 'all' ? '' : '<small>' + by[n].length + '</small>') + '</button>'; }).join('') + '</div>';
  if (!S.events) { el.innerHTML = nav + '<div class="state">Loading events…</div>'; return; }
  var h = nav, head = function(title, n, key){ return '<span class="wm" aria-hidden="true">' + icon(key, '') + '</span><div class="bt"><h2>' + (window.FF_SLIPICONS ? chipIcon(key) : '') + esc(title) + '</h2><small>' + n + ' coming up</small></div>'; };
  if (S.book === 'all') {
    var soon = up.filter(function(e){ return !e.outright; }).slice(0, 4);
    if (soon.length) h += '<section class="bsec soon">' + head('Starting soon', soon.length, 'other').replace(soon.length + ' coming up', 'Next off') + soon.map(bookCard).join('') + '</section>';
    names.forEach(function(n){
      var list = by[n], top = n === 'Football' ? 3 : 2;
      h += '<section class="bsec">' + head(n, list.length, sportKey(list[0])) + list.slice(0, top).map(bookCard).join('')
        + (list.length > top ? '<button class="ball" data-book="' + esc(n) + '">See all ' + list.length + ' in ' + esc(n) + ' ›</button>' : '') + '</section>';
    });
    h += '<section class="bsec az"><div class="bt"><h2>A–Z sports</h2><small>' + names.length + ' sports</small></div><div class="azg">'
      + names.slice().sort().map(function(n){ return '<button class="azb" data-book="' + esc(n) + '"><span class="ic gloss s-' + sportKey(by[n][0]) + '">' + ic(n) + '</span><b>' + esc(n) + '</b><small>' + by[n].length + '</small></button>'; }).join('') + '</div></section>';
  } else {
    // one sport: every event, under its competition (or, for racing, its meeting)
    var list = by[S.book].slice(0, 60), comps = [], seen = {};
    list.forEach(function(e){ var c = e.league || S.book; if (!seen[c]) { seen[c] = []; comps.push(c); } seen[c].push(e); });
    h += '<section class="bsec">' + head(S.book, by[S.book].length, sportKey(list[0]))
      + comps.map(function(c){ return '<div class="bcomp"><b>' + esc(c) + '</b><small>' + seen[c].length + '</small></div>' + seen[c].map(bookCard).join(''); }).join('') + '</section>'
      + '<button class="ball back" data-book="all">‹ All sports</button>';
  }
  var on = names.filter(function(n){ return by[n].some(function(e){ return !e.nodeal; }); });
  h += '<p class="bnote">' + (SHOW_ODDS ? 'Guide prices, shown so you can see what is on.' : 'Each amount is the cash prize that selection pays on a £' + S.price + ' ' + esc(TICKET) + ' if it is drawn for you and wins.') + ' You cannot back a single selection here: every ' + esc(TICKET) + ' is five picks drawn at random'
    + (on.length ? ', currently from ' + on.join(', ').replace(/, ([^,]*)$/, ' and $1').toLowerCase() : '') + '. <a href="rules.html">Rules</a></p>';
  el.innerHTML = h;
}
// The pop-up behind every price: explains that this is not a betting site and how a ticket works, with the free route alongside.
function howModal(e, s){
  var old = document.querySelector('.hmodal'); if (old) old.remove();
  var rate = rateNow(TODAY()), key = e ? sportKey(e) : 'other', el = document.createElement('div');
  el.className = 'hmodal'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'How it works');
  var g = function(k, c){ return '<span class="hg ' + c + '" aria-hidden="true">' + icon(k, '') + '</span>'; };
  el.innerHTML = '<div class="hcard">' + g('football', 'g1') + g('racing', 'g2') + g('basketball', 'g3') + g('other', 'g4')
    + '<button class="tx-close" data-h="close" aria-label="Close">×</button>'
    + '<small class="heye">A new way to win for sports fans</small>'
    + '<h2>You don’t place bets here.<br><em>You get a ' + esc(TICKET) + '.</em></h2>'
    + (s ? '<div class="hsel"><span class="ic gloss s-' + key + '">' + icon(key, e.icon || SPORTS[e.k].icon) + '</span><span><b>' + esc(s.label) + '</b>'
        + (e.nodeal ? esc(sportOf(e)) + ' is shown here so you can see what is on. It is not drawn onto a ' + esc(TICKET) + ' yet.' : 'If this lands on your ' + esc(TICKET) + ', it pays <b class="gold">' + gbp(valueOf(s.price, rate) * S.price / ENTRY) + '</b> on a £' + S.price + ' ' + esc(TICKET) + ' when it wins.') + '</span></div>' : '')
    + '<ol class="hsteps">'
    + '<li><i>1</i><span><b>Get your ' + esc(TICKET) + '</b>From £2. Choose your sports and how soon they start.</span></li>'
    + '<li><i>2</i><span><b>Reveal it</b>An instant prize on every entry, from 10p up to £100, then five picks drawn at random, each showing its cash prize.</span></li>'
    + '<li><i>3</i><span><b>Watch them win</b>Every winning pick pays on its own as results come in. All five win and you get your entry fee back as well.</span></li>'
    + '</ol>'
    + '<div class="hbtns"><button class="cta" data-h="go">Generate my ' + esc(TICKET) + '</button><a class="hfree" href="free-entry.html">Enter free by post<small>No purchase necessary</small></a></div>'
    + '<p class="hsmall">18+. Great Britain only. Picks are drawn at random and cannot be chosen. Prices on this site are guide prices used to set prizes, not odds you can bet at. Prizes are fixed when your ' + esc(TICKET) + ' is issued. A free entry has the same chance of every prize as a paid one.' + (ACCT ? '' : ' This is a demo using play money.') + ' <a href="rules.html">Rules</a> · <a href="terms.html">Terms</a> · <a href="free-entry.html">Free entry</a> · <a href="privacy.html">Privacy</a></p>'
    + '</div>';
  document.body.appendChild(el); pagePin(true);
  var shut = function(){ el.remove(); pagePin(false); };
  el.onclick = function(ev){
    var x = ev.target.closest('[data-h]');
    if (!x && ev.target !== el) return;
    shut(); if (x && x.dataset.h === 'go') builder(true);
  };
}

function renderEvents(){
  var d = TODAY(), list = listed(S.mode), m = S.price / ENTRY, rate = rateNow(d);
  var h = (window.FF_STAKE || '') + '<div class="lab">How soon</div><div class="opts">' + whenChips() + '</div><div class="lab">Show</div><div class="opts">' + modeChips('data-mode') + '</div>'
    + '<p class="note" style="margin:0 2px 16px">These are the events starting in the ' + windowName() + ', soonest first, with what each selection would pay on a £' + S.price + ' ticket bought now. Your picks are drawn from this list. Your choices here are the same as on the Play tab.</p>';
  if (!S.events) h += '<div class="state">Loading events…</div>';
  else if (!list.length) h += '<div class="state"><b>Nothing starts in the ' + windowName() + '</b>Try a longer window.</div>';
  else {
    h += '<h2>' + list.length + ' event' + (list.length === 1 ? '' : 's') + ' · ' + windowName() + '</h2>';
    list.forEach(function(e){
      h += '<details class="ev ' + (e.cat || e.k) + '" data-e="' + esc(e.id) + '"' + (S.openE[e.id] ? ' open' : '') + '><summary><span class="ic gloss s-' + sportKey(e) + '">' + icon(sportKey(e), e.icon || SPORTS[e.k].icon) + '</span><span class="tx"><b>' + esc(e.title) + '</b><span>' + esc(startsIn(e.start) + ' · ' + e.sub) + '</span></span><span class="chev">›</span></summary>'
        + e.sels.map(function(s){ return '<div class="srow"><span>' + esc(s.label) + '</span><span>' + gbp(valueOf(s.price, rate) * m) + '</span></div>'; }).join('') + '</details>';
    });
  }
  $('events').innerHTML = h; paintStake();
}
function renderAccount(){
  var T = S.tickets, spent = 0, won = 0;
  T.forEach(function(t){ spent += t.cash != null ? t.cash : t.price; won += (t.won || 0) + (t.shown ? t.inst || 0 : 0); });
  var h = '<div class="stats"><div class="stat"><small>Balance</small><b class="num">' + gbp(S.bal) + '</b></div><div class="stat"><small>Free entries</small><b class="num">' + S.credits + '</b></div>'
    + '<div class="stat"><small>Spent</small><b class="num">' + gbp(spent) + '</b></div><div class="stat"><small>Won</small><b class="num">' + gbp(won) + '</b></div></div>'
    + (ACCT ? '' : '<button class="btn2" data-topup>Add £100 demo funds</button><button class="btn2" data-credit>Add a free entry (demo)</button><button class="btn2" data-reset>Clear my tickets</button>')
    + '<p class="note">Free entries come from the <a href="free-entry.html">postal route</a>. Each one is worth one £2 entry and is used automatically on your next ticket.' + (ACCT ? '' : ' In this demo the button above stands in for us processing a postcard.') + '</p>';
  if (!T.length) h += '<div class="state" style="margin-top:22px"><b>No tickets yet</b>Get your first ticket on the Play tab.</div>';
  [['Open tickets', function(t){ return !t.done; }], ['Settled tickets', function(t){ return t.done; }]].forEach(function(g){
    var l = T.filter(g[1]); if (l.length) h += '<h2>' + g[0] + '</h2>' + l.map(ticketCard).join(''); });
  if (!ACCT) h += '<p class="note">Demo account: tickets and balance are kept on this device only. Sign-in, deposits and withdrawals arrive with the full launch.</p>';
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
function render(){ fixWhen();
  $('bal').textContent = gbp(S.bal);
  if (ACCT) { var chip = document.querySelector('.balchip'); if (chip) chip.classList.toggle('out', !S.signed); document.documentElement.classList.toggle('is-signed', !!S.signed); }
  ['play', 'events', 'account', 'prizes'].forEach(function(t){ $(t).hidden = S.tab !== t; });
  [].forEach.call(document.querySelectorAll('.tabs button'), function(b){ b.setAttribute('aria-selected', b.dataset.tab === S.tab); });
  if (S.tab === 'play') { renderPlay(); renderBook(); } else if (S.tab === 'events') renderEvents(); else if (S.tab === 'account') renderAccount(); else renderPrizes();
  S.fresh = null;
}

document.addEventListener('click', function(e){
  var t = e.target.closest('button'); if (!t) return;
  var d = t.dataset;
  if (t.id === 'buy') buy();
  else if ('demo' in d) { if (!demo()) { var ds = t.querySelector('small'); if (ds) ds.textContent = 'Events are still loading. Try again in a moment.'; } }
  else if (t.id === 'open' || 'open' in d) builder(true);
  else if (d.od) { var be = (S.events || []).filter(function(x){ return x.id === d.od; })[0]; howModal(be, be && be.sels.filter(function(x){ return String(x.id) === d.sel; })[0]); }
  else if (d.book) { S.book = d.book; S.bookOpen = {}; render(); var bk = $('book'); if (bk && !/bnav/.test(t.parentNode.className)) window.scrollTo(0, bk.getBoundingClientRect().top + window.pageYOffset - 84); var cur = bk && bk.querySelector('.bnav [aria-pressed=true]'); if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest', inline: 'center' }); }
  else if (d.bmore) { S.bookOpen[d.bmore] = !S.bookOpen[d.bmore]; renderBook(); }
  else if (d.b === 'close') builder(false);
  else if (d.tab) { builder(false); S.tab = d.tab; $('sub').className = 'sub'; render(); window.scrollTo(0, 0); if (d.tab === 'account') refresh(); }
  else if (d.mode) { S.mode = d.mode; $('sub').className = 'sub'; save(); render(); }
  else if (d.when) { S.when = d.when; S.whenSet = true; $('sub').className = 'sub'; render(); }
  else if (d.step) { var ni = PRICES.indexOf(S.price) + (+d.step); if (ni >= 0 && ni < PRICES.length) { S.price = PRICES[ni]; $('sub').className = 'sub'; save(); S.popStake = true; render(); S.popStake = false; } }
  else if (d.price) { S.price = +d.price; $('sub').className = 'sub'; save(); S.popStake = true; render(); S.popStake = false; }
  else if (d.inst) { var k = S.tickets.filter(function(p){ return p.id === d.inst; })[0]; if (k && !k.shown) { k.shown = true; S.bal = r2(S.bal + k.inst); S.pop = k.id; save(); render(); S.pop = null; celebrate(k.inst); } }
  else if ('credit' in d) { S.credits += 1; save(); render(); }
  else if ('topup' in d) { S.bal = r2(S.bal + 100); save(); render(); }
  else if ('reset' in d && !ACCT) { S.tickets = []; save(); render(); }
});
// the ticket builder sheet: opened from "Buy a ticket", closed by its ×, the backdrop, a purchase or a tab change
function builder(show){
  var el = $('builder'); if (!el) return;
  el.hidden = !show; if (show || !document.querySelector('.tmodal:not(.bmodal), .hmodal')) pagePin(!!show);
  if (show) { var sh = el.querySelector('.tsheet'); if (sh) sh.scrollTop = 0; }
  if (show) { $('sub').className = 'sub'; renderPlay(); }
}
$('builder').addEventListener('click', function(e){ if (e.target === this) builder(false); });
document.addEventListener('toggle', function(e){ var ds = e.target.dataset || {}; if (ds.t) S.open[ds.t] = e.target.open; if (ds.e) S.openE[ds.e] = e.target.open; }, true);

if (ACCT && TOKEN) { S.signed = true; S.bal = store.get('ls_bal', 0); }   // show the last known balance while the server answers
window.__ff = { S: S, render: render, save: save, pull: pull, SPORTS: SPORTS, apply: apply, deal: deal, dealDay: dealDay, rateNow: rateNow, exposure: exposure };
save(); render();
(function(){ var c = store.get('ff_feed', null); if (c && c.last && Date.now() - c.at < 6 * 36e5) { S.last = c.last; merge(false); } })();   // last good list first, so there is never an empty page
load(); refresh();
setInterval(function(){ load(); refresh(); }, 120000);
if (ACCT) { setInterval(function(){ if (!document.hidden && S.signed && S.tickets.some(function(t){ return !t.done && t.picks.some(function(p){ return !p.res && started(p.start); }); })) pull(); }, 50000);
  document.addEventListener('visibilitychange', function(){ if (!document.hidden) pull(); }); }
})();
