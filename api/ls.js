// LUCKY SLIP — accounts, one-time sign-in codes, wallet, card payments (Nochex) and the admin view.
// One endpoint: POST /api/ls with JSON { action, ... }. Data lives in the raceside Supabase project, tables ls_* (service key only).
//
// SIGN-IN  A six-digit code, good for 10 minutes. If email sending is set up (Resend key + a verified sending address) the code is
//          emailed. Until then it is returned to the page and shown on screen — a stop-gap for building, NOT for real money:
//          in that mode anyone can sign in as any email address. Admin accounts therefore never get an on-screen code;
//          they sign in with a one-time link made from the database (see ls_admin_links), or by email once that is set up.
//          Card payments stay off for players until codes are emailed. A 'tester' account (set by an admin) can use card
//          payments and withdrawals before that, for trying the site out.
// CARDS    Nochex on-page card form (the ACI/OPPWA "CopyandPay" widget, the same one instantwins.co.uk uses).
//          Env: NOCHEX_ENTITY_ID, NOCHEX_BEARER, optional NOCHEX_TEST=1 (test system). Without them the page says
//          card payments are not switched on. Card numbers never touch this server: the widget posts them to Nochex.
//          "Save this card" asks Nochex to keep the card and gives us a token (registration id) plus brand, last 4 and expiry.
// DETAILS  Players give their full name and date of birth themselves (18+). No document checks. Needed before buying or withdrawing.
// CASH OUT Withdrawals are requests an admin pays by hand (bank transfer). ls_withdraw takes the money off the balance at once;
//          ls_withdraw_close marks it paid, or rejects it and puts the money back. Players can use it once sign-in codes are emailed.
// WALLET   ls_ledger is the money record: every deposit, slip bought, instant prize, selection paid and bonus is one row. Balance = the sum.
// SLIPS    Issued by the server only. The server reads the event feeds itself, draws five selections at random, and the database
//          function ls_buy does the rest in one step (balance check, free entries, instant prizes from the series, saving, wallet).
//          Racing selections carry two reserves; if the selection is a non-runner the first reserve that runs takes its place.
//          Settlement: ls_settle_pick pays each selection once, from the results feeds. Runs every 5 minutes (cron) and when a
//          player with a due selection opens the site. The page never tells the server a price, a selection or a result.
import crypto from 'crypto';
import { loadEvents, deal, scorePicks, WINDOWS } from '../lib/lsgame.js';

