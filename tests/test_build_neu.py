"""Feed- und Blockbau aus neu.json, im selben Prozess geprüft (mit eigenem Ordner statt der echten Dateien)."""
import importlib.util
import io
import json
import sys
import tempfile
import unittest
import xml.etree.ElementTree as ET
from contextlib import redirect_stdout
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("build_neu", ROOT / "scripts" / "build_neu.py")
bn = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bn)

SITE = "https://example.test/"
DATA = {"site": SITE, "title": "Neu & wichtig", "entries": [
    {"date": "2026-12-01", "title": "Alt", "text": "alter <Text>", "link": SITE + "a.html"},
    {"date": "2026-12-09", "title": "Neu", "text": "neuer Text", "text_de": "deutscher Text", "title_de": "Neu DE", "link": SITE + "#whatsnew"},
    {"date": "2026-12-05", "title": "Extern", "text": "x", "link": "https://other.test/p"},
]}


class BauTests(unittest.TestCase):
    def test_hash_ist_stabil_und_unterscheidet(self):
        self.assertEqual(bn.hash_("abc"), bn.hash_("abc"))
        self.assertNotEqual(bn.hash_("abc"), bn.hash_("abd"))
        self.assertEqual(bn.hash_(""), 0)

    def test_feed_ist_gueltiges_atom_mit_neuestem_datum(self):
        d = dict(DATA, entries=sorted(DATA["entries"], key=lambda e: e["date"], reverse=True))
        xml = bn.feed(d)
        root = ET.fromstring(xml)
        ns = "{http://www.w3.org/2005/Atom}"
        self.assertEqual(root.find(ns + "title").text, "Neu & wichtig")
        self.assertEqual(root.find(ns + "updated").text, "2026-12-09T00:00:00Z")
        entries = root.findall(ns + "entry")
        self.assertEqual(len(entries), 3)
        self.assertEqual(entries[2].find(ns + "summary").text, "alter <Text>", "Sonderzeichen werden maskiert und wieder gelesen")

    def test_zweisprachig_nur_mit_deutsch(self):
        self.assertEqual(bn.zweisprachig("a<b", None), "a&lt;b")
        self.assertEqual(bn.zweisprachig("en", "de"), '<span lang="en">en</span><span lang="de">de</span>')

    def test_titel_verlinkt_nur_eigene_seiten_ohne_whatsnew_anker(self):
        e = DATA["entries"]
        self.assertEqual(bn.titel(DATA, e[0]), '<a href="a.html">Alt</a>')
        self.assertNotIn("<a ", bn.titel(DATA, e[1]))
        self.assertNotIn("<a ", bn.titel(DATA, e[2]))
        self.assertIn('lang="de">Neu DE', bn.titel(DATA, e[1]))

    def test_block_zeigt_hoechstens_fuenf_eintraege(self):
        d = dict(DATA, entries=[{"date": f"2026-12-0{i}", "title": f"T{i}", "text": "t", "link": SITE + "x.html"} for i in range(1, 8)])
        html = bn.block(d)
        self.assertEqual(html.count("<li>"), bn.MAX_BLOCK)
        self.assertTrue(html.startswith(bn.START) and html.endswith(bn.END))
        self.assertIn("no account, no tracking", html)

    def test_index_neu_ersetzt_nur_den_markierten_bereich(self):
        html = f"<body>vorher\n{bn.START}\nalt\n{bn.END}\nnachher</body>"
        neu = bn.index_neu(html, dict(DATA, entries=DATA["entries"][:1]))
        self.assertTrue(neu.startswith("<body>vorher\n"))
        self.assertTrue(neu.endswith("\nnachher</body>"))
        self.assertNotIn("\nalt\n", neu)
        self.assertEqual(neu.count(bn.START), 1)


class MainTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self.tmp.name)
        (self.dir / "neu.json").write_text(json.dumps(DATA), encoding="utf-8")
        (self.dir / "index.html").write_text(f"<p>{bn.START}x{bn.END}</p>", encoding="utf-8")
        patch = mock.patch.object(bn, "ROOT", self.dir)
        patch.start()
        self.addCleanup(patch.stop)
        self.addCleanup(self.tmp.cleanup)

    def run_main(self, *args):
        with mock.patch.object(sys, "argv", ["build_neu.py", *args]):
            return bn.main()

    def test_lade_sortiert_neueste_zuerst(self):
        self.assertEqual([e["date"] for e in bn.lade()["entries"]], ["2026-12-09", "2026-12-05", "2026-12-01"])

    def test_schreiben_dann_pruefen_ist_sauber_und_danach_veraltet_nach_aenderung(self):
        self.run_main()
        self.assertTrue((self.dir / "feed.xml").exists())
        self.run_main("--check")
        (self.dir / "feed.xml").write_text("alt", encoding="utf-8")
        out = io.StringIO()
        with redirect_stdout(out), self.assertRaises(SystemExit) as cm:
            self.run_main("--check")
        self.assertEqual(cm.exception.code, 1)
        self.assertIn("feed.xml", out.getvalue())

    def test_pruefen_ohne_feed_ist_veraltet(self):
        with redirect_stdout(io.StringIO()), self.assertRaises(SystemExit):
            self.run_main("--check")


if __name__ == "__main__":
    unittest.main()
