"""Taipei Rapid Transit Corporation open data. See TAIPEI.md before reuse."""
import argparse
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
import csv
import hashlib
import json
import math
from pathlib import Path
import re
import statistics
from urllib.request import urlopen

GAPS = {'2022-03-01': 372, '2022-03-02': 576, '2022-03-03': 603}
FILES = {
    'daily.csv': (
        'https://data.taipei/api/dataset/660e3969-c011-481c-aa24-8a949ac2d62d/'
        'resource/7ce052b4-b64d-433e-8ef2-f788448d9fc3/download',
        'c2a332d0285b2d6aa2483992d9268d76955f5794648e8f88582dc7a1ce9134ea'),
    'od': (
        'https://raw.githubusercontent.com/ShihWen/tpe-mrt-traffic-etl/'
        '7c075d9d3c5a9f594476744c9a4d79725934fee4/demo-data/staging-data/traffic/mrt_traffic_202203.csv',
        '92efee80fb6fb029512b9411b40945781e786a3b4ce9aed3712c6604af561f2c'),
    '128428.data': (
        'https://data.taipei/api/dataset/cfa4778c-62c1-497b-b704-756231de348b/'
        'resource/307a7f61-e302-4108-a817-877ccbfca7c1/download',
        '134d8488c240fb23e04535db6a94da73006f890c83617eeedaa9b26c9f120015'),
    '131732.data': (
        'https://data.taipei/api/dataset/733ff034-5a2b-442f-832a-c7d89add0ccb/'
        'resource/cca16a48-2753-4d3d-9142-ce14f7f9fdd0/download',
        'da251b57278f65a12c44be6f4675e8f246866baa19a08fee8a99afeb7b11ab47'),
}
CACHE = Path('private/taipei')
ROUTES = {'R-1': 'red', 'G-1': 'jade', 'BR-1': 'brown', 'BL-1': 'blue', 'O-1': 'orange',
          'R-3': 'redShuttle', 'G-3': 'jadeShuttle', 'O-2': 'orangeBranch'}

# The Circular line changed operator after 2022. Its Y07–Y20 order is
# historical station metadata, joined to the same official entrance file.
CIRCULAR = '大坪林 十四張 秀朗橋 景平 景安 中和 橋和 中原 板新 Y板橋 新埔民生 頭前庄 幸福 新北產業園區'.split()


def fetch(name):
    url, expected = FILES[name]
    file = CACHE / name
    if not file.exists():
        with urlopen(url, timeout=90) as response:
            content = response.read()
    else:
        content = file.read_bytes()
    if hashlib.sha256(content).hexdigest() != expected:
        raise ValueError(f'{name} changed. Review the new release and license before updating.')
    file.write_bytes(content)


def rows(name, encoding='utf-8-sig'):
    with (CACHE / name).open(encoding=encoding, newline='') as f:
        reader = csv.reader(f)
        next(reader)
        yield from reader


def curve(points):
    """Interpolate entrance centroids with a short shared tangent at each stop."""
    def tangent(i):
        a, b = points[max(i-1, 0)], points[min(i+1, len(points)-1)]
        return [(y-x)*0.13 for x, y in zip(a, b)]

    path, stops = [], []
    for i, (a, b) in enumerate(zip(points, points[1:])):
        stops.append(len(path))
        c, d = tangent(i), tangent(i+1)
        length = math.hypot((b[0]-a[0])*101000, (b[1]-a[1])*111200)
        if not 300 < length < 4000:
            raise ValueError(f'Unexpected stop spacing {length} m')
        for j in range(16):
            t = j / 16
            u = 1 - t
            path.append([round(u**3*x + 3*u*u*t*(x+dx) + 3*u*t*t*(y-dy) + t**3*y, 7)
                         for x, y, dx, dy in zip(a, b, c, d)])
    stops.append(len(path))
    path.append(points[-1])
    return path, stops


def network(include_r01=False):
    entrances = defaultdict(list)
    for _, label, exit_id, x, y, _ in rows('128428.data', 'cp950'):
        name = '台北車站' if label.startswith('台北車站M') else label.split('站出口')[0]
        if name == '板橋' and exit_id in ('4', '5'):
            name = 'Y板橋'
        entrances[name].append((float(x), float(y)))

    names, lines = [], []
    codes = defaultdict(list)
    services = {}
    for _, route, _, direction, raw, _ in rows('131732.data'):
        key = ROUTES.get(route.strip("'"))
        if direction != '0' or not key:
            continue
        stops = re.findall(r"'\d+,(\w+),([^']+)'", raw)
        if key == 'orangeBranch':
            # Model the shared O01–O12 trunk once. Route branch riders via O12.
            stops = stops[[code for code, _ in stops].index('O12'):]
        services[key] = [(code, label if label == '台北車站' else label.removesuffix('站'))
                         for code, label in stops if include_r01 or code != "R01"]  # Post-2022 extension
    services['circular'] = [(f'Y{i:02}', name) for i, name in enumerate(CIRCULAR, 7)]
    for key in [*ROUTES.values(), 'circular']:
        ids, points = [], []
        for code, name in services[key]:
            if not entrances[name]:
                raise ValueError(f'No entrance for {code} {name}')
            point = [round(statistics.mean(v), 7) for v in zip(*entrances[name])]
            points.append(point)
            if name not in names:
                names.append(name)
            if code not in codes[name]:
                codes[name].append(code)
            ids.append(names.index(name))
        path, indices = curve(points)
        lines.append(dict(key=key, ids=ids, path=path, indices=indices))

    if len(names) != 119 + include_r01 or len(lines) != 9:
        raise ValueError('Unexpected topology')
    if len({c for group in codes.values() for c in group}) != 135 + include_r01:
        raise ValueError("Unexpected station code count")
    return names, lines, ["/".join(codes[n]) for n in names]


