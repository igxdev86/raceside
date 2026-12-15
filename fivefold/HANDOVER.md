# FIVEFOLD — handover

Written 15 December 2026 for the chat that moves FIVEFOLD to its own domain.

## What it is

A prize draw built on sports results. A ticket is five picks drawn at random from the day's events. Winning picks score their decimal odds × 10. The ticket pays the highest points milestone it reaches, plus an instant prize fixed when the ticket is issued. The player chooses which sports the ticket draws from and how much to spend (£2–£50), never the picks.

Working name FIVEFOLD (was HIGH5). Chosen by Claude, not yet confirmed by Ryan.

## Where it lives now

Repo `igxdev86/raceside`, branch `main`, auto-deploys to Vercel project `raceside` (team `betryan`).

| URL | File |
| --- | --- |
| https://raceside.vercel.app/fivefold/ | `fivefold/index.html` — the whole app, plain HTML/JS, no build step |
| https://raceside.vercel.app/fivefold/free-entry.html | free postal entry guide |
| https://raceside.vercel.app/fivefold/rules.html | rules |
| https://raceside.vercel.app/fivefold/terms.html | terms |
| https://raceside.vercel.app/fivefold/privacy.html | privacy policy |
| — | `fivefold/legal.css` — shared styles for the four pages above |
| https://raceside.vercel.app/high5/ | redirect to `/fivefold/` |

Sister page, separate design: the Turf & Terrace demo sportsbook at https://raceside.vercel.app/book/ (`book/index.html`).

### Server endpoints it depends on (all in `raceside/api/`)

- `book-racing.js` → today's and tomorrow's GB/IRE races and runners. Calls `raceside.vercel.app/api/upcoming` (The Racing API; credentials are env vars `RACING_API_USERNAME` / `RACING_API_PASSWORD` on the raceside Vercel project).
- `book-football.js` → matches with Bet365 prices for the next 3 days. Calls `soccerboom.vercel.app/api/pool` (TheStatsAPI; key is `THESTATSAPI_KEY` on the soccerboom Vercel project).
- `book-results.js?dates=…&matches=…` → racing results with SP (via `raceside/api/tra`) and football scores (via `soccerboom/api/tsa`).

`RACING_BASE` and `FOOTBALL_BASE` env vars override the two upstream hosts.

## What is real and what is demo

Real: events, prices, results, scoring, milestone logic, the pages and their wording.

Demo only:
- **Money.** Play balance in the browser (`localStorage` keys `h5_bal`, `h5_packs`, `ff_mode`, `ff_price`). No payments, no withdrawals.
- **Accounts.** The Account tab is per-device. No sign-in.
- **Ticket issue.** Picks and the instant prize are drawn in the browser with `Math.random()`. A player could tamper with this. It must move to the server before real money.
- **Settlement.** Done in the browser against `book-results`. Must move to the server.
- **Free entry.** The page explains the route; nothing processes a postal entry yet.
- **Legal pages.** Drafts, each marked "Draft for legal review". Placeholders in square brackets: support email, privacy email, ICO registration number, withdrawal method.

## Game maths

One entry = £2. A ticket carries 1–25 entries (prices £2, £5, £10, £20, £50); every prize is multiplied by the entries.

Milestones (points → prize per entry £1 / £2 / £5 / £10 / £25 / £100 / £250):

- All sports (3 racing + 2 football): 60, 100, 150, 250, 400, 750, 1,000
- Racing only: 70, 120, 180, 300, 500, 900, 1,200
- Football only: 60, 90, 120, 160, 210, 300, 400

A ticket whose five picks are all one sport uses that sport's ladder; anything else uses the all-sports ladder.

Instant prize per entry: £100 (0.1%), £25 (0.9%), £5 (4%), £1 (10%), 50p (25%), 20p (60%) — average 87p.

Simulated on the 15 Dec 2026 evening events (1–2 million tickets per type, guide price standing in for SP, win chance taken as the price with the overround removed): milestones pay back about 83p (all sports), 80p (racing), 83p (football) per £2 entry. With the instant prize that is roughly £1.70 back per £2, about 85%. This is one evening's sample; re-run it across many days before fixing the ladders. Real racing returns are likely lower than simulated because outsiders win less often than their price implies.

No cap on points per pick or on daily payout. A £50 ticket's top milestone is £6,250 and its top instant prize is £2,500.

## How to add another sport (the third API)

Everything in the app is driven by the `SPORTS` registry near the top of the script in `index.html`. Each sport is one adapter:

```
key: {
  name, icon, feed,                // feed = URL of that sport's events endpoint
  events(json)  → [{ id, k, day, start, title, sub, sels:[{ id, label, price, est }] }],
  pick(ev, sel) → the pick stored on the ticket (must include k, pick, title, start),
  want(pick, q) → add what the results endpoint needs for this pick,
  est(pick)     → estimated points before the result,
  score(pick, results) → null while open, else { res:'won'|'lost'|'void', pts, note }
}
```

The filter chips, the Events tab, dealing and settlement all read the registry, so a new sport appears everywhere once its adapter exists.

Recommended shape when the third API arrives, so that sport number four, five and six need no client work at all:

1. Add one server endpoint per provider that normalises to the common event shape above (`/api/ff-events?sport=tennis`), and one results endpoint that returns `{ eventId: { status, winner: selectionId, price } }`.
2. Give every selection a fixed price at issue where the provider has one (as football does). Only use "price at the off" where the provider cannot give a reliable price in advance (as with racing SP).
3. Add a ladder for the new sport in `LADDERS` after simulating it. Until then a single-sport ticket in the new sport falls back to the all-sports ladder, which will be wrong for that sport's odds profile — do not launch a sport without its own ladder.
4. The mix (`deal()`) spreads picks round-robin across whatever sports have events that day. With three sports that becomes 2/2/1, which changes the all-sports maths; re-simulate.
5. Markets with more than one winner, handicaps or no draw need a `score()` that understands them. Keep to "one selection wins" markets.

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

- Dead heats (rules: half odds; code: full SP for any horse shown in first place).
- "Event already started when the ticket was issued → 10 points" (code never issues on a started event by its clock, but has no server check).
- Spending limits and account closure.

## Open questions for Ryan / his solicitor

1. **Is it a free draw or betting?** Picks are random and there is a free route, which is the basis for treating it as a prize draw. But prizes turn on sports results, and letting players narrow to one sport moves a step towards choosing. Needs a legal view before real money. If it has to run as betting, it would sit under the TigerPlay licence instead.
2. **Free entry and ticket price.** The draft treats £2 as one entry, a £50 ticket as 25 entries on the same picks, and a postcard as one entry, with same-day postcards combinable up to 25. That was designed so paid and free entries are treated alike. Needs checking.
3. **Free entry economics.** At about 85% payout a £2 entry is worth about £1.70, which is more than a second-class stamp. Free postal entry is therefore profitable for the player and will be used heavily. Either lower the payout, or accept and budget for it. Capping free entries may undermine the free-route protection.
4. **Northern Ireland.** The drafts restrict entry to Great Britain. Confirm.
5. **Uncapped prizes.** Decide the liability limit.
6. **Brand name and domain.**
7. **Registered office.** The legal pages use the Penarth PO Box as the contact address and give the company number only; add the registered office once it has been changed from Wenlock Road.

## Design note

Ryan wants every site to look different. FIVEFOLD is dark floodlit navy with glossy lime, gold and pink and italic condensed headlines. Turf & Terrace is cream and racing green. Do not reuse either look for another site.
