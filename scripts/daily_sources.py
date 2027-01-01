"""Read-only source checks. Never publish a projection or rewrite the reviewed catalog."""
import calendar
import csv
import hashlib
import io
import json
import os
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timezone
from decimal import Decimal
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from zipfile import ZipFile

import paris_geo
import public_bart
import taipei_current

CUTOFF = date(2026, 7, 1)
TODAY = datetime.now(timezone.utc).date()
CATALOG = json.loads((Path(__file__).resolve().parents[1] / 'data/current/catalog.json').read_text())
MIB = 1024 * 1024


def check(condition):
    if not condition:
        raise ValueError('Unexpected source shape or coverage')


def fetch(url, limit=8 * MIB):
    request = Request(url, headers={'User-Agent': 'MetroInMotion/1.0 (https://github.com/ambikc/metro)'})
    with urlopen(request, timeout=25) as response:
        check(response.status == 200 and response.geturl().startswith('https://'))
        data = response.read(limit + 1)
        check(0 < len(data) <= limit)
        return data


def report(city, first, last, count, units):
    check(CUTOFF <= first <= last <= TODAY and 0 < count < 100_000_000)
    baseline = CATALOG[city]['passengers']
    status = 'New' if baseline is None or first > date.fromisoformat(baseline) else (
        'Same period' if first.isoformat() == baseline else 'Behind release')
    period = str(first) if first == last else f'{first} to {last}'
    return f'{status} · {period} · {count:,} {units}'


def madrid():
    data = fetch('https://www.ine.es/jaxiT3/files/t/es/csv_bdsc/20193.csv')
    periods = {}
    for row in csv.reader(io.StringIO(data.decode('utf-8-sig')), delimiter=';'):
        if row[:3] != ['Urbano por metro', '28079 Madrid', 'Viajeros transportados']:
            continue
        first = datetime.strptime(row[3], '%YM%m').date()
        days = calendar.monthrange(first.year, first.month)[1]
        last = first.replace(day=days)
        if first < CUTOFF or last > TODAY:
            continue
        check(first not in periods and re.fullmatch(r'[0-9]{1,3}(?:\.[0-9]{3})*', row[4]))
        periods[first] = last, round(int(row[4].replace('.', '')) * 1000 / days)
    first = max(periods)
    return report('madrid', first, *periods[first], 'estimated rides/day')


def london():
    data = fetch('https://data.london.gov.uk/download/ep8ow/06a805f6-77c6-481a-8b08-ddef56afffdd/tfl-journeys-type.csv')
    periods = {}
    for row in csv.DictReader(io.StringIO(data.decode('utf-8-sig'))):
        first = datetime.strptime(row['Period beginning'], '%d-%b-%y').date()
        last = datetime.strptime(row['Period ending'], '%d-%b-%y').date()
        if first < CUTOFF or last > TODAY:
            continue
        days = int(row['Days in period'])
        check(days == (last - first).days + 1 and first not in periods and 1 <= days <= 60)
        millions = Decimal(row['Underground journeys (m)'])
        check(0 < millions < 1000)
        periods[first] = last, round(millions * 1_000_000 / days)
    first = max(periods)
    return report('london', first, *periods[first], 'estimated Underground journeys/day')


def ktmb():
    data = fetch('https://storage.data.gov.my/transportation/ktmb/ridership_ktmb_daily.csv')
    counts = {'komuter': {}, 'komuter_utara': {}}
    for row in csv.DictReader(io.StringIO(data.decode('utf-8-sig'))):
        service = row['service']
        if service in counts:
            day = date.fromisoformat(row['date'])
            if CUTOFF <= day <= TODAY:
                check(day not in counts[service])
                counts[service][day] = int(row['ridership'])
    results = []
    for service, city in [('komuter', 'komuter'), ('komuter_utara', 'utara')]:
        if not counts[service]:
            results.append(f'{city} missing')
            continue
        day = max(counts[service])
        results.append(city + ' · ' + report(city, day, day, counts[service][day], 'transactions'))
    return '<br>'.join(results)


