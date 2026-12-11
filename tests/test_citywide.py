import json
import sys
import unittest
from datetime import datetime, timezone
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from daito import citywide_bundle,materialize,schedule_for_address

class CitywideTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.review=json.loads((ROOT/'data/reviewed-daito-citywide-2026.json').read_text(encoding='utf-8'))
        cls.bundle=citywide_bundle(cls.review,datetime.now(timezone.utc).isoformat())

    def test_complete_non_overlapping_mappings(self):
        self.assertEqual(len(self.review['profiles']),57)
        self.assertEqual(len(self.review['addresses']),125)
        self.assertEqual(len({a['id'] for a in self.review['addresses']}),125)
        self.assertEqual({a['profile_id'] for a in self.review['addresses'] if a['profile_id']},set(self.bundle['profiles']))

    def test_every_row_includes_the_six_printed_boundaries(self):
        for profile in self.review['profiles']:
            rows=materialize({**self.review,**profile,'area_id':profile['id']})
            for category in ['general','plastic','pet']:
                rule=profile['rules'][category]
                for boundary in ['last_december','first_january']:
                    self.assertTrue(any(r['date']==rule[boundary] and r['category_id']==category and r['status']=='verified' for r in rows),profile['label_ja'])
                self.assertFalse(any(r['category_id']==category and r['date'].startswith('2027-01') and r['date']<rule['first_january'] for r in rows))

    def test_no_year_end_assumptions(self):
        for p in self.bundle['profiles'].values():
            self.assertFalse(any(d in ['2027-01-01','2027-01-02','2027-01-03'] for d,_,_ in p['dates']))

    def test_all_small_items_have_exactly_five_dates(self):
        for p in self.bundle['profiles'].values():
            dates=[d for d,c,_ in p['dates'] if c==4]
            self.assertEqual(len(dates),5)
            self.assertEqual({int(d[5:7]) for d in dates},{5,7,9,11,2})

    def test_all_january_exceptions_are_applied(self):
        changed=[]
        for profile in self.review['profiles']:
            rule=profile['rules']['cans']
            if rule['exclude']:
                changed.append(profile['label_ja'])
                dates={d for d,c,_ in self.bundle['profiles'][profile['id']]['dates'] if c==3}
                self.assertTrue(set(rule['explicit_dates'])<=dates)
                self.assertTrue(set(rule['exclude']).isdisjoint(dates))
        self.assertEqual(set(changed),{'曙町','明美の里町','北新町','龍間','谷川1・2丁目','平野屋新町','深野1～5丁目','緑が丘1・2丁目','南津の辺町'})

    def test_all_dates_trace_to_exact_row_and_address(self):
        for a in self.bundle['addresses']:
            schedule=schedule_for_address(self.bundle,a)
            if not a['profile_id']:
                self.assertEqual(schedule['records'],[])
                continue
            self.assertEqual(len({(r['date'],r['category_id']) for r in schedule['records']}),len(schedule['records']))
            for r in schedule['records']:
                self.assertEqual(r['area_id'],a['id'])
                self.assertIn(r['source_page'],[2,3])
                self.assertTrue(r['evidence'])
                self.assertTrue('2026-04-01'<=r['date']<='2027-03-31')

if __name__=='__main__':unittest.main()
