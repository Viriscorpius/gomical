"""Reproduce the reviewed citywide manifest from the pinned 2026 PDF.

Visible tables on PDF pages 2–3 were visually checked during implementation.
Off-page duplicate text/tables MUST be discarded (the source PDF uses spreads).
This is a maintainer tool, not an automatic approval of unfamiliar documents.
"""
import hashlib
import json
import re
from datetime import datetime, timezone
from pathlib import Path
import pdfplumber

ROOT = Path(__file__).resolve().parents[1]
PIN = 'db031f8dee16c4cf1c9c0f110fa26cc963247337aee593a6d90e293948188090'
WEEKDAYS = dict(zip('月火水木金土日', range(7)))
NAMES = {
 '赤井':'Akai', '曙町':'Akebonocho', '明美の里町':'Akeminosatocho', '泉町':'Izumi',
 '栄和町':'Eiwacho','扇町':'Ogicho','大野':'Ono','学園町':'Gakuencho','川中新町':'Kawanaka-shimmachi',
 '北楠の里町':'Kitakusun osatocho'.replace(' ',''),'北新町':'Kitashimmachi','御供田':'Gokuden',
 '御領':'Goryo','幸町':'Saiwaicho','三箇':'Sanga','新田旭町':'Shinden-asahimachi',
 '新田北町':'Shinden-kitamachi','新田境町':'Shinden-sakaimachi','新田中町':'Shinden-nakamachi',
 '新田西町':'Shinden-nishimachi','新田本町':'Shinden-hommachi','新田東本町':'Shinden-higashihommachi',
 '新町':'Shimmachi','末広町':'Suehirocho','住道':'Suminodo','大東町':'Daitocho','太子田':'Tashiden',
 '大字龍間':'Oaza Tatsuma','谷川':'Tanigawa','津の辺町':'Tsunobecho','寺川':'Teragawa',
 '中垣内':'Nakagaito','大字中垣内':'Oaza Nakagaito','中楠の里町':'Nakak usunosatocho'.replace(' ',''),
 '南郷町':'Nangocho','錦町':'Nishikicho','西楠の里町':'Nishikusunosatocho','野崎':'Nozaki',
 '灰塚':'Haizuka','浜町':'Hamamachi','氷野':'Hino','平野屋':'Hiranoya','平野屋新町':'Hiranoya-shimmachi',
 '深野':'Fukono','深野北':'Fukonokita','深野南町':'Fukonominamicho','北条':'Hojo','大字北条':'Oaza Hojo',
 '朋来':'Horai','三住町':'Misumicho','緑が丘':'Midorigaoka','南楠の里町':'Minamikusunosatocho',
 '南新田':'Minamishinden','南津の辺町':'Minamitsunobecho','諸福':'Morofuku',
 '三洋町':'Sanyocho','大字野崎':'Oaza Nozaki','大字寺川':'Oaza Teragawa',
}

def clean(text):
    return re.sub(r'\s+', '', text or '')

def parse_rule(text, evidence):
    base = text.split('※')[0]
    result = {'weekdays': [WEEKDAYS[c] for c in base if c in WEEKDAYS],
              'ordinals': [int(n) for n in re.findall(r'\d',base)] or None,
              'months': None, 'last_december': None, 'first_january': None,
              'exclude': [], 'explicit_dates': [], 'evidence': evidence, 'source_rule': text}
    if not result['weekdays']:
        raise ValueError(f'Unrecognized rule: {text}')
    if '※' in text:
        change = re.fullmatch(r'第1([木金])※1月のみ1/(8|14)[（(]([木金])[）)]', text)
        if not change or change[1] != change[3]:
            raise ValueError(f'Unreviewed January exception: {text}')
        result['exclude'] = ['2027-01-01' if change[1]=='金' else '2027-01-07']
        result['explicit_dates'] = [f'2027-01-{int(change[2]):02}']
    return result

def address(name, chome=None, sector=None):
    en = NAMES[name]
    slug = en.lower().replace('oaza ', 'oaza-').replace(' ', '-')
    identifier = f'osaka-daito-{slug}' + (f'-{chome}' if chome else '') + (f'-{sector}' if sector else '')
    ja = name + (f'{chome}丁目' if chome else '')
    label_en = en + (f' {chome}-chome' if chome else '')
    if sector:
        ja += '（商店街'+('西側' if sector=='west' else '東側')+'）'
        label_en += ' · shopping street '+sector+' side'
    return {'id': identifier, 'neighbourhood_ja': name, 'neighbourhood_en': en, 'chome': chome,
            'sector': sector, 'label_ja': ja, 'label_en': label_en,
            'aliases': ['大字北條'] if name=='大字北条' else (['龍間'] if name=='大字龍間' else [])}

