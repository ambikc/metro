"""Prepare an illustrative Swiss passenger rail profile from BFS and SBB snapshots."""
import argparse
import csv
import hashlib
import io
import json
import math
import subprocess
import tempfile
from collections import Counter, defaultdict
from datetime import date
from decimal import Decimal
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
INPUT = ROOT / 'private' / 'switzerland'
OUTPUT = ROOT / 'private' / 'quarter' / 'switzerland.json'
TIMETABLE = INPUT / 'gtfs_fp2027_20261219.zip'
BFS = INPUT / 'quarter.tsv'
SOURCES = {
    TIMETABLE: ('https://data.opentransportdata.swiss/en/dataset/timetable-2027-gtfs2020/permalink',
                '65a4dfc45cb14dbe3e2aeef99b71c26fb99d40f5371f433b1cf704e0760380b4'),
    BFS: ('https://datawrapper.dwcdn.net/2e48dd24cd115c1d1e92267600a4486a/3/dataset.csv',
          '05cb2e52a9ee5cb79cbf542ba577d106f608e45fdc60b78a89949e36a75e0d94'),
}
LABEL = 'Jul–Sep 2026 · Estimated flows · Partial coverage'


def reviewed(path, cached=None):
    with (cached or path).open('rb') as source:
        if hashlib.file_digest(source, 'sha256').hexdigest() != SOURCES[path][1]:
            raise ValueError(f'Review the source, coverage and terms before repinning {path.name}.')


def check_upstream(cache=False):
    # Never update a pin automatically or expose a signed redirect URL in logs.
    INPUT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=INPUT) as tmp:
        for path, (url, _) in SOURCES.items():
            candidate = Path(tmp) / path.name
            subprocess.run(['curl', '--fail', '--silent', '--show-error', '--location',
                            '--proto', '=https', '--max-time', '150', '--max-filesize',
                            '300000000', '--output', candidate, url], check=True)
            reviewed(path, candidate)
            print(path.name, 'matches reviewed snapshot')
        if cache:
            for path in SOURCES:
                (Path(tmp) / path.name).replace(path)


def journeys():
    reviewed(BFS)
    with BFS.open(encoding='utf-8-sig') as src:
        rows = csv.reader(src, delimiter='\t')
        if next(rows)[1] != 'Millionen Personenfahrten':
            raise ValueError('Unexpected units')
        quarter, millions, *_ = next(rows)
    if quarter.split() != ['3.', 'Quartal', '2026ᵖ'] or Decimal(millions) != Decimal('138.56'):
        raise ValueError('Unexpected passenger series')
    return int(Decimal(millions) * 1_000_000)


def rows(feed, table):
    with feed.open(table + '.txt') as src:
        data = csv.reader(io.TextIOWrapper(src, encoding='utf-8-sig'))
        next(data)
        yield from data


def timetable():
    """Take the 19 days of the new timetable that fall in 2026."""
    reviewed(TIMETABLE)
    with ZipFile(TIMETABLE) as z:
        dates = {f'202612{n}': date(2026, 12, n).weekday() for n in range(13, 32)}
        active = {s: {d for d, w in dates.items() if first <= d <= last and flags[w] == '1'}
                  for s, *flags, first, last in rows(z, 'calendar')}
        for s, d, change in rows(z, 'calendar_dates'):
            if d in dates:
                if change == '1':
                    active.setdefault(s, set()).add(d)
                else:
                    active[s].discard(d)
        routes = {r: (short or kind, kind) for r, _, short, _, kind, code in rows(z, 'routes')
                  if int(code) == 2 or 100 <= int(code) < 120}
        stops = {}
        stations = {}
        for stop, name, lat, lon, typ, *_, code in rows(z, 'stops'):
            if code.startswith('85'):
                stops[stop] = code
                if typ == '1' or code not in stations:
                    stations[code] = (name, round(float(lon), 7), round(float(lat), 7))
        trips = {t.encode(): (r, len(active[s])) for r, s, t, *_ in rows(z, 'trips')
                 if r in routes and active.get(s)}
        if any(t.encode() in trips for t, *_ in rows(z, 'frequencies')):
            raise ValueError('Frequency-based rail service needs separate treatment')
        paths = defaultdict(list)
        # Skip non-rail trips before decoding this 1.7 GB member. IDs here are quoted.
        with z.open('stop_times.txt') as stream:
            next(stream)
            for raw in stream:
                t = raw.partition(b',')[0].strip(b'"')
                if t not in trips:
                    continue
                _, _, _, stop, seq, pickup, drop = next(csv.reader([raw.decode()]))
                if stop in stops and (pickup != '1' or drop != '1'):
                    paths[t].append((int(seq), stops[stop]))
    patterns = Counter()
    for t, calls in paths.items():
        route, count = trips[t]
        path = tuple(code for _, code in sorted(calls))
        if len(set(path)) >= 2:
            patterns[route, min(path, path[::-1])] += count
    return stations, routes, patterns


