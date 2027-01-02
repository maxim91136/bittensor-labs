"""kv_check.py: 401/403 und fehlende Secrets machen den Lauf rot, alles andere nicht."""
import os
import sys
import unittest
import urllib.error
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / ".github" / "scripts"))
import kv_check  # noqa: E402

ENV = {"CF_ACCOUNT_ID": "a", "CF_API_TOKEN": "t", "CF_METRICS_NAMESPACE_ID": "n"}


class KvCheck(unittest.TestCase):
    def test_exit_code_je_antwort(self):
        for code, erwartet in ((200, 0), (404, 0), (500, 0), (401, 1), (403, 1)):
            with self.subTest(code=code), mock.patch.dict(os.environ, ENV), mock.patch.object(kv_check, "status", return_value=code):
                self.assertEqual(kv_check.main(), erwartet)

    def test_fehlende_secrets(self):
        with mock.patch.dict(os.environ, {}, clear=True):
            self.assertEqual(kv_check.main(), 1)

    def test_http_fehler_wird_zum_status(self):
        def opener(request, timeout):
            raise urllib.error.HTTPError(request.full_url, 401, "Unauthorized", {}, None)
        self.assertEqual(kv_check.status("a", "t", "n", opener=opener), 401)


if __name__ == "__main__":
    unittest.main()
