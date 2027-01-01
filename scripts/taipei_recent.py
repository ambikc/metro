"""Rebuild recent Taipei OD replays. Requires DuckDB 1.5.3. See TAIPEI.md."""
import csv
from hashlib import sha256
import json
from pathlib import Path
from urllib.request import urlopen

import duckdb

from taipei import CACHE, fetch, network
from taipei_totals import daily_totals

BASE = ('https://raw.githubusercontent.com/LauraLiao0912/Taipei-Metro-Anomaly-Detection/'
        '5221a071abd52caba5ce912c0a701e66076f77c8/data/processed/')
ROOT = Path('private/tpe-year/od')
OUTPUT = Path('public/taipei')
R01 = '2026-08-30'
EXCLUDE = {'2025-12-31', '2026-01-01', '2026-06-29', '2026-06-30'}
ALIASES = {'大橋頭站': '大橋頭', 'BL板橋': '板橋', 'G大坪林': '大坪林',
           'O景安': '景安', 'O頭前庄': '頭前庄'}
DIGESTS = {
    'metadata/station_mapping.csv':
        '9f099aecacc292a5629eaa03bbd98cd952e76f051ef786bec13014dbd266d219',
    'od_hourly/year_month=202511/source_202511.parquet':
        'ef8997e4d8d67744a02ad71c9697b4b94a5c21bd558105150494904bcd53aa94',
    'od_hourly/year_month=202512/source_202512.parquet':
        '4a87e0981c426eeb123a44279fc7312ff13bfc41fc21fbaae5849af394314017',
    'od_hourly/year_month=202601/source_202512.parquet':
        '3943d8d3c286d393f7157475fc7c620b4c4b63a6dfafb680a1f651ff6ef36d90',
    'od_hourly/year_month=202601/source_202601.parquet':
        'ab26b1b9f5c6ed84f003d34ef6e48c0cb62867cb19cb33d5a3958122b64c4276',
    'od_hourly/year_month=202602/source_202602.parquet':
        'bbac8f5b01173bebe6c216676333eb89d8df51b940ca5b90aca37cfee419e9d4',
    'od_hourly/year_month=202603/source_202603.parquet':
        'a8dbb3aaeb3b281fa92f23a37f735898ae44268fa37c6bf1db074ad75a6fe566',
    'od_hourly/year_month=202604/source_202604.parquet':
        'cd59d4ef32b6c4c85b5ba219217b6ce620be19809be267cfc9a1e2d40f2420ba',
    'od_hourly/year_month=202605/source_202605.parquet':
        '8a75f17bfc29780f2179f9524268dd81cb3f2acebd94b237984d01c95ee34131',
    'od_hourly/year_month=202606/source_202606.parquet':
        '5fa181397f6aa7785667fbd5cfa652f1fc93f1adca4b3742987422d04eb3f23e',
    'od_hourly/year_month=202607/source_202607.parquet':
        '0fd3f168f37c2952c093a69c7635622d0698bc335140f8cf7e8890828b249d91',
    'od_hourly/year_month=202608/source_202608.parquet':
        '31322d99c445bbd9b6607348c7f1a683e5c0dc5c4e0712076a63145d59adc88b',
    'od_hourly/year_month=202609/source_202609.parquet':
        '7ccc2cb0808f62466d78b89c8a66f6367cd0b3a07869ba7b762d7a24e797314d',
    'od_hourly/year_month=202610/source_202610.parquet':
        '90ad2aa5c8ea4987dc80b5fcb21e4ab3f0bab8e7f04d677b5ca12918ecd06e12',
}


