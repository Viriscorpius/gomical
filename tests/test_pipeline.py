import hashlib
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
import check_sources as checker

class PublicationGateTests(unittest.TestCase):
    def test_unofficial_url_rejected(self):
        for url in ['http://www.city.daito.lg.jp/file.pdf','https://example.com/file.pdf',
                    'https://www.city.daito.lg.jp.evil.example/file.pdf']:
            with self.assertRaises(ValueError): checker.official_url(url)

    def test_changed_pdf_never_replaces_published_snapshot(self):
        with tempfile.TemporaryDirectory() as directory:
            root=Path(directory)
            (root/'data').mkdir()
            (root/'public').mkdir()
            review=json.loads((ROOT/'data/reviewed-daito-citywide-2026.json').read_text(encoding='utf-8'))
            (root/'data/reviewed-daito-citywide-2026.json').write_text(json.dumps(review),encoding='utf-8')
            snapshot=(ROOT/'public/schedule.json').read_bytes()
            citywide=(ROOT/'public/daito.json').read_bytes()
            (root/'public/daito.json').write_bytes(citywide)
            (root/'public/schedule.json').write_bytes(snapshot)
            pdf=root/'changed.pdf'
            pdf.write_bytes(b'%PDF modified fixture')
            doc=MagicMock()
            doc.__enter__.return_value.pages=[MagicMock()]
            doc.__enter__.return_value.pages[0].extract_text.return_value='Changed source'
            with patch.object(checker,'ROOT',root),patch.object(checker,'REPORT',root/'checks'),patch.object(checker.pdfplumber,'open',return_value=doc):
                result=checker.run(pdf,publish=True)
            self.assertEqual(result['status'],'pending_review')
            self.assertEqual((root/'public/schedule.json').read_bytes(),snapshot)
            self.assertEqual((root/'public/daito.json').read_bytes(),citywide)
            self.assertTrue(any('Unreviewed PDF' in issue for issue in result['issues']))

    def test_review_manifest_has_real_source_hash(self):
        review=json.loads((ROOT/'data/reviewed-daito-citywide-2026.json').read_text(encoding='utf-8'))
        self.assertEqual(len(review['sha256']),64)
        self.assertEqual(len(review['profiles']),57)
        self.assertIsNone(review['publication_date'])

if __name__=='__main__': unittest.main()