export const config = { maxDuration: 45 };
const URL_ = () => (process.env.SUPABASE_URL || '').replace(/\/$/, ''), KEY = () => process.env.SUPABASE_SERVICE_KEY || '';
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const rnd = (n) => crypto.randomBytes(n).toString('hex');
const TEST = () => !!process.env.NOCHEX_TEST;
const OPP = () => (TEST() ? 'https://eu-test.oppwa.com' : 'https://eu-prod.oppwa.com');
const ENT = () => ({ id: (process.env.NOCHEX_ENTITY_ID || '').trim(), bearer: (process.env.NOCHEX_BEARER || '').trim() });
const cardsOn = () => !!(ENT().id && ENT().bearer);
// EMAIL  Sent through Resend. The sending address is LS_EMAIL_FROM if set, otherwise the address saved in ls_settings ('email_from')
//        once luckyslip.co.uk has been verified with Resend. CFG holds a few settings, read at the start of every request.
let CFG = {};
const DOMAIN = 'luckyslip.co.uk', FROM_DEFAULT = 'LUCKY SLIP <no-reply@' + DOMAIN + '>';
const mailFrom = () => process.env.LS_EMAIL_FROM || CFG.email_from || '';
const mailOn = () => !!(process.env.RESEND_API_KEY && mailFrom());
const supportTo = () => process.env.LS_SUPPORT_TO || process.env.EMAIL_TO || '';
async function loadCfg() { const rows = (await db('ls_settings?key=in.(email_from,email_domain,emailsetup)&select=key,value')) || []; CFG = {}; rows.forEach((r) => { CFG[r.key] = r.value; }); }
async function resend(path, method, body) {
  const r = await fetch('https://api.resend.com' + path, { method: method || 'GET', headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, j };
}
const sendMail = (m) => resend('/emails', 'POST', m);
// Try a real email from no-reply@luckyslip.co.uk. Resend only accepts it once the domain is verified there, so a success
// proves the DNS is right; the sending address is then saved and sign-in codes are emailed from that moment.
async function emailSwitchOn(to) {
  if (!process.env.RESEND_API_KEY) return { ok: false, note: 'No Resend key on this site.' };
  if (!to) return { ok: false, note: 'No address to send the test to.' };
  const from = mailFrom() || FROM_DEFAULT;
  const m = await sendMail({ from, to: [to], subject: 'Lucky Slip email is working', text: 'This is a test email from Lucky Slip, sent from ' + from + '. If you can read it, email sending works and sign-in codes are now emailed.' });
  if (!m.ok) return { ok: false, note: 'Not sent. Resend said: ' + String((m.j && (m.j.message || m.j.name)) || m.status).slice(0, 200) };
  if (!mailFrom()) { await setting('email_from', FROM_DEFAULT); CFG.email_from = FROM_DEFAULT; return { ok: true, note: 'Test email sent to ' + to + '. Email is now switched on: sign-in codes are emailed.' }; }
  return { ok: true, note: 'Test email sent to ' + to + '.' };
}
const setting = (key, value) => db('ls_settings?on_conflict=key', { method: 'POST', prefer: 'resolution=merge-duplicates', body: { key, value } });
// Register luckyslip.co.uk with Resend (or find it if already there), ask Resend to check it, and save where it stands.
// When Resend says the domain is verified, the sending address is switched on and sign-in codes are emailed from then on.
async function emailDomain(check) {
  if (!process.env.RESEND_API_KEY) return { error: 'No Resend key on this site.' };
  let saved = null; try { saved = JSON.parse(CFG.email_domain || 'null'); } catch (e) {}
  let id = saved && saved.id;
  if (!id) {
    const c = await resend('/domains', 'POST', { name: DOMAIN, region: 'eu-west-1' });
    if (c.ok && c.j.id) id = c.j.id;
    else {
      const l = await resend('/domains');
      const hit = l.ok && ((l.j.data || []).filter((d) => d.name === DOMAIN)[0]);
      if (hit) id = hit.id; else return { error: 'Resend said: ' + String((c.j && (c.j.message || c.j.name)) || c.status).slice(0, 160) };
    }
  }
  if (check) await resend('/domains/' + id + '/verify', 'POST');
  const g = await resend('/domains/' + id);
  if (!g.ok) return { error: 'Resend said: ' + String((g.j && (g.j.message || g.j.name)) || g.status).slice(0, 160) };
  const out = { id, status: g.j.status, at: new Date().toISOString(), records: (g.j.records || []).map((r) => ({ what: r.record, type: r.type, name: r.name, value: r.value, priority: r.priority == null ? null : r.priority, status: r.status })) };
  await setting('email_domain', JSON.stringify(out)); CFG.email_domain = JSON.stringify(out);
  if (out.status === 'verified' && !CFG.email_from) { await setting('email_from', FROM_DEFAULT); CFG.email_from = FROM_DEFAULT; }
  return out;
}
const OK_RE = /^(000\.000\.|000\.100\.1|000\.[36]|000\.400\.[1][12]0)/;   // the processor's "successful" result codes
const PENDING_RE = /^(000\.200)/;

async function db(path, opt = {}) {
  const r = await fetch(URL_() + '/rest/v1/' + path, {
    method: opt.method || 'GET',
    headers: Object.assign({ apikey: KEY(), Authorization: 'Bearer ' + KEY(), 'Content-Type': 'application/json' }, opt.prefer ? { Prefer: opt.prefer } : {}),
    body: opt.body ? JSON.stringify(opt.body) : undefined,
  });
  const t = await r.text();
  if (!r.ok) { const e = new Error('db ' + r.status + ' ' + t.slice(0, 200)); e.status = r.status; throw e; }
  return t ? JSON.parse(t) : null;
}
const q = encodeURIComponent;
const fail = (res, code, msg) => res.status(code).json({ ok: false, error: msg });
const cleanEmail = (e) => String(e || '').trim().toLowerCase();
const validEmail = (e) => /^[a-z0-9._%+-]{1,64}@[a-z0-9.-]{1,190}\.[a-z]{2,}$/.test(e);

async function userFrom(token) {
  if (!token || !/^[a-f0-9]{48}$/.test(token)) return null;
  const s = await db('ls_sessions?token_hash=eq.' + sha(token) + '&select=user_id,created_at,ls_users(id,email,is_admin,tester,credits,full_name,dob)');
  if (!s || !s.length || !s[0].ls_users) return null;
  if (Date.now() - new Date(s[0].created_at).getTime() > 30 * 864e5) return null;
  db('ls_users?id=eq.' + s[0].user_id, { method: 'PATCH', body: { last_seen: new Date().toISOString() } }).catch(() => {});
  return s[0].ls_users;
}
async function newSession(userId) {
  const token = rnd(24);
  await db('ls_sessions', { method: 'POST', body: { token_hash: sha(token), user_id: userId } });
  return token;
}
async function walletOf(userId) {
  const rows = await db('ls_ledger?user_id=eq.' + userId + '&select=delta_p');
  return (rows || []).reduce((a, r) => a + r.delta_p, 0);
}
async function me(u) {
  const [wallet, cards, set, wd] = await Promise.all([
    walletOf(u.id),
    db('ls_cards?user_id=eq.' + u.id + '&select=id,brand,last4,exp&order=id.desc'),
    db('ls_settings?select=key,value'),
    db('ls_withdrawals?user_id=eq.' + u.id + '&select=id,amount_p,status,created_at,acct_no&order=id.desc&limit=10'),
  ]);
  const live = (set || []).some((s) => s.key === 'payments_live' && s.value === 'on');
  const offer = u.full_name && u.dob ? 0 : (await offerNow().catch(() => ({ n: 0 }))).n;      // still to come: the welcome offer, given when details are saved
  return { email: u.email, admin: !!u.is_admin, wallet_p: wallet, credits: u.credits || 0, offer, details: u.full_name && u.dob ? { name: u.full_name } : null,
    withdrawals: (wd || []).map((w) => ({ id: w.id, amount_p: w.amount_p, status: w.status, at: w.created_at, last4: String(w.acct_no).slice(-4) })), withdraw_open: !!u.is_admin || !!u.tester || mailOn(), tester: !!u.tester, cards: cards || [], pay: { ready: cardsOn(), live: cardsOn() && ((live && mailOn()) || !!u.tester), test: TEST() } };   // never live for players while codes are shown on screen
}


/* ---------- slips ---------- */
const rpc = (fn, body) => db('rpc/' + fn, { method: 'POST', body });
// The welcome offer: free entries given once, when a new player saves their details. 0 when it is switched off or the limit has been reached.
async function offerNow() {
  const [set, given] = await Promise.all([db('ls_settings?key=in.(welcome_entries,welcome_max)&select=key,value'), db('ls_users?welcomed_at=not.is.null&select=id&limit=2000')]);
  const v = {}; (set || []).forEach((r) => { v[r.key] = parseInt(r.value, 10) || 0; });
  const n = v.welcome_entries || 0, max = v.welcome_max || 0, used = (given || []).length;
  return { n: n >= 1 && n <= 5 && used < max ? n : 0, set: n, max, used };
}
async function slipsOf(userId) {
  const rows = (await db('ls_slips?user_id=eq.' + userId + '&select=id,created_at,day,series_n,price_p,cash_p,free,mode,rate,inst_p,won_p,bonus_p,done,ls_picks(idx,odds,val_p,res,note,paid_p,data)&order=id.desc&limit=200')) || [];
  return rows.map((s, i) => ({                       // the shape the page already draws
    id: 's' + s.id, day: s.day, at: Date.parse(s.created_at), name: 'Ticket #' + (rows.length - i), mine: true, price: s.price_p / 100, cash: s.cash_p / 100, free: s.free,
    series: s.day + '#' + s.series_n, mode: s.mode, rate: +s.rate, inst: s.inst_p / 100, shown: true, won: s.won_p / 100, done: s.done, bonus: s.bonus_p ? s.bonus_p / 100 : undefined,
    picks: (s.ls_picks || []).sort((a, b) => a.idx - b.idx).map((p) => Object.assign({}, p.data, { odds: +p.odds, val: p.val_p / 100, res: p.res || undefined, note: p.note || undefined, paid: p.res ? p.paid_p / 100 : undefined,
      reserves: (p.data.reserves || []).map((r) => ({ label: r.label, val: Math.min(50, Math.round(r.odds * s.rate * 100) / 100) })) })),   // racing reserves and what each would pay per entry
  }));
}
// Settle every selection whose event has started and whose result is in. Safe to run as often as you like: each selection is paid once.
async function settle(base, userId) {
  const due = (await db('ls_picks?res=is.null&start=lt.' + q(new Date().toISOString()) + '&select=id,data,ls_slips!inner(user_id)&order=start.asc&limit=400' + (userId ? '&ls_slips.user_id=eq.' + userId : ''))) || [];
  if (!due.length) return { due: 0, settled: 0 };
  const done = await scorePicks(base, due.map((d) => d.data));
  let n = 0;
  for (const r of done) { try { if (await rpc('ls_settle_pick', { p_pick: due[r.i].id, p_res: r.res, p_note: r.note || '', p_sub: r.sub })) n++; } catch (e) { console.error('ls settle', due[r.i].id, e.message); } }
  return { due: due.length, settled: n };
}
const baseOf = (req) => 'https://' + (req.headers['x-forwarded-host'] || req.headers.host);

// Self-check: only runs while ls_settings.selftest = 'on'. Walks a throwaway account through sign-in, read, sign-out and removes it.
async function selftest(base) {
  const [s] = (await db('ls_settings?key=eq.selftest&select=value')) || [];
  if (!s || s.value !== 'on') return [404, { ok: false, error: 'Not found.' }];
  const out = {}, email = 'selftest-' + rnd(4) + '@example.invalid';
  const step = async (name, body) => { const [code, j] = await act(body, base); out[name] = code + (j.error ? ' ' + j.error : ''); return j; };
  try {
    const a = await step('otp_start', { action: 'otp_start', email });
    await step('otp_wrong', { action: 'otp_verify', email, code: a.code === '000000' ? '111111' : '000000' });
    const v = await step('otp_verify', { action: 'otp_verify', email, code: a.code });
    const m = await step('me', { action: 'me', token: v.token });
    out.me = m.me ? JSON.stringify(m.me) : null;
    await step('admin_refused', { action: 'admin', token: v.token });
    await step('pay_refused', { action: 'pay_start', token: v.token, amount: 10 });
    await step('buy_no_money', { action: 'slip_buy', token: v.token, price: 2, mode: 'all', when: '24h' });
    const [tu] = await db('ls_users?email=eq.' + q(email) + '&select=id');
    await db('ls_ledger', { method: 'POST', body: { user_id: tu.id, delta_p: 1000, reason: 'admin', ref: 'selftest' } });
    await step('buy_bad_price', { action: 'slip_buy', token: v.token, price: 5, mode: 'all', when: '24h' });
    const bs = await step('buy', { action: 'slip_buy', token: v.token, price: 4, mode: 'all', when: '24h' });
    if (bs.slips) { const t = bs.slips[0]; out.slip = JSON.stringify({ price: t.price, cash: t.cash, rate: t.rate, inst: t.inst, wallet_after_p: bs.me.wallet_p, picks: t.picks.map((p) => p.k + ' ' + p.pick + ' @' + p.odds + ' = ' + p.val + ' ' + p.start) }); }
    const st = await step('state', { action: 'state', token: v.token }); out.state = st.ok ? 'rate ' + st.rate + ', slips ' + (st.slips || []).length : null;
    out.settle = JSON.stringify(await settle(base, tu.id));
    await db('ls_ledger?user_id=eq.' + tu.id, { method: 'DELETE' });
    await step('logout', { action: 'logout', token: v.token });
    await step('me_after_logout', { action: 'me', token: v.token });
  } catch (e) { out.crash = String(e.message).slice(0, 200); }
  await db('ls_users?email=eq.' + q(email), { method: 'DELETE' }).catch((e) => { out.cleanup = String(e.message).slice(0, 120); });
  await db('ls_otps?email=eq.' + q(email), { method: 'DELETE' }).catch(() => {});
  return [200, { ok: true, selftest: out }];
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!URL_() || !KEY()) return fail(res, 503, 'Accounts are not connected yet.');
  try {
    // The self-check is not reachable from the web. To run it again, put this line back for one deploy:
    // if (req.method === 'GET' && 'selftest' in (req.query || {})) { const [c, j] = await selftest(baseOf(req)); return res.status(c).json(j); }
    if (req.method === 'GET' && 'settle' in (req.query || {})) {   // the 5-minute cron
      const sec = process.env.CRON_SECRET; if (sec && req.headers.authorization !== 'Bearer ' + sec) return fail(res, 401, 'Not allowed.');
      return res.status(200).json(Object.assign({ ok: true }, await settle(baseOf(req))));
    }
    await loadCfg();
    if (req.method === 'GET' && 'emailsetup' in (req.query || {}) && CFG.emailsetup === 'on') {   // one-off: only while the 'emailsetup' setting is on
      const d = await emailSwitchOn(supportTo()); return res.status(200).json({ ok: d.ok, on: mailOn(), note: d.note.replace(/[^\s@]+@[^\s@]+/g, '(address hidden)') });
    }
    if (req.method !== 'POST') return fail(res, 405, 'POST only');
    const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const [code, j] = await act(b, baseOf(req));
    return res.status(code).json(j);
  } catch (e) {
    console.error('ls', e && e.message);
    return fail(res, 500, 'Something went wrong. Try again.');
  }
}

