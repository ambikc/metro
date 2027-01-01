"""Compare Wikidata station facts with the reviewed network snapshots, read only."""
from datetime import datetime, timedelta, timezone
from hashlib import sha256
import json
import os
from pathlib import Path
import re
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

import madrid
import shanghai_geo
import tokyo_geo

ROOT = Path(__file__).resolve().parents[1]
TODAY = datetime.now(timezone.utc).date()
LONDON = '''SELECT DISTINCT ?line ?station ?coord ?next ?qualified WHERE {
 VALUES ?line {wd:Q19891 wd:Q19892 wd:Q203030 wd:Q205355 wd:Q207689 wd:Q207699 wd:Q211270 wd:Q210321 wd:Q211265 wd:Q214793 wd:Q961290}
 ?station wdt:P81 ?line; wdt:P625 ?coord; p:P197 ?relation.
 ?relation ps:P197 ?next. ?next wdt:P81 ?line.
 OPTIONAL { ?relation pq:P81 ?qualified. }
}'''
HELSINKI = '''SELECT ?s ?coord ?next WHERE {
 ?s wdt:P31 wd:Q928830; wdt:P17 wd:Q33; wdt:P625 ?coord.
 OPTIONAL { ?s wdt:P197 ?next. }
}'''
# Each pin binds the normalized 31 December 2026 source facts to the station
# coordinates and route order in the release. Review both before repinning.
PINS = {
    'delhi': 'afad7f5f51ce519df1503de7ae8fa0cb36cc8a35e143bfe2a76da2020f2e48b9',
    'mumbai': 'cb24742665c19ce963ce4e6721e51e7fb81069a7aeaac989534d94f0d43fbc10',
    'bengaluru': 'd163d6a76e48678d47c9b7b2f36ebf357c156413b64abb0ec575f6c80c618568',
    'chennai': '6de1f23264a97cade561cefcf9d6cc4ee0f07b698cad0eb960829c1ede4442a7',
    'hyderabad': 'b55136edddaf2b97092206ce0ef4811ed1d2019249d3c27253fd1508c2c1de21',
    'shanghai': '22d5025e7b84fb66341f1261bf5922313788223fcf04dfd1dc2ea086adea4139',
    'helsinki': '26058ed8c9ecb70e3ef86704fe746a1c403b3f44bfa004ff98096ef49decb206',
    'tokyo': '8376f71f7f6eb20586fdfa2cc4dc5000368558c4ad466bf2a2fe6cca859424e2',
    'madrid': '9e38cecea438e07002719f6a802ba47086b3a12592386e1576e43815fe48dabe',
    'london': '833d44f9d699e3d5c407e24a7d453d5cf0e99a587625515dd2c9d273812f9892',
}


def inputs(city):
    if city in ('bengaluru', 'hyderabad', 'chennai', 'delhi', 'mumbai'):
        source = (ROOT / 'src/india.ts').read_text(encoding='utf-8')
        block = source.split(city + ':{stops:[', 1)[1].split(']}', 1)[0]
        stops, routes = ([json.loads(line.strip().rstrip(',')) for line in part.splitlines() if line.strip()]
                         for part in block.split('],routes:['))
        ids = [s[0] for s in stops]
        if not ids or not all(re.fullmatch('Q[0-9]+', s) for s in ids):
            raise ValueError('Invalid station ids')
        # Include neighbors outside the mapped set so terminal extensions
        # can be flagged, even if the new stations have no local ids yet.
        query = 'SELECT ?s ?coord ?next ?line WHERE { VALUES ?s {' + ' '.join('wd:'+s for s in ids) + '''
        } ?s wdt:P625 ?coord. OPTIONAL {?s wdt:P197 ?next} OPTIONAL {?s wdt:P81 ?line} }'''
        return query, [stops, routes]

    # Use the next UTC midnight as the exclusive upper bound on openings.
    tomorrow = (TODAY + timedelta(days=1)).isoformat()
    queries = {'shanghai': shanghai_geo.QUERY.replace('2027-01-01', tomorrow),
               'helsinki': HELSINKI, 'tokyo': tokyo_geo.QUERY,
               'madrid': madrid.QUERY, 'london': LONDON}
    profile = json.loads((ROOT / 'data/current' / (city + '.json')).read_text(encoding='utf-8'))
    routes = [(line['key'], line['ids']) for line in profile['lines']]
    return queries[city], [profile['names'], profile['coords'], routes]


