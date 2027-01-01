"""Rebuild Madrid's historical monthly profiles from reviewed INE and Wikidata inputs."""
import calendar
from collections import defaultdict
import csv
import hashlib
import io
import json
import math
from pathlib import Path
import re
from urllib.parse import urlencode
from urllib.request import Request, urlopen

INE = 'https://www.ine.es/jaxiT3/files/t/es/csv_bdsc/20193.csv'
QUERY = '''SELECT ?line ?station ?name ?coord ?next WHERE {
 wd:Q191987 wdt:P527 ?line .
 ?station wdt:P81 ?line ; rdfs:label ?name .
 FILTER(LANG(?name)="es")
 OPTIONAL { ?station wdt:P625 ?coord . }
 OPTIONAL { ?station wdt:P197 ?next . ?next wdt:P81 ?line .}
}'''
WD = 'https://query.wikidata.org/sparql?' + urlencode(dict(query=QUERY, format='json'))
TOTALS = {'2026-10': 69817000, '2026-09': 63595000, '2026-08': 42021000}
# Line 1 through Line 12 and the Ramal. Colors chosen for the replay.
LINES = ['Q1826675', 'Q1826679', 'Q1826673', 'Q1826677', 'Q1568028', 'Q514227',
         'Q1826683', 'Q1475527', 'Q1759707', 'Q1760090', 'Q608251', 'Q1558864', 'Q1496137']
COLORS = ['159ed6', 'df3331', 'e9b60a', 'a26639', '49984d', '81868e', 'e98729',
          'dc78a6', '9354ad', '22569c', '15865c', 'a19533', '35758d']
SPLIT = {7: 'Estadio Metropolitano', 9: 'Puerta de Arganda', 10: 'Tres Olivos'}
GROUPS = [('Acacias', 'Embajadores'), ('Noviciado', 'Plaza de España')]


def fetch(url):
    request = Request(url, headers={'User-Agent': 'MetroInMotion/1.0 (https://github.com/ambikc/metro) data preparation'})
    with urlopen(request, timeout=60) as response:
        return response.read()


def reviewed(data, digest):
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError('Source changed. Check data, dates and reuse terms before repinning.')


def demand(raw=None):
    raw = raw or fetch(INE)
    reviewed(raw, '6defbd81aa4bb3ef168d89f166a1bb580bdc8bebbffd2856ec4b2c1c206c1e05')
    rows = csv.reader(io.StringIO(raw.decode('utf-8-sig')), delimiter=';')
    totals = {month.replace('M', '-'): int(count.replace('.', '')) * 1000
              for mode, city, measure, month, count in rows
              if (mode, city, measure) == ('Urbano por metro', '28079 Madrid', 'Viajeros transportados')
              and month.replace('M', '-') in TOTALS}
    if totals != TOTALS:
        raise ValueError('Monthly passenger totals do not reconcile')
    return totals


def topology():
    data = json.loads(fetch(WD))['results']['bindings']
    rows = sorted(tuple(row[k]['value'].removeprefix('http://www.wikidata.org/entity/')
                        for k in ('line', 'station', 'name', 'coord', 'next')) for row in data if 'next' in row)
    reviewed(json.dumps(rows, separators=(',', ':')).encode(),
             '9100ebde5e263d0c749c7cd47fd905617acbcd71dbc3e9f7d538883def5466dc')
    graphs = defaultdict(lambda: defaultdict(set))
    points = {}
    labels = {}
    for line, a, name, coord, b in rows:
        graphs[line][a].add(b)
        graphs[line][b].add(a)
        name = re.sub('^([Ee]stación|Intercambiador) de ', '', name)
        labels[a] = next((' / '.join(pair) for pair in GROUPS if name in pair), name)
        points[a] = tuple(map(float, coord[6:-1].split()))
    names = sorted(set(labels.values()))
    if len(names) != 240 or set(graphs) != set(LINES):
        raise ValueError('Station or line coverage changed')
    coords = []
    for name in names:
        group = [points[s] for s, label in labels.items() if label == name]
        coords.append([round(sum(axis) / len(axis), 6) for axis in zip(*group)])
    paths = []
    services = [set() for _ in names]
    for number, key in enumerate(LINES, 1):
        graph = graphs[key]
        endpoints = [s for s in graph if len(graph[s]) == 1]
        ring = number in (6, 12)
        if len(endpoints) != (0 if ring else 2) or any(len(v) > 2 for v in graph.values()):
            raise ValueError('Unexpected branch')
        # Start a ring at a non-interchange, then render the closing edge separately.
        start = min(endpoints or [s for s in graph if sum(s in g for g in graphs.values()) == 1])
        order = [start]
        while more := graph[order[-1]].difference(order):
            order.append(min(more))
        ids = [names.index(labels[s]) for s in order]
        if len(set(ids)) != len(graph) or (ring and start not in graph[order[-1]]):
            raise ValueError('Incomplete route')
        for station in ids:
            services[station].add(number)
        title = str(number) if number != 13 else 'R'
        parts = [('', ids)]
        if ring:
            parts.append((' loop', [ids[-1], ids[0]]))
        if number in SPLIT:
            cut = ids.index(names.index(SPLIT[number]))
            parts = [('A', ids[:cut + 1]), ('B', ids[cut:])]
            if len(parts[0][1]) < len(parts[1][1]):
                parts = [('A', parts[1][1]), ('B', parts[0][1])]
        for suffix, stops in parts:
            paths.append(dict(key='mad' + title + suffix.strip(), title=title + suffix,
                              color='#' + COLORS[number - 1], ids=stops))
    return names, coords, paths, services


def station_weights(paths, services):
    graph = [set() for _ in services]
    for path in paths:
        for a, b in zip(path['ids'], path['ids'][1:]):
            graph[a].add(b)
            graph[b].add(a)
    weights = []
    for start, lines in enumerate(services):
        hops = {start: 0}
        queue = [start]
        for a in queue:
            for b in sorted(graph[a]):
                if b not in hops:
                    hops[b] = hops[a] + 1
                    queue.append(b)
        if len(hops) != len(graph):
            raise ValueError('Disconnected metro')
        weights.append(math.sqrt(len(lines)) * sum(1 / d for d in hops.values() if d))
    return weights


def build():
    totals = demand()
    names, coords, paths, services = topology()
    weights = station_weights(paths, services)
    samples = []
    for period in [max(TOTALS)]:
        year, month = map(int, period.split('-'))
        daily = round(totals[period] / calendar.monthrange(year, month)[1])
        raw = [daily * weight / sum(weights) for weight in weights]
        entries = list(map(math.floor, raw))
        for i in sorted(range(len(names)), key=lambda i: entries[i] - raw[i])[:daily - sum(entries)]:
            entries[i] += 1
        if sum(entries) != daily:
            raise ValueError('Station estimates do not reconcile')
        label = f'{calendar.month_name[month]} {year} · Daily average'
        samples.append(dict(id=period, label=label, modeled=True, entries=entries))
    profile = dict(names=names, coords=coords, lines=paths, samples=samples)
    output = Path(__file__).resolve().parents[1] / 'data' / 'current' / 'madrid.json'
    output.parent.mkdir(exist_ok=True)
    output.write_text(json.dumps(profile, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')


if __name__ == '__main__':
    build()