def taipei():
    # The index points to very large monthly matrices. Only use the month
    # fields. Never follow a URL supplied by a downloaded row.
    data = fetch('https://data.taipei/api/dataset/63f31c7e-7fc3-418b-bd82-b95158755b4d/resource/eb481f58-1238-4cff-8caa-fa7bb20cb4f4/download')
    rows = csv.reader(io.StringIO(data.decode('utf-8-sig')))
    check(next(rows)[1:4] == ['西元年', '月', 'URL'])
    months = set()
    for row in rows:
        first = date(int(row[1]), int(row[2]), 1)
        if first >= CUTOFF and first.replace(day=calendar.monthrange(first.year, first.month)[1]) <= TODAY:
            check(first not in months and row[3].endswith(first.strftime('_%Y%m.csv')))
            months.add(first)
    latest = max(months)
    baseline = date.fromisoformat(CATALOG['taipei']['passengers']).replace(day=1)
    status = 'New' if latest > baseline else 'Same period' if latest == baseline else 'Behind release'
    return f'{status} · {latest:%Y-%m} OD index · check matrix against daily report before reuse'


def taipei_daily():
    resources = json.loads(fetch('https://data.gov.tw/api/v2/rest/dataset/128641'))['result']['distribution']
    months = {}
    base = 'https://data.taipei/api/dataset/660e3969-c011-481c-aa24-8a949ac2d62d/resource/'
    for entry in resources:
        match = re.search(r'_([0-9]{6})$', entry['resourceDescription'])
        if not match:
            continue
        month = datetime.strptime(match[1], '%Y%m').date()
        if month < CUTOFF or month > TODAY:
            continue
        # Only accept a resource ID under this specific Taipei collection.
        link = entry['resourceDownloadUrl']
        check(month not in months and re.fullmatch(re.escape(base) + r'[0-9a-f-]{36}/download', link))
        months[month] = link
    first = max(months)
    rows = csv.reader(fetch(months[first]).decode('cp950').splitlines())
    check(next(rows) == ['西元年', '月', '日', '星期', '人次'])
    counts = {}
    for year, month, day, _, total in rows:
        key = date(int(year), int(month), int(day))
        check(key.replace(day=1) == first and key not in counts and int(total) > 0)
        counts[key] = int(total)
    check(len(counts) == calendar.monthrange(first.year, first.month)[1])
    last = max(counts)
    return report('taipei', last, last, counts[last], 'reported journeys')


def bart_total(archive, day, member):
    trips, hours, starts, ends = set(), set(), set(), set()
    total = 0
    with ZipFile(io.BytesIO(archive)) as z:
        check(z.namelist() == [member] and z.getinfo(member).file_size <= 100 * MIB)
        with z.open(member) as stream:
            check(stream.readline(512).decode('utf-8-sig').strip() ==
                  'Date,60 min - Exit,Entry Station Four-Letter Code,Exit Station Four-Letter Code,# of Total Exits')
            # Read only the final service day's cells into memory.
            prefix = day.isoformat().encode() + b','
            for raw in stream:
                if not raw.startswith(prefix):
                    continue
                _, hour, origin, dest, count = raw.strip().split(b',')
                hour, count = int(hour), int(count)
                if hour == 3 and count == 0 and member.endswith('_provisional.csv'):
                    continue
                key = hour, origin, dest
                check(count >= 0 and key not in trips and len(origin) == len(dest) == 4)
                trips.add(key)
                hours.add(hour)
                starts.add(origin)
                ends.add(dest)
                total += count
    check(len(starts) == 50 and starts == ends and hours == set(range(4, 27)))
    return total


