import copy
import json
import sys
import unittest
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from daito import materialize

class DaitoTests(unittest.TestCase):
    def setUp(self):
        self.review=json.loads((ROOT/'data/reviewed-daito-2026.json').read_text(encoding='utf-8'))
        self.rows=materialize(self.review)
    def dates(self,category):
        return {r['date'] for r in self.rows if r['category_id']==category}
    def test_chome_specific_pet_rule(self):
        dates=self.dates('pet')
        self.assertIn('2026-10-14',dates)
        self.assertIn('2026-10-28',dates)
        self.assertNotIn('2026-10-07',dates)
        self.assertNotIn('2026-10-21',dates)
    def test_general_new_year(self):
        dates=self.dates('general')
        self.assertIn('2026-12-29',dates)
        self.assertNotIn('2027-01-01',dates)
        self.assertIn('2027-01-05',dates)
    def test_plastic_new_year(self):
        dates=self.dates('plastic')
        self.assertIn('2026-12-26',dates)
        self.assertNotIn('2027-01-02',dates)
        self.assertIn('2027-01-09',dates)
    def test_holidays_included_when_official_rule_says_so(self):
        self.assertIn('2026-05-05',self.dates('general'))
    def test_small_items_only_specified_months(self):
        self.assertEqual(self.dates('small'),{'2026-05-14','2026-07-09','2026-09-10','2026-11-12','2027-02-11'})
    def test_cans_third_thursday(self):
        self.assertIn('2026-10-15',self.dates('cans'))
        self.assertIn('2027-01-21',self.dates('cans'))
    def test_derived_dates_never_individually_verified(self):
        for r in self.rows:
            self.assertEqual(r['status']=='verified',r['date'] in self.review['rules'][r['category_id']]['explicit_dates'])
    def test_missing_category_rejected(self):
        review=copy.deepcopy(self.review)
        del review['rules']['pet']
        with self.assertRaises(ValueError): materialize(review)

if __name__=='__main__': unittest.main()
