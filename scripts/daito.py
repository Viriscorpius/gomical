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
    area_id = review.get('area_id', AREA)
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
                rows.append({'date': iso, 'category_id': category, 'area_id': area_id,
                             'source_id': review['source_id'], 'version_id': review['version_id'],
                             'status': 'verified' if iso in explicit else 'source_derived',
                             'evidence': rule['evidence'], 'source_page': review.get('source_page', 3)})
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
        if not review['start'] <= row['date'] <= review['end'] or row['area_id'] != review.get('area_id', AREA):
            raise ValueError('Area or coverage mismatch')
        if not row['source_id'] or not row['evidence']:
            raise ValueError('Missing provenance')

CATEGORY_ORDER = ['general', 'plastic', 'pet', 'cans', 'small']

def citywide_bundle(review, checked_at):
    """Compact shipped dates by source row; preserve exact address-to-row mapping."""
    profiles={}
    for profile in review['profiles']:
        spec={**review, **profile, 'area_id':profile['id']}
        rows=materialize(spec)
        profiles[profile['id']]={
            'label_ja':profile['label_ja'],'source_page':profile['source_page'],'rules':profile['rules'],
            'dates':[[r['date'],CATEGORY_ORDER.index(r['category_id']),int(r['status']=='verified')] for r in rows]}
    return {key:review[key] for key in ['source_id','version_id','pdf_url','publication_date','page_updated_at','reviewed_at']} | {
        'source_url':PAGE_URL,'checked_at':checked_at,'coverage':{'start':review['start'],'end':review['end']},
        'addresses':review['addresses'],'profiles':profiles,'category_order':CATEGORY_ORDER}

def schedule_for_address(bundle, address):
    profile=bundle['profiles'].get(address['profile_id'])
    rows=[]
    version=bundle['version_id']+'-'+address['id']
    if profile:
        rows=[{'date':d,'category_id':CATEGORY_ORDER[c],'status':'verified' if verified else 'source_derived',
               'area_id':address['id'],'source_id':bundle['source_id'],'version_id':version,
               'evidence':profile['rules'][CATEGORY_ORDER[c]]['evidence'],'source_page':profile['source_page']}
              for d,c,verified in profile['dates']]
    return {'area_id':address['id'],'records':rows,'coverage':bundle['coverage'] if profile else None,
            'verified_at':bundle['reviewed_at'] if profile else None,'checked_at':bundle['checked_at'],
            'source_url':PAGE_URL,'pdf_url':bundle['pdf_url'],'publication_date':None,
            'page_updated_at':bundle['page_updated_at'],'version_id':version if profile else None,
            'status':'verified' if profile else 'pending_review','rules':profile['rules'] if profile else {},
            'source_page':profile['source_page'] if profile else None,'source_row':profile['label_ja'] if profile else None,
            'address':address,
            'note':('Dates calculated from the reviewed official rules and explicit New Year changes; not individually confirmed by the city.'
                    if profile else 'This address has no explicit row in the household calendar. Confirm all categories with Daito City Environment Office (072-870-9265).')}
