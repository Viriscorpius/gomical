"""Daito adapter. Only a byte-identical, reviewed PDF can generate published dates."""
from datetime import date, timedelta

AREA = 'osaka-daito-morofuku-3'
PAGE_URL = 'https://www.city.daito.lg.jp/soshiki/17/2163.html'
CATEGORIES = {'general', 'plastic', 'pet', 'cans', 'small'}

def materialize(review):
    """Expand explicit source rules, keeping provenance distinct from printed dates."""
    start, end = date.fromisoformat(review['start']), date.fromisoformat(review['end'])
    if end < start or (end-start).days > 370:
        raise ValueError('Invalid fiscal-year coverage')
    rows = []
    for category, rule in review['rules'].items():
        if category not in CATEGORIES:
            raise ValueError('Unknown category')
        current = start
        explicit = set(rule.get('explicit_dates', []))
        while current <= end:
            iso = current.isoformat()
            match = current.weekday() in rule['weekdays']
            match &= not rule.get('ordinals') or (current.day-1)//7+1 in rule['ordinals']
            match &= not rule.get('months') or current.month in rule['months']
            # Category-specific final/start dates, never a generic holiday assumption.
            if rule.get('last_december') and current.month == 12:
                match &= iso <= rule['last_december']
            if rule.get('first_january') and current.month == 1:
                match &= iso >= rule['first_january']
            if iso in rule.get('exclude', []):
                match = False
            if iso in explicit:
                match = True
            if match:
                rows.append({'date': iso, 'category_id': category, 'area_id': AREA,
                             'source_id': review['source_id'], 'version_id': review['version_id'],
                             'status': 'verified' if iso in explicit else 'source_derived',
                             'evidence': rule['evidence'], 'source_page': 3})
            current += timedelta(days=1)
    rows.sort(key=lambda r: (r['date'], r['category_id']))
    validate(rows, review)
    return rows

def validate(rows, review):
    keys = [(r['date'], r['category_id'], r['area_id']) for r in rows]
    if len(keys) != len(set(keys)):
        raise ValueError('Duplicate dates')
    if {r['category_id'] for r in rows} != CATEGORIES:
        raise ValueError('Incomplete category coverage')
    for row in rows:
        date.fromisoformat(row['date'])
        if not review['start'] <= row['date'] <= review['end'] or row['area_id'] != AREA:
            raise ValueError('Area or coverage mismatch')
        if not row['source_id'] or not row['evidence']:
            raise ValueError('Missing provenance')
