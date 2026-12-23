#!/usr/bin/env python3
"""
Calculate Network Decentralization Score for Bittensor.

Reads existing KV data (distribution, validators, subnets) and computes:
- Gini coefficients (wealth inequality)
- Nakamoto coefficients (min entities for 51% control)
- Concentration metrics (Top 10, Top 100)
- Composite decentralization score

Stores:
- Current score in KV (fast access)
- Last 365 days in KV history
- Daily snapshots in R2 (unlimited archival)

No additional API calls needed - uses cached KV data.
"""

import os
import sys
import json
import urllib.request
import urllib.error
from datetime import datetime, timezone
from typing import List, Dict, Optional


class KvReadError(Exception):
    """The value may exist, but it could not be read (timeout, 5xx, broken JSON)."""


def get_from_kv(account: str, token: str, namespace: str, key: str, strict: bool = False) -> Optional[Dict]:
    """Fetch a value from Cloudflare KV. strict=True raises KvReadError on anything but a clean 404."""
    url = f'https://api.cloudflare.com/client/v4/accounts/{account}/storage/kv/namespaces/{namespace}/values/{key}'
    req = urllib.request.Request(url, method='GET', headers={
        'Authorization': f'Bearer {token}',
        'Accept': 'application/json'
    })
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:  # nosec B310  # feste https-Adresse im Code
            if resp.status == 200:
                return json.loads(resp.read())
    except Exception as e:
        print(f"⚠️ Failed to fetch {key} from KV: {e}", file=sys.stderr)
        if strict and getattr(e, 'code', None) != 404:
            raise KvReadError(f"{key}: {e}") from e
    return None


def save_daily(account: str, token: str, namespace: str, key: str, entry: Dict, now_iso: str, source: str) -> int:
    """Add today's entry to a daily history (365 days) and store it. Returns the number of entries.

    If the stored history cannot be read, nothing is written: a failed read must never
    replace a year of history with a single day. Returns 0 in that case.
    """
    try:
        history = get_from_kv(account, token, namespace, key, strict=True) or {"entries": []}
    except KvReadError as e:
        print(f"❌ {key} not changed: reading the stored history failed ({e})", file=sys.stderr)
        return 0
    entries = [e for e in history.get("entries", []) if e.get("date") != entry["date"]] + [entry]
    entries = sorted(entries, key=lambda x: x.get("date", ""), reverse=True)[:365]
    data = {"entries": entries, "last_updated": now_iso, "_source": source}
    put_to_kv(account, token, namespace, key, json.dumps(data).encode('utf-8'))
    return len(entries)


def put_to_kv(account: str, token: str, namespace: str, key: str, data: bytes) -> bool:
    """Store a value in Cloudflare KV."""
    url = f'https://api.cloudflare.com/client/v4/accounts/{account}/storage/kv/namespaces/{namespace}/values/{key}'
    req = urllib.request.Request(url, data=data, method='PUT', headers={
        'Authorization': f'Bearer {token}',
        'Content-Type': 'application/json'
    })
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:  # nosec B310  # feste https-Adresse im Code
            if resp.status in (200, 201):
                print(f"✅ KV PUT OK ({key})")
                return True
    except Exception as e:
        print(f"⚠️ KV PUT failed: {e}", file=sys.stderr)
    return False


def put_to_r2(account: str, token: str, bucket: str, key: str, data: bytes) -> bool:
    """
    Store a file in Cloudflare R2 bucket.

    Uses S3-compatible API via Cloudflare's API gateway.
    Path structure: decentralization/YYYY/MM/DD.json
    """
    url = f'https://api.cloudflare.com/client/v4/accounts/{account}/r2/buckets/{bucket}/objects/{key}'
    req = urllib.request.Request(url, data=data, method='PUT', headers={
        'Authorization': f'Bearer {token}',
        'Content-Type': 'application/json'
    })
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:  # nosec B310  # feste https-Adresse im Code
            if resp.status in (200, 201):
                print(f"✅ R2 PUT OK ({key})")
                return True
    except Exception as e:
        print(f"⚠️ R2 PUT failed: {e}", file=sys.stderr)
    return False


def calculate_gini(values: List[float]) -> float:
    """
    Calculate Gini coefficient (0 = perfect equality, 1 = maximum inequality).

    Formula: G = (2 * sum(i * x_i)) / (n * sum(x_i)) - (n + 1) / n
    Where values are sorted ascending and i is 1-indexed.
    """
    if not values or len(values) < 2:
        return 0.0

    sorted_values = sorted(values)
    n = len(sorted_values)
    total = sum(sorted_values)

    if total == 0:
        return 0.0

    # Calculate using the standard formula
    cumsum = sum((i + 1) * v for i, v in enumerate(sorted_values))
    gini = (2 * cumsum) / (n * total) - (n + 1) / n

    return round(max(0.0, min(1.0, gini)), 4)