def inputs():
    CACHE.mkdir(parents=True, exist_ok=True)
    for filename in ('128428.data', '131732.data'):
        fetch(filename)
    for key, digest in DIGESTS.items():
        path = ROOT / key
        path.parent.mkdir(parents=True, exist_ok=True)
        if not path.exists():
            with urlopen(BASE + key, timeout=90) as source:
                path.write_bytes(source.read())
        if sha256(path.read_bytes()).hexdigest() != digest:
            raise ValueError(f'Unreviewed source {key}')
    with (ROOT / 'metadata/station_mapping.csv').open(encoding='utf-8-sig') as f:
        stations = {int(row['station_id']): ALIASES.get(row['station'], row['station'])
                    for row in csv.DictReader(f)}
    return stations, daily_totals()


def build(db, month, stations, official):
    files = [str(ROOT / key) for key in DIGESTS if f'year_month={month}/' in key]
    db.read_parquet(files, hive_partitioning=False).create_view('od', replace=True)
    # Validate even zero cells and preserve every published exit hour.
    coverage = db.sql("""
        SELECT date::varchar, sum(passenger_count), list(distinct hour order by hour),
               list(distinct origin_id), list(distinct destination_id), count(*),
               count(distinct (hour,origin_id,destination_id)), min(passenger_count),
               count(passenger_count)
        FROM od GROUP BY date ORDER BY date
    """).fetchall()
    for day, total, hours, starts, ends, cells, unique, minimum, counts in coverage:
        expanded = day >= '2026-08-01'
        if not (len(starts) == 119 + expanded and len(ends) == 108 + expanded and
                cells == counts == unique == len(starts)*len(ends)*len(hours) and
                {0, 1, *range(5, 24)} <= set(hours) <= set(range(24)) and minimum >= 0):
            raise ValueError(f'Invalid matrix {day}')
        if (abs(official[day] - total) * 400 > official[day]) != (day in EXCLUDE):
            raise ValueError(f'Unexpected difference {day}')
        if day in EXCLUDE:
            continue

        names, lines, codes = network(day >= R01)
        # August's schema lists R01 from day one, including weeks of zero cells.
        ids = {i: names.index(label) if label in names else -1 for i, label in stations.items()}
        if len({ids[i] for i in starts}) != len(starts) or len({ids[i] for i in ends}) != len(ends):
            raise ValueError(f'Non-unique station mapping {day}')
        missing = sorted(set(range(len(names))) - {ids[i] for i in ends})
        if len(missing) != 11:
            raise ValueError(f'Unexpected missing exits {day}')
        hourly = [[0 if h in hours and i not in missing else None for h in range(24)]
                  for i in range(len(names))]
        origins, exits = [0]*len(names), [0]*len(names)
        trips = []
        for h, a, b, n in db.execute("""
                SELECT hour,origin_id,destination_id,passenger_count FROM od
                WHERE date = ? AND passenger_count > 0 ORDER BY 1,2,3""", [day]).fetchall():
            i, j = ids[a], ids[b]
            if min(i, j) < 0:
                raise ValueError(f'Unmapped flow {day}')
            origins[i] += n
            exits[j] += n
            hourly[j][h] += n
            trips.append((h, i, j, n))
        if not sum(origins) == sum(exits) == total:
            raise ValueError(f'Unbalanced totals {day}')
        payload = dict(names=names, codes=codes, lines=lines, date=day, official=official[day],
                       mirrored=total, hours=hours, trips=trips, origins=origins, exits=exits,
                       hourlyExits=hourly, unavailableExits=missing)
        (OUTPUT / f'{day}.json').write_text(
            json.dumps(payload, ensure_ascii=False, separators=(',', ':')), encoding='utf8')
        yield day


if __name__ == '__main__':
    stations, official = inputs()
    OUTPUT.mkdir(parents=True, exist_ok=True)
    with duckdb.connect(config={'threads': 3}) as db:
        verified = set()
        for month in sorted({key.split('=')[1][:6] for key in DIGESTS if '=' in key}, reverse=True):
            verified.update(build(db, month, stations, official))
            print(month, len(verified), 'dates verified', flush=True)
        if verified != {d for d in official if '2025-11-01' <= d <= '2026-10-31'} - EXCLUDE:
            raise ValueError('Unexpected calendar coverage')
