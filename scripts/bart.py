"""Build three local Bay Area test days from pinned agency files. See BART.md."""
from collections import defaultdict
import csv
import hashlib
import io
import json
from pathlib import Path
import zipfile

CACHE = Path('private/bart')
HASHES = {
    'feed': '6f254a5d3d4c728f0b96241cbc5cf87017cca1d9b290c17fda97d179c04a213f',
    'od.zip': '8a885b7c6f4e86e30bc768458accf81b1badc6db210fbad5dc7b95d09f929c5a',
}
TOTALS = {'2026-03-03': 212256, '2026-03-04': 209527, '2026-03-05': 215054}

# Daytime patterns. Physical stations are shared across routes. Do not use
# trip times or service calendars from the later feed to infer observed trains.
richmond = 'RICH DELN PLZA NBRK DBRK ASHB MCAR 19TH 12TH'.split()
berryessa = 'BERY MLPT WARM FRMT UCTY SHAY HAYW BAYF SANL COLS FTVL LAKE'.split()
bay = 'WOAK EMBR MONT POWL CIVC 16TH 24TH GLEN BALB DALY'.split()
airport = 'COLM SSAN SBRN SFIA'.split()
antioch = 'ANTC PCTR PITT NCON CONC PHIL WCRK LAFY ORIN ROCK'.split()
ROUTES = {
    'bartYellow': ('001A_shp', antioch + richmond[-3:] + bay + airport),
    'bartOrange': ('003C_shp', berryessa + richmond[::-1]),
    'bartGreen': ('005A_shp', berryessa + bay),
    'bartRed': ('007A_shp', richmond + bay + airport + ['MLBR']),
    'bartBlue': ('011A_shp', ['DUBL', 'WDUB', 'CAST'] + berryessa[-5:] + bay),
    'bartAirport': ('019_shp', ['OAKL', 'COLS']),
}


def table(source, name):
    with source.open(name) as f:
        yield from csv.DictReader(io.TextIOWrapper(f, encoding='utf-8-sig', newline=''))


def network():
    shapes = defaultdict(list)
    with zipfile.ZipFile(CACHE / 'feed') as feed:
        stations = {s['stop_id']: s for s in table(feed, 'stops.txt') if s['location_type'] == '1'}
        for row in table(feed, 'shapes.txt'):
            shapes[row['shape_id']].append((int(row['shape_pt_sequence']),
                                            [float(row['shape_pt_lon']), float(row['shape_pt_lat'])]))
    codes = sorted(stations)
    if len(codes) != 50 or set(codes) != {s for _, route in ROUTES.values() for s in route}:
        raise ValueError('Station inventory has changed')
    lines = []
    for key, (shape, route) in ROUTES.items():
        path = [p for _, p in sorted(shapes[shape])]
        ids, indices = [], []
        for code in route:
            stop = stations[code]
            x, y = float(stop['stop_lon']), float(stop['stop_lat'])

            def distance(i):
                lon, lat = path[i]
                return ((x-lon)*88000)**2 + ((y-lat)*111000)**2

            i = min(range(len(path)), key=distance)
            if distance(i) > 300**2 or (indices and i <= indices[-1]) or codes.index(code) in ids:
                raise ValueError(f'{key} {code} shape mismatch at {i}, {distance(i)**.5:.0f} m')
            indices.append(i)
            ids.append(codes.index(code))
        lines.append(dict(key=key, ids=ids, indices=indices, path=path))
    return dict(names=[stations[c]['stop_name'] for c in codes], codes=codes, lines=lines)


def read_days(codes, member="202603_FlatODbyHour.csv"):
    index = {c: i for i, c in enumerate(codes)}
    days = {date: dict(date=date, trips=[], origins=[0]*50, exits=[0]*50,
                       hourlyExits=[[None]*4+[0]*23 for _ in codes]) for date in TOTALS}
    observed = {date: set() for date in TOTALS}
    seen = set()
    with zipfile.ZipFile(CACHE / 'od.zip') as z:
        for row in table(z, member):
            date = row['Date']
            if date not in days:
                continue
            hour = int(row['60 min - Exit'])
            i = index[row['Entry Station Four-Letter Code']]
            j = index[row['Exit Station Four-Letter Code']]
            count = int(row['# of Total Exits'])
            if hour == 3 and count == 0 and member.endswith("_provisional.csv"):
                continue  # Explicit empty 03:00 bins outside the span of observed exits.
            key = date, hour, i, j
            if key in seen or count < 0 or hour not in range(4, 27):
                raise ValueError(f'Invalid OD record {key}')
            seen.add(key)
            observed[date].add(hour)
            day = days[date]
            day['origins'][i] += count
            day['exits'][j] += count
            day['hourlyExits'][j][hour] += count
            if count:
                day['trips'].append([hour, i, j, count])
    for date, day in days.items():
        day['hours'] = sorted(observed[date])
        day['total'] = sum(day['exits'])
        if (day['total'] != TOTALS[date] or sum(day['origins']) != TOTALS[date]
                or min(day['origins'] + day['exits']) <= 0
                or day['hours'] != list(range(4, 27))
                or [sum(row[4:]) for row in day['hourlyExits']] != day['exits']):
            raise ValueError(f'Unexpected daily coverage on {date}')
    return days.values()


if __name__ == '__main__':
    for filename, digest in HASHES.items():
        if hashlib.sha256((CACHE / filename).read_bytes()).hexdigest() != digest:
            raise ValueError(f'Review new source before changing hash for {filename}')
    geo = network()
    out = Path('public')
    out.mkdir(exist_ok=True)
    for day in read_days(geo['codes']):
        print(day['date'], day['total'], len(day['trips']), 'positive cells')
        payload = json.dumps(dict(**geo, **day), separators=(',', ':'))
        (out / (day['date'] + '.json')).write_text(payload, encoding='utf8')