def calculate_nakamoto(values: List[float], threshold: float = 0.51, total: float = None) -> int:
    """
    Calculate Nakamoto coefficient - minimum entities to control threshold (default 51%).

    Returns the count of top entities needed to exceed the threshold.

    Args:
        values: List of stakes/shares (will be sorted descending)
        threshold: Control threshold (default 0.51 = 51%)
        total: Optional total to calculate against. If None, uses sum(values).
               IMPORTANT: For validators, pass actual total_stake, not just sum of top N!
    """
    if not values:
        return 0

    sorted_desc = sorted(values, reverse=True)

    # Use provided total, or fall back to sum of values
    if total is None or total <= 0:
        total = sum(sorted_desc)

    if total == 0:
        return len(sorted_desc)

    cumulative = 0.0
    for i, v in enumerate(sorted_desc):
        cumulative += v
        if cumulative / total >= threshold:
            return i + 1

    return len(sorted_desc)


def calculate_hhi(shares: List[float]) -> float:
    """
    Calculate Herfindahl-Hirschman Index (HHI).

    HHI = sum(s_i^2) where s_i is market share (0-1)
    Range: 1/n (perfect competition) to 1 (monopoly)

    For decentralization: lower is better.
    """
    if not shares:
        return 1.0

    # Normalize to ensure shares sum to 1
    total = sum(shares)
    if total == 0:
        return 1.0

    normalized = [s / total for s in shares]
    hhi = sum(s ** 2 for s in normalized)

    return round(hhi, 6)


def calculate_top_concentration(values: List[float], top_n: int = 10) -> float:
    """
    Calculate what percentage of total is held by top N entities.
    """
    if not values:
        return 0.0

    sorted_desc = sorted(values, reverse=True)
    total = sum(sorted_desc)

    if total == 0:
        return 0.0

    top_sum = sum(sorted_desc[:top_n])
    return round(top_sum / total, 4)


def score_from_gini(gini: float) -> float:
    """
    Convert Gini to a 0-100 score (higher = more decentralized).

    Gini 0 = perfect equality = score 100
    Gini 1 = complete inequality = score 0
    """
    return round((1 - gini) * 100, 1)


def score_from_nakamoto(nakamoto: int, max_good: int = 100) -> float:
    """
    Convert Nakamoto coefficient to 0-100 score.

    More entities needed for 51% = more decentralized = higher score.
    We consider 100+ entities for 51% as excellent (score 100).
    """
    if nakamoto >= max_good:
        return 100.0
    return round((nakamoto / max_good) * 100, 1)


def score_from_hhi(hhi: float) -> float:
    """
    Convert HHI to 0-100 score.

    HHI close to 0 = very distributed = score 100
    HHI close to 1 = monopoly = score 0
    """
    return round((1 - hhi) * 100, 1)


def analyze_wallets(distribution_data: Dict) -> Dict:
    """Analyze wallet distribution for decentralization metrics."""

    # We don't have raw balances in KV, but we have percentile thresholds
    # For Gini/Nakamoto we'd need the actual balance list
    # Let's use what we have: brackets and percentiles

    result = {
        "source": "distribution",
        "sample_size": distribution_data.get("sample_size", 0),
        "total_wallets": distribution_data.get("total_wallets", 0),
    }

    # Extract percentile data
    percentiles = distribution_data.get("percentiles", {})
    brackets = distribution_data.get("brackets", {})

    # Top 1% threshold gives us concentration insight
    top_1_data = percentiles.get("1", {})
    top_1_threshold = top_1_data.get("threshold", 0)
    top_1_count = top_1_data.get("wallet_count", 0)

    result["top_1_percent"] = {
        "threshold_tao": top_1_threshold,
        "wallet_count": top_1_count
    }

    # Calculate concentration from brackets
    # >10k TAO wallets
    bracket_10k = brackets.get("10000", {})
    whale_count = bracket_10k.get("count", 0)
    whale_pct = bracket_10k.get("percentage", 0)

    result["whales_10k_plus"] = {
        "count": whale_count,
        "percentage": whale_pct
    }

    if bracket_10k.get("percentage") is None:
        result["wallet_score"] = None  # no data, no score
        return result

    # Estimate a "wallet concentration score" based on available data
    # Lower whale concentration = more decentralized
    # If 0.07% hold >10k TAO, that's fairly concentrated
    # Score: 100 - (whale_pct * 100) with some scaling
    whale_score = max(0, 100 - (whale_pct * 50))  # Scale: 2% whales = 0 score
    result["wallet_score"] = round(whale_score, 1)

    return result


