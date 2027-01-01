"""Private Bengaluru adapter. Never execute downloaded source."""
import ast, csv, hashlib, io, json, math, pathlib, urllib.request, zipfile

cache = pathlib.Path('private')
cache.mkdir(exist_ok=True)
base = 'https://raw.githubusercontent.com/'
rti = base + 'Vonter/bmrcl-ridership-hourly/6c44579b5ff3428a88bddc44baf84e436a940612/'
osm = base + 'mohitdhami/BangaloreMetroExplorer/9b50c77f4b4f9e14cc3b7a51b1bd29854025fe85/'
# Reviewed full-day OD and separately reported station entry totals.
reviewed = {
    '2025-08-12': (776725, 778020),
    '2025-08-13': (798392, 800230),
    '2025-08-14': (840435, 843684),
}


def source(name, url, digest):
    file = cache / name
    data = file.read_bytes() if file.exists() else urllib.request.urlopen(url, timeout=60).read()
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError(f'Unexpected content: {name}')
    file.write_bytes(data)
    return file


def rows(name, digest):
    with zipfile.ZipFile(source(name, rti+'data/'+name, digest)) as z:
        with z.open(z.namelist()[0]) as f:
            for row in csv.reader(io.TextIOWrapper(f, encoding='utf8'), delimiter=';'):
                if row[0] in reviewed:
                    yield row


geo = json.loads(source('geo', osm+'data/metro-data.js',
    '808b3a755d7c716f11a582452b8aa4a1155d54181eee4694a1e2e79b9fb4382e'
    ).read_text().split(' = ', 1)[1].strip().rstrip(';'))
tree = ast.parse(source('enhance.txt', rti+'enhance.py',
    '1fd9e2dca4dc621b99edc019279aeb624aeb9ab6ff571b06af6ad93048d2fb24').read_text())
orders = ast.literal_eval(next(x.value for x in tree.body if isinstance(x, ast.Assign)
                               and x.targets[0].id == 'lines'))
names = []
lines = []
locations = {}
for route in geo['lines']:
    key = route['id']
    stops = sorted((r['sequence'], r['actual'], r['on_route'], s['id'])
                   for s in geo['stations'] for r in s['routes'] if r['line'] == key)
    order = orders[key][::-1] if key == 'purple' else orders[key]
    path = route['coordinates']
    ids, indices = [], []
    for name, (_, point, valid, station) in zip(order, stops, strict=True):
        if name not in names:
            names.append(name)
        assert valid and locations.setdefault(name, station) == station
        ids.append(names.index(name))
        best = (float('inf'), 0, None)
        for i, (a, b) in enumerate(zip(path, path[1:])):
            x, y = b[0]-a[0], b[1]-a[1]
            t = max(0, min(1, ((point[0]-a[0])*x+(point[1]-a[1])*y)/(x*x+y*y or 1)))
            p = [a[0]+t*x, a[1]+t*y]
            best = min(best, (math.dist(point, p), i+1, p))
        d, index, p = best
        assert d < .003 and (not indices or index > indices[-1]), (name, best)
        path.insert(index, p)
        indices.append(index)
    lines.append(dict(key=key, path=path, ids=ids, indices=indices))
assert len(names) == len(set(locations.values())) == 83
station_ids = {name: i for i, name in enumerate(names)}
if len(station_ids) != 83 or len(set(locations.values())) != 83:
    raise ValueError('Unexpected Bengaluru network size')


def station_hours(file, digest):
    data = {date: [[None] * 24 for _ in names] for date in reviewed}
    for date, hour, name, count in rows(file, digest):
        h, n = int(hour), int(count)
        station = data[date][station_ids[name]]
        if h not in range(24) or station[h] is not None or n < 0:
            raise ValueError(f'Invalid station cell in {file}: {date} {name} {hour}')
        station[h] = n
    if any(None in row for matrix in data.values() for row in matrix):
        raise ValueError(f'Incomplete station matrix: {file}')
    return data


observed_exits = station_hours('station-hourly-exits.csv.zip',
    '8d5257d7005624820fe50d2c52034702270258ff54b100168efed7bef623409d')
observed_entries = station_hours('station-hourly.csv.zip',
    'a0469f3365c53ca25d9aed5396775fc1c6018cfc0b93e245e8bc3e1c9524bd81')
trips = {date: [] for date in reviewed}
origins = {date: [0] * len(names) for date in reviewed}
hourly_exits = {date: [[0] * 24 for _ in names] for date in reviewed}
seen = set()
for date, hour, a, b, count in rows('stationpair-hourly.csv.zip',
        'a617cdccf5fa083cc38fc0b26023adc5e168f1c57766817083548c481f519f1b'):
    h, i, j, n = int(hour), station_ids[a], station_ids[b], int(count)
    key = date, h, i, j
    if h not in range(24) or n < 0 or key in seen:
        raise ValueError(f'Invalid station pair {key}')
    seen.add(key)
    trips[date].append([h, i, j, n])
    origins[date][i] += n
    hourly_exits[date][j][h] += n

days = []
for date, expected in reviewed.items():
    # Sparse OD cells may be treated as zero only after checking all 83 × 24 exits.
    if hourly_exits[date] != observed_exits[date]:
        raise ValueError(f'Station-hour exit mismatch on {date}')
    exits = list(map(sum, hourly_exits[date]))
    entries = list(map(sum, observed_entries[date]))
    total, entry_total = sum(exits), sum(entries)
    if ((total, entry_total) != expected or sum(origins[date]) != total
            or min(origins[date] + exits + entries) <= 0):
        raise ValueError(f'Unexpected totals or missing station on {date}')
    same = sum(n for _, a, b, n in trips[date] if a == b)
    print(date, 'OD rows', len(trips[date]), 'exits', total, 'entries', entry_total,
          'same station', same)
    days.append(dict(date=date, names=names, lines=lines, trips=trips[date],
                     total=total, origins=origins[date], exits=exits,
                     hourlyExits=hourly_exits[date], hours=list(range(24)),
                     pairHours=sorted({h for h, *_ in trips[date]}),
                     entries=entries, hourlyEntries=observed_entries[date], entryTotal=entry_total))

out = pathlib.Path('public')
out.mkdir(exist_ok=True)
for day in days:
    payload = json.dumps(day, separators=(',', ':'))
    (out / (day['date'] + '.json')).write_text(payload, encoding='utf8')
    if day['date'] == '2025-08-12':
        (out / 'day.json').write_text(payload, encoding='utf8')
