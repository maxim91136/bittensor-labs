# Issuance History & Emission Metrics

This file documents the collection and usage of the `issuance_history` Cloudflare KV key.

- The scheduled job `.github/workflows/publish-network.yml` runs on a schedule and executes the `fetch_network.py` script.
- `fetch_network.py` reads the existing `issuance_history` key from Cloudflare KV to append a new snapshot instead of overwriting the history.
- If the `issuance_history` key does not exist (404), a new history starts.
- If a KV READ fails (403 or network error), the script will omit writing the local `issuance_history.json` to prevent accidental overwrites.
- The script computes emission metrics (emission_daily, emission_7d, emission_30d) using normalized per-interval deltas and winsorized mean to smooth spikes.

Testing & Local Tools
Local testing is supported via the `fetch_network.py` script and cloud KV reads.
  

Security Notes
- The Cloudflare token used by the CI (`CF_API_TOKEN`) must have **both** read and write permissions for the KV namespace to allow the script to append snapshots safely.
- If you need to backfill historical issuance data for testing, perform a controlled PUT to the `issuance_history` KV key.
