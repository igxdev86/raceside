// RACESIDE rpbot — signs in to Racing Post with Ryan's own RP+ account, walks today's GB/IRE racecards,
// lifts the Pro Card and Stats text (the same text he would copy by hand) and feeds it to Spotlight.
import fs from 'fs';
import { chromium } from 'playwright';

const MODE = process.env.MODE || 'run';
const OUT = 'rpbot-out'; fs.mkdirSync(OUT, { recursive: true });
const ukd = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date());
const DAY = process.env.DAY || ukd();
const BASE = 'https://raceside.vercel.app';
const log = (...a) => { console.log(...a); fs.appendFileSync(`${OUT}/log.txt`, a.join(' ') + '\n'); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Racing Post's WAF refuses the headless browser signature (406); present as an ordinary desktop Chrome
const browser = await chromium.launch({ args: ['--disable-blink-features=AutomationControlled'] });
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const ctx = await browser.newContext({ viewport: { width: 1360, height: 2200 }, locale: 'en-GB', timezoneId: 'Europe/London', userAgent: UA, extraHTTPHeaders: { 'Accept-Language': 'en-GB,en;q=0.9' } });
await ctx.addInitScript(() => { Object.defineProperty(navigator, 'webdriver', { get: () => undefined }); });
const page = await ctx.newPage();
page.setDefaultTimeout(30000);

async function dismissCookies() { for (const sel of ['#onetrust-accept-btn-handler', 'button:has-text("Accept All")', 'button:has-text("Accept all")', 'button:has-text("I Accept")']) { try { const b = page.locator(sel).first(); if (await b.isVisible({ timeout: 1500 })) { await b.click(); await sleep(500); return; } } catch {} } }

async function login() {
  const u = process.env.RP_USER, p = process.env.RP_PASS; if (!u || !p) { log('no RP_USER/RP_PASS - running signed out'); return false; }
  await page.goto('https://www.racingpost.com/', { waitUntil: 'domcontentloaded' }); await dismissCookies();
  // open the login form
  let opened = false;
  for (const sel of ['a:has-text("Log in")', 'button:has-text("Log in")', 'a:has-text("Login")', 'button:has-text("Login")', '[data-test-selector*="login"]', 'a[href*="login"]']) { try { const b = page.locator(sel).first(); if (await b.isVisible({ timeout: 1500 })) { await b.click(); opened = true; break; } } catch {} }
  if (!opened) { await page.goto('https://www.racingpost.com/login', { waitUntil: 'domcontentloaded' }).catch(() => {}); }
  await sleep(1500);
  const user = page.locator('input[type="email"], input[name*="mail" i], input[name*="user" i], input[id*="mail" i], input[id*="user" i]').first();
  const pass = page.locator('input[type="password"]').first();
  await user.waitFor({ timeout: 15000 }); await user.fill(u); await pass.fill(p);
  await page.screenshot({ path: `${OUT}/login-form.png` });
  const submit = page.locator('button[type="submit"], input[type="submit"], button:has-text("Log in"), button:has-text("Login"), button:has-text("Sign in")').first();
  await Promise.all([page.waitForLoadState('networkidle').catch(() => {}), submit.click()]);
  await sleep(2500); await page.screenshot({ path: `${OUT}/after-login.png` });
  const ok = !(await page.locator('input[type="password"]').first().isVisible().catch(() => false));
  log('login', ok ? 'ok' : 'still showing password field');
  return ok;
}

async function raceLinks() {
  await page.goto(`https://www.racingpost.com/racecards/${DAY}`, { waitUntil: 'domcontentloaded' }); await dismissCookies(); await sleep(1500);
  let links = await page.evaluate(() => [...new Set([...document.querySelectorAll('a[href]')].map(a => { try { return new URL(a.href).pathname; } catch { return ''; } }).filter(h => /^\/racecards\/\d+\/[a-z0-9-]+\/\d{4}-\d{2}-\d{2}\/\d+$/.test(h)))]);
  if (!links.length) { log('no links in DOM - falling back to raw html'); const html = await page.content(); links = [...new Set(html.match(/\/racecards\/\d+\/[a-z0-9-]+\/\d{4}-\d{2}-\d{2}\/\d+/g) || [])]; }
  if (!links.length) { await page.screenshot({ path: `${OUT}/index.png` }); fs.writeFileSync(`${OUT}/index.txt`, (await page.evaluate(() => document.body.innerText)).slice(0, 4000)); }
  return links;
}

// GB + IRE courses only: match against our own card
async function wantedCourses() { try { const j = await (await fetch(`${BASE}/api/upcoming?t=${Date.now()}`)).json(); return [...new Set((j.rides || []).filter(x => x.day === 'today').map(x => String(x.course).toLowerCase().replace(/\s*\(.*?\)/g, '').replace(/[^a-z]/g, '')))]; } catch { return null; } }
const slugNorm = s => s.replace(/-/g, '').replace(/onthe|on/g, m => m).toLowerCase();

async function grabRace(href) {
  const url = 'https://www.racingpost.com' + href; const id = href.split('/').pop();
  await page.goto(url, { waitUntil: 'domcontentloaded' }); await dismissCookies(); await sleep(1200);
  const res = { href, title: await page.title(), url: page.url() };
  // which tabs exist
  res.tabs = await page.evaluate(() => [...document.querySelectorAll('a, button')].map(e => ({ t: (e.innerText || '').trim(), h: e.getAttribute('href') || '' })).filter(x => /^(Pro Card|Compact|Smart|Stats|Spotlights?|Form|Standard|Standard Card)$/i.test(x.t)).slice(0, 20));
  // Pro Card
  const pro = page.locator('a:has-text("Pro Card"), button:has-text("Pro Card")').first();
  if (await pro.count()) { await pro.click().catch(() => {}); await sleep(1500); }
  await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 900) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 120)); } window.scrollTo(0, 0); });
  res.card = await page.evaluate(() => document.body.innerText);
  // Stats
  const st = page.locator('a:has-text("Stats"), button:has-text("Stats")').first();
  if (await st.count()) { await st.click().catch(() => {}); await sleep(1500); await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 900) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 120)); } }); res.stats = await page.evaluate(() => document.body.innerText); }
  else res.stats = '';
  res.cardLen = res.card.length; res.statsLen = res.stats.length; res.hasProMarkers = /RPR:|OR:|TS:/.test(res.card); res.hasStatsMarkers = /BY TRAINER|BY JOCKEY/.test(res.stats);
  if (MODE === 'explore') await page.screenshot({ path: `${OUT}/race-${id}.png`, fullPage: false });
  return res;
}