def analyze_validators(validator_data: Dict) -> Dict:
    """Analyze validator stake distribution for decentralization metrics."""

    validators = validator_data.get("top_validators", [])
    total_stake = validator_data.get("total_stake", 0)
    total_validators = validator_data.get("total_validators", 0)

    result = {
        "source": "validators",
        "total_validators": total_validators,
        "total_stake": total_stake,
    }

    if not validators:
        result["validator_score"] = None  # no data, no score
        return result

    # Extract stakes
    stakes = [v.get("stake", 0) for v in validators if v.get("stake", 0) > 0]

    if stakes:
        # Calculate metrics
        gini = calculate_gini(stakes)
        # IMPORTANT: Use total_stake from API, not just sum of top 100!
        # This gives the TRUE Nakamoto coefficient against all network stake
        nakamoto = calculate_nakamoto(stakes, total=total_stake)

        result["gini"] = gini
        result["nakamoto_coefficient"] = nakamoto

        # Composite validator score (Nakamoto + Gini only)
        gini_score = score_from_gini(gini)
        nakamoto_score = score_from_nakamoto(nakamoto, max_good=50)  # 50 validators for 51% is good

        # Weight: Nakamoto most important (55%), Gini secondary (45%)
        validator_score = (nakamoto_score * 0.55 + gini_score * 0.45)
        result["validator_score"] = round(validator_score, 1)
    else:
        result["validator_score"] = None

    return result


def analyze_subnets(subnet_data: Dict) -> Dict:
    """Analyze subnet emission distribution for decentralization metrics."""

    # SN0 is the root network, not a subnet (it receives no emission, so the score does not change)
    all_subnets = [s for s in subnet_data.get("all_subnets", []) if str(s.get("netuid")) != "0"]
    total_neurons = subnet_data.get("total_neurons", 0)

    result = {
        "source": "subnets",
        "total_subnets": len(all_subnets),
        "total_neurons": total_neurons,
    }

    if not all_subnets:
        result["subnet_score"] = None
        return result

    # Extract emission shares
    emissions = [s.get("estimated_emission_daily", 0) for s in all_subnets if s.get("estimated_emission_daily", 0) > 0]

    if emissions:
        # Calculate HHI for emission distribution
        hhi = calculate_hhi(emissions)
        nakamoto = calculate_nakamoto(emissions)
        top_5_conc = calculate_top_concentration(emissions, 5)

        result["emission_hhi"] = hhi
        result["nakamoto_coefficient"] = nakamoto
        result["top_5_emission_concentration"] = top_5_conc

        # Composite subnet score
        hhi_score = score_from_hhi(hhi)
        nakamoto_score = score_from_nakamoto(nakamoto, max_good=20)  # 20 subnets for 51% is good
        conc_score = (1 - top_5_conc) * 100

        subnet_score = (hhi_score * 0.35 + nakamoto_score * 0.35 + conc_score * 0.30)
        result["subnet_score"] = round(subnet_score, 1)
    else:
        result["subnet_score"] = None

    return result


def calculate_composite_score(wallet_analysis: Dict, validator_analysis: Dict, subnet_analysis: Dict) -> Dict:
    """
    Calculate composite Network Decentralization Score.

    Weights:
    - Wallets: 40% (wealth distribution matters most)
    - Validators: 35% (consensus security)
    - Subnets: 25% (economic activity distribution)
    """

    wallet_score = wallet_analysis["wallet_score"]
    validator_score = validator_analysis["validator_score"]
    subnet_score = subnet_analysis["subnet_score"]

    # Weighting: Subnets are TAO's core differentiator
    composite = (
        wallet_score * 0.30 +
        validator_score * 0.30 +
        subnet_score * 0.40
    )

    # Determine rating
    if composite >= 80:
        rating = "Excellent"
    elif composite >= 65:
        rating = "Good"
    elif composite >= 50:
        rating = "Moderate"
    elif composite >= 35:
        rating = "Concerning"
    else:
        rating = "Poor"

    return {
        "composite_score": round(composite, 1),
        "rating": rating,
        "components": {
            "wallet_score": wallet_score,
            "wallet_weight": 0.30,
            "validator_score": validator_score,
            "validator_weight": 0.30,
            "subnet_score": subnet_score,
            "subnet_weight": 0.40
        }
    }


