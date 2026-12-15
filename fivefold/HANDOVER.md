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
- **Free entry.** The page explains the route and the app spends free-entry credits, but nothing processes a real postal request yet.
- **Series.** Counted per device. Real series need the server.
- **Legal pages.** Drafts, each marked "Draft for legal review". Placeholders in square brackets: support email, privacy email, ICO registration number, withdrawal method.

## Game maths

One entry = £2. A ticket carries 1–25 entries (prices £2, £5, £10, £20, £50). No limit on tickets per player — Ryan wants players able to spend freely.

**Series (the control mechanism, same idea as his instant-win games).** Entries are issued in series of 5,000 (`SERIES_SIZE`). When a series fills, the next opens straight away on the same events. For a full series (£10,000 of entries):

- Instant prizes are an exact list (`DECK`), one per entry, drawn without replacement: 5 × £100, 20 × £25, 100 × £5, 300 × £1, 1,075 × 50p, 3,500 × 20p = **£3,037.50**.
- Milestone prizes are paid from a fund of 50% of the series' entry value (`FUND_PCT`), floor £500 (`FUND_FLOOR`) = **£5,000**. If milestones won exceed the fund, all are reduced pro rata.
- So the most a full series can pay is £8,037.50, leaving at least **£1,962.50 (19.6%)**. On a typical series, simulated milestones come to about £4,150, leaving about £2,800 (28%).
- The £500 floor is the only uncovered risk: a small, part-sold series can pay more than it took. At most one series per day is part-sold.
- Free entries take slots in the series and count towards the fund at £2 each, but bring in no money.

These percentages are Claude's starting numbers, not Ryan's decision. Change `DECK`, `FUND_PCT`, `FUND_FLOOR` and `SERIES_SIZE` to set the margin.

Milestones (points → prize per entry £1 / £2 / £5 / £10 / £25 / £100 / £250):

- All sports (3 racing + 2 football): 60, 100, 150, 250, 400, 750, 1,000
- Racing only: 70, 120, 180, 300, 500, 900, 1,200
- Football only: 60, 90, 120, 160, 210, 300, 400

A ticket whose five picks are all one sport uses that sport's ladder; anything else uses the all-sports ladder.

Simulated on the 15 Dec 2026 evening events (1–2 million tickets per type, guide price standing in for SP, win chance taken as the price with the overround removed): milestones pay about 83p (all sports), 80p (racing), 83p (football) per £2 entry. One evening's sample; re-run across many days before fixing the ladders. Real racing returns are likely lower than simulated because outsiders win less often than their price implies.

**Free entries are account credits.** A processed postal request adds one free entry (`ff_credits` in the demo) to the account. Credits are used automatically in place of £2 on the next ticket, stack up to 25 on one ticket, and can be used on any sports and any open series. The demo has an "Add a free entry (demo)" button standing in for the admin screen.

In the demo, series and the fund only see the tickets on one device. On the server, a series must be a database row with its remaining deck, and ticket issue must take entries from it inside a transaction.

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
- A ticket that straddles two series is counted wholly in the first.

## Open questions for Ryan / his solicitor

1. **Is it a free draw or betting?** Picks are random and there is a free route, which is the basis for treating it as a prize draw. But prizes turn on sports results, and letting players narrow to one sport moves a step towards choosing. Needs a legal view before real money. If it has to run as betting, it would sit under the TigerPlay licence instead.
2. **Free entry and ticket price.** £2 is one entry, a £50 ticket is 25 entries on the same picks, and a postal request is one free-entry credit that can be used and stacked exactly like paid entries. Designed so paid and free are treated alike. Needs checking.
2a. **Pro-rata reduction of milestone prizes** when a series exceeds its fund: check this is acceptable and clearly enough disclosed.
3. **Free entry economics.** A £2 entry is worth about £1.44 on average (61p instant + about 83p milestones), which is still more than a second-class stamp. Free postal entry is therefore profitable for the player and will be used heavily. Either lower the payout further, or accept and budget for it. Capping free entries may undermine the free-route protection.
4. **Northern Ireland.** The drafts restrict entry to Great Britain. Confirm.
5. **Margin.** Series now cap the payout; decide the actual numbers.
6. **Brand name and domain.**
7. **Registered office.** The legal pages use the Penarth PO Box as the contact address and give the company number only; add the registered office once it has been changed from Wenlock Road.

## Design note

Ryan wants every site to look different. FIVEFOLD is dark floodlit navy with glossy lime, gold and pink and italic condensed headlines. Turf & Terrace is cream and racing green. Do not reuse either look for another site.