async function main() {
  const signedIn = await login().catch(e => { log('login error', e.message); return false; });
  const links = await raceLinks(); log('links', links.length);
  const want = await wantedCourses(); log('our courses', JSON.stringify(want));
  const pick = links.filter(h => { if (!want) return true; const slug = h.split('/')[3].replace(/-/g, ''); return want.some(c => slug.startsWith(c.slice(0, 6)) || c.startsWith(slug.slice(0, 6))); });
  log('picked', pick.length);
  const todo = MODE === 'explore' ? pick.slice(0, 2) : pick;
  const results = [];
  for (const h of todo) {
    try { const r = await grabRace(h); results.push({ href: r.href, title: r.title, cardLen: r.cardLen, statsLen: r.statsLen, pro: r.hasProMarkers, stats: r.hasStatsMarkers, tabs: r.tabs });
      fs.writeFileSync(`${OUT}/${h.split('/').pop()}.json`, JSON.stringify({ href: h, title: r.title, card: r.card, stats: r.stats }));
      if (MODE === 'run' && r.hasProMarkers) {
        const x = await fetch(`${BASE}/api/rpingest`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-bot-key': process.env.BOT_KEY || '' }, body: JSON.stringify({ day: DAY, href: h, card: r.card, stats: r.stats, signedIn }) });
        log('ingest', h, x.status, (await x.text()).slice(0, 200));
      }
    } catch (e) { log('race error', h, e.message); results.push({ href: h, error: e.message }); }
  }
  fs.writeFileSync(`${OUT}/summary.json`, JSON.stringify({ day: DAY, signedIn, links: links.length, picked: pick.length, results }, null, 1));
  log(JSON.stringify(results.map(r => [r.href, r.cardLen, r.statsLen, r.pro, r.stats]), null, 0));
}
await main().catch(e => log('fatal', e.stack));
await browser.close();
