"""Cross-check all 11 modeled London lines against current Wikidata CC0 adjacency."""
import json
import math
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

QUERY = '''SELECT DISTINCT ?line ?station ?name ?coord ?next ?qualified ?modified WHERE {
 VALUES ?line {wd:Q19891 wd:Q19892 wd:Q203030 wd:Q205355 wd:Q207689 wd:Q207699 wd:Q211270 wd:Q210321 wd:Q211265 wd:Q214793 wd:Q961290}
 ?station wdt:P81 ?line; rdfs:label ?name; wdt:P625 ?coord; p:P197 ?relation; schema:dateModified ?modified.
 ?relation ps:P197 ?next. ?next wdt:P81 ?line.
 OPTIONAL { ?relation pq:P81 ?qualified. }
 FILTER(LANG(?name)="en")
}
'''
LINES = {'Q19891': 'Metropolitan', 'Q19892': 'Bakerloo', 'Q203030': 'Victoria',
         'Q205355': 'Central', 'Q207689': 'Piccadilly', 'Q207699': 'Waterloo & City',
         'Q211270': 'Hammersmith & City', 'Q210321': 'Circle', 'Q211265': 'District',
         'Q214793': 'Northern', 'Q961290': 'Jubilee'}


def distance(a, b):
    return math.hypot((a[0]-b[0])*69400, (a[1]-b[1])*111200)


def verify(profile):
    params = urlencode({'query': QUERY, 'format': 'json'})
    request = Request('https://query.wikidata.org/sparql?' + params, headers={
        'User-Agent': 'MetroInMotion/1.0 (https://github.com/ambikc/metro) data preparation'})
    with urlopen(request, timeout=55) as response:
        data = json.load(response)
    rows = [{k: v['value'].rsplit('/', 1)[-1] for k, v in row.items()} for row in data['results']['bindings']]
    if set(line['group'] for line in profile['lines']) != set(LINES.values()):
        raise ValueError('Line coverage changed')
    for key, line in LINES.items():
        paths = [p['ids'] for p in profile['lines'] if p['group'] == line]
        stations = {s for path in paths for s in path}
        records = [r for r in rows if r['line'] == key]
        points = {r['station']: tuple(map(float, r['coord'][6:-1].split())) for r in records}
        links = {frozenset((r['station'], r['next'])) for r in records if r.get('qualified', key) == key}
        nearest = {}
        for station in stations:
            coord = profile['coords'][station]
            match = min(points, key=lambda q: distance(points[q], coord))
            if distance(points[match], coord) > 350 or match in nearest.values():
                raise ValueError(f"Check {line}: {profile['names'][station]}")
            nearest[station] = match
        for path in paths:
            for a, b in zip(path, path[1:]):
                if frozenset((nearest[a], nearest[b])) not in links:
                    raise ValueError(f"Check {line}: {profile['names'][a]} to {profile['names'][b]}")
        print(line, len(stations), 'stations checked')


if __name__ == '__main__':
    verify(json.loads((Path(__file__).resolve().parents[1]/'data/current/london.json').read_text()))
