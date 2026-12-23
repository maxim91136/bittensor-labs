#!/usr/bin/env python3
"""
Fetch TAO price history from Taostats API for chart display.
Stores 1 day to the whole stored history (max), and BTC, ETH and SOL from Coin Metrics for comparison.
"""

import os
import sys
import json
import time
import requests
from datetime import datetime, timezone, timedelta

TAOSTATS_API_KEY = os.getenv("TAOSTATS_API_KEY")
# OHLC endpoint for daily candles - better for longer timeframes
TAOSTATS_OHLC_URL = "https://api.taostats.io/v1/price/ohlc"
# History endpoint for detailed data
TAOSTATS_HISTORY_URL = "https://api.taostats.io/v1/price/history"
# BTC, ETH and SOL for the comparison lines: Coin Metrics Community Data (CC BY-NC 4.0), no key needed
COINMETRICS_URL = "https://community-api.coinmetrics.io/v4/timeseries/asset-metrics"
HISTORY_DAYS = 1000
DAY_MS = 86_400_000


def fetch_coinmetrics(coin: str, metric: str, frequency: str):
    """[[timestamp_ms, price], ...] ascending; empty when the source does not answer."""
    try:
        resp = requests.get(COINMETRICS_URL, params={"assets": coin, "metrics": metric, "frequency": frequency,
                                                     "page_size": HISTORY_DAYS, "paging_from": "end"}, timeout=30)
        resp.raise_for_status()
        rows = [(r["time"][:19], r.get(metric)) for r in resp.json().get("data") or []]
        return sorted([int(datetime.fromisoformat(t + "+00:00").timestamp() * 1000), float(v)] for t, v in rows if v)
    except Exception as e:
        print(f"⚠️ compare {coin} {metric}: {e}", file=sys.stderr)
        return []


def fetch_compare(coin: str, timeframes: dict):
    """All ranges of a comparison coin: hourly up to 7 days, daily closes beyond.
    A daily value carries the start of its day, like the daily candles of TAO; the running day gets the latest hourly value."""
    hourly = fetch_coinmetrics(coin, "ReferenceRateUSD", "1h")
    daily = fetch_coinmetrics(coin, "PriceUSD", "1d")
    if hourly and daily:
        today = hourly[-1][0] - hourly[-1][0] % DAY_MS
        if today - daily[-1][0] == DAY_MS:
            daily.append([today, hourly[-1][1]])
    out = {key: last_days(hourly if days <= 7 else daily, days) for key, days in timeframes.items()}
    return {key: series for key, series in out.items() if series}


def last_days(series, days: int):
    """The part of a series that reaches back `days` days from its last point."""
    return [p for p in series if p[0] >= series[-1][0] - days * DAY_MS]


def _candle(item):
    """Taostats OHLC item -> chart candle (ts in ms, volume = rolling 24h volume at candle end)."""
    try:
        dt = datetime.fromisoformat(item["timestamp"].replace("Z", "+00:00"))
        return {"x": int(dt.timestamp() * 1000), "o": float(item["open"]), "h": float(item["high"]),
                "l": float(item["low"]), "c": float(item["close"]), "v": float(item.get("volume_24h") or 0)}
    except Exception:
        return None


def fetch_candles(days: int, period: str):
    """Fetch OHLC candles (period 1h or 1d) for the last `days` days, paged (max 200 per page)."""
    headers = {"accept": "application/json", "Authorization": TAOSTATS_API_KEY}
    now = datetime.now(timezone.utc)
    start_ts = int((now - timedelta(days=days)).timestamp())
    end_ts = int(now.timestamp())
    rows, page = [], 1
    try:
        while page <= 10:
            url = f"{TAOSTATS_OHLC_URL}?asset=tao&period={period}&timestamp_start={start_ts}&timestamp_end={end_ts}&limit=200&page={page}"
            resp = requests.get(url, headers=headers, timeout=30)
            resp.raise_for_status()
            data = resp.json()
            rows.extend(data.get("data") or [])
            page = (data.get("pagination") or {}).get("next_page")
            if not page:
                break
            time.sleep(2)
    except Exception as e:
        print(f"❌ Candle fetch failed for {days}d: {e}", file=sys.stderr)
        return None
    out = sorted((c for c in map(_candle, rows) if c), key=lambda c: c["x"])
    print(f"✅ Fetched {len(out)} {period} candles for {days}d", file=sys.stderr)
    return out or None


