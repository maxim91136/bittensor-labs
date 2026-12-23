"""Wochenrückblick: Auswahl der Snapshots, Text, Lücken statt Schätzung."""
import importlib.util
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("weekly_review", ROOT / ".github" / "scripts" / "weekly_review.py")
wr = importlib.util.module_from_spec(spec)
spec.loader.exec_module(wr)


def snap(ts, ids):
    return {"_timestamp": ts, "entries": [{"rank": i + 1, "id": str(n), "name": f"n{n}", "value": 1} for i, n in enumerate(ids)]}


ALT = snap("2026-12-03T12:00:00+00:00", [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15])
NEU = snap("2026-12-10T12:00:00+00:00", [1, 2, 3, 4, 5, 6, 7, 8, 9, 15, 10, 11, 12, 13, 14])


class WeeklyTest(unittest.TestCase):
    def test_paar_nahe_sieben_tagen(self):
        old, new = wr.pick_pair([snap("2026-12-09T12:00:00+00:00", [1]), ALT, NEU])
        self.assertEqual(old["_timestamp"], ALT["_timestamp"])

    def test_luecke_statt_schaetzung(self):
        self.assertIsNone(wr.pick_pair([snap("2026-12-09T12:00:00+00:00", [1]), NEU]))
        d = {"entries": []}
        self.assertFalse(wr.eintragen(d, [snap("2026-12-09T12:00:00+00:00", [1]), NEU]))
        self.assertEqual(d["entries"], [])

    def test_eintrag(self):
        d = {"entries": [{"date": "2026-12-07", "title": "x", "text": "y", "link": "l"}]}
        self.assertTrue(wr.eintragen(d, [ALT, NEU]))
        e = d["entries"][0]
        self.assertEqual(e["date"], "2026-12-10")
        self.assertIn("SN15 n15 rose 5 places to #10", e["text"])
        self.assertIn("Plätze", e["text_de"])
        self.assertTrue(e["link"].startswith("https://bittensor-labs.com/subnet/"))

    def test_ohne_emission_kein_rang(self):
        def s(werte):
            return {"entries": [{"rank": i + 1, "id": k, "name": k.upper(), "value": w} for i, (k, w) in enumerate(werte)]}
        r = wr.review(s([("a", 9), ("b", 8), ("c", 7), ("d", 0), ("e", 0), ("f", 0), ("g", 0)]),
                      s([("g", 9), ("b", 8), ("c", 7), ("d", 0), ("e", 0), ("f", 0), ("a", 0)]))
        self.assertEqual(r["text"], "New in the top 10: SNg; SNa A (was #1) no longer receives emission.")
        self.assertIn("bekommt keine Emission mehr", r["text_de"])

    def test_nur_einmal_je_woche(self):
        d = {"entries": []}
        self.assertTrue(wr.eintragen(d, [ALT, NEU]))
        self.assertFalse(wr.eintragen(d, [ALT, NEU]))

    def test_ruhige_woche_kein_eintrag(self):
        self.assertFalse(wr.eintragen({"entries": []}, [ALT, snap("2026-12-10T12:00:00+00:00", range(1, 16))]))

    def test_eigener_user_agent(self):
        # Cloudflare antwortet dem Standard-Kennsatz Python-urllib mit 403 (Lauf vom 14.12.2026)
        import io, json
        from unittest import mock
        gesehen = {}

        def fake(req, timeout):
            gesehen["ua"] = req.get_header("User-agent")
            return io.BytesIO(json.dumps({"history": None}).encode())

        with mock.patch.object(wr.urllib.request, "urlopen", fake):
            self.assertEqual(wr.main(), 0)
        self.assertTrue(gesehen["ua"].startswith("bittensor-labs"))


if __name__ == "__main__":
    unittest.main()
