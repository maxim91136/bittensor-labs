"""Second copy of the measured series, outside Cloudflare.

The site keeps only a limited number of readings in several series (rankings: the latest 672, about four months);
older ones drop out of the KV store.
Each run reads the public series and writes only the new readings into one new file:
    <folder>/YYYY-MM-DDTHHMM.json.gz    {"series": [reading, ...]}
Existing files are never changed. The workflow keeps them as assets of a draft release per year.

    python scripts/backup_series.py save FOLDER            write the new readings
    python scripts/backup_series.py check FOLDER           read the copy back and compare it with the site
    python scripts/backup_series.py restore FOLDER SERIES  print a whole series as JSON
"""
import argparse
import datetime
import gzip
import json
import os
import sys
import time
import urllib.request
from pathlib import Path

API = os.environ.get("BACKUP_API", "https://bittensor-labs.com/api/")
# series -> (address, path to the list in the answer)
SERIES = {
    "top_subnets_history": ("top_subnets_history", ("history",)),
    "mcap_history": ("mcap_history", ("history",)),
    "top_validators_history": ("top_validators_history", ("history",)),
    "top_wallets_history": ("top_wallets_history", ("history",)),
    "alpha_pressure_history": ("alpha_pressure_history?limit=10000", ("history",)),
    "issuance_history": ("issuance_history?days=30", ()),
    "network_history": ("network-history?days=30", ()),
    "taostats_history": ("taostats_history?days=30", ()),
    "decentralization_history": ("decentralization_history", ("entries",)),
    "decentralization_exp_history": ("decentralization_exp_history", ("entries",)),
    "price_history": ("price_history?range=max", ("prices",)),
}


# Daily values: today's can still change, so it is saved tomorrow
DAILY = ("decentralization_history", "decentralization_exp_history", "price_history")


def when(reading):
    """Time of a reading in seconds. No readable time is an error, so nothing gets lost silently."""
    if isinstance(reading, list):
        value = reading[0]
    else:
        value = next((reading[k] for k in ("_timestamp", "ts", "date") if reading.get(k) is not None), None)
    if isinstance(value, (int, float)):
        return value / 1000 if value > 1e11 else float(value)
    d = datetime.datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    return (d if d.tzinfo else d.replace(tzinfo=datetime.timezone.utc)).timestamp()


def fetch(address):
    for attempt in range(3):
        try:
            request = urllib.request.Request(API + address, headers={"User-Agent": "bittensor-labs-backup"})
            with urllib.request.urlopen(request, timeout=90) as answer:  # nosec B310
                return json.load(answer)
        except (OSError, ValueError):
            if attempt == 2:
                raise
            time.sleep(10 * (attempt + 1))


def series(name, fetcher=fetch):
    address, path = SERIES[name]
    data = fetcher(address)
    for step in path:
        data = data[step]
    if not isinstance(data, list) or not data:
        raise ValueError("empty or not a list")
    return sorted(data, key=when)


def read_all(folder):
    """Put all files together to complete series."""
    whole = {}
    for file in sorted(Path(folder).glob("*.json.gz")):
        for name, readings in json.loads(gzip.decompress(file.read_bytes())).items():
            whole.setdefault(name, []).extend(readings)
    return whole


def save(folder, fetcher=fetch, now=None):
    """Write the new readings. Returns (number per series, error per series)."""
    now = now or datetime.datetime.now(datetime.timezone.utc)
    midnight = now.replace(hour=0, minute=0, second=0, microsecond=0).timestamp()
    copy, new, errors = read_all(folder), {}, {}
    for name in SERIES:
        try:
            live = series(name, fetcher)
            if name in DAILY:
                live = [x for x in live if when(x) < midnight]
            known = {when(x) for x in copy.get(name, [])}
            if known and live and when(live[0]) > max(known):
                errors[name] = "gap: the site starts after the last saved reading"
            fresh = [x for x in live if when(x) not in known]
            if fresh:
                new[name] = fresh
        except (OSError, ValueError, KeyError, TypeError) as e:
            errors[name] = f"{type(e).__name__}: {e}"
    if new:
        raw = json.dumps(new, ensure_ascii=False, separators=(",", ":")).encode()
        file = Path(folder) / f"{now:%Y-%m-%dT%H%M}.json.gz"
        with open(file, "xb") as out:
            out.write(gzip.compress(raw, 9, mtime=0))
    return {n: len(x) for n, x in new.items()}, errors


def check(folder, fetcher=fetch, now=None):
    """Compare the copy with the site. Returns the series that lack readings the site still shows.

    A different value at the same time is no loss (the site may recalculate); it is only counted.
    """
    now = now or datetime.datetime.now(datetime.timezone.utc)
    midnight = now.replace(hour=0, minute=0, second=0, microsecond=0).timestamp()
    copy, problems = read_all(folder), {}
    for name in SERIES:
        saved = copy.get(name, [])
        times = {when(x) for x in saved}
        text = {json.dumps(x, sort_keys=True) for x in saved}
        end = min(max(times, default=0), midnight if name in DAILY else float("inf"))
        live = [x for x in series(name, fetcher) if when(x) <= end]
        missing = len({when(x) for x in live} - times)
        changed = sum(json.dumps(x, sort_keys=True) not in text for x in live) - missing
        print(f"{name}: {len(saved)} saved, {len(live)} of them still on the site, {missing} missing, {changed} with another value")
        if not saved or missing:
            problems[name] = missing
    return problems


def main(argv=None):
    p = argparse.ArgumentParser()
    p.add_argument("action", choices=["save", "check", "restore"])
    p.add_argument("folder")
    p.add_argument("series", nargs="?", choices=sorted(SERIES))
    a = p.parse_args(argv)
    if a.action == "restore":
        json.dump(sorted(read_all(a.folder)[a.series], key=when), sys.stdout, ensure_ascii=False)
        return 0
    if a.action == "check":
        return 1 if check(a.folder) else 0
    new, errors = save(a.folder)
    for name in SERIES:
        print(f"{name}: {new.get(name, 0)} new" + (f", ERROR {errors[name]}" if name in errors else ""))
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