def bart():
    base = 'https://ridership.bart.gov/data/hourly-od/'
    index = fetch(base + 'index.html').decode()
    # Resolve only strict monthly filenames under BART's archive path.
    months = {}
    for token, suffix in re.findall(r'href="/data/hourly-od/([0-9]{6})_FlatODbyHour(_provisional)?\.zip"', index):
        first = datetime.strptime(token, '%Y%m').date()
        end = first.replace(day=calendar.monthrange(first.year, first.month)[1])
        if first >= CUTOFF and end <= TODAY and (end not in months or not suffix):
            months[end] = suffix
    day = max(months)
    stem = day.strftime('%Y%m_FlatODbyHour') + months[day]
    archive = fetch(base + stem + '.zip', 16 * MIB)
    total = bart_total(archive, day, stem + '.csv')
    result = report('bay', day, day, total, 'provisional exits' if months[day] else 'exits')
    if day.isoformat() == CATALOG['bay']['passengers'] and hashlib.sha256(archive).hexdigest() != public_bart.FILES['od.zip'][1]:
        result += ' · archive revised, review required'
    return result


def geography(label, url, pin):
    data = fetch(url)
    if label.startswith('Paris'):
        data = b'\n'.join(sorted(data.splitlines()))
    if label.startswith('BART'):
        rows = json.loads(data)['features']
        rows.sort(key=lambda row: json.dumps(row, sort_keys=True))
        data = json.dumps(rows, sort_keys=True, separators=(',', ':')).encode()
    return 'Matches reviewed snapshot' if hashlib.sha256(data).hexdigest() == pin else 'Changed · review required'


def inspect(item):
    label, task = item
    try:
        result = task() if callable(task) else geography(label, *task)
    except HTTPError as error:
        result = f'Unavailable · HTTP {error.code}'
    except Exception as error:
        # Avoid echoing untrusted source text or URLs into Actions commands.
        result = f'Unavailable or invalid · {type(error).__name__}'
    return f'| {label} | {result} |'


def main():
    tasks = {
        'BART': bart, 'London TfL': london, 'Madrid INE': madrid,
        'Taipei TRTC': taipei, 'Taipei daily control': taipei_daily, 'KTM Komuter': ktmb,
        'KTMB station feed': ('https://api.data.gov.my/gtfs-static/ktmb', '2a88e010bfe7507c5a3f579b2acadeaa0a54463526b73e3060cf1200ae4d4812'),
        'BART stops': public_bart.FILES['stations.json'],
        'BART routes': public_bart.FILES['routes.json'],
        'Paris stations': (paris_geo.BASE + paris_geo.STOPS + '/exports/csv', paris_geo.DIGESTS[paris_geo.STOPS]),
        'Paris lines': (paris_geo.BASE + paris_geo.TRACKS + '/exports/csv', paris_geo.DIGESTS[paris_geo.TRACKS]),
        'Taipei entrances': taipei_current.FILES['128428.data'],
        'Taipei routes': taipei_current.FILES['131732.data'],
        'London NaPTAN': ('https://naptan.api.dft.gov.uk/v1/access-nodes?dataFormat=csv&atcoAreaCodes=940',
                          '9d0c5e5e6a7bc088e7e194a3f71cc20396f39a734aabf34dce96d9badc94b4ca'),
    }
    lines = [f'## Public source check · {TODAY} UTC', '',
             'Candidate observations from July 2026 onward. Review licensing, coverage, revisions and station matches before publishing. No release changes were made.',
             '', '| Source | Result |', '| --- | --- |']
    with ThreadPoolExecutor(max_workers=4) as pool:
        lines.extend(pool.map(inspect, tasks.items()))
    summary = '\n'.join(lines) + '\n'
    print(summary)
    if 'GITHUB_STEP_SUMMARY' in os.environ:
        with open(os.environ['GITHUB_STEP_SUMMARY'], 'a', encoding='utf-8') as output:
            output.write(summary)


if __name__ == '__main__':
    main()
