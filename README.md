
# Bittensor-Labs

**Open dashboard for the Bittensor network (TAO): [bittensor-labs.com](https://bittensor-labs.com/)**

Price and charts, halving countdown, subnet rankings, validators, supply and network data on one page. English and German, light and dark. No account, no cookies, no tracking. Independent project, not affiliated with the Opentensor Foundation. Started on November 3, 2025.

The version is in [`VERSION`](VERSION), all changes with dates are in [`CHANGELOG.md`](CHANGELOG.md).

## What it shows

| Card | Content |
|---|---|
| **Price chart** | Candles and volume, several ranges, comparison with BTC, ETH and SOL, USD or EUR |
| **Halving** | Countdown and date estimate from measured emission, see [below](#halving-estimate) |
| **Emission stream** | New TAO per day (7-day or 30-day average) and the split between owners, miners and validators |
| **Market conditions, network vitals** | Short-term price signals, moving averages, neurons, validators, supply |
| **Subnet Champions** | Top 10 subnets by emission, market cap or projection; arrows compare with about 24 hours ago |
| **Talent Scouting** | Subnets outside the top 10 that climbed over 7 days, plus former top 10 subnets that fell |
| **Alpha Pressure** | Net TAO flow per subnet and the Owner Sell Ratio (owner outflow / owner take) |
| **Validators, wallets, distribution** | Largest validators and wallets, thresholds of the TAO distribution |
| **Dreier TAO Score** | Own network decentralization model, see [below](#dreier-tao-score) |
| **Developer activity** | Commits and contributors in the public opentensor repositories |
| **Fear & Greed** | CoinMarketCap (now) and Alternative.me (history) |

Beside the dashboard there are three kinds of pages, rendered on the server, each also in German under `/de/`:

- `/subnet/` and `/subnet/<number>`: list and profile of every subnet, with history
- `/race/`: the top 10 by daily emission as a moving race
- `/halving/`: the date worked out in two ways, all steps and the calculation

 News are in the "What's new" block and in the feed `/feed.xml`.

## Principles

- **A gap rather than an estimate.** A missing value reads "no data" or "—". Where something is estimated or projected, the page says so.
- **Real data time.** Each time on the page is the time of the source, not the time of the request.
- **Not financial advice.** Rankings and projections describe data; they are no recommendation.

## Halving estimate

Bittensor halves at supply thresholds (10.5M, 15.75M, 18.375M TAO …), not at fixed dates. The estimate divides the TAO still missing by the measured emission per day:

- The current emission comes from on-chain issuance (7-day average close to the event, 30-day average far away). It already contains every halving that has happened.
- Each further threshold uses half of the emission of the one before.
- In the first days after a halving the averages still contain the time before it; until they are clean, the last emission before the halving is halved instead ("Doug's Cheat", named after Doug from Taostats, who described the idea).

The first halving happened on December 15, 2025 at 13:31 UTC, in the minute the page had shown beforehand. Details, fields and limits: [`docs/HALVING_ESTIMATES.md`](docs/HALVING_ESTIMATES.md).

## Dreier TAO Score

A score from 0 to 100 for how widely the network is spread: wallets 30 %, validators 30 %, subnets 40 %. It uses the Nakamoto coefficient (how few entities hold more than half), the Gini index and the HHI. Below 40 reads critical, 40 to 60 low, 60 to 80 moderate, from 80 high.

Version 2.0 is experimental and separates technical control (exchanges among the top wallets, top 10 validators) from economic ownership (wallet distribution, subnets, stake spread). A network can be widely owned and still be controlled by few.

## Installation

```bash
git clone https://github.com/maxim91136/bittensor-labs.git
cd bittensor-labs
```

The site is static (no build step, no `package.json`). The `/api/*` endpoints are Cloudflare Pages Functions in `functions/` and only run on Cloudflare, not locally.

## Usage

```bash
python3 -m http.server 3000
```

Then open [http://localhost:3000](http://localhost:3000) in your browser. Without the Pages Functions the live data panels stay empty locally.

## Contributing

Pull requests and issues are welcome!

## CI & Releases

This repository uses a release script for consistent releases:

```bash
# 1. Update VERSION file with new version
# 2. Add entry to CHANGELOG.md
# 3. Run the release script
./scripts/release.sh
```

The script automatically:
- Updates `README.md` with the version from `VERSION`
- Commits changes and pushes to main
- Creates a git tag
- Creates a GitHub Release with commit list

For debugging in the client, set `window._debug = true` in the browser console to get debug logs about halving calculation and fallback behavior.

## License

Code: MIT ([`LICENSE`](LICENSE)). Method, texts and own data, including the Dreier TAO Score: CC BY 4.0, credit "Dreier TAO Score by Steve Dreier (Dreier Labs), bittensor-labs.com, CC BY 4.0". Details and exceptions in [`LIZENZ.md`](LIZENZ.md).

## Contact

For questions or feedback, please open an [Issue](https://github.com/maxim91136/bittensor-labs/issues) or submit a Pull Request on GitHub.

## Disclaimer & Data Sources

This terminal is an independent, community-run project provided for informational purposes only and is not affiliated with, endorsed by, or certified by the Opentensor Foundation.

### Data Sources (9)

| Source | Data Provided | Update Frequency |
|--------|---------------|------------------|
| **Bittensor SDK** | On-chain data: subnets, validators, neurons, issuance, block height | Every 10 min |
| **Taostats** | Supply, validators, wallets, subnets, price history, candles, volume | Every 10 min |
| **Coin Metrics** (Community Data, CC BY-NC 4.0) | BTC, ETH and SOL prices for the comparison lines | With the price history |
| **CoinGecko** | Fallback price data | On-demand |
| **CoinMarketCap** | Fear & Greed Index (current), global metrics, BTC dominance | Hourly |
| **Alternative.me** | Fear & Greed historical (yesterday, week, month) | Daily |
| **DexScreener** | wTAO DEX pairs, liquidity, trading volume | Every 15 min |
| **Ethereum (Uniswap wTAO/USDC pool)** | TAO price when the stored one is older than 15 minutes, read through PublicNode | Every minute |
| **European Central Bank** | Euro reference rate | Every working day |

### Legal

- **Not financial advice**: This project is not financial, legal, or investment advice. Always verify critical information using authoritative sources and consult a professional before acting on any data shown here.
- **No warranty**: All data is provided "as-is" without warranty of any kind; the project maintainer disclaims liability for losses resulting from the use of this site.
- **Privacy**: This site uses Cloudflare for security and performance; personal data is not stored by the project unless explicitly submitted by you.
- **Trademarks**: "Bittensor", "TAO" and other asset names are trademarks of their respective owners and are used for identification only.
- **Rate limits**: Third-party APIs may be subject to rate limits; data may be temporarily unavailable.

### Community

- **Reddit**: [u/WrongdoerSweet3851](https://reddit.com/u/WrongdoerSweet3851)
- **Discord**: STRM1109

### Special Thanks

**Doug from Taostats** - For pioneering the "Doug's Cheat" methodology and providing invaluable insights into halving projection accuracy. The world's first implementation of real pre-halving emission tracking is built on his brilliant work.

## Docs

Detailed documentation for issuance history and halving projections lives under the `docs/` folder:

- `docs/README.md` — index of available docs about issuance history and halving projections.
- `docs/HALVING_ESTIMATES.md` — **Complete specification** for Doug's Cheat + Triple-Precision GPS methodology, field-level docs for `halving_estimates`, `emission_used`, `step`, GPS metadata, and projection confidence.
- `docs/ISSUANCE_HISTORY_README.md` — operational notes about how issuance snapshots are collected and stored in Cloudflare KV.

Visit the `docs/` directory for more details on using the network API and interpreting projection results.

## Deployment (Cloudflare Pages)

The site is delivered as a Cloudflare Pages project. Static files come from the repository root, the API endpoints from `functions/`. Data is written to Cloudflare KV by the scheduled GitHub Actions workflows in `.github/workflows/`.

## Automated Backups — `issuance_history`

Brief: The repository runs a scheduled, opt-in job that collects the `issuance_history` value from Cloudflare Workers KV and stores a timestamped copy. This job runs every 6 hours and can optionally upload the snapshot to an R2 bucket.

- What is backed up: the `issuance_history` KV value, written as `issuance_history-YYYYMMDDTHHMMSSZ.json`.
- Schedule: every 6 hours (GitHub Actions cron). The workflow also supports manual runs via the Actions UI.
- Upload: uploads to R2 are strictly opt-in. To enable uploading set `ENABLE_R2=true` and provide the following repository secrets (see below).

Required repository secrets for backups
- `CF_ACCOUNT_ID` — Cloudflare account id (used to read KV)
- `CF_API_TOKEN` — Cloudflare API token with KV read rights
- `CF_METRICS_NAMESPACE_ID` — KV namespace id where `issuance_history` lives

Optional (for R2 uploads; only required if `ENABLE_R2=true`)
- `ENABLE_R2` = `true` to enable uploads (string `true`)
- `R2_ENDPOINT` — S3-compatible endpoint URL for your R2 account
- `R2_BUCKET` — R2 bucket name
- `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` — R2 access credentials
- `R2_PREFIX` — optional path prefix for uploaded objects

How to test (manual run)

```bash
# trigger a manual run
gh workflow run backup-issuance-history-r2.yml --ref main

# then stream logs
gh run list --workflow backup-issuance-history-r2.yml --limit 5
gh run view <run-id> --log
```

Behavior: If R2 secrets are not provided or `ENABLE_R2` is not `true`, the workflow will still fetch `issuance_history` and write a local timestamped file, but it will skip any upload.

### Taostats (price & volume) history backup

- Price and `volume_24h` snapshots are now collected into a separate `taostats_history` JSON and stored in Cloudflare Workers KV under the key `taostats_history`.
 - The `publish-taostats` workflow appends to `taostats_history.json` and writes it to KV on every run (defaults to every 10 minutes).
 - Note: The workflow now writes `taostats_history` directly to Cloudflare KV (PUT), so a dedicated write-appending Worker is optional; if you prefer server-side appends, you can deploy the `taostats_history` Worker and configure `CF_WORKER_URL` in secrets.
 - Note: The workflow will attempt to append via a deployed `taostats_history` Worker (preferred) if `CF_WORKER_URL` is set, otherwise it will fall back to direct KV PUT/merge. If you deploy the Worker and want server-side appends, set these repo secrets:
	 - `CF_WORKER_URL` (e.g., https://bittensor-taostats.<xxx>.workers.dev)
	 - `CF_WORKER_WRITE_TOKEN` (optional): The write token if configured in the Worker `HISTORY_WRITE_TOKEN`. If not provided, the workflow will POST without a token (Worker must allow unauthenticated writes).
	 - `ALLOW_KV_PUT_FALLBACK` (optional): set to `true` to allow client-side PUT fallback if the Worker POST fails (default: false). If you want strict server-only appends, do not set this or set to `false`.
- A new scheduled workflow `backup-taostats-r2` runs every 3 hours and will fetch `taostats_history` from KV and upload a timestamped copy to R2. To enable the R2 upload set `ENABLE_R2=true` and the R2 credentials mentioned above.
 - A new per-run archival step in the `publish-taostats` workflow optionally uploads a timestamped entry to R2 for each fetch (if `ENABLE_R2=true`), so as much history as possible is retained in R2 while keeping the recent history compact in KV. This ensures the terminal can display long-term history later even if KV has size limits.
 - (Previously) A daily consolidation job aggregated `taostats_entry-` files into daily files. Consolidation has now been removed.
- The history file stores a compact array of entries: `{ _timestamp, price, volume_24h }`. The collector keeps a bounded number of entries (default 10,000) which can be adjusted with `HISTORY_MAX_ENTRIES` environment variable.

### Cloudflare Worker & KV setup (if starting from scratch)

If you don't have a Cloudflare Worker or KV namespace set up, follow these steps to create one and enable the `taostats_history` endpoint used by the workflows:

1. Create a KV namespace (via the dashboard or Wrangler):

	 Using Wrangler:
	 ```bash
	 wrangler login
	 wrangler kv:namespace create "metrics_kv" --binding METRICS_KV
	 ```

	 Or via the API (requires `CF_API_TOKEN` and `CF_ACCOUNT_ID`):
	 ```bash
	 curl -s -X POST "https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT_ID}/storage/kv/namespaces" \
		 -H "Authorization: Bearer ${CF_API_TOKEN}" \
		 -H "Content-Type: application/json" \
		 --data '{"title":"metrics_kv"}'
	 ```

	 The response will include an `id` — set that as `CF_METRICS_NAMESPACE_ID` (or `CF_KV_NAMESPACE_ID`) in your repository secrets.

2. Deploy or add a Worker to serve the `taostats_history` endpoint. A simple Worker can be implemented using the KV binding from step 1 and exposing this route:

	 - GET `/api/taostats_history` -> return `TAO_STATS_KV.get("taostats_history")`
	 - PUT `/api/taostats_history` -> `TAO_STATS_KV.put("taostats_history", body)` (if you want writes through a Worker)

	 Bind the KV namespace in `wrangler.toml` or the dashboard for the Worker to use (avoid naming collision).

3. Validate KV access & API setup (manual quick test):

	 - Check account id is correct:
		 ```bash
		 curl -s -H "Authorization: Bearer ${CF_API_TOKEN}" "https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT_ID}" | jq .
		 ```
	 - Check KV namespace exists:
		 ```bash
		 curl -s -H "Authorization: Bearer ${CF_API_TOKEN}" "https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT_ID}/storage/kv/namespaces/${CF_KV_NAMESPACE_ID}" | jq .
		 ```
		 If this returns `404` or `No route for that URI`, verify your `CF_ACCOUNT_ID` / `CF_KV_NAMESPACE_ID` are correct and that the `CF_API_TOKEN` was created under the same Cloudflare account.

4. Set these as repository secrets: `CF_API_TOKEN`, `CF_ACCOUNT_ID`, `CF_METRICS_NAMESPACE_ID` (or `CF_KV_NAMESPACE_ID`). The workflows use those to write to KV.

Notes:
 - If historical data is expected to be present in KV already, a merge strategy could be implemented (fetch and merge arrays) before overwriting the `taostats_history` key. Currently the `publish-taostats` workflow POSTs the latest entry to the Worker (worker appends server-side) and then downloads the merged history back. The workflow performs a pre/post GET check when `CF_WORKER_URL` is set, and will fail if the history count does not increase after the POST — this helps detect route/permission issues before any direct PUT would run.
 - If you are starting from scratch (no existing KV entries), the current workflow will create new `taostats_history` payloads and write them to the KV key on the first run.


## Tests

All tests run without network access.

```bash
python3 -m unittest discover -s tests          # data scripts in .github/scripts
for t in tests/*.test.*js; do node --test "$t"; done   # page modules and API functions
```