def select(routes, patterns, codes):
    """Keep the main national trunks and enough complete stopping patterns
    to span every domestic stop in its original rail-connected component."""
    parent = {c: c for c in codes}

    def root(c):
        while c != parent[c]:
            parent[c] = parent[parent[c]]
            c = parent[c]
        return c

    selected = []
    used = set()

    def add(r, path):
        selected.append((r, path))
        a = root(path[0])
        for b in path[1:]:
            parent[root(b)] = a
        used.update(zip(path, path[1:]))
        used.update(zip(path[1:], path))

    # Keep a commonly served pattern for each numbered InterCity service.
    candidates = [(r, p, n) for (r, p), n in sorted(patterns.items()) if len(set(p)) == len(p)]
    trunks = {r for r, _, _ in candidates if routes[r][1] == 'IC' and routes[r][0] != 'IC'}
    for r in sorted(trunks):
        _, path, _ = max((x for x in candidates if x[0] == r), key=lambda x: x[2] * len(x[1]))
        add(r, path)
    # Greedily join components. Prefer services that run often and add
    # many new connections while limiting redundant parallel segments.
    while True:
        best = None
        score = 0
        remaining = []
        for r, p, n in candidates:
            gain = len({root(c) for c in p}) - 1
            if not gain:
                continue
            remaining.append((r, p, n))
            overlap = sum(e in used for e in zip(p, p[1:]))
            value = gain * math.log1p(n) / (1 + overlap)
            if value > score:
                score, best = value, (r, p)
        if not best:
            break
        add(*best)
        candidates = remaining
    for _, path in patterns:
        if len({root(c) for c in path}) != 1:
            raise ValueError('A railway connection would be lost')
    print('Components:', sorted(Counter(map(root, codes)).values(), reverse=True))
    return selected


def profile(stations, routes, patterns):
    total = journeys()
    daily = round(total / (date(2026, 10, 1) - date(2026, 7, 1)).days)
    codes = sorted({c for r, p in patterns for c in p})
    index = {c: i for i, c in enumerate(codes)}
    names = [stations[c][0] for c in codes]
    coords = [stations[c][1:] for c in codes]
    if not len(codes) == len(set(names)) == len(set(coords)) == 1710:
        raise ValueError('Unexpected stop coverage or coincident station coordinates')
    # The model uses only scheduled service intensity for spatial weights.
    calls = Counter()
    for (_, path), count in patterns.items():
        for c in path:
            calls[c] += count
    denominator = sum(calls.values())
    # Give every served station one modeled trip, then use largest remainders.
    pool = daily - len(codes)
    entries = [1 + pool * calls[c] // denominator for c in codes]
    order = sorted(range(len(codes)), key=lambda i: -(pool * calls[codes[i]] % denominator))
    for i in order[:daily - sum(entries)]:
        entries[i] += 1
    if sum(entries) != daily or min(entries) < 1:
        raise ValueError('Station allocation did not reconcile')
    lines = []
    colors = ['#db3141', '#185daa', '#008978', '#d67c14', '#714cad', '#ba397e', '#247fad', '#629123']
    for r, path in select(routes, patterns, codes):
        label, kind = routes[r]
        color = colors[0] if kind == 'IC' else colors[1 + len(lines) % (len(colors) - 1)]
        if label.isdigit():
            label = kind + ' ' + label
        lines.append(dict(key=f'ch{len(lines)+1:03d}', title=label, color=color,
                          ids=[index[c] for c in path]))
    sample = dict(id='2026-Q3', label=LABEL, modeled=True, entries=entries)
    print(len(codes), 'stations', len(lines), 'corridors', daily, 'estimated trips/day')
    return dict(names=names, coords=coords, lines=lines, samples=[sample], quarterlyTotal=total)


def write(result):
    OUTPUT.parent.mkdir(exist_ok=True, parents=True)
    with tempfile.TemporaryDirectory(dir=OUTPUT.parent) as tmp:
        candidate = Path(tmp) / OUTPUT.name
        candidate.write_text(json.dumps(result, separators=(',', ':'), ensure_ascii=False), encoding='utf-8')
        candidate.replace(OUTPUT)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--check-upstream', action='store_true', help='Verify both remote snapshots without building')
    mode.add_argument('--fetch', action='store_true', help='Download reviewed inputs before building')
    args = parser.parse_args()
    if args.check_upstream or args.fetch:
        check_upstream(cache=args.fetch)
    if not args.check_upstream:
        write(profile(*timetable()))
