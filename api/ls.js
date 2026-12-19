// LUCKY SLIP — accounts, one-time sign-in codes, wallet, card payments (Nochex) and the admin view.
// One endpoint: POST /api/ls with JSON { action, ... }. Data lives in the raceside Supabase project, tables ls_* (service key only).
//
// SIGN-IN  A six-digit code, good for 10 minutes. If email sending is set up (RESEND_API_KEY + LS_EMAIL_FROM) the code is
//          emailed. Until then it is returned to the page and shown on screen — a stop-gap for building, NOT for real money:
//          in that mode anyone can sign in as any email address. Admin accounts therefore never get an on-screen code;
//          they sign in with a one-time link made from the database (see ls_admin_links), or by email once that is set up.
//          Card payments stay off for players until codes are emailed.
// CARDS    Nochex on-page card form (the ACI/OPPWA "CopyandPay" widget, the same one instantwins.co.uk uses).
//          Env: NOCHEX_ENTITY_ID, NOCHEX_BEARER, optional NOCHEX_TEST=1 (test system). Without them the page says
//          card payments are not switched on. Card numbers never touch this server: the widget posts them to Nochex.
//          "Save this card" asks Nochex to keep the card and gives us a token (registration id) plus brand, last 4 and expiry.
// WALLET   ls_ledger is the money record: a paid deposit adds one row (unique per payment, so it can never be credited twice).
//          The game itself still runs on the play balance in the browser; the wallet is not spent by it yet.
import crypto from 'crypto';

export const config = { maxDuration: 20 };
const URL_ = () => (process.env.SUPABASE_URL || '').replace(/\/$/, ''), KEY = () => process.env.SUPABASE_SERVICE_KEY || '';
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const rnd = (n) => crypto.randomBytes(n).toString('hex');
const TEST = () => !!process.env.NOCHEX_TEST;
const OPP = () => (TEST() ? 'https://eu-test.oppwa.com' : 'https://eu-prod.oppwa.com');
const ENT = () => ({ id: (process.env.NOCHEX_ENTITY_ID || '').trim(), bearer: (process.env.NOCHEX_BEARER || '').trim() });
const cardsOn = () => !!(ENT().id && ENT().bearer);
const mailOn = () => !!(process.env.RESEND_API_KEY && process.env.LS_EMAIL_FROM);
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
  const s = await db('ls_sessions?token_hash=eq.' + sha(token) + '&select=user_id,created_at,ls_users(id,email,is_admin)');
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
  const [wallet, cards, set] = await Promise.all([
    walletOf(u.id),
    db('ls_cards?user_id=eq.' + u.id + '&select=id,brand,last4,exp&order=id.desc'),
    db('ls_settings?select=key,value'),
  ]);
  const live = (set || []).some((s) => s.key === 'payments_live' && s.value === 'on');
  return { email: u.email, admin: !!u.is_admin, wallet_p: wallet, cards: cards || [], pay: { ready: cardsOn(), live: cardsOn() && live && mailOn(), test: TEST() } };   // never live for players while codes are shown on screen
}

// Self-check: only runs while ls_settings.selftest = 'on'. Walks a throwaway account through sign-in, read, sign-out and removes it.
async function selftest() {
  const [s] = (await db('ls_settings?key=eq.selftest&select=value')) || [];
  if (!s || s.value !== 'on') return [404, { ok: false, error: 'Not found.' }];
  const out = {}, email = 'selftest-' + rnd(4) + '@example.invalid';
  const step = async (name, body) => { const [code, j] = await act(body); out[name] = code + (j.error ? ' ' + j.error : ''); return j; };
  try {
    const a = await step('otp_start', { action: 'otp_start', email });
    await step('otp_wrong', { action: 'otp_verify', email, code: a.code === '000000' ? '111111' : '000000' });
    const v = await step('otp_verify', { action: 'otp_verify', email, code: a.code });
    const m = await step('me', { action: 'me', token: v.token });
    out.me = m.me ? JSON.stringify(m.me) : null;
    await step('admin_refused', { action: 'admin', token: v.token });
    await step('pay_refused', { action: 'pay_start', token: v.token, amount: 10 });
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
    if (req.method === 'GET' && 'selftest' in (req.query || {})) { const [c, j] = await selftest(); return res.status(c).json(j); }
    if (req.method !== 'POST') return fail(res, 405, 'POST only');
    const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const [code, j] = await act(b);
    return res.status(code).json(j);
  } catch (e) {
    console.error('ls', e && e.message);
    return fail(res, 500, 'Something went wrong. Try again.');
  }
}