async function act(b, base) {
  const res = { status: (c) => ({ json: (j) => [c, j] }) };   // same call shape as before, but returns [status, body]
  const act = String(b.action || '');
  {
    /* ---------- sign in ---------- */
    if (act === 'otp_start') {
      const email = cleanEmail(b.email);
      if (!validEmail(email)) return fail(res, 400, 'That does not look like an email address.');
      const [u] = (await db('ls_users?email=eq.' + q(email) + '&select=is_admin')) || [];
      if (u && u.is_admin && !mailOn()) return fail(res, 403, 'This is an admin account. Use your secure admin link to sign in.');
      const [o] = (await db('ls_otps?email=eq.' + q(email) + '&select=sent,window_start')) || [];
      const fresh = !o || Date.now() - new Date(o.window_start).getTime() > 15 * 60e3;
      if (!fresh && o.sent >= 6) return fail(res, 429, 'Too many codes requested. Try again in 15 minutes.');
      const code = String(crypto.randomInt(0, 1e6)).padStart(6, '0');
      await db('ls_otps?on_conflict=email', { method: 'POST', prefer: 'resolution=merge-duplicates', body: {
        email, code_hash: sha(email + ':' + code), expires_at: new Date(Date.now() + 10 * 60e3).toISOString(), tries: 0,
        sent: fresh ? 1 : o.sent + 1, window_start: fresh ? new Date().toISOString() : o.window_start } });
      if (mailOn()) {
        const spin = /\/spin[-.]/.test(String(req.headers.referer || '')), bn = spin ? 'Sport Spin' : 'Lucky Slip', b1 = spin ? 'SPORT' : 'LUCKY', b2 = spin ? 'SPIN' : 'SLIP';
        const r = await sendMail({ from: mailFrom().replace(/^[^<]*</, bn.toUpperCase() + ' <'), to: [email], subject: code + ' is your ' + bn + ' sign-in code',
          text: 'Your ' + bn + ' sign-in code is ' + code + '\n\nIt works for 10 minutes and can be used once. If you did not ask for it, you can ignore this email: nobody can sign in without the code.\n\n' + bn.toUpperCase() + ' · 18+ only · luckyslip.co.uk',
          html: '<div style="background:#eef1fb;padding:24px 12px"><div style="font-family:Arial,Helvetica,sans-serif;max-width:420px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;color:#0b1240">'
            + '<div style="background:#1226a8;padding:18px 24px"><span style="font-size:22px;font-weight:800;font-style:italic;color:#ffffff;letter-spacing:.01em">' + b1 + '<span style="color:#ffd21a">' + b2 + '</span></span></div>'
            + '<div style="padding:24px"><p style="margin:0 0 12px;font-size:16px">Your sign-in code is</p>'
            + '<p style="margin:0 0 16px;padding:14px 0;text-align:center;font-size:36px;font-weight:800;letter-spacing:8px;background:#fff6cc;border:1px solid #ffd21a;border-radius:12px;color:#0b1240">' + code + '</p>'
            + '<p style="margin:0 0 10px;font-size:14px;line-height:1.5;color:#3a4270">It works for 10 minutes and can be used once.</p>'
            + '<p style="margin:0;font-size:14px;line-height:1.5;color:#3a4270">If you did not ask for it, you can ignore this email. Nobody can sign in without the code.</p></div>'
            + '<div style="padding:14px 24px;border-top:1px solid #e3e7f5;font-size:12px;color:#6a7197">' + bn + ' · 18+ only · Great Britain only</div></div></div>' });
        if (!r.ok) return fail(res, 502, 'We could not send the email. Try again in a moment.');
        return res.status(200).json({ ok: true, sent: 'email' });
      }
      return res.status(200).json({ ok: true, sent: 'screen', code });   // stop-gap: shown on the page until email is set up
    }
    if (act === 'otp_verify') {
      const email = cleanEmail(b.email), code = String(b.code || '').replace(/\D/g, '');
      const [o] = (await db('ls_otps?email=eq.' + q(email) + '&select=code_hash,expires_at,tries')) || [];
      if (!o || new Date(o.expires_at).getTime() < Date.now()) return fail(res, 400, 'That code has run out. Ask for a new one.');
      if (o.tries >= 5) return fail(res, 429, 'Too many wrong tries. Ask for a new code.');
      if (o.code_hash !== sha(email + ':' + code)) {
        await db('ls_otps?email=eq.' + q(email), { method: 'PATCH', body: { tries: o.tries + 1 } });
        return fail(res, 400, 'That code is not right.');
      }
      await db('ls_otps?email=eq.' + q(email), { method: 'DELETE' });
      let [u] = (await db('ls_users?email=eq.' + q(email) + '&select=id,email,is_admin,tester,credits,full_name,dob')) || [];
      if (u && u.is_admin && !mailOn()) return fail(res, 403, 'This is an admin account. Use your secure admin link to sign in.');
      if (!u) [u] = await db('ls_users', { method: 'POST', prefer: 'return=representation', body: { email } });
      const token = await newSession(u.id);
      return res.status(200).json({ ok: true, token, me: await me(u) });
    }
    if (act === 'link') {   // one-time admin link
      const t = String(b.t || ''), email = cleanEmail(b.email);
      if (!validEmail(email)) return fail(res, 400, 'That does not look like an email address.');
      const [l] = (await db('ls_admin_links?token_hash=eq.' + sha(t) + '&select=expires_at,used')) || [];
      if (!l || l.used || new Date(l.expires_at).getTime() < Date.now()) return fail(res, 400, 'This link has been used or has run out.');
      const claimed = await db('ls_admin_links?token_hash=eq.' + sha(t) + '&used=eq.false', { method: 'PATCH', prefer: 'return=representation', body: { used: true } });
      if (!claimed || !claimed.length) return fail(res, 400, 'This link has been used.');
      const [u] = await db('ls_users?on_conflict=email', { method: 'POST', prefer: 'resolution=merge-duplicates,return=representation', body: { email, is_admin: true } });
      const token = await newSession(u.id);
      return res.status(200).json({ ok: true, token, me: await me(u) });
    }

    if (act === 'support') {   // a message from the Help form: saved, and emailed to the support inbox
      const su = await userFrom(b.token), email = cleanEmail(b.email || (su && su.email)), name = String(b.name || '').replace(/\s+/g, ' ').trim().slice(0, 80), text = String(b.message || '').trim();
      if (!validEmail(email)) return fail(res, 400, 'Enter your email address so we can reply.');
      if (text.length < 10) return fail(res, 400, 'Tell us a little more so we can help.');
      if (text.length > 3000) return fail(res, 400, 'That message is too long. Keep it under 3,000 characters.');
      const recent = (await db('ls_support?email=eq.' + q(email) + '&created_at=gt.' + q(new Date(Date.now() - 36e5).toISOString()) + '&select=id')) || [];
      if (recent.length >= 5) return fail(res, 429, 'You have sent several messages in the last hour. We will reply to those first.');
      const [row] = await db('ls_support', { method: 'POST', prefer: 'return=representation', body: { user_id: su ? su.id : null, email, name: name || null, message: text } });
      if (process.env.RESEND_API_KEY && supportTo()) {
        const esc = (x) => String(x).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
        const m = await sendMail({ from: mailFrom() || 'LUCKY SLIP <onboarding@resend.dev>', to: [supportTo()], reply_to: email, subject: 'Lucky Slip support #' + row.id + ' from ' + (name || email),
          text: 'From: ' + (name ? name + ' ' : '') + '<' + email + '>' + (su ? ' (signed in)' : '') + '\n\n' + text + '\n\nReply to this email to answer the customer.',
          html: '<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;color:#111"><p><b>Lucky Slip support #' + row.id + '</b><br>From: ' + esc(name || '') + ' &lt;' + esc(email) + '&gt;' + (su ? ' (signed in)' : '') + '</p><p style="white-space:pre-wrap;padding:12px;background:#f3f5ff;border-radius:8px">' + esc(text) + '</p><p style="color:#666;font-size:13px">Reply to this email to answer the customer.</p></div>' }).catch(() => ({ ok: false }));
        if (m.ok) await db('ls_support?id=eq.' + row.id, { method: 'PATCH', body: { emailed: true } });
      }
      return res.status(200).json({ ok: true });
    }
    if (act === 'state') {   // what the game page needs: today's prize rate for everyone; balance and slips for a signed-in player
      const su = await userFrom(b.token), rate = +(await rpc('ls_rate_now', {}));
      if (!su) return res.status(200).json({ ok: true, rate, offer: (await offerNow().catch(() => ({ n: 0 }))).n });
      let slips = await slipsOf(su.id);
      const now = Date.now(), dueNow = slips.some((t) => !t.done && t.picks.some((p) => !p.res && new Date(p.start).getTime() < now));
      if (dueNow) {          // results may be in: settle this player's selections, at most once every 45 seconds
        const [ls] = (await db('ls_settings?key=eq.settle_' + su.id + '&select=value')) || [];
        if (!ls || now - Number(ls.value) > 45e3) {
          await db('ls_settings?on_conflict=key', { method: 'POST', prefer: 'resolution=merge-duplicates', body: { key: 'settle_' + su.id, value: String(now) } });
          const r = await settle(base, su.id).catch(() => ({ settled: 0 }));
          if (r.settled) slips = await slipsOf(su.id);
        }
      }
      return res.status(200).json({ ok: true, rate, me: await me(su), slips });
    }

    /* ---------- everything below needs a signed-in user ---------- */
    const u = await userFrom(b.token);
    if (!u) return fail(res, 401, 'Sign in first.');

    if (act === 'details') {   // self-declared: full name and date of birth. No document checks. Must be 18 or over.
      const name = String(b.name || '').replace(/\s+/g, ' ').trim(), dob = String(b.dob || '');
      if (name.length < 3 || name.length > 80 || !/\s/.test(name)) return fail(res, 400, 'Enter your full name, first and last.');
      const d = new Date(dob + 'T00:00:00Z');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dob) || isNaN(d) || d.toISOString().slice(0, 10) !== dob || d.getUTCFullYear() < 1900) return fail(res, 400, 'Enter your date of birth.');
      const t = new Date(), age = t.getUTCFullYear() - d.getUTCFullYear() - (t.getUTCMonth() < d.getUTCMonth() || (t.getUTCMonth() === d.getUTCMonth() && t.getUTCDate() < d.getUTCDate()) ? 1 : 0);
      if (age < 18) return fail(res, 403, 'You must be 18 or over to play.');
      if (!b.confirm) return fail(res, 400, 'Tick the box to confirm your details are true.');
      if (u.full_name && u.dob) return fail(res, 409, 'Your details are already saved. Contact us to change them.');
      await db('ls_users?id=eq.' + u.id, { method: 'PATCH', body: { full_name: name, dob, details_at: new Date().toISOString() } });
      u.full_name = name; u.dob = dob;
      const gift = +(await rpc('ls_welcome', { p_user: u.id }).catch(() => 0)) || 0;      // the welcome offer, once per account
      if (gift) u.credits = (u.credits || 0) + gift;
      return res.status(200).json({ ok: true, me: await me(u), welcome: gift });
    }
    if (act === 'withdraw') {  // a request an admin pays by hand. The money leaves the balance now and comes back if the request is rejected.
      if (!u.full_name || !u.dob) return fail(res, 428, 'Add your details first.');
      if (!u.is_admin && !u.tester && !mailOn()) return fail(res, 503, 'Withdrawals are not switched on yet.');
      const amt = Math.round(Number(b.amount) * 100), nm = String(b.acct_name || '').replace(/\s+/g, ' ').trim(), sort = String(b.sort_code || '').replace(/\D/g, ''), acct = String(b.acct_no || '').replace(/\D/g, '');
      if (!(amt >= 1000)) return fail(res, 400, 'The smallest withdrawal is £10.');
      if (nm.length < 3 || nm.length > 80) return fail(res, 400, 'Enter the name on the bank account.');
      if (sort.length !== 6) return fail(res, 400, 'A sort code has 6 digits.');
      if (acct.length !== 8) return fail(res, 400, 'An account number has 8 digits.');
      try { await rpc('ls_withdraw', { p_user: u.id, p_amount_p: amt, p_name: nm, p_sort: sort, p_acct: acct }); }
      catch (e) {
        if (/LS_LOW/.test(e.message)) return fail(res, 402, 'That is more than your balance.');
        if (/LS_OPEN/.test(e.message)) return fail(res, 409, 'You already have a withdrawal waiting. You can ask again once it has been paid.');
        if (/LS_MIN/.test(e.message)) return fail(res, 400, 'The smallest withdrawal is £10.');
        console.error('ls withdraw', e.message); return fail(res, 500, 'Your request could not be saved. Nothing has left your balance. Try again.');
      }
      return res.status(200).json({ ok: true, me: await me(u) });
    }

    if (act === 'slip_buy') {
      if (!u.full_name || !u.dob) return fail(res, 428, 'Add your details first. Tap your balance at the top.');
      const price = Math.round(Number(b.price) * 100), mode = ['all', 'r', 'f', 'o'].includes(b.mode) ? b.mode : 'all', when = WINDOWS[b.when] ? b.when : '24h';
      if (![200, 400, 1000, 2000, 5000, 10000, 20000, 30000, 40000, 50000].includes(price)) return fail(res, 400, 'Choose one of the slip prices shown, from £2 to £500.');
      const picks = deal(await loadEvents(base), mode, when);
      if (!picks) return fail(res, 409, 'Not enough events start in that window right now. Try a longer one.');
      let id;
      try { id = await rpc('ls_buy', { p_user: u.id, p_price_p: price, p_mode: mode, p_picks: picks }); }
      catch (e) {
        if (/LS_LOW/.test(e.message)) return fail(res, 402, 'Not enough balance. Tap your balance at the top to add funds.');
        if (/LS_PICKS/.test(e.message)) return fail(res, 409, 'An event started while your slip was being drawn. Nothing was charged. Try again.');
        console.error('ls buy', e.message); return fail(res, 500, 'Your slip could not be issued. Nothing was charged. Try again.');
      }
      return res.status(200).json({ ok: true, slip: 's' + id, rate: +(await rpc('ls_rate_now', {})), me: await me(u), slips: await slipsOf(u.id) });
    }
    if (act === 'me') return res.status(200).json({ ok: true, me: await me(u) });
    if (act === 'logout') { await db('ls_sessions?token_hash=eq.' + sha(b.token), { method: 'DELETE' }); return res.status(200).json({ ok: true }); }

    /* ---------- card payments ---------- */
    if (act === 'pay_start') {
      const info = await me(u);
      if (!info.pay.ready) return fail(res, 503, 'Card payments are not switched on yet.');
      if (!info.pay.live && !u.is_admin) return fail(res, 503, 'Card payments are not switched on yet.');
      if (!u.full_name || !u.dob) return fail(res, 428, 'Add your details first.');
      const amt = Math.round(Number(b.amount) * 100);
      if (!(amt >= 500 && amt <= 50000)) return fail(res, 400, 'Choose an amount from £5 to £500.');
      let card = null;
      if (b.card_id) { [card] = (await db('ls_cards?id=eq.' + Number(b.card_id) + '&user_id=eq.' + u.id + '&select=registration_id')) || []; if (!card) return fail(res, 400, 'That saved card was not found.'); }
      const ref = 'LS' + Date.now().toString(36).toUpperCase() + rnd(3).toUpperCase();
      await db('ls_payments', { method: 'POST', body: { user_id: u.id, ref, amount_p: amt, save_card: !!b.save && !card } });
      const p = new URLSearchParams({ entityId: ENT().id, amount: (amt / 100).toFixed(2), currency: 'GBP', paymentType: 'DB', merchantTransactionId: ref, 'customer.email': u.email });
      const nm = String(u.full_name || '').trim().split(/\s+/); if (nm.length > 1) { p.set('customer.givenName', nm[0].slice(0, 48)); p.set('customer.surname', nm.slice(1).join(' ').slice(0, 48)); }
      if (b.save && !card) { p.set('createRegistration', 'true'); p.set('standingInstruction.source', 'CIT'); p.set('standingInstruction.mode', 'INITIAL'); p.set('standingInstruction.type', 'UNSCHEDULED'); }                    // ask Nochex to keep the card and return a token
      if (card) { p.set('registrations[0].id', card.registration_id); p.set('standingInstruction.source', 'CIT'); p.set('standingInstruction.mode', 'REPEATED'); p.set('standingInstruction.type', 'UNSCHEDULED'); }
      if (TEST() && process.env.NOCHEX_TESTMODE) p.set('testMode', process.env.NOCHEX_TESTMODE);
      const r = await fetch(OPP() + '/v1/checkouts', { method: 'POST', headers: { Authorization: 'Bearer ' + ENT().bearer, 'Content-Type': 'application/x-www-form-urlencoded' }, body: p.toString() });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.id) { await db('ls_payments?ref=eq.' + ref, { method: 'PATCH', body: { status: 'failed', note: String((j.result && j.result.description) || r.status).slice(0, 200) } }); return fail(res, 502, 'The card form could not be opened. Try again.'); }
      await db('ls_payments?ref=eq.' + ref, { method: 'PATCH', body: { checkout_id: j.id } });
      return res.status(200).json({ ok: true, ref, checkoutId: j.id, widget: OPP() + '/v1/paymentWidgets.js?checkoutId=' + q(j.id), test: TEST() });
    }
    if (act === 'pay_result') {
      const [pay] = (await db('ls_payments?ref=eq.' + q(String(b.ref || '')) + '&user_id=eq.' + u.id + '&select=ref,amount_p,status,checkout_id,save_card')) || [];
      if (!pay || !pay.checkout_id) return fail(res, 404, 'Payment not found.');
      if (pay.status === 'paid') return res.status(200).json({ ok: true, state: 'paid', me: await me(u) });
      const r = await fetch(OPP() + '/v1/checkouts/' + q(pay.checkout_id) + '/payment?entityId=' + q(ENT().id), { headers: { Authorization: 'Bearer ' + ENT().bearer } });
      const j = await r.json().catch(() => ({}));
      const code = String((j.result && j.result.code) || ''), desc = String((j.result && j.result.description) || '').slice(0, 200);
      if (PENDING_RE.test(code) || !code) return res.status(200).json({ ok: true, state: 'pending' });
      if (!OK_RE.test(code) || Math.round(parseFloat(j.amount) * 100) !== pay.amount_p || j.currency !== 'GBP') {
        await db('ls_payments?ref=eq.' + pay.ref + '&status=eq.started', { method: 'PATCH', body: { status: 'failed', note: (code + ' ' + desc).trim(), updated_at: new Date().toISOString() } });
        return res.status(200).json({ ok: true, state: 'failed', reason: desc || 'The payment did not go through.' });
      }
      // paid: flip the payment once, then add the one wallet row (the unique index stops a second credit whatever happens)
      const flipped = await db('ls_payments?ref=eq.' + pay.ref + '&status=eq.started', { method: 'PATCH', prefer: 'return=representation', body: { status: 'paid', pay_ref: String(j.id || ''), paid_at: new Date().toISOString(), updated_at: new Date().toISOString() } });
      if (flipped && flipped.length) {
        await db('ls_ledger', { method: 'POST', body: { user_id: u.id, delta_p: pay.amount_p, reason: 'card', ref: pay.ref } }).catch(() => {});
        if (pay.save_card && j.registrationId) {
          const c = j.card || {};
          await db('ls_cards?on_conflict=user_id,registration_id', { method: 'POST', prefer: 'resolution=merge-duplicates', body: { user_id: u.id, registration_id: String(j.registrationId), brand: String(j.paymentBrand || '').slice(0, 20), last4: String(c.last4Digits || '').slice(0, 4), exp: c.expiryMonth && c.expiryYear ? c.expiryMonth + '/' + String(c.expiryYear).slice(-2) : null } }).catch(() => {});
        }
      }
      return res.status(200).json({ ok: true, state: 'paid', me: await me(u) });
    }
    if (act === 'card_delete') {
      const [c] = (await db('ls_cards?id=eq.' + Number(b.id) + '&user_id=eq.' + u.id + '&select=id,registration_id')) || [];
      if (!c) return fail(res, 404, 'Card not found.');
      if (cardsOn()) await fetch(OPP() + '/v1/registrations/' + q(c.registration_id) + '?entityId=' + q(ENT().id), { method: 'DELETE', headers: { Authorization: 'Bearer ' + ENT().bearer } }).catch(() => {});   // forget it at Nochex too
      await db('ls_cards?id=eq.' + c.id, { method: 'DELETE' });
      return res.status(200).json({ ok: true, me: await me(u) });
    }

    /* ---------- admin ---------- */
    if (act === 'admin') {
      if (!u.is_admin) return fail(res, 403, 'Admins only.');
      if (b.credit) {   // add (or take off) balance on any account
        const amt = Math.round(Number(b.credit.amount) * 100), [to] = (await db('ls_users?email=eq.' + q(cleanEmail(b.credit.email)) + '&select=id')) || [];
        if (!to || !amt || Math.abs(amt) > 1000000) return fail(res, 400, 'Enter an amount up to £10,000.');
        await db('ls_ledger', { method: 'POST', body: { user_id: to.id, delta_p: amt, reason: 'admin', ref: u.email.slice(0, 60) } });
      }
      if (b.withdrawal) {   // close a withdrawal request: 'paid' after you have sent the money, 'rejected' to put it back on the balance
        const ok = await rpc('ls_withdraw_close', { p_id: Number(b.withdrawal.id), p_status: b.withdrawal.status === 'paid' ? 'paid' : 'rejected', p_by: u.email, p_note: String(b.withdrawal.note || '') });
        if (!ok) return fail(res, 409, 'That request has already been dealt with.');
      }
      let mailNote = null;
      if (b.email_test) mailNote = (await emailSwitchOn(u.email)).note;
      if (b.support_done) await db('ls_support?id=eq.' + Number(b.support_done), { method: 'PATCH', body: { status: 'done', done_at: new Date().toISOString(), done_by: u.email } });
      if (b.tester) {       // let one account use card payments and withdrawals before they open to everyone
        await db('ls_users?email=eq.' + q(cleanEmail(b.tester.email)), { method: 'PATCH', body: { tester: !!b.tester.on } });
      }
      if (b.entries) {  // free entries, e.g. for a valid postal entry. Each is worth one £2 entry and is used on the player's next slip.
        const n = Math.round(Number(b.entries.n)), [to] = (await db('ls_users?email=eq.' + q(cleanEmail(b.entries.email)) + '&select=id,credits')) || [];
        if (!to || !(n >= 1 && n <= 100)) return fail(res, 400, 'Enter 1 to 100 free entries.');
        await db('ls_users?id=eq.' + to.id, { method: 'PATCH', body: { credits: to.credits + n } });
        await db('ls_ledger', { method: 'POST', body: { user_id: to.id, delta_p: 0, reason: 'free_entry', ref: (n + ' by ' + u.email).slice(0, 60) } });
      }
      if (b.set === 'welcome_entries' || b.set === 'welcome_max') { const lim = b.set === 'welcome_entries' ? 5 : 100000, val = Math.max(0, Math.min(lim, Math.round(Number(b.value)) || 0));
        await db('ls_settings?on_conflict=key', { method: 'POST', prefer: 'resolution=merge-duplicates', body: { key: b.set, value: String(val) } }); }
      if (b.set === 'payments_live') await db('ls_settings?on_conflict=key', { method: 'POST', prefer: 'resolution=merge-duplicates', body: { key: 'payments_live', value: b.value === 'on' ? 'on' : 'off' } });
      const [users, pays, ledger, set, wds, sup] = await Promise.all([
        db('ls_users?select=id,email,is_admin,tester,credits,full_name,dob,created_at,last_seen&order=created_at.desc&limit=200'),
        db('ls_payments?select=ref,amount_p,status,created_at,note,ls_users(email)&order=id.desc&limit=50'),
        db('ls_ledger?select=user_id,delta_p,reason'),
        db('ls_settings?select=key,value'),
        db('ls_withdrawals?select=id,amount_p,acct_name,sort_code,acct_no,status,created_at,done_at,note,ls_users(email,full_name,dob)&order=id.desc&limit=100'),
        db('ls_support?select=id,email,name,message,status,emailed,created_at&order=id.desc&limit=60'),
      ]);
      let dom = null; try { dom = JSON.parse(CFG.email_domain || 'null'); } catch (e) {}
      const welcome = await offerNow().catch(() => ({ n: 0, set: 0, max: 0, used: 0 }));
      const by = {}; (ledger || []).forEach((r) => { by[r.reason] = (by[r.reason] || 0) + r.delta_p; });
      const bal = {}; (ledger || []).forEach((r) => { bal[r.user_id] = (bal[r.user_id] || 0) + r.delta_p; });
      return res.status(200).json({ ok: true, admin: { welcome,
        users: (users || []).map((x) => ({ tester: !!x.tester, name: x.full_name || null, dob: x.dob || null, email: x.email, admin: x.is_admin, joined: x.created_at, seen: x.last_seen, wallet_p: bal[x.id] || 0, credits: x.credits || 0 })),
        payments: (pays || []).map((x) => ({ ref: x.ref, amount_p: x.amount_p, status: x.status, at: x.created_at, note: x.note, email: x.ls_users && x.ls_users.email })),
        totals: { users: (users || []).length, paid_p: (pays || []).filter((x) => x.status === 'paid').reduce((a, x) => a + x.amount_p, 0), wallets_p: Object.values(bal).reduce((a, x) => a + x, 0),
          slips_p: -(by.slip || 0), prizes_p: (by.instant || 0) + (by.pick || 0) + (by.bonus || 0), withdrawn_p: -((by.withdrawal || 0) + (by.withdrawal_back || 0)) },
        withdrawals: (wds || []).map((w) => ({ id: w.id, amount_p: w.amount_p, acct_name: w.acct_name, sort_code: w.sort_code, acct_no: w.acct_no, status: w.status, at: w.created_at, done: w.done_at, note: w.note,
          email: w.ls_users && w.ls_users.email, name: w.ls_users && w.ls_users.full_name, dob: w.ls_users && w.ls_users.dob })),
        cards: { ready: cardsOn(), test: TEST(), live: (set || []).some((s) => s.key === 'payments_live' && s.value === 'on') }, email: mailOn() ? 'email' : 'screen',
        mail: { key: !!process.env.RESEND_API_KEY, on: mailOn(), from: mailFrom() || null, inbox: !!supportTo(), domain: dom, note: mailNote },
        support: (sup || []).map((x) => ({ id: x.id, email: x.email, name: x.name, message: x.message, status: x.status, emailed: x.emailed, at: x.created_at })),
      } });
    }
    return fail(res, 400, 'Unknown action.');
  }
}
