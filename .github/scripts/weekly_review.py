"""Wochenrückblick "Subnet moves": vergleicht den neuesten Snapshot mit dem von vor etwa 7 Tagen
(/api/top_subnets_history) und trägt einen Eintrag in neu.json ein. Danach scripts/build_neu.py.

Regeln: nur Werte aus den Snapshots; gibt es keinen Snapshot nahe genug an 7 Tagen, wird nichts
geschrieben (lieber eine Lücke als eine Schätzung). Ein Eintrag je Woche (Datum des neuesten Snapshots).
"""
import json
import os
import sys
import urllib.request
from datetime import datetime, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
API = os.getenv("API_BASE_URL", "https://bittensor-labs.pages.dev").rstrip("/")
SITE = "https://bittensor-labs.com/"
TOP = 10
MIN_MOVE = 3          # kleinere Rangsprünge sind Rauschen
TOLERANCE = timedelta(hours=24)
# Cloudflare blockt den Standard-Kennsatz "Python-urllib" mit 403, daher ein eigener
UA = "bittensor-labs-weekly-review/1.0 (+https://bittensor-labs.com)"


def _t(s):
    try:
        return datetime.fromisoformat(str(s).replace("Z", "+00:00"))
    except ValueError:
        return None


def _gross(t):
    return t[:1].upper() + t[1:]


def pick_pair(history):
    """(alt, neu): neuester Snapshot und der, der 7 Tage davor am nächsten liegt (innerhalb 24 h), sonst None."""
    snaps = [(t, s) for s in history if isinstance(s, dict) and (t := _t(s.get("_timestamp"))) and s.get("entries")
             and any(e.get("value", 1) for e in s["entries"])]
    if len(snaps) < 2:
        return None
    snaps.sort(key=lambda x: x[0])
    tn, new = snaps[-1]
    ziel = tn - timedelta(days=7)
    d, (to, old) = min(((abs(t - ziel), (t, s)) for t, s in snaps[:-1]), key=lambda x: x[0])
    return (old, new) if d <= TOLERANCE else None


def ranks(snap):
    """{id: (Rang, Name)}. Ohne Emission kein Rang: Der Platz ist dann nur die Reihenfolge der Liste."""
    out = {}
    for e in snap["entries"]:
        if not e.get("value", 1):
            continue
        try:
            out[str(e["id"])] = (int(e["rank"]), str(e.get("name") or f"SN{e['id']}"))
        except (KeyError, TypeError, ValueError):
            continue
    return out


def review(old, new):
    """Ein Eintrag (dict ohne date/link) oder None, wenn sich nichts Nennenswertes bewegt hat."""
    a, b = ranks(old), ranks(new)
    both = [(k, a[k][0], b[k][0], b[k][1]) for k in b if k in a]
    steiger = max(both, key=lambda x: x[1] - x[2], default=None)
    faller = max(both, key=lambda x: x[2] - x[1], default=None)
    rein = sorted((k for k in b if b[k][0] <= TOP and (k not in a or a[k][0] > TOP)), key=lambda k: b[k][0])
    weg = sorted((k for k in a if a[k][0] <= TOP and k not in b), key=lambda k: a[k][0])
    raus = sorted((k for k in a if a[k][0] <= TOP and k in b and b[k][0] > TOP), key=lambda k: a[k][0])
    teile_en, teile_de, link_id = [], [], None
    if steiger and steiger[1] - steiger[2] >= MIN_MOVE:
        n = steiger[1] - steiger[2]
        teile_en.append(f"SN{steiger[0]} {steiger[3]} rose {n} places to #{steiger[2]}")
        teile_de.append(f"SN{steiger[0]} {steiger[3]} stieg um {n} Plätze auf #{steiger[2]}")
        link_id = steiger[0]
    if faller and faller[2] - faller[1] >= MIN_MOVE:
        n = faller[2] - faller[1]
        teile_en.append(f"SN{faller[0]} {faller[3]} fell {n} places to #{faller[2]}")
        teile_de.append(f"SN{faller[0]} {faller[3]} fiel um {n} Plätze auf #{faller[2]}")
        link_id = link_id or faller[0]
    if rein:
        teile_en.append("new in the top 10: " + ", ".join(f"SN{k}" for k in rein))
        teile_de.append("neu in den Top 10: " + ", ".join(f"SN{k}" for k in rein))
        link_id = link_id or rein[0]
    if raus:
        teile_en.append("left the top 10: " + ", ".join(f"SN{k}" for k in raus))
        teile_de.append("aus den Top 10 gefallen: " + ", ".join(f"SN{k}" for k in raus))
    for k in weg:
        teile_en.append(f"SN{k} {a[k][1]} (was #{a[k][0]}) no longer receives emission")
        teile_de.append(f"SN{k} {a[k][1]} (war #{a[k][0]}) bekommt keine Emission mehr")
        link_id = link_id or k
    if not teile_en:
        return None
    return {"text": _gross("; ".join(teile_en)) + ".", "text_de": _gross("; ".join(teile_de)) + ".",
            "link": f"{SITE}subnet/{link_id}" if link_id else f"{SITE}subnet/"}


def eintragen(neu_json, history):
    paar = pick_pair(history)
    if not paar:
        return False
    old, new = paar
    datum = _t(new["_timestamp"]).strftime("%Y-%m-%d")
    if any(e["date"] == datum and e["title"].startswith("Subnet moves") for e in neu_json["entries"]):
        return False
    r = review(old, new)
    if not r:
        return False
    neu_json["entries"].insert(0, {
        "date": datum, "title": "Subnet moves of the week", "title_de": "Subnetz-Bewegungen der Woche",
        "text": r["text"], "text_de": r["text_de"], "link": r["link"]})
    neu_json["entries"].sort(key=lambda e: e["date"], reverse=True)
    return True


def main():
    if not API.startswith("https://"):
        print("API_BASE_URL muss mit https:// beginnen, nichts geholt")
        return 1
    # nosec B310: the address was checked to be https just above, so file: and custom schemes cannot get here
    req = urllib.request.Request(f"{API}/api/top_subnets_history", headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=30) as r:  # nosec B310
        history = json.load(r).get("history")
    if not isinstance(history, list):
        print("keine Historie, nichts geschrieben")
        return 0
    p = ROOT / "neu.json"
    d = json.loads(p.read_text(encoding="utf-8"))
    if eintragen(d, history):
        p.write_text(json.dumps(d, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print("Eintrag geschrieben")
    else:
        print("kein Eintrag (Lücke, schon vorhanden oder keine nennenswerte Bewegung)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