def calculate_experimental_scores(wallets_data: Dict, validator_data: Dict,
                                   wallet_analysis: Dict, subnet_analysis: Dict) -> Dict:
    """
    Calculate Experimental Decentralization Scores (TDS/EDS/Hybrid).

    MUST match the frontend calculation in topWalletsDisplay.js!

    TDS (Technical Decentralization Score) - Who controls the keys
    - CEX holdings (identified by exchange names: Binance, Coinbase, etc.)
    - Validator concentration (top 10 by stake_share)

    EDS (Economic Decentralization Score) - Who owns the tokens
    - Wallet distribution score (35%)
    - Subnet distribution score (35%)
    - Validator Gini (15%)
    - Validator stake spread (15%)

    Hybrid - Weighted average of TDS and EDS
    """

    # === Calculate CEX Holdings (matching frontend logic) ===
    wallets = wallets_data.get("wallets", [])
    cex_names = ['binance', 'coinbase', 'kraken', 'okx', 'bybit', 'kucoin',
                 'gate.io', 'htx', 'bitfinex', 'crypto.com']

    total_supply_in_wallets = 0
    cex_supply = 0

    for w in wallets:
        balance = w.get("balance_total", 0)
        total_supply_in_wallets += balance

        # Check if wallet is a CEX by identity name
        identity = (w.get("identity") or "").lower()
        if identity and any(cex in identity for cex in cex_names):
            cex_supply += balance

    cex_holdings_percent = None
    if total_supply_in_wallets > 0:
        cex_holdings_percent = (cex_supply / total_supply_in_wallets) * 100

    # === Calculate Validator Top10 concentration (matching frontend logic) ===
    validators = validator_data.get("top_validators", [])
    val_top10_pct = None
    if validators:
        # Sum stake_share of top 10 validators (stake_share is 0-1 scale)
        val_top10_pct = sum(v.get("stake_share", 0) for v in validators[:10])

    # === Get Gini from validators ===
    val_gini = None
    if validators:
        stakes = [v.get("stake", 0) for v in validators if v.get("stake", 0) > 0]
        if stakes:
            val_gini = calculate_gini(stakes)

    # === TDS Calculation (matching frontend) ===
    tds = None

    if cex_holdings_percent is not None or val_top10_pct is not None:
        tds_sum = 0
        tds_weight = 0

        # CEX Holdings: 0% = 100 score, 50%+ = 0 score
        if cex_holdings_percent is not None:
            cex_score = max(0, 100 - (cex_holdings_percent * 2))
            tds_sum += cex_score * 0.5
            tds_weight += 0.5

        # Validator Top10: 0% = 100 score, 100% = 0 score
        if val_top10_pct is not None:
            val_score = max(0, 100 - (val_top10_pct * 100))
            tds_sum += val_score * 0.5
            tds_weight += 0.5

        if tds_weight > 0:
            tds = round(tds_sum / tds_weight)

    # === EDS Calculation (matching frontend) ===
    # Wallets 35% + Subnets 35% + Gini 15% + Spread 15%
    eds = None

    wallet_score = wallet_analysis.get("wallet_score")
    subnet_score = subnet_analysis.get("subnet_score")

    eds_sum = 0
    eds_weight = 0

    if wallet_score is not None:
        eds_sum += wallet_score * 0.35
        eds_weight += 0.35

    if subnet_score is not None:
        eds_sum += subnet_score * 0.35
        eds_weight += 0.35

    if val_gini is not None:
        gini_score = (1 - val_gini) * 100  # Lower gini = higher score
        eds_sum += gini_score * 0.15
        eds_weight += 0.15

    if val_top10_pct is not None:
        spread_score = 100 - (val_top10_pct * 100)
        eds_sum += spread_score * 0.15
        eds_weight += 0.15

    if eds_weight > 0:
        eds = round(eds_sum / eds_weight)

    # === Hybrid Calculation ===
    hybrid = None
    if tds is not None and eds is not None:
        hybrid = round((tds * 0.5) + (eds * 0.5))
    elif tds is not None:
        hybrid = tds
    elif eds is not None:
        hybrid = eds

    return {
        "tds": tds,
        "eds": eds,
        "hybrid": hybrid,
        "components": {
            "cex_holdings_percent": round(cex_holdings_percent, 2) if cex_holdings_percent else None,
            "val_top10_pct": round(val_top10_pct * 100, 2) if val_top10_pct else None,
            "val_gini": round(val_gini, 4) if val_gini else None,
            "wallet_score": wallet_score,
            "subnet_score": subnet_score
        }
    }


