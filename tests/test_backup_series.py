"""Backup of the measured series: only new readings, nothing twice, complete when read back."""
import datetime
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import backup_series as b

UTC = datetime.timezone.utc
START = datetime.datetime(2026, 12, 1, tzinfo=UTC)


def day(n, hour=0):
    return START + datetime.timedelta(days=n, hours=hour)


def site(first, end):
    """Stand-in for the site: one reading per day and series, times in the real formats."""
    def fetcher(address):
        days = [(i, day(i)) for i in range(first, end)]
        if address.startswith("price"):
            return {"prices": [[int(t.timestamp() * 1000), i] for i, t in days]}
        if address.startswith("decentralization"):
            return {"entries": [{"date": f"{t:%Y-%m-%d}", "score": i} for i, t in days]}
        if address.startswith("issuance"):
            return [{"ts": int(t.timestamp()), "issuance": i} for i, t in days]
        rows = [{"_timestamp": t.isoformat().replace("+00:00", "Z"), "v": i} for i, t in days]
        return rows if "?days" in address else {"history": rows[::-1]}
    return fetcher


class Backup(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)

    def run_save(self, first, end, hour=12):
        return b.save(self.folder, site(first, end), day(end, hour))

    def test_only_new_readings_and_old_ones_stay(self):
        new, errors = self.run_save(0, 10)
        self.assertEqual((set(new), errors), (set(b.SERIES), {}))
        self.assertEqual(self.run_save(0, 10, 13), ({}, {}))
        new, errors = self.run_save(5, 12)  # the site has dropped the first five
        self.assertEqual((set(new.values()), errors), ({2}, {}))
        for name, rows in b.read_all(self.folder).items():
            self.assertEqual(len(rows), 12, name)
        self.assertEqual(b.check(self.folder, site(5, 12), day(12)), {})

    def test_existing_file_is_never_overwritten(self):
        self.run_save(0, 5)
        with self.assertRaises(FileExistsError):
            b.save(self.folder, site(0, 6), day(5, 12))

    def test_gap_and_outage_are_reported(self):
        self.run_save(0, 5)
        new, errors = self.run_save(8, 10)
        self.assertEqual(set(new.values()), {2})
        self.assertIn("gap", errors["mcap_history"])
        good = site(0, 12)

        def broken(address):
            if address.startswith("mcap"):
                raise OSError("down")
            return good(address)
        original, b.time.sleep = b.time.sleep, lambda s: None
        self.addCleanup(setattr, b.time, "sleep", original)
        new, errors = b.save(self.folder, broken, day(12))
        self.assertEqual(list(errors), ["mcap_history"])
        self.assertNotIn("mcap_history", new)

    def test_daily_value_of_today_waits(self):
        new, _ = b.save(self.folder, site(0, 5), day(4, 4))
        self.assertEqual((new["price_history"], new["issuance_history"]), (4, 5))

    def test_missing_reading_is_found_but_recalculated_value_is_no_loss(self):
        self.run_save(0, 5)
        good = site(0, 5)

        def other(address):
            data = good(address)
            if address.startswith("issuance"):
                data.append({"ts": data[2]["ts"] + 60, "issuance": 1})
            if address.startswith("network"):
                data[2]["v"] = 99
            return data
        self.assertEqual(b.check(self.folder, other, day(5)), {"issuance_history": 1})

    def test_reading_without_time_is_an_error(self):
        with self.assertRaises(ValueError):
            b.when({"value": 1})


if __name__ == "__main__":
    unittest.main()
