"""Taipei Rapid Transit Corporation open data. See TAIPEI.md before reuse."""
from collections import defaultdict
import csv
import hashlib
import json
import math
from pathlib import Path
import re
import statistics
from urllib.request import urlopen

DAY = '2026-11-30'
FILES = {
    'daily.csv': (
        'https://data.taipei/api/dataset/660e3969-c011-481c-aa24-8a949ac2d62d/'
        'resource/eb275f8c-646c-4deb-888c-bd892cc0e79d/download',
        '553126f872004a864c34f4cc55159057a790f3631d9c6e9bf4a0fbbf06012810'),
    'od': (
        'https://tcgmetro.blob.core.windows.net/stationod/%E8%87%BA%E5%8C%97%E6%8D%B7%E9%81%8B%E6%AF%8F%E6%97%A5%E5%88%86%E6%99%82%E5%90%84%E7%AB%99OD%E6%B5%81%E9%87%8F%E7%B5%B1%E8%A8%88%E8%B3%87%E6%96%99_202611.csv',
        '23a4bb6d5d9a2680a11c3ce772edcf637103ec62d275c02bd6a8f79ec44555fb'),
    '128428.data': (
        'https://data.taipei/api/dataset/cfa4778c-62c1-497b-b704-756231de348b/'
        'resource/307a7f61-e302-4108-a817-877ccbfca7c1/download',
        '134d8488c240fb23e04535db6a94da73006f890c83617eeedaa9b26c9f120015'),
    '131732.data': (
        'https://data.taipei/api/dataset/733ff034-5a2b-442f-832a-c7d89add0ccb/'
        'resource/cca16a48-2753-4d3d-9142-ce14f7f9fdd0/download',
        'da251b57278f65a12c44be6f4675e8f246866baa19a08fee8a99afeb7b11ab47'),
}
CACHE = Path('private/taipei-current')
ROUTES = {'R-1': 'red', 'G-1': 'jade', 'BR-1': 'brown', 'BL-1': 'blue', 'O-1': 'orange',
          'R-3': 'redShuttle', 'G-3': 'jadeShuttle', 'O-2': 'orangeBranch'}

# Y07–Y20 in route order, joined to the same official entrance file.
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


def network():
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
                         for code, label in stops]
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

    if len(names) != 120 or len(lines) != 9:
        raise ValueError('Unexpected topology')
    if len({c for group in codes.values() for c in group}) != 136:
        raise ValueError("Unexpected station code count")
    return names, lines, ["/".join(codes[n]) for n in names]


def build():
    CACHE.mkdir(parents=True, exist_ok=True)
    for name in FILES:
        fetch(name)
    names, lines, codes = network()
    aliases = {'大橋頭站': '大橋頭', 'BL板橋': '板橋', 'G大坪林': '大坪林',
               'O景安': '景安', 'O頭前庄': '頭前庄'}
    index = {label: i for i, label in enumerate(names)}
    index.update({k: index[v] for k, v in aliases.items()})
    official = next(int(n) for y, m, d, _, n in rows('daily.csv', 'cp950') if f'{y}-{m}-{d}' == DAY)
    seen, ends, trips = set(), set(), []
    hours = [0, 1, *range(5, 24)]
    origins, exits = [0]*len(names), [0]*len(names)
    hourly = [[0 if h in hours else None for h in range(24)] for _ in names]
    with (CACHE / 'od').open('rb') as file:
        if next(file).decode('utf-8-sig').strip() != '日期,時段,進站,出站,人次':
            raise ValueError('Unexpected OD header')
        prefix = (DAY + ',').encode()
        for row in file:
            if not row.startswith(prefix):
                continue
            _, h, a, b, n = row.decode().strip().split(',')
            h, i, j, n = int(h), index[a], index[b], int(n)
            if h not in hours or n < 0 or (h, i, j) in seen:
                raise ValueError('Unexpected OD cell')
            seen.add((h, i, j))
            ends.add(j)
            if n:
                trips.append([h, i, j, n])
                origins[i] += n
                exits[j] += n
                hourly[j][h] += n
    if len(ends) != 109 or len(seen) != len(names)*len(ends)*len(hours):
        raise ValueError('Incomplete matrix')
    missing = sorted(set(range(len(names))) - ends)
    for station in missing:
        hourly[station] = [None]*24
    total = sum(origins)
    if total != sum(exits) or abs(official-total)*400 > official:
        raise ValueError('Unexpected daily difference')
    data = dict(names=names, codes=codes, lines=lines, date=DAY, official=official,
                mirrored=total, hours=hours, trips=trips, origins=origins, exits=exits,
                hourlyExits=hourly, unavailableExits=missing)
    path = Path('public/taipei') / (DAY + '.json')
    path.parent.mkdir(exist_ok=True, parents=True)
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')), encoding='utf8')
    print(DAY, len(seen), total, official, len(trips))


if __name__ == '__main__':
    build()