async function act(b) {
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
        const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
          body: JSON.stringify({ from: process.env.LS_EMAIL_FROM, to: [email], subject: 'Your Lucky Slip sign-in code: ' + code, text: 'Your sign-in code is ' + code + '. It works for 10 minutes. If you did not ask for it, ignore this email.' }) });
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
      let [u] = (await db('ls_users?email=eq.' + q(email) + '&select=id,email,is_admin')) || [];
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

    /* ---------- everything below needs a signed-in user ---------- */
    const u = await userFrom(b.token);
    if (!u) return fail(res, 401, 'Sign in first.');
    if (act === 'me') return res.status(200).json({ ok: true, me: await me(u) });
    if (act === 'logout') { await db('ls_sessions?token_hash=eq.' + sha(b.token), { method: 'DELETE' }); return res.status(200).json({ ok: true }); }

    /* ---------- card payments ---------- */
    if (act === 'pay_start') {
      const info = await me(u);
      if (!info.pay.ready) return fail(res, 503, 'Card payments are not switched on yet.');
      if (!info.pay.live && !u.is_admin) return fail(res, 503, 'Card payments are not switched on yet.');
      const amt = Math.round(Number(b.amount) * 100);
      if (!(amt >= 500 && amt <= 50000)) return fail(res, 400, 'Choose an amount from £5 to £500.');
      let card = null;
      if (b.card_id) { [card] = (await db('ls_cards?id=eq.' + Number(b.card_id) + '&user_id=eq.' + u.id + '&select=registration_id')) || []; if (!card) return fail(res, 400, 'That saved card was not found.'); }
      const ref = 'LS' + Date.now().toString(36).toUpperCase() + rnd(3).toUpperCase();
      await db('ls_payments', { method: 'POST', body: { user_id: u.id, ref, amount_p: amt, save_card: !!b.save && !card } });
      const p = new URLSearchParams({ entityId: ENT().id, amount: (amt / 100).toFixed(2), currency: 'GBP', paymentType: 'DB', merchantTransactionId: ref, 'customer.email': u.email });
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
    if (act === 'adjust') {   // test play: the game page reports each balance change (slip bought, prize paid) so the wallet follows it.
      // Test phase: any signed-in account may do this, because wallets hold no real money until card payments are live for players.
      // The moment they are live this is admin-only, and slips must be issued by the server before players can spend real money.
      if (!u.is_admin && (await me(u)).pay.live) return fail(res, 403, 'Admins only.');
      const d = Math.round(Number(b.delta_p));
      if (!d || Math.abs(d) > 500000) return fail(res, 400, 'Bad amount.');
      await db('ls_ledger', { method: 'POST', body: { user_id: u.id, delta_p: d, reason: 'play', ref: String(b.note || '').slice(0, 40) || null } });
      return res.status(200).json({ ok: true, wallet_p: await walletOf(u.id) });
    }
    if (act === 'admin') {
      if (!u.is_admin) return fail(res, 403, 'Admins only.');
      if (b.credit) {   // add (or take off) balance on any account
        const amt = Math.round(Number(b.credit.amount) * 100), [to] = (await db('ls_users?email=eq.' + q(cleanEmail(b.credit.email)) + '&select=id')) || [];
        if (!to || !amt || Math.abs(amt) > 1000000) return fail(res, 400, 'Enter an amount up to £10,000.');
        await db('ls_ledger', { method: 'POST', body: { user_id: to.id, delta_p: amt, reason: 'admin', ref: u.email.slice(0, 60) } });
      }
      if (b.set === 'payments_live') await db('ls_settings?on_conflict=key', { method: 'POST', prefer: 'resolution=merge-duplicates', body: { key: 'payments_live', value: b.value === 'on' ? 'on' : 'off' } });
      const [users, pays, ledger, set] = await Promise.all([
        db('ls_users?select=id,email,is_admin,created_at,last_seen&order=created_at.desc&limit=200'),
        db('ls_payments?select=ref,amount_p,status,created_at,note,ls_users(email)&order=id.desc&limit=50'),
        db('ls_ledger?select=user_id,delta_p'),
        db('ls_settings?select=key,value'),
      ]);
      const bal = {}; (ledger || []).forEach((r) => { bal[r.user_id] = (bal[r.user_id] || 0) + r.delta_p; });
      return res.status(200).json({ ok: true, admin: {
        users: (users || []).map((x) => ({ email: x.email, admin: x.is_admin, joined: x.created_at, seen: x.last_seen, wallet_p: bal[x.id] || 0 })),
        payments: (pays || []).map((x) => ({ ref: x.ref, amount_p: x.amount_p, status: x.status, at: x.created_at, note: x.note, email: x.ls_users && x.ls_users.email })),
        totals: { users: (users || []).length, paid_p: (pays || []).filter((x) => x.status === 'paid').reduce((a, x) => a + x.amount_p, 0), wallets_p: Object.values(bal).reduce((a, x) => a + x, 0) },
        cards: { ready: cardsOn(), test: TEST(), live: (set || []).some((s) => s.key === 'payments_live' && s.value === 'on') }, email: mailOn() ? 'email' : 'screen',
      } });
    }
    return fail(res, 400, 'Unknown action.');
  }
}
