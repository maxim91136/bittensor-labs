"""llms.txt, JSON-LD, Feed und Block "What's new" (neu.json)."""
import json
import re
import subprocess
import sys
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
HTML = (ROOT / "index.html").read_text(encoding="utf-8")


class NeuTest(unittest.TestCase):
    def test_feed_und_block_aktuell(self):
        r = subprocess.run([sys.executable, str(ROOT / "scripts" / "build_neu.py"), "--check"],
                           capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_feed_ist_atom(self):
        root = ET.parse(ROOT / "feed.xml").getroot()
        self.assertTrue(root.tag.endswith("}feed"))
        n = len(json.loads((ROOT / "neu.json").read_text(encoding="utf-8"))["entries"])
        self.assertEqual(len(list(root)) - 5, n)

    def test_json_ld_gueltig(self):
        m = re.search(r'<script type="application/ld\+json">(.*?)</script>', HTML, re.S)
        self.assertIsNotNone(m)
        d = json.loads(m.group(1))
        self.assertEqual(d["@context"], "https://schema.org")

    def test_head_verweist_auf_feed(self):
        self.assertIn('rel="alternate" type="application/atom+xml"', HTML)

    def test_llms_txt(self):
        t = (ROOT / "llms.txt").read_text(encoding="utf-8")
        self.assertTrue(t.startswith("# "))
        for k in ("secret", "token", "apikey"):
            self.assertNotIn(k, t.lower())

    def test_nichts_externes_im_block(self):
        b = HTML[HTML.index("<!-- neu:start -->"):HTML.index("<!-- neu:end -->")]
        self.assertNotIn("<script", b)
        self.assertNotIn("http", b)


if __name__ == "__main__":
    unittest.main()
