#!/usr/bin/env python3
"""
Fetch TAO price history from Taostats API for chart display.
Stores multiple timeframes: 7d, 30d, 60d, 90d, 365d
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
# Fallback when Taostats refuses (e.g. 410 Gone): public market-data mirror of Binance, no key needed
BINANCE_KLINES_URL = "https://data-api.binance.vision/api/v3/klines"


def fetch_price_history_binance(days: int):
    """Fallback: TAOUSDT klines from Binance. Hourly for <= 3 days, daily otherwise.
    Returns [[timestamp_ms, close_price], ...] ascending, same shape as the Taostats functions."""
    interval = "1h" if days <= 3 else "1d"
    limit = days * 24 if days <= 3 else days
    try:
        resp = requests.get(BINANCE_KLINES_URL, params={"symbol": "TAOUSDT", "interval": interval, "limit": min(limit, 1000)}, timeout=30)
        resp.raise_for_status()
        klines = resp.json()
        chart_data = [[int(k[0]), float(k[4])] for k in klines]
        chart_data.sort(key=lambda x: x[0])
        print(f"✅ Binance fallback: {len(chart_data)} points for {days}d", file=sys.stderr)
        return chart_data or None
    except Exception as e:
        print(f"❌ Binance fallback failed for {days}d: {e}", file=sys.stderr)
        return None


CANDLES = {}


def fetch_compare_series(symbol: str, days: int):
    """Close prices of a comparison coin (BTC/ETH/SOL vs USDT) from Binance public klines."""
    interval = "1h" if days <= 7 else "1d"
    limit = days * 24 if days <= 7 else days
    for base in ("https://data-api.binance.vision/api/v3/klines", "https://api.binance.com/api/v3/klines"):
        try:
            resp = requests.get(base, params={"symbol": symbol, "interval": interval, "limit": min(limit, 1000)}, timeout=30)
            resp.raise_for_status()
            rows = resp.json()
            if rows:
                return [[int(k[0]), float(k[4])] for k in rows]
        except Exception as e:
            print(f"⚠️ compare {symbol} {days}d via {base}: {e}", file=sys.stderr)
    return None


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


def fetch_price_history_ohlc(days: int):
    """Fetch price history using OHLC endpoint (daily candles)."""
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
    
    all_data = []
    page = 1
    
    try:
        while True:
            url = f"{TAOSTATS_OHLC_URL}?asset=tao&period=1d&timestamp_start={start_ts}&timestamp_end={end_ts}&limit=200&page={page}"
            resp = requests.get(url, headers=headers, timeout=30)
            resp.raise_for_status()
            data = resp.json()
            
            if not data.get("data"):
                break
                
            all_data.extend(data["data"])
            
            # Check for next page
            pagination = data.get("pagination", {})
            if pagination.get("next_page"):
                page = pagination["next_page"]
            else:
                break
        
        if not all_data:
            print(f"❌ No OHLC data for {days}d", file=sys.stderr)
            return None
        
        # Convert to chart format: [[timestamp_ms, close_price], ...]
        # Sort by timestamp ascending (oldest first)
        chart_data = []
        for item in all_data:
            ts = item.get("timestamp")
            close = item.get("close")
            if ts and close:
                # Parse timestamp and convert to milliseconds
                try:
                    dt = datetime.fromisoformat(ts.replace("Z", "+00:00"))
                    ts_ms = int(dt.timestamp() * 1000)
                    chart_data.append([ts_ms, float(close)])
                except Exception as e:
                    print(f"⚠️ Failed to parse timestamp {ts}: {e}", file=sys.stderr)
        
        # Sort ascending by timestamp
        chart_data.sort(key=lambda x: x[0])
        CANDLES[str(days)] = sorted((c for c in map(_candle, all_data) if c), key=lambda c: c["x"])
        
        print(f"✅ Fetched {len(chart_data)} OHLC points for {days}d", file=sys.stderr)
        return chart_data
        
    except Exception as e:
        print(f"❌ OHLC fetch failed for {days}d: {e}", file=sys.stderr)
        return None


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


def main():
    """Fetch all timeframes and save to JSON."""
    
    # Define timeframes to fetch
    timeframes = {
        "1": 1,
        "3": 3,
        "7": 7,
        "30": 30,
        "60": 60,
        "90": 90,
        "365": 365
    }
    
    result = {
        "_source": "taostats",
        "_timestamp": datetime.now(timezone.utc).isoformat(),
        "data": {}
    }
    sources = set()
    
    for key, days in timeframes.items():
        print(f"📊 Fetching {days}d price history...", file=sys.stderr)
        time.sleep(5)  # stay below the Taostats rate limit (a burst caused HTTP 429 on the 365d call)
        
        # Use detailed history for short timeframes, OHLC for longer ones
        if days <= 3:
            # For 1-3 days, use hourly data from detailed endpoint
            data = fetch_price_history_detailed(days)
        else:
            # For longer timeframes, daily OHLC is sufficient
            data = fetch_price_history_ohlc(days)
        
        if data:
            sources.add("taostats")
        else:
            data = fetch_price_history_binance(days)
            if data:
                sources.add("binance")

        if days <= 7 and TAOSTATS_API_KEY:
            time.sleep(3)
            candles = fetch_candles(days, "1h")
            if candles:
                CANDLES[key] = candles

        if data:
            result["data"][key] = data
        else:
            print(f"⚠️ No data for {key}d timeframe", file=sys.stderr)
    
    if not result["data"]:
        print("❌ No price history data fetched", file=sys.stderr)
        sys.exit(1)
    
    result["_source"] = "+".join(sorted(sources)) or "taostats"
    # Comparison coins for the TAO-vs-BTC/ETH/SOL chart (served from our own API, no live upstream calls)
    compare = {}
    for coin, symbol in (("btc", "BTCUSDT"), ("eth", "ETHUSDT"), ("sol", "SOLUSDT")):
        for key, days in timeframes.items():
            series = fetch_compare_series(symbol, days)
            if series:
                compare.setdefault(coin, {})[key] = series
    result["compare"] = compare
    print(f"✅ Compare series: { {c: len(v) for c, v in compare.items()} }", file=sys.stderr)

    # Candles (open/high/low/close + volume) for the candle/volume chart modes
    result["ohlcv"] = {k: v for k, v in CANDLES.items() if v}

    # Save to file
    output_file = "price_history.json"
    with open(output_file, "w") as f:
        json.dump(result, f, indent=2)
    
    print(f"✅ Price history written to {output_file}", file=sys.stderr)
    
    # Print summary
    for key, data in result["data"].items():
        print(f"  {key}d: {len(data)} points", file=sys.stderr)
    
    # Output JSON to stdout for workflow
    print(json.dumps(result))


if __name__ == "__main__":
    main()
