"""Home-Bildschirm-App: Neu laden per Herunterziehen (frisch.js). Die Logik wird mit Node geprüft."""
import shutil
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


class FrischTest(unittest.TestCase):
    def test_eingebunden(self):
        html = (ROOT / "index.html").read_text(encoding="utf-8")
        self.assertIn('<script src="frisch.js" defer></script>', html)
        self.assertTrue((ROOT / "frisch.css").exists())

    def test_keine_fremden_adressen(self):
        js = (ROOT / "frisch.js").read_text(encoding="utf-8")
        self.assertNotIn("http", js)

    @unittest.skipUnless(shutil.which("node"), "Node fehlt")
    def test_logik(self):
        r = subprocess.run(["node", "--test", str(ROOT / "tests" / "frisch.test.js")],
                           capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)


if __name__ == "__main__":
    unittest.main()