def compare(original):
    """Compare every cell, including zero counts."""
    def cells(file):
        result = {}
        with file.open(encoding='utf-8-sig', newline='') as f:
            reader = csv.reader(f)
            if next(reader) != ['日期', '時段', '進站', '出站', '人次']:
                raise ValueError('Unexpected OD header')
            for date, hour, a, b, n in reader:
                date = date.replace('/', '-')
                if date not in GAPS:
                    continue
                key = date, int(hour), a, b
                if key in result:
                    raise ValueError(f'Duplicate OD cell {key}')
                result[key] = int(n)
        return result

    supplied = cells(original)
    if len(supplied) != 297381 * len(GAPS) or supplied != cells(CACHE / 'od'):
        raise ValueError('The supplied file does not match all March 1–3 cells')
    print('All 892,143 cells match the supplied file.')


def read_days(names):
    aliases = {'大橋頭站': '大橋頭', 'BL板橋': '板橋'}
    index = {name: i for i, name in enumerate(names)}
    official = {f'{y}-{m}-{d}': int(n) for y, m, d, _, n in rows('daily.csv', 'cp950')}
    # Check all three complete dates in the historical extract.
    # Never scale the station pairs to force agreement with the daily summary.
    stations = {day: set() for day in GAPS}
    observed = {day: set() for day in GAPS}
    totals = dict.fromkeys(GAPS, 0)
    hours = {0, 1, *range(5, 24)}
    trips = {day: [] for day in GAPS}
    origins = {day: defaultdict(int) for day in GAPS}
    exits = {day: defaultdict(int) for day in GAPS}
    hourly = {day: defaultdict(int) for day in GAPS}
    for date, hour, a, b, count in rows('od'):
        hour, count = int(hour), int(count)
        pair = hour, a, b
        if date not in GAPS or hour not in hours or pair in observed[date] or count < 0:
            raise ValueError(f'Unexpected cell {date} {pair}')
        observed[date].add(pair)
        stations[date].update((a, b))
        totals[date] += count
        a, b = aliases.get(a, a), aliases.get(b, b)
        origins[date][a] += count
        exits[date][b] += count
        hourly[date][b, hour] += count
        i, j = index[a], index[b]
        if count:
            trips[date].append([hour, i, j, count])
    days = []
    for day, gap in GAPS.items():
        if (len(stations[day]) != 119 or len(observed[day]) != len(hours)*119**2 or
                stations[day] != stations['2022-03-01'] or official[day]-totals[day] != gap):
            raise ValueError(f'Unreviewed coverage or daily difference for {day}')
        print(day, 'official', official[day], 'mirrored OD', totals[day], 'difference', gap)
        if (sum(origins[day].values()) != totals[day] or sum(exits[day].values()) != totals[day]
                or len(origins[day]) != 119 or len(exits[day]) != 119
                or any(sum(hourly[day][s, h] for h in hours) != n for s, n in exits[day].items())):
            raise ValueError(f'Inconsistent station totals for {day}')
        selected = trips[day]
        if (sum(t[3] for t in selected) != totals[day] or
                {i for _, i, _, _ in selected} != set(index.values()) or
                {j for _, _, j, _ in selected} != set(index.values())):
            raise ValueError(f'Incomplete station mapping for {day}')
        print(day, 'selected', sum(t[3] for t in selected),
              'same station', sum(n for _, i, j, n in selected if i == j))
        days.append(dict(date=day, official=official[day], mirrored=totals[day],
                         hours=sorted(hours), trips=selected,
                         origins=[origins[day][s] for s in names],
                         exits=[exits[day][s] for s in names],
                         hourlyExits=[[hourly[day].get((s, h)) for h in range(24)]
                                      for s in names]))
    return days


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--compare', type=Path, help='Local official March 2022 OD CSV')
    args = parser.parse_args()
    CACHE.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(max_workers=3) as pool:
        list(pool.map(fetch, FILES))
    if args.compare:
        compare(args.compare)
    names, lines, codes = network()
    days = read_days(names)
    out = Path('public')
    out.mkdir(exist_ok=True)
    for day in days:
        payload = json.dumps(dict(names=names, codes=codes, lines=lines, **day),
                             ensure_ascii=False, separators=(',', ':'))
        (out / (day['date'] + '.json')).write_text(payload, encoding='utf8')
