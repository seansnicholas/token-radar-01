# token-radar-01

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/seansnicholas/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/seansnicholas/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token Radar ranks protocols that record no token by an implied value computed from the sealed DefiLlama snapshot, and shows how to farm each one. An entry for make.fun's "Build the best token launch radar" bounty ($1,325 in USDC).

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
```

Node 22.18 or later, standard library only, no install. In the grader the
snapshot is at `/input/snapshot.json` and the output at `/output`. The run
writes `board.json`, `data.js`, `dashboard/`, `screenshots/` and
`dossier.json` to the output directory.

## The model (radar-median-1)

```
implied = round( TVL x peerRatio x growthMult x maturityMult )
growthMult   = 1 + clamp(change_7d, -60, 120) / 100 x 0.5
maturityMult = 0.6 + min(age_days, 1095) / 1095 x 0.4
```

`peerRatio` is the median market-cap / TVL ratio of the protocols in the
same category whose token already trades, taken from the snapshot itself
(128 live-token protocols with a positive market cap; global median
0.2138). A category median is
trusted only when at least 5 such peers exist; otherwise the global median
is used and the row is flagged thin or limited. A category with a single
peer is never trusted as a median — one observation cannot carry a
category. For example, Risk Curators has only 1 live-token peer, so the
top-ranked Risk Curators rows all use the global median and are flagged
thin, even though their TVL is the largest on the board.

Age is the time since the protocol was first listed. A missing growth
figure is treated as 0% and a missing listing date as 365 days, and both
are flagged on the row.

## Eligibility

A protocol is ranked only when it records no token (market cap, CoinGecko
id and symbol all null) and passes a strict screen: not a wrapped, staked
or bridged product, not an exchange, not a versioned pool, not named after
an exchange. That screen is stricter than the starter's, which let small
staked products below the floor into the early rows. WBTC, Binance staked
ETH and USDT0 are off the board for that reason.

The board holds 198 rows: all 40 watchlist protocols, plus every other
protocol that passes the strict screen. Twenty protocols above the $50M
floor are ranked but are not on the house watchlist; the snapshot carries
no parent field, so they are flagged "verify parent" instead of being
assumed independent.

## What the numbers are not

The implied value is the entry's own model, never a price and never a
prediction that a token will launch, or when. "Records no token" means
the snapshot's DefiLlama record carries none, not that the protocol has
none. Farm plans are informational: no step claims a points program, an
airdrop or a yield the snapshot does not show.

## Top two, in one sentence each

- Steakhouse Financial ranks above Sentora Curator despite a slightly
  smaller TVL ($2,754M vs $2,758M) and slower 7-day growth (-2.19% vs
  +2.37%), because it has run 136 days longer with no token (543 vs 407
  days), giving a maturity multiplier of 0.798 against 0.749, which
  outweighs Sentora's growth edge: $464,924,662 against $446,629,334.
- Both use the same global median ratio (0.2138), because their category,
  Risk Curators, has only one live-token peer.

## Ranking uncertainty (top two)

Without the maturity multiplier, Steakhouse Financial would be
$582,352,442 and Sentora Curator $596,559,064, so Sentora would rank
first by about $14.2M. Rank 1 vs rank 2 therefore depends on the
maturity assumption, not only on TVL or growth. Using the category's
only live-token peer (ratio 2.97) would scale both values about 13.9x
and keep the order, but change the absolute values completely. This
note is also shown in the detail view for both protocols.

## Files

- `main.ts` — the entrypoint; reads the snapshot, writes the output.
- `lib/model.ts` — the model, the eligibility screen, the farm plans.
- `vendor/makefun-board.ts` — make.fun's dossier library, copied from the kit.
- `dashboard/` — the static page (index.html, app.css, app.js), no network.
- `screenshots/` — board, detail and filtered views of the dashboard.
- `LICENSE` — MIT.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