def fetch_price_history_detailed(days: int, limit: int = 200):
    """Fetch price history using detailed history endpoint (for shorter timeframes)."""
    if not TAOSTATS_API_KEY:
        print("❌ TAOSTATS_API_KEY not set", file=sys.stderr)
        return None
    
    headers = {
        "accept": "application/json",
        "Authorization": TAOSTATS_API_KEY
    }
    
    # Calculate timestamp range
    now = datetime.now(timezone.utc)
    start_ts = int((now - timedelta(days=days)).timestamp())
    end_ts = int(now.timestamp())
    
    try:
        # Taostats delivers 15-minute points (96/day); page through the whole window (max 200 per page).
        rows = []
        page = 1
        while page <= 10:
            url = f"{TAOSTATS_HISTORY_URL}?asset=tao&timestamp_start={start_ts}&timestamp_end={end_ts}&limit=200&page={page}"
            resp = requests.get(url, headers=headers, timeout=30)
            resp.raise_for_status()
            data = resp.json()
            rows.extend(data.get("data") or [])
            next_page = (data.get("pagination") or {}).get("next_page")
            if not next_page:
                break
            page = next_page
            time.sleep(2)

        if not rows:
            print(f"❌ No history data for {days}d", file=sys.stderr)
            return None

        # Convert to chart format
        chart_data = []
        for item in rows:
            ts = item.get("created_at") or item.get("timestamp")
            price = item.get("price")
            if ts and price:
                try:
                    dt = datetime.fromisoformat(ts.replace("Z", "+00:00"))
                    ts_ms = int(dt.timestamp() * 1000)
                    chart_data.append([ts_ms, float(price)])
                except Exception as e:
                    print(f"⚠️ Failed to parse timestamp {ts}: {e}", file=sys.stderr)
        
        # Sort ascending by timestamp
        chart_data.sort(key=lambda x: x[0])
        
        print(f"✅ Fetched {len(chart_data)} detailed points for {days}d", file=sys.stderr)
        return chart_data
        
    except Exception as e:
        print(f"❌ Detailed fetch failed for {days}d: {e}", file=sys.stderr)
        return None


def closes(candles):
    return [[c["x"], c["c"]] for c in candles]


def main():
    """Fetch all timeframes and save to JSON."""
    timeframes = {"1": 1, "3": 3, "7": 7, "30": 30, "60": 60, "90": 90, "365": 365, "max": HISTORY_DAYS}

    # Without the daily candles nothing is written: the stored history stays as it is
    daily = fetch_candles(HISTORY_DAYS, "1d") or fetch_candles(365, "1d")
    if not daily:
        print("❌ No daily candles, stored history stays", file=sys.stderr)
        sys.exit(1)
    time.sleep(5)  # stay below the Taostats rate limit
    hourly = fetch_candles(7, "1h")

    data, ohlcv = {}, {}
    for key, days in timeframes.items():
        source = (hourly or daily) if days <= 7 else daily
        ohlcv[key] = [c for c in source if c["x"] >= source[-1]["x"] - days * DAY_MS]
        data[key] = closes(ohlcv[key])
        if days <= 3:
            time.sleep(5)
            data[key] = fetch_price_history_detailed(days) or data[key]

    compare = {coin: fetch_compare(coin, timeframes) for coin in ("btc", "eth", "sol")}
    result = {
        "_source": "taostats",
        "_timestamp": datetime.now(timezone.utc).isoformat(),
        "data": data,
        "compare": {coin: series for coin, series in compare.items() if series},
        "ohlcv": ohlcv,
    }
    for key, series in data.items():
        print(f"  {key}: {len(series)} points", file=sys.stderr)
    print(f"✅ Compare series: { {c: len(v) for c, v in result['compare'].items()} }", file=sys.stderr)
    print(json.dumps(result))


if __name__ == "__main__":
    main()
