"""Current Shanghai Metro schematic from a reviewed Wikidata CC0 graph."""
from collections import defaultdict
from hashlib import sha256
import json
import math
from pathlib import Path
import re
from urllib.parse import urlencode
from urllib.request import Request, urlopen

QUERY = '''SELECT DISTINCT ?line ?station ?name ?coord ?next ?modified WHERE {
 VALUES ?line {wd:Q1326478 wd:Q1325437 wd:Q1326495 wd:Q1326504 wd:Q1331322 wd:Q631135 wd:Q2707909 wd:Q1152341 wd:Q1152370 wd:Q528209 wd:Q2636308 wd:Q877180 wd:Q607539 wd:Q6553074 wd:Q6553078 wd:Q5954911 wd:Q6553108 wd:Q6553089 wd:Q29704153}
 ?station wdt:P81 ?line; wdt:P1619 ?opened; rdfs:label ?name; wdt:P625 ?coord; wdt:P197 ?next; schema:dateModified ?modified.
 ?next wdt:P81 ?line; wdt:P1619 ?nextOpened.
 FILTER(LANG(?name)="en" && ?opened<"2027-01-01T00:00:00Z"^^xsd:dateTime && ?nextOpened<"2027-01-01T00:00:00Z"^^xsd:dateTime)
}
'''
LINES = re.findall(r'wd:(Q[0-9]+)', QUERY)
COLORS = ['d53843', '7caa28', 'ce970d', '664199', 'aa488e', 'd3357c',
          'e37320', '1888bc', '619cc5', '916cba', '87394c', '198875',
          'c8639a', '817738', '9b8053', '389c93', 'ae635b', 'c8873c', '607180']
# Discard the maglev shortcut from Line 2 and the Line 12 shortcut on 13.
OTHER_SERVICES = {2: {'Q1038308', 'Q1073601'}, 13: {'Q1074402', 'Q3269836'}}
# The former Zhuguang Road duplicates National Exhibition and Convention Center.
DUPLICATE = 'Q47006283'
DISPLAY = {'Q849598': 'Shanghai South Railway Station',
            'Q849377': 'Shanghai Railway Station (1)',
            'Q115145738': 'Shanghai Railway Station (3/4)'}


def fetch():
    query = urlencode({'query': QUERY, 'format': 'json'})
    request = Request('https://query.wikidata.org/sparql?' + query, headers={
        'User-Agent': 'MetroInMotion/1.0 (https://github.com/ambikc/metro) data preparation'})
    with urlopen(request, timeout=55) as response:
        return json.load(response)


def route(graph, start, avoid=()):
    order = [start]
    visited = set(avoid)
    while True:
        current = order[-1]
        visited.add(current)
        following = graph[current] - visited
        if not following:
            return order
        order.append(min(following))


def paths(number, graph):
    terminal = sorted(s for s, neighbors in graph.items() if len(neighbors) == 1)
    junction = [s for s, neighbors in graph.items() if len(neighbors) > 2]
    if number == 4:
        # The engine uses distinct stops in each row. Close the ring separately.
        loop = route(graph, min(graph))
        return [('', loop), (' loop', [loop[-1], loop[0]])]
    if number in (5, 10, 11):
        hub, = junction
        arms = sorted((route(graph, k, [hub]) for k in graph[hub]), key=lambda arm: (-len(arm), arm))
        through, main, branch = arms
        return [('', through[::-1] + [hub] + main), (' branch', [hub] + branch)]
    if len(terminal) != 2 or junction:
        raise ValueError(f'Unexpected graph on Line {number}')
    return [('', route(graph, terminal[0]))]


def build(data):
    rows = sorted(tuple(row[k]['value'].removeprefix('http://www.wikidata.org/entity/')
                        for k in ('line', 'station', 'name', 'coord', 'next'))
                  for row in data['results']['bindings'])
    digest = sha256(json.dumps(rows, separators=(',', ':')).encode()).hexdigest()
    if digest != '650e2cadfd21621307e260c81d65a4ab3ccdeac77c5e3460a61cc25d063b423f':
        raise ValueError(f'Review changed Wikidata records before repinning: {digest}')
    graphs = [defaultdict(set) for _ in LINES]
    points, labels = {}, {}
    for key, a, name, coord, b in rows:
        i = LINES.index(key)
        if DUPLICATE in (a, b) or {a, b} == OTHER_SERVICES.get(i+1):
            continue
        graphs[i][a].add(b)
        graphs[i][b].add(a)
        label = re.sub(r' (?:station|Station|metro)$', '', name) if not name.endswith('Railway Station') else name
        labels[a] = DISPLAY.get(a, label)
        points[a] = [round(float(v), 6) for v in coord[6:-1].split()]
    codes = sorted(points)
    if len(codes) != 415 or len(set(labels.values())) != len(codes):
        raise ValueError('Review station coverage and display names')
    coords = [points[k] for k in codes]
    lines = []
    network = defaultdict(set)
    for number, graph in enumerate(graphs, 1):
        edges = {frozenset((a, b)) for a in graph for b in graph[a]}
        title = str(number) if number < 19 else 'Pujiang'
        for suffix, order in paths(number, graph):
            if len(set(order)) != len(order):
                raise ValueError('Repeated station')
            for a, b in zip(order, order[1:]):
                edges.remove(frozenset((a, b)))
                network[a].add(b)
                network[b].add(a)
                x, y = points[a]
                u, v = points[b]
                if not .1 < math.hypot(95*(x-u), 111*(y-v)) < 10:
                    raise ValueError('Review station spacing')
            lines.append(dict(key='shM'+title+suffix.strip(), title=title+suffix,
                              color='#'+COLORS[number-1], ids=[codes.index(s) for s in order]))
        if edges:
            raise ValueError(f'Missing links on Line {number}')
    queue = [codes[0]]
    seen = set(queue)
    for station in queue:
        queue.extend(network[station] - seen)
        seen.update(network[station])
    if seen != set(codes):
        raise ValueError('Disconnected network')
    return dict(names=[labels[k] for k in codes], coords=coords, lines=lines)


if __name__ == '__main__':
    result = build(fetch())
    Path(__file__).resolve().parents[1].joinpath('data/current/shanghai.json').write_text(json.dumps(result, separators=(',', ':')) + '\n')
