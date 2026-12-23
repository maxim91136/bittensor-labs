"""Tests für den gespeicherten Kursverlauf (Taostats) und die Vergleichslinien (Coin Metrics). Kein Netzzugriff."""
import json
import unittest
from datetime import datetime, timezone
from unittest import mock

from test_ablaeufe import lade, still

kurs = lade("fetch_price_history")
TAG = kurs.DAY_MS
JETZT = int(datetime(2026, 12, 23, tzinfo=timezone.utc).timestamp() * 1000)


def kerzen(anzahl, schritt):
    return [{"x": JETZT - i * schritt, "o": 1.0, "h": 2.0, "l": 0.5, "c": float(i), "v": 9.0} for i in range(anzahl)][::-1]


class Antwort:
    def __init__(self, daten):
        self.daten = daten

    def raise_for_status(self):
        pass

    def json(self):
        return {"data": self.daten}


class Kursverlauf(unittest.TestCase):
    def lauf(self, taeglich, stuendlich, fein=None):
        with still() as s, mock.patch.object(kurs.time, "sleep"), \
                mock.patch.object(kurs, "fetch_candles", side_effect=lambda tage, takt: taeglich if takt == "1d" else stuendlich), \
                mock.patch.object(kurs, "fetch_price_history_detailed", return_value=fein), \
                mock.patch.object(kurs, "fetch_compare", side_effect=lambda coin, _: {"7": [[1, 2.0]]} if coin == "btc" else {}):
            kurs.main()
        return json.loads(s.out.getvalue())

    def test_alle_zeitraeume(self):
        d = self.lauf(kerzen(500, TAG), kerzen(168, TAG // 24), [[1, 5.0]])
        self.assertEqual(d["data"]["3"], [[1, 5.0]])
        self.assertEqual(len(d["data"]["7"]), 168)
        self.assertEqual([len(d["data"][k]) for k in ("30", "365", "max")], [31, 366, 500])
        self.assertEqual(len(d["ohlcv"]["1"]), 25)
        self.assertEqual(list(d["compare"]), ["btc"])

    def test_ohne_feine_werte_bleiben_die_kerzen(self):
        d = self.lauf(kerzen(40, TAG), None)
        self.assertEqual(len(d["data"]["1"]), 2)
        self.assertEqual(d["data"]["7"][-1], [JETZT, 0.0])

    def test_ohne_tageskerzen_wird_nichts_geschrieben(self):
        with self.assertRaises(SystemExit):
            self.lauf(None, None)


class Vergleich(unittest.TestCase):
    def holen(self, stunden, tage):
        def get(url, params, timeout):
            zeilen = stunden if params["frequency"] == "1h" else tage
            return Antwort([{"time": t, params["metrics"]: v} for t, v in zeilen])
        with still(), mock.patch.object(kurs.requests, "get", side_effect=get, create=True):
            return kurs.fetch_compare("btc", {"7": 7, "30": 30})

    def test_laufender_tag_bekommt_den_letzten_stundenwert(self):
        d = self.holen([("2026-12-23T12:00:00.000000000Z", "48000.5")], [("2026-12-21T00:00:00.000000000Z", "47000"), ("2026-12-22T00:00:00.000000000Z", "48090")])
        self.assertEqual(d["30"][-1], [JETZT, 48000.5])
        self.assertEqual(d["30"][-2], [JETZT - TAG, 48090.0])
        self.assertEqual(len(d["7"]), 1)

    def test_ausfall_ergibt_luecke(self):
        with still(), mock.patch.object(kurs.requests, "get", side_effect=OSError("weg"), create=True):
            self.assertEqual(kurs.fetch_compare("sol", {"7": 7}), {})


if __name__ == "__main__":
    unittest.main()