def expand_addresses(label):
    if label == '新田地区（東本町を除く）':
        return [address('新田'+suffix) for suffix in ['旭町','北町','境町','中町','西町','本町']]
    if label.startswith('新町（'):
        return [address('新町',sector='west' if '西側' in label else 'east')]
    if label == '龍間':
        return [address('大字龍間')]
    results=[]
    for part in label.split('、'):
        match=re.fullmatch(r'([^\d]+)([\d・～]+)丁目',part)
        if not match:
            results.append(address(part))
            continue
        name,numbers=match.groups()
        if '～' in numbers:
            a,b=map(int,numbers.split('～')); chomes=range(a,b+1)
        else:
            chomes=map(int,numbers.split('・'))
        results.extend(address(name,n) for n in chomes)
    return results

def build(pdf_path):
    if hashlib.sha256(pdf_path.read_bytes()).hexdigest()!=PIN:
        raise ValueError('This source has not been reviewed. Do not approve a changed PDF automatically.')
    profiles=[]; addresses=[]
    with pdfplumber.open(pdf_path) as pdf:
        for page_index in [1,2]:
            page=pdf.pages[page_index]
            tables=[t for t in page.find_tables() if t.bbox[0]>=0 and t.bbox[2]<=page.width]
            if len(tables)!=1:
                raise ValueError('Expected one visible collection table per page')
            table=tables[0]
            for row_index,raw in enumerate(table.extract()[2:],start=2):
                cells=[clean(c) for c in raw[1:]]
                label=cells[0]
                if len(cells)!=12:
                    raise ValueError('Unexpected table columns')
                profile_id=f'daito-2026-p{page_index+1}-r{row_index-1:02}'
                evidence=f'Official FY2026 PDF page {page_index+1} (printed page {page_index}), row: {label}.'
                rules={key:parse_rule(cells[col], evidence) for key,col in [('general',1),('plastic',4),('pet',7),('cans',10),('small',11)]}
                rules['small']['months']=[5,7,9,11,2]
                for category,col in [('general',2),('plastic',5),('pet',8)]:
                    for offset,key,year in [(0,'last_december',2026),(1,'first_january',2027)]:
                        match=re.match(r'(\d+)/(\d+)',cells[col+offset])
                        if not match: raise ValueError('Missing New Year boundary')
                        iso=f'{year}-{int(match[1]):02}-{int(match[2]):02}'
                        rules[category][key]=iso; rules[category]['explicit_dates'].append(iso)
                # Crop inside row edges, excluding the kana index column.
                bbox=table.rows[row_index].bbox
                crop=[43,round(bbox[1]+1,3),576,round(bbox[3]-1,3)]
                profiles.append({'id':profile_id,'label_ja':label,'source_page':page_index+1,
                                 'row_bbox':crop,'source_cells':cells,'rules':rules})
                for item in expand_addresses(label):
                    item['profile_id']=profile_id; item['status']='supported'; addresses.append(item)
    if len(profiles)!=57: raise ValueError('Incomplete citywide source rows')
    for name in ['三洋町','大字寺川','大字野崎']:
        item=address(name); item.update(profile_id=None,status='unverified'); addresses.append(item)
    identifiers=[a['id'] for a in addresses]
    if len(set(identifiers))!=len(identifiers): raise ValueError('Conflicting address mappings')
    return {'sha256':PIN,'source_id':'daito-fy2026','version_id':'daito-fy2026-citywide-v2',
            'pdf_url':'https://www.city.daito.lg.jp/uploaded/attachment/41928.pdf',
            'start':'2026-04-01','end':'2027-03-31','page_updated_at':'2026-03-02','publication_date':None,
            'reviewed_at':datetime.now(timezone.utc).isoformat(),
            'address_reference_urls':['https://www.city.daito.lg.jp/soshiki/70/42883.html',
                                      'https://www.city.daito.lg.jp/reiki_int/reiki_honbun/k220RG00002202.html'],
            'review_note':'All 57 visible rows checked against rendered PDF pages 2 and 3. Grouped chome are expanded explicitly. 新町 requires shopping-street side. The six non-東本町 Shinden names are cross-referenced to the city address lists. 大字北條 is a spelling alias of the source’s 大字北条. 三洋町, 大字寺川 and 大字野崎 have no explicit household-calendar row and remain unverified; business waste guidance is not substituted.',
            'profiles':profiles,'addresses':addresses}

if __name__=='__main__':
    result=build(ROOT/'data/daito-2026.pdf')
    (ROOT/'data/reviewed-daito-citywide-2026.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
    print(f"Reviewed {len(result['profiles'])} source rows and {len(result['addresses'])} address choices")
