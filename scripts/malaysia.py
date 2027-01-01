"""Make two aggregate KTMB transaction-day datasets. See MALAYSIA.md for rights and scope."""
import csv
import hashlib
import json
import shutil
import urllib.request
import zipfile
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / 'private/malaysia'
BASE = 'https://storage.data.gov.my/transportation/ktmb/'
GTFS = 'https://api.data.gov.my/gtfs-static/ktmb'
DATES = ['2026-12-30']
# Check only the selected rows of the growing annual files, in source order.
OD_HASH = {
    'komuter': 'a4bbf769f5e4cb9962572db25a8e50355f53a0f94988f60c5ce76bdf3faf1f71',
    'komuter_utara': '668c8f021622d565b361cde9e59b9753e2633e3a436b750d30ba7f16dab15df7',
}
# Pin the combined station geography, line order, totals and trips even as feeds rotate.
EXPECTED = {
    'komuter': [
        '4866b1bd4961f840fc92df9308a0f3fb44cf350a8645999aeb4084c5937ee3f4',
    ],
    'komuter_utara': [
        'c72d00329052a553cbdf257028ee33dca286cfcd2d09bf0afffe4e622dcfd446',
    ],
}
DAILY = {'komuter': [15772], 'komuter_utara': [16927]}
NETWORKS = {
    'komuter': ('komuter_weekday', 58, {'KC05_KB18': 'ktmSeremban', 'KA15_KD19': 'ktmKlang'}),
    'komuter_utara': ('komuter_utara', 23, {'100_9000': 'ktmIpoh', '100_47300': 'ktmPadang'}),
}
# GTFS spelling to KITS spelling. Keep the latter in the interface.
ALIASES = {
    'TANJUNG MALIM': 'TANJONG MALIM',
    'TELUK GADONG': 'TELOK GADONG',
    'TELUK PULAI': 'TELOK PULAI',
    'PELABUHAN KLANG': 'PELABUHAN KLANG SELATAN',
    'PERHENTIAN MIDVALLEY': 'MIDVALLEY',
    'PULAU SEBANG / TAMPIN': 'PULAU SEBANG (TAMPIN)',
    'BANDAR TASIK SELATAN': 'BANDAR TASEK SELATAN',
}


def cached(name):
    path = CACHE / name
    if not path.exists():
        CACHE.mkdir(parents=True, exist_ok=True)
        tmp = CACHE / (name + '.partial')
        with urllib.request.urlopen(GTFS if name == 'feed.zip' else BASE + name, timeout=90) as src:
            with tmp.open('wb') as out:
                shutil.copyfileobj(src, out)
        tmp.replace(path)
    return path


def network(service):
    schedule, count, keys = NETWORKS[service]
    with zipfile.ZipFile(cached('feed.zip')) as feed:
        def rows(file):
            entry = feed.getinfo(file + '.txt')
            assert entry.file_size < 2_000_000
            return csv.DictReader(feed.read(entry).decode('utf-8-sig').splitlines())

        cal = next(r for r in rows('calendar') if r['service_id'] == schedule)
        assert cal['start_date'] <= '20261230' and cal['end_date'] >= '20261230'
        assert all(cal[d] == '1' for d in ['wednesday'])
        assert not any(r['service_id'] == schedule and r['date'] in
                       {d.replace('-', '') for d in DATES} for r in rows('calendar_dates'))
        stops = {s['stop_id']: s for s in rows('stops')}
        trips = [r for r in rows('trips') if r['service_id'] == schedule]
        times = defaultdict(list)
        for r in rows('stop_times'):
            times[r['trip_id']].append((int(r['stop_sequence']), r['stop_id']))

    codes, lines = [], []
    for route, key in keys.items():
        full = []
        for direction in ['0', '1']:
            sequences = [[sid for _, sid in sorted(times[r['trip_id']])] for r in trips
                         if r['route_id'] == route and r['direction_id'] == direction]
            order = max(sequences, key=len)
            assert len(set(order)) == len(order)
            assert all(sorted(seq, key=order.index) == seq for seq in sequences)
            full.append(order)
        assert full[0] == full[1][::-1]
        points, ids = [], []
        for code in full[0]:
            if code not in codes:
                codes.append(code)
            ids.append(codes.index(code))
            station = stops[code]
            lon, lat = float(station['stop_lon']), float(station['stop_lat'])
            assert 99 < lon < 103 and 2 < lat < 7
            points.append([lon, lat])
        assert len(set(map(tuple, points))) == len(ids)
        lines.append(dict(key=key, path=points, indices=list(range(len(ids))), ids=ids))
    assert len(codes) == count
    labels = [stops[c]['stop_name'] for c in codes]
    lookup = {ALIASES.get(name, name): i for i, name in enumerate(labels)}
    assert len(lookup) == count
    return lookup, lines, codes


def prepare(service, totals):
    lookup, lines, codes = network(service)
    selected = {day: [] for day in DATES}
    digest = hashlib.sha256()
    with cached(service + '_2026.csv').open('rb') as rows:
        assert next(rows).strip() == b'date,time,origin,destination,ridership'
        for raw in rows:
            if raw[:10].decode() in selected:
                digest.update(raw)
                row = raw.decode().strip().split(',')
                selected[row[0]].append(row[1:])
    assert digest.hexdigest() == OD_HASH[service]
    for day, rows in selected.items():
        names = [''] * len(codes)
        origins = [0] * len(codes)
        exits = [0] * len(codes)
        hours = sorted({int(t[:2]) for t, *_ in rows})
        assert set(range(8, 22)) <= set(hours)
        hourly = [[0 if h in hours else None for h in range(24)] for _ in codes]
        trips, seen = [], set()
        total = 0
        for t, a, b, n in rows:
            h, n = int(t[:2]), int(n)
            assert t == f'{h:02}:00' and 0 <= h < 24 and n > 0
            assert (h, a, b) not in seen
            seen.add((h, a, b))
            total += n
            for label in (a, b):
                if label.upper() in lookup:
                    idx = lookup[label.upper()]
                    assert names[idx] in ('', label)
                    names[idx] = label
            i, j = lookup.get(a.upper()), lookup.get(b.upper())
            if i is not None:
                origins[i] += n
            if j is not None:
                exits[j] += n
                hourly[j][h] += n
            if i is not None and j is not None:
                trips.append([h, i, j, n])
        assert all(names) and total == DAILY[service][DATES.index(day)] == totals[day, service]
        assert all(sum(x or 0 for x in row) == exits[j] for j, row in enumerate(hourly))
        data = dict(date=day, names=names, codes=codes, lines=lines, hours=hours, trips=trips,
                    origins=origins, exits=exits, hourlyExits=hourly, official=total)
        dest = ROOT / 'public' / ('komuter' if service == 'komuter' else 'utara')
        dest.mkdir(exist_ok=True, parents=True)
        payload = json.dumps(data, separators=(',', ':')).encode()
        checksum = hashlib.sha256(payload).hexdigest()
        assert checksum == EXPECTED[service][DATES.index(day)], 'Review source or geography change'
        print(service, day, total, sum(t[3] for t in trips), checksum)
        (dest / (day + '.json')).write_bytes(payload)


if __name__ == '__main__':
    if not __debug__:
        raise RuntimeError('Run with assertions enabled')
    with cached('ridership_ktmb_daily.csv').open() as f:
        totals = {(r['date'], r['service']): int(r['ridership']) for r in csv.DictReader(f)}
    for network_id in NETWORKS:
        prepare(network_id, totals)
