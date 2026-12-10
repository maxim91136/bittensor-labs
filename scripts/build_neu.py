"""Baut aus neu.json den Atom-Feed (feed.xml) und den Block "What's new" in index.html.

Aufruf: python3 scripts/build_neu.py  (schreibt) oder mit --check (prüft nur, für Tests).
Keine fremden Adressen, kein Tracking: reine Textdatei-Erzeugung.
"""
import json
import sys
from html import escape
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
START, END = "<!-- neu:start -->", "<!-- neu:end -->"
MAX_BLOCK = 5


def lade():
    d = json.loads((ROOT / "neu.json").read_text(encoding="utf-8"))
    d["entries"] = sorted(d["entries"], key=lambda e: e["date"], reverse=True)
    return d


def feed(d):
    site = d["site"]
    zeilen = ['<?xml version="1.0" encoding="UTF-8"?>',
              '<feed xmlns="http://www.w3.org/2005/Atom">',
              f"  <title>{escape(d['title'])}</title>",
              f'  <link href="{site}feed.xml" rel="self"/>',
              f'  <link href="{site}"/>',
              f"  <id>{site}</id>",
              f"  <updated>{d['entries'][0]['date']}T00:00:00Z</updated>"]
    for e in d["entries"]:
        zeilen += ["  <entry>",
                   f"    <title>{escape(e['title'])}</title>",
                   f'    <link href="{escape(e["link"])}"/>',
                   f"    <id>{escape(e['link'])}#{e['date']}-{abs(hash_(e['title']))}</id>",
                   f"    <updated>{e['date']}T00:00:00Z</updated>",
                   f"    <summary>{escape(e['text'])}</summary>",
                   "  </entry>"]
    zeilen.append("</feed>")
    return "\n".join(zeilen) + "\n"


def hash_(s):  # stabil über Läufe (anders als hash())
    h = 0
    for c in s:
        h = (h * 31 + ord(c)) % 1000003
    return h


def zweisprachig(en, de):
    """Englisch und (falls vorhanden) Deutsch; der Sprachumschalter setzt html[lang], das CSS blendet aus."""
    if not de:
        return escape(en)
    return f'<span lang="en">{escape(en)}</span><span lang="de">{escape(de)}</span>'


def titel(d, e):
    t = zweisprachig(e["title"], e.get("title_de"))
    if e["link"].startswith(d["site"]) and not e["link"].endswith("#whatsnew"):
        return f'<a href="{escape(e["link"][len(d["site"]):])}">{t}</a>'
    return t


def block(d):
    li = "\n".join(
        f'      <li><time datetime="{e["date"]}">{e["date"]}</time> <strong>{titel(d, e)}</strong> <span>{zweisprachig(e["text"], e.get("text_de"))}</span></li>'
        for e in d["entries"][:MAX_BLOCK])
    return (f'{START}\n<section id="whatsnew" class="whatsnew" aria-labelledby="whatsnewH">\n'
            f'  <h2 id="whatsnewH">What\'s new</h2>\n  <ul>\n{li}\n  </ul>\n'
            f'  <p><a href="feed.xml" type="application/atom+xml">Feed (Atom)</a> · <span>no account, no tracking</span></p>\n'
            f'</section>\n{END}')


def index_neu(html, d):
    a, b = html.index(START), html.index(END) + len(END)
    return html[:a] + block(d) + html[b:]


def main():
    d = lade()
    idx = ROOT / "index.html"
    html = idx.read_text(encoding="utf-8")
    ziel = {idx: index_neu(html, d), ROOT / "feed.xml": feed(d)}
    if "--check" in sys.argv:
        bad = [p.name for p, t in ziel.items() if not p.exists() or p.read_text(encoding="utf-8") != t]
        if bad:
            print("veraltet:", ", ".join(bad), "- python3 scripts/build_neu.py ausführen")
            sys.exit(1)
        return
    for p, t in ziel.items():
        p.write_text(t, encoding="utf-8")


if __name__ == "__main__":
    main()
