# Token Radar — Radar Expected Value

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/bangke1212/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/bangke1212/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar for the [make.fun Token Radar 01 bounty](https://make.fun/bounty/token-radar-01). It ranks
pre-token protocols by **expected airdrop value**, not by TVL:

```
EV  =  implied FDV  ×  P(launch)  ×  7.5% community share
```

- **Implied FDV** — the protocol's TVL times the median mcap/TVL multiple of
  launched peers in the same category. When a category has fewer than 3
  launched peers, the global median multiple is used instead, and the row
  says so.
- **P(launch)** — a transparent rule-based score from the snapshot's own
  figures only: TVL size (30%), seven-day TVL growth (20%), age with no
  token (20%), chain count (10%), and the category's own launched fraction
  (20%). Clamped to 0.05–0.95.
- **7.5%** — a stated assumption for the share of a launched token's supply
  that goes to the community.

Everything is computed from one frozen DefiLlama snapshot (as of
2026-11-14: 758 protocols, 40 on the watchlist). No network, no fetching at
runtime — two runs write the same bytes.

## What it ranks

178 pre-token protocols: all 40 watchlist protocols plus 138 rankable
protocols below the watchlist floor. 24 live-token protocols are shown
separately, at the market's own values, never mixed into the ranking.
72 below-floor pre-token protocols are excluded as versioned pools,
exchange products, bridges, liquid-staking/restaking products, or wrapped /
staked products of tokens that already trade — the dashboard lists the
counts and the rule.

Top of the board: Steakhouse Financial (EV $30.2M), Veda ($17.9M),
Gauntlet ($17.5M), USDD ($9.8M), Bittensor dTAO ($7.0M).

## The dashboard

`dashboard/` is a static page (no network, no frameworks, bright theme):

- **Top 10 Must-Farm** shortlist
- **Radar quadrant** — P(launch) against implied FDV (log scale); top-right
  is farm now; every dot opens its protocol
- **Board table** — sortable by EV / TVL / growth / age / P(launch) / name,
  searchable, with category, chain, and minimum-EV filters
- **Protocol detail** — the EV maths step by step (the page recomputes EV
  from the stored fields and checks it against board.json), the 3
  comparables behind the multiple, the P(launch) components, no-token
  evidence, value per dollar of farm capital, risk notes, and a 6-step
  farm plan
- **Methodology panel** — the full formula, weights, assumptions, and the
  exclusion rule

## Run it

Requires Node.js 22.18 or later (built and tested on Node 24).

The snapshot is supplied by the grader, mounted at `/input/snapshot.json`,
so it is deliberately not part of this repository. To run locally, point
`--input` at the kit's snapshot (or any copy of it):

```sh
node main.ts --input /path/to/snapshot.json
```

That reads the snapshot and writes, under the output directory
(`MAKEFUN_OUTPUT_DIR`, default `/output`):

- `board.json` — the ranked board (178 rows)
- `data.js` — the dashboard's dataset (`window.RADAR`)
- `dashboard/` — a copy of the static page
- `screenshots/` — a copy of the three screenshots
- `dossier.json` — the entry dossier, built by `vendor/makefun-board.ts`

`board.json`, `data.js`, and `dossier.json` at this repository's root are
fresh outputs of the committed code — regenerate them with the command
above and `MAKEFUN_OUTPUT_DIR=.` whenever the code or the snapshot changes.

## Deploy the dashboard on Vercel

The dashboard is a static site. `vercel.json` redirects `/` to
`/dashboard/index.html` (a rewrite would serve the page at `/` while its
relative asset paths still point at `/dashboard/`, so the page would load
without its CSS and JavaScript); `data.js` is served from the repository
root and the page reads it as `../data.js`. Deploy the repository as a static
project — no build step, no server, no environment variables.

## Files

```
main.ts                  the data pipeline (Node, stdlib only)
lib/model.ts             the expected-value model, board builder, farm plans
vendor/makefun-board.ts  the kit's dossier builder (byte-identical to the kit)
dashboard/               the static page (index.html, app.js, app.css)
screenshots/             board, protocol detail, filtered view
board.json               the ranked board (generated)
data.js                  the dashboard dataset (generated)
dossier.json             the entry dossier (generated)
```

## License

MIT — see `LICENSE`.