def fetch(query):
    url = 'https://query.wikidata.org/sparql?' + urlencode({'query': query, 'format': 'json'})
    request = Request(url, headers={'User-Agent': 'MetroInMotion/1.0 (https://github.com/ambikc/metro) daily station check'})
    limit = 5 * 1024 * 1024
    with urlopen(request, timeout=30) as response:
        data = response.read(limit + 1)
        if response.status != 200 or not response.geturl().startswith('https://') or len(data) > limit:
            raise ValueError('Unexpected query response')
    return json.loads(data)['results']['bindings']


def fingerprint(rows, reviewed):
    # Ignore duplicate bindings, revision timestamps and serialization order.
    # Coordinate precision matches the maps. Include incomplete graph entries
    # so a newly linked stop will trigger review before it can be displayed.
    facts = set()
    for row in rows:
        def field(key):
            return row.get(key, {}).get('value', '').removeprefix('http://www.wikidata.org/entity/')
        station = field('station') or field('s')
        point = field('coord')
        if not station:
            raise ValueError('Missing station')
        xy = tuple(round(float(v), 6) for v in point[6:-1].split()) if point else ()
        facts.add((station, field('line'), xy, field('next'), field('qualified'),
                   field('name'), field('en'), field('ja')))
    if not facts:
        raise ValueError('No stations')
    data = json.dumps([reviewed, sorted(facts)], separators=(',', ':'), allow_nan=False)
    return sha256(data.encode()).hexdigest()


def inspect(city):
    try:
        query, reviewed = inputs(city)
        digest = fingerprint(fetch(query), reviewed)
        if digest == PINS[city]:
            return 'Matches reviewed snapshot'
        return 'Changed · review required'
    except HTTPError as error:
        return f'Unavailable · HTTP {error.code}'
    except Exception as error:
        # Never interpolate external names or error messages into CI output.
        return f'Unavailable or invalid · {type(error).__name__}'


def check_details():
    """Compare only fields shown to passengers. Never auto-publish upstream edits."""
    from collections import Counter, defaultdict
    data = json.loads((ROOT / 'data/station-details.json').read_text(encoding='utf-8'))
    expected = {r['uic']: r['platforms'] for r in data['switzerland'].values() if 'uic' in r}
    counts = defaultdict(Counter)
    url = 'https://data.sbb.ch/api/explore/v2.1/catalog/datasets/perron/exports/json'
    with urlopen(url, timeout=30) as response:
        for row in json.loads(response.read(5 * 1024 * 1024)):
            if row['bpuic'] in expected and row['perrontyp'] not in ('Dienstperron', 'Hilfskante'):
                counts[row['bpuic']][row['perrontyp']] += 1
    yield 'SBB platform types', counts == expected

    grades = {'Q11670533': 'E', 'Q135932509': 'E', 'Q22808404': 'G',
              'Q22808403': 'U', 'Q124416148': 'U'}
    stations = [r for network in data.values() for r in network.values() if 'id' in r]
    actual, tracks = defaultdict(set), defaultdict(set)
    for start in range(0, len(stations), 120):
        ids = ' '.join('wd:' + r['id'] for r in stations[start:start+120])
        rows = fetch('SELECT ?s ?type ?count WHERE { VALUES ?s {' + ids +
                     '} ?s wdt:P31 ?type. OPTIONAL { ?s wdt:P1103 ?count } }')
        for row in rows:
            key = row['s']['value'].split('/')[-1]
            grade = grades.get(row['type']['value'].split('/')[-1])
            if grade:
                actual[key].add(grade)
            if 'count' in row:
                tracks[key].add(row['count']['value'])
    yield 'Wikidata grades and tracks', all(
        ('grade' not in r or actual[r['id']] == set(r['grade'])) and
        ('tracks' not in r or tracks[r['id']] == {str(r['tracks'])}) for r in stations)


def main():
    lines = [f'## Wikidata station checks · {TODAY} UTC', '',
             'Checks cover mapped corridors and their station links. New lines may need separate review.',
             '', '| Network | Geography and adjacency |', '| --- | --- |']
    for city in PINS:
        lines.append(f'| {city.title()} | {inspect(city)} |')
    lines.extend(['', '### Station details', ''])
    try:
        for source, same in check_details():
            lines.append(source + (' · Matches reviewed snapshot' if same else ' · Changed, review required'))
    except Exception as error:
        lines.append('Details unavailable · ' + type(error).__name__)
    summary = '\n'.join(lines) + '\n'
    print(summary)
    if 'GITHUB_STEP_SUMMARY' in os.environ:
        with open(os.environ['GITHUB_STEP_SUMMARY'], 'a', encoding='utf-8') as output:
            output.write(summary)


if __name__ == '__main__':
    main()
