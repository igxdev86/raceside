# 5 PICKS — handover

Written 15 December 2026 for the chat that moves 5 PICKS to its own domain.

## What it is

A prize draw built on sports results. A ticket is five picks drawn at random from the day's events. Every pick shows a cash prize, fixed when the ticket is issued; if that pick wins, the prize is paid. Each entry also carries an instant prize from a fixed list. The player chooses which sports the ticket draws from and how much to spend (£2–£50 per ticket, no limit on tickets), never the picks.

Working name 5 PICKS (was HIGH5). Chosen by Claude, not yet confirmed by Ryan.

History in one line: leaderboard → points milestones → milestones with a capped fund → **cash prize per pick with a floating rate** (current, Ryan's idea, 15 Dec 2026).

## Where it lives now

Repo `igxdev86/raceside`, branch `main`, auto-deploys to Vercel project `raceside` (team `betryan`).

| URL | File |
| --- | --- |
| https://raceside.vercel.app/fivefold/ | `fivefold/index.html` — design A (dark floodlit, lime/gold/pink). Markup and CSS only |
| https://raceside.vercel.app/fivefold/blue.html | `fivefold/blue.html` — design B (royal blue, red, white, gold; frosted glass tiles, floating tab bar). Markup and CSS only |
| — | `fivefold/app.js` — all the app logic, shared by both designs. Bump the `?v=` on the script tag in both pages when it changes |
| https://raceside.vercel.app/fivefold/free-entry.html | free postal entry guide |
| https://raceside.vercel.app/fivefold/rules.html | rules |
| https://raceside.vercel.app/fivefold/terms.html | terms |
| https://raceside.vercel.app/fivefold/privacy.html | privacy policy |
| — | `fivefold/legal.css` — shared styles for the four pages above |
| https://raceside.vercel.app/high5/ | redirect to `/fivefold/` |

Sister page, separate design: the Turf & Terrace demo sportsbook at https://raceside.vercel.app/book/ (`book/index.html`).

### Server endpoints it depends on (all in `raceside/api/`)

- `book-racing.js` → today's and tomorrow's GB/IRE races and runners, straight from The Racing API (env vars `RACING_API_USERNAME` / `RACING_API_PASSWORD` on the raceside Vercel project). Retries, never caches an empty answer, serves the last good card if the API does not answer. (Until 15 Dec it went through `/api/upcoming`, which returns an empty list when the racing API hiccups; that emptied the racing section.)
- `book-football.js` → matches with Bet365 prices for the next 3 days. Calls `soccerboom.vercel.app/api/pool` (TheStatsAPI; key is `THESTATSAPI_KEY` on the soccerboom Vercel project).
- `book-results.js?dates=…&matches=…` → racing results with SP (via `raceside/api/tra`) and football scores (via `soccerboom/api/tsa`).

`RACING_BASE` and `FOOTBALL_BASE` env vars override the two upstream hosts.

- `book-sports.js` → other sports from The Odds API (the-odds-api.com), added 15 Dec 2026. Needs env var `ODDS_API_KEY` on the Vercel project (set on raceside 15 Dec 2026); without it the endpoint answers `no-key` and the app simply shows no other sports. `?status=1` shows quota and in-season sports; `?scores=key,key` returns results.
  - Only sports The Odds API publishes results for are used (NFL, NBA, NHL, MLB, Euroleague, college, NRL, AFL and some tennis). Cricket, boxing, MMA, darts and rugby union have no results feed there, so they cannot be settled and are left out.
  - Two-way markets only; settled on the final score including overtime.
  - Price used is the lower-middle price across UK bookmakers.
  - **Football too:** every in-season `soccer_*` league with results is pulled in (three-way: home, draw, away) and shown under Football. The app drops a match that both football feeds carry (same kick-off hour and a matching team name). Unverified: whether The Odds API's football scores are 90-minute or include extra time in cup ties — check before real money.
  - **Quota:** the key had about 5 million credits on 15 Dec 2026, so limits were opened up: every usable in-season sport, refreshed every 5 minutes (`ODDS_SPORTS_MAX` default 80, `ODDS_CACHE_SECS` default 300); results cached 5 minutes. Roughly 1 credit per sport per refresh and 2 per sport per results call. Check with `?status=1`.

**Football feed limits (not yet fixed):** `soccerboom/api/pool` drops matches 30 minutes before kick-off, covers eleven countries only and stops at 60 matches. On 15 Dec this hid 14 evening matches from 7:15pm. Fix by giving 5 PICKS its own football endpoint when it moves to its own project.

**Dealing:** five events starting inside the player's chosen time window, spread across sports. A ticket's series is the day it was bought.

## What is real and what is demo

Real: events, prices, results, prize and rate logic, the pages and their wording.

Demo only:
- **Money.** Play balance in the browser (`localStorage` keys `h5_bal`, `h5_packs`, `ff_mode`, `ff_price`). No payments, no withdrawals.
- **Accounts.** The Account tab is per-device. No sign-in.
- **Ticket issue.** Picks and the instant prize are drawn in the browser with `Math.random()`. A player could tamper with this. It must move to the server before real money.
- **Settlement.** Done in the browser against `book-results`. Must move to the server.
- **Free entry.** The page explains the route and the app spends free-entry credits, but nothing processes a real postal request yet.
- **Series.** Counted per device. Real series need the server.
- **Legal pages.** Drafts, each marked "Draft for legal review". Placeholders in square brackets: support email, privacy email, ICO registration number, withdrawal method.

## Game maths

One entry = £2. A ticket carries 1–25 entries (prices £2, £4, £10, £20, £50 — whole entries only). No limit on tickets per player — Ryan wants players able to spend freely.

**Pick prizes.** Prize per entry = decimal odds at issue × rate, capped at £50 (`PICK_CAP`). Standard rate 10p (`BASE_RATE`). A ticket pays each winning pick separately, as soon as the result is in. A void pick pays as odds 1.0.

- Racing uses the feed's guide price at issue, locked. Not SP. Picks are random and cannot be cancelled, so a stale price cannot be exploited by choosing; it only adds noise.
- At the standard rate the expected pick payout is about 42.5p per £2 entry (5 picks × 10p × about 0.85, the overround taking the rest), i.e. about 21%.

**All-five bonus (Ryan's idea, 15 Dec).** If all five picks win, the ticket's entry fee is paid back as a bonus (`t.bonus = t.price`; void picks do not count). Shown as a pink promo strip on every ticket and above the buy button. Simulated cost per £2 entry: all-sports 0.14p (1 in about 1,460 tickets), racing-only about nil, football-only 0.8p (1 in 240), other-sports-only about 6p (1 in 32, using assumed US prices). Not yet included in `exposure()`.

**The floating rate (Ryan's control).** `rateNow(day)` sets the rate for the next ticket only. Sold tickets never change.

- Each series sets aside 23% of its entry value for pick prizes (`FUND_PCT`).
- Exposure = pick prizes already paid in the series + expected cost of picks still to run (prize × 0.85/odds, `WIN_CHANCE`).
- While exposure is inside the fund built up so far, new tickets get the full 10p.
- If exposure is ahead of the fund, the rate for new tickets is cut so that the unsold entries bring the series back to its fund. Floor 5p (`MIN_RATE`).
- This steers; it is not a hard ceiling. A run of winners late in a series, or a part-sold series on a quiet day, can still cost more than the fund. The only hard limits are the £50 per-pick cap and the fixed instant list.

**Series and instant prizes.** Entries are issued in series of 5,000 (`SERIES_SIZE`); when one fills the next opens at once. Each series has an exact instant-prize list (`DECK`), one per entry, drawn without replacement: 5 × £100, 20 × £25, 100 × £5, 300 × £1, 1,075 × 50p, 3,500 × 10p = £2,687.50 per full series (26.9% of £10,000).

**Expected margin on a full series:** £10,000 in, £2,687.50 instant, about £2,125 picks → about £5,190 (52%) before the all-five bonus and card fees. Not guaranteed. Ryan asked for a 50% margin on 15 Dec; rate 10p, smallest instant prize 10p and a 23% pick fund are how it is set.

**Free entries are account credits.** A processed postal request adds one free entry (`ff_credits` in the demo). Credits are used automatically in place of £2 on the next ticket, stack up to 25 on one ticket, get the same rate as paid entries, and can be used on any sports and any open series. The demo has an "Add a free entry (demo)" button standing in for the admin screen. Free entries take series slots and count towards the fund at £2 but bring in no money.

In the demo, series, exposure and the rate only see the tickets on one device. On the server a series must be a database row (remaining deck, entries sold, paid, open exposure) and ticket issue must read the rate and take entries inside one transaction.

## How to add another sport (the third API)

Everything in the app is driven by the `SPORTS` registry near the top of the script in `index.html`. Each sport is one adapter:

```
key: {
  name, icon, feed,                // feed = URL of that sport's events endpoint
  events(json)  → [{ id, k, day, start, title, sub, sels:[{ id, label, price }] }],   // price = decimal odds, required
  pick(ev, sel) → the pick stored on the ticket (must include k, pick, title, start),
  want(pick, q) → add what the results endpoint needs for this pick,
  score(pick, results) → null while open, else { res:'won'|'lost'|'void', note }
}
```

The filter chips, the Events tab, dealing and settlement all read the registry, so a new sport appears everywhere once its adapter exists.

Recommended shape when the third API arrives, so that sport number four, five and six need no client work at all:

1. Add one server endpoint per provider that normalises to the common event shape above (`/api/ff-events?sport=tennis`), and one results endpoint that returns `{ eventId: { status, winner: selectionId, price } }`.
2. Give every selection a fixed price at issue where the provider has one (as football does). Only use "price at the off" where the provider cannot give a reliable price in advance (as with racing SP).
3. No per-sport tuning is needed any more: prizes come straight from each selection's odds.
4. The mix (`spread()`) deals round-robin across whatever sports have events. With three sports that is 2/2/1.
5. Markets with more than one winner, handicaps or no draw need a `score()` that understands them. Keep to "one selection wins" markets.
6. Every selection must carry decimal odds at issue; the prize is set from them.

## What a real-money launch needs

In build order:

1. **Own repo and Vercel project on the new domain.** Copy `fivefold/` to the repo root and the three `api/book-*.js` files (rename to `api/events-racing.js` etc. if wanted). Either keep proxying through raceside/soccerboom or copy the three API credentials into the new project and call the providers directly — direct is better, it removes the dependency on two other sites.
2. **Database (Supabase).** Tables for users, tickets, picks, ledger (every balance movement), instant-prize pool, postal entries.
3. **Accounts.** Sign-up with age gate and address, sign-in, age and identity verification.
4. **Server-side ticket issue.** One endpoint that takes sport choice and price, debits the ledger, draws picks with a secure random source, takes the instant prize from a pre-generated pool, stores the ticket, returns it.
5. **Server-side settlement.** A cron that settles picks and tickets and credits prizes. The browser only displays.
6. **Payments and withdrawals.** Nochex is the provider noted against the IGX pots widget; confirm with Ryan.
7. **Free entry admin.** A screen to key in a postal entry against an account, which issues a ticket through the same endpoint with no debit, and logs it.
8. **Controls.** Daily payout cap or liability limit, spending limits, account closure, ticket-sale cut-off before events start (currently the start time itself).
9. **Legal sign-off**, then remove the draft banners and fill the placeholders.

## Gaps between the rules page and the code

The rules page describes the launch product. The demo does not yet do these:

- Dead heats (rules: half the prize; code: full prize for any horse shown in first place).
- "Event already started when the ticket was issued → void" (code never issues on a started event by its clock, but has no server check).
- Spending limits and account closure.
- A ticket that straddles two series is counted wholly in the first.
- The free route is now a full-size button directly under the paid button (equal prominence).

## Open questions for Ryan / his solicitor

1. **Is it a free draw or betting?** Picks are random and there is a free route, which is the basis for treating it as a prize draw. But each pick now shows a fixed cash return on a sports result, which reads like a betting slip, and letting players narrow to one sport moves a step towards choosing. This version specifically needs the solicitor's view. Needs a legal view before real money. If it has to run as betting, it would sit under the TigerPlay licence instead.
2. **Free entry and ticket price.** £2 is one entry, a £50 ticket is 25 entries on the same picks, and a postal request is one free-entry credit that can be used and stacked exactly like paid entries. Designed so paid and free are treated alike. Needs checking.
2a. **Floating prize rate.** Prizes are fixed at issue but the rate for new tickets moves. Check the disclosure (Play page, Prizes page, rules section 5) is enough, and that advertising any headline figure is safe when the rate can drop.
3. **Free entry economics.** A £2 entry is worth about £1.46 on average (61p instant + about 85p pick prizes), which is still more than a second-class stamp. Free postal entry is therefore profitable for the player and will be used heavily. Either lower the payout further, or accept and budget for it. Capping free entries may undermine the free-route protection.
4. **Northern Ireland.** The drafts restrict entry to Great Britain. Confirm.
5. **Margin.** Decide the actual rate, cap, fund share and instant list.
5a. **Voluntary Code of Good Practice for Prize Draw Operators (DCMS, Nov 2025).** Not law, but it asks for spending limits and bans credit cards on instant-win competitions. Ryan wants unlimited spend; decide whether to sign up.
6. **Brand name and domain.**
7. **Registered office.** The legal pages use the Penarth PO Box as the contact address and give the company number only; add the registered office once it has been changed from Wenlock Road.

## Design note

Ryan wants every site to look different. 5 PICKS has two skins on the same `app.js` so he can choose: A is dark floodlit navy with glossy lime, gold and pink and italic condensed headlines; B is royal blue with red, white and gold, rounded type, frosted glass tiles, glossy balls and a floating bottom tab bar (he asked for "National Lottery colours" — it borrows the colour family only, uses none of their branding, and the footer says 5 PICKS is not connected with any lottery). A new skin only needs the same element ids and class names. Turf & Terrace is cream and racing green. Do not reuse any of these looks for another site.

Time windows (replaced Today/Tomorrow on 15 Dec at Ryan's request): the player picks Next 30 mins, Next hour, Next 12 hours or Next 24 hours (`WINDOWS` in app.js). A ticket is drawn only from events starting inside the window and needs five of them; chips show the count. A ticket's series is still the day it was bought.
