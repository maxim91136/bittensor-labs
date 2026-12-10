"""Hält die Begründung der zizmor-Ausnahme (.github/zizmor.yml) fest."""
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WF = ROOT / ".github" / "workflows"
AUSNAHMEN = {"dl360.yml", "weekly-review.yml"}


class ArtipackedTests(unittest.TestCase):
    def test_ausnahme_workflows_laden_keine_artefakte_hoch_und_nutzen_keinen_cache(self):
        """Nur dort ist die Ausnahme begründet; andere Workflows dürfen Artefakte laden, behalten aber keine Zugangsdaten."""
        for name in AUSNAHMEN:
            text = (WF / name).read_text(encoding="utf-8")
            self.assertNotIn("upload-artifact", text, name)
            self.assertNotIn("actions/cache", text, name)

    def test_ausnahmen_stehen_in_der_konfiguration(self):
        text = (ROOT / ".github" / "zizmor.yml").read_text(encoding="utf-8")
        for name in AUSNAHMEN:
            self.assertIn(name, text)

    def test_alle_anderen_checkouts_behalten_keine_zugangsdaten(self):
        for f in sorted(WF.glob("*.yml")):
            if f.name in AUSNAHMEN:
                continue
            text = f.read_text(encoding="utf-8")
            for m in re.finditer(r"uses: actions/checkout@[0-9a-f]{40}[^\n]*\n((?:\s+[a-z-]+:[^\n]*\n)*)", text):
                self.assertIn("persist-credentials: false", m.group(1), f.name)

    def test_ausnahmen_schreiben_wirklich_ins_repo(self):
        """Nur wer selbst pusht, darf die Zugangsdaten behalten."""
        for name in AUSNAHMEN:
            text = (WF / name).read_text(encoding="utf-8")
            self.assertIn("git push", text, name)
            self.assertIn("contents: write", text, name)


if __name__ == "__main__":
    unittest.main()