def main():
    print("🔍 Bittensor Network Decentralization Score Calculator", file=sys.stderr)
    print("=" * 55, file=sys.stderr)

    # Get KV credentials
    cf_acc = os.getenv('CF_ACCOUNT_ID')
    cf_token = os.getenv('CF_API_TOKEN')
    cf_ns = os.getenv('CF_KV_NAMESPACE_ID') or os.getenv('CF_METRICS_NAMESPACE_ID')

    # R2 archival (optional, opt-in via ENABLE_R2)
    enable_r2 = os.getenv('ENABLE_R2', 'false').lower() == 'true'
    r2_bucket = os.getenv('R2_BUCKET')  # kv-backup bucket

    if not all([cf_acc, cf_token, cf_ns]):
        print("❌ Missing Cloudflare KV credentials", file=sys.stderr)
        sys.exit(1)

    # Fetch existing data from KV
    print("\n📊 Fetching data from KV...", file=sys.stderr)

    distribution_data = get_from_kv(cf_acc, cf_token, cf_ns, 'distribution')
    validator_data = get_from_kv(cf_acc, cf_token, cf_ns, 'top_validators')
    subnet_data = get_from_kv(cf_acc, cf_token, cf_ns, 'top_subnets')
    wallets_data = get_from_kv(cf_acc, cf_token, cf_ns, 'top_wallets')  # For CEX detection

    # Analyze each dimension
    print("\n🔢 Analyzing wallet distribution...", file=sys.stderr)
    wallet_analysis = analyze_wallets(distribution_data or {})
    print(f"   Wallet Score: {wallet_analysis.get('wallet_score', 'N/A')}", file=sys.stderr)

    print("\n🔢 Analyzing validator distribution...", file=sys.stderr)
    validator_analysis = analyze_validators(validator_data or {})
    print(f"   Validator Score: {validator_analysis.get('validator_score', 'N/A')}", file=sys.stderr)
    if validator_analysis.get('gini'):
        print(f"   Gini: {validator_analysis['gini']}, Nakamoto: {validator_analysis.get('nakamoto_coefficient')}", file=sys.stderr)

    print("\n🔢 Analyzing subnet distribution...", file=sys.stderr)
    subnet_analysis = analyze_subnets(subnet_data or {})
    print(f"   Subnet Score: {subnet_analysis.get('subnet_score', 'N/A')}", file=sys.stderr)
    if subnet_analysis.get('emission_hhi'):
        print(f"   HHI: {subnet_analysis['emission_hhi']}, Nakamoto: {subnet_analysis.get('nakamoto_coefficient')}", file=sys.stderr)

    # A missing part is not "average": without all three there is no new score, the last one keeps its time
    missing = [name for name, score in (("wallets", wallet_analysis["wallet_score"]),
                                        ("validators", validator_analysis["validator_score"]),
                                        ("subnets", subnet_analysis["subnet_score"])) if score is None]
    if missing:
        print(f"❌ No score today, no usable data for: {', '.join(missing)}", file=sys.stderr)
        sys.exit(1)

    # Calculate composite score
    print("\n📈 Calculating composite score...", file=sys.stderr)
    composite = calculate_composite_score(wallet_analysis, validator_analysis, subnet_analysis)

    print(f"\n{'='*55}", file=sys.stderr)
    print(f"🎯 Network Decentralization Score: {composite['composite_score']}/100", file=sys.stderr)
    print(f"   Rating: {composite['rating']}", file=sys.stderr)
    print(f"{'='*55}", file=sys.stderr)

    # Calculate experimental scores (TDS/EDS/Hybrid)
    print("\n🧪 Calculating Experimental Scores (Dec 2.0)...", file=sys.stderr)
    exp_scores = calculate_experimental_scores(
        wallets_data or {},
        validator_data or {},
        wallet_analysis,
        subnet_analysis
    )
    print(f"   TDS (Technical): {exp_scores.get('tds', 'N/A')}/100", file=sys.stderr)
    print(f"   EDS (Economic): {exp_scores.get('eds', 'N/A')}/100", file=sys.stderr)
    print(f"   Hybrid: {exp_scores.get('hybrid', 'N/A')}/100", file=sys.stderr)
    if exp_scores.get("components"):
        comps = exp_scores["components"]
        print(f"   Components: CEX={comps.get('cex_holdings_percent')}%, ValTop10={comps.get('val_top10_pct')}%", file=sys.stderr)

    # Build result
    now_iso = datetime.now(timezone.utc).isoformat()
    result = {
        "score": composite["composite_score"],
        "rating": composite["rating"],
        "components": composite["components"],
        "wallet_analysis": wallet_analysis,
        "validator_analysis": validator_analysis,
        "subnet_analysis": subnet_analysis,
        "last_updated": now_iso,
        "_source": "decentralization_calculator",
        "_version": "1.3.0"
    }

    # Save to KV
    print("\n💾 Saving to KV...", file=sys.stderr)
    data = json.dumps(result).encode('utf-8')
    put_to_kv(cf_acc, cf_token, cf_ns, 'decentralization_score', data)

    # Save to history (append daily entry)
    print("📜 Updating history...", file=sys.stderr)
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    history_entry = {
        "date": today,
        "score": composite["composite_score"],
        "rating": composite["rating"],
        "wallet_score": wallet_analysis.get("wallet_score"),
        "validator_score": validator_analysis.get("validator_score"),
        "subnet_score": subnet_analysis.get("subnet_score"),
        "validator_nakamoto": validator_analysis.get("nakamoto_coefficient"),
        "subnet_nakamoto": subnet_analysis.get("nakamoto_coefficient"),
    }

    count = save_daily(cf_acc, cf_token, cf_ns, 'decentralization_history', history_entry, now_iso, 'decentralization_calculator')
    print(f"   History: {count} entries", file=sys.stderr)

    # Save experimental decentralization history (TDS/EDS/Hybrid)
    print("📜 Updating experimental history (Dec 2.0)...", file=sys.stderr)
    exp_history_entry = {
        "date": today,
        "tds": exp_scores.get("tds"),
        "eds": exp_scores.get("eds"),
        "hybrid": exp_scores.get("hybrid"),
    }

    count = save_daily(cf_acc, cf_token, cf_ns, 'decentralization_exp_history', exp_history_entry, now_iso, 'decentralization_calculator_experimental')
    print(f"   Experimental History: {count} entries", file=sys.stderr)

    # Archive to R2 (long-term storage, opt-in)
    if enable_r2 and r2_bucket:
        print("\n📦 Archiving to R2...", file=sys.stderr)
        now = datetime.now(timezone.utc)
        r2_path = f"decentralization/{now.year}/{now.month:02d}/{now.day:02d}.json"

        # Full snapshot with all analysis details
        snapshot = {
            "date": today,
            "timestamp": now_iso,
            "score": composite["composite_score"],
            "rating": composite["rating"],
            "components": composite["components"],
            "wallet_analysis": wallet_analysis,
            "validator_analysis": validator_analysis,
            "subnet_analysis": subnet_analysis,
            "_source": "decentralization_calculator",
            "_version": "1.3.0"
        }

        snapshot_data = json.dumps(snapshot, indent=2).encode('utf-8')
        if put_to_r2(cf_acc, cf_token, r2_bucket, r2_path, snapshot_data):
            print(f"   Archived: {r2_path}", file=sys.stderr)
        else:
            print("   ⚠️ R2 archival failed (non-fatal)", file=sys.stderr)

        # Archive experimental scores to R2
        exp_r2_path = f"decentralization_exp/{now.year}/{now.month:02d}/{now.day:02d}.json"
        exp_snapshot = {
            "date": today,
            "timestamp": now_iso,
            "tds": exp_scores.get("tds"),
            "eds": exp_scores.get("eds"),
            "hybrid": exp_scores.get("hybrid"),
            "components": exp_scores.get("components"),
            "_source": "decentralization_calculator_experimental",
            "_version": "1.0.0"
        }
        exp_snapshot_data = json.dumps(exp_snapshot, indent=2).encode('utf-8')
        if put_to_r2(cf_acc, cf_token, r2_bucket, exp_r2_path, exp_snapshot_data):
            print(f"   Archived experimental: {exp_r2_path}", file=sys.stderr)
        else:
            print("   ⚠️ Experimental R2 archival failed (non-fatal)", file=sys.stderr)
    else:
        if not enable_r2:
            print("\n⏭️  Skipping R2 archival (ENABLE_R2 not true)", file=sys.stderr)
        else:
            print("\n⏭️  Skipping R2 archival (R2_BUCKET not set)", file=sys.stderr)

    # Output JSON
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
