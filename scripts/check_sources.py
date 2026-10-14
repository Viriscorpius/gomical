"""Fail-closed official-source monitor. Changed or unknown PDFs require review."""
import argparse
import hashlib
import io
import json
import os
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urljoin, urlparse
import requests
import pdfplumber
from bs4 import BeautifulSoup
from daito import AREA, PAGE_URL, materialize

ROOT = Path(__file__).resolve().parents[1]
REPORT = ROOT / 'data/checks'

def official_url(url):
    parts = urlparse(url)
    if parts.scheme != 'https' or parts.hostname != 'www.city.daito.lg.jp':
        raise ValueError('Refusing non-official URL')
    return url

def download(url):
    response = requests.get(official_url(url), timeout=(15, 90), allow_redirects=False)
    response.raise_for_status()
    if 300 <= response.status_code < 400:
        raise ValueError('Redirect requires source review')
    if len(response.content) > 40_000_000:
        raise ValueError('Source exceeds size limit')
    return response

def write_json(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_suffix('.tmp')
    temp.write_text(json.dumps(obj, ensure_ascii=False, indent=2), encoding='utf-8')
    temp.replace(path)

def run(local_pdf=None, publish=False):
    now = datetime.now(timezone.utc).isoformat()
    review = json.loads((ROOT/'data/reviewed-daito-2026.json').read_text(encoding='utf-8'))
    previous = json.loads((ROOT/'public/schedule.json').read_text(encoding='utf-8'))
    report = {'checked_at': now, 'source_url': PAGE_URL, 'publication_date': None, 'page_updated_at': None,
              'status': 'pending_review', 'sources': [], 'changes': {}, 'issues': []}
    candidates = []
    if local_pdf:
        candidates = [(review['pdf_url'], Path(local_pdf).read_bytes())]
        report['page_updated_at'] = review['page_updated_at']
        report['mode'] = 'local-review'
    else:
        page = download(PAGE_URL)
        soup = BeautifulSoup(page.content, 'html.parser')
        text = soup.get_text(' ', strip=True)
        stamp = re.search(r'(20\d{2})年(\d{1,2})月(\d{1,2})日更新', text)
        if stamp:
            report['page_updated_at'] = f'{stamp[1]}-{int(stamp[2]):02}-{int(stamp[3]):02}'
        urls = sorted({official_url(urljoin(PAGE_URL, a['href'])) for a in soup.select('a[href]')
                       if urlparse(urljoin(PAGE_URL, a['href'])).path.lower().endswith('.pdf')})
        if not urls:
            report['issues'].append('No official PDFs found')
        for url in urls:
            candidates.append((url, download(url).content))
    approved = None
    for url, content in candidates:
        digest = hashlib.sha256(content).hexdigest()
        if not content.startswith(b'%PDF'):
            raise ValueError('Invalid PDF signature')
        with pdfplumber.open(io.BytesIO(content)) as pdf:
            texts = [p.extract_text() or '' for p in pdf.pages]
            source = {'url': url, 'sha256': digest, 'pages': len(texts), 'publication_date': None, 'page_updated_at': report['page_updated_at']}
            report['sources'].append(source)
            write_json(REPORT/f'{digest}.json', {'source': source, 'pages': texts})
            if digest != review['sha256'] or url != review['pdf_url']:
                report['issues'].append(f'Unreviewed PDF: {url} ({digest})')
                continue
            # Check layout anchors as well as hash. Never map by neighbourhood alone.
            row = pdf.pages[2].crop(tuple(review['row_bbox'])).extract_text() or ''
            normalized = re.sub(r'\s+', '', row)
            if not all(re.sub(r'\s+', '', value) in normalized for value in review['required_anchors']):
                report['issues'].append('Exact chome row validation failed')
                continue
            approved = materialize(review)
    if report['page_updated_at'] != review['page_updated_at']:
        report['issues'].append('Page publication/update stamp changed; review page notices')
    if approved is not None and not report['issues']:
        def keys(rows): return {(r['date'], r['category_id']) for r in rows}
        report['changes'] = {'added': sorted(keys(approved)-keys(previous['records'])),
                             'removed': sorted(keys(previous['records'])-keys(approved))}
        report['status'] = 'validated'
        output = {'area_id': AREA, 'records': approved, 'coverage': {'start': review['start'], 'end': review['end']},
                  'verified_at': review['reviewed_at'], 'checked_at': now, 'source_url': PAGE_URL,
                  'pdf_url': review['pdf_url'], 'publication_date': None, 'page_updated_at': review['page_updated_at'],
                  'version_id': review['version_id'], 'status': 'verified', 'note': review['note']}
        if publish:
            url, key = os.environ.get('SUPABASE_URL'), os.environ.get('SUPABASE_SERVICE_ROLE_KEY')
            if url and key:
                response = requests.post(url.rstrip('/')+'/rest/v1/rpc/publish_schedule',
                    headers={'apikey': key, 'Authorization': 'Bearer '+key},
                    json={'payload': output, 'source_hash': review['sha256'], 'audit': report}, timeout=60)
                response.raise_for_status()
            write_json(ROOT/'public/schedule.json', output)
    else:
        report['issues'].append('Existing published schedule retained; no unvalidated updates published')
    write_json(REPORT/'latest.json', report)
    return report

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--local-pdf')
    parser.add_argument('--publish', action='store_true')
    args = parser.parse_args()
    try:
        result = run(args.local_pdf, args.publish)
        print(json.dumps({'status': result['status'], 'issues': result['issues']}, ensure_ascii=True))
        sys.exit(0 if result['status'] == 'validated' else 2)
    except Exception as exc:
        write_json(REPORT/'latest.json', {'status': 'failed', 'checked_at': datetime.now(timezone.utc).isoformat(),
                                         'source_url': PAGE_URL, 'error': str(exc)})
        print('Source check failed; published data retained.', file=sys.stderr)
        sys.exit(1)
