"""Tokyo Metro and Toei station geography from Wikidata, 31 December 2026."""
from collections import defaultdict
from hashlib import sha256
import json
from pathlib import Path
from statistics import mean
from urllib.parse import urlencode
from urllib.request import Request, urlopen

LINES = {
    'G': 1073046, 'H': 1196223, 'T': 1147054, 'Z': 1376030, 'M': 1147028,
    'Y': 787305, 'F': 1332908, 'N': 520772, 'C': 1075089, 'S': 1374502,
    'E': 384862, 'I': 1374506, 'A': 720653,
}
QUERY = '''SELECT ?line ?s ?ja ?en ?coord ?next WHERE {
  VALUES ?line { ''' + ' '.join('wd:Q'+str(n) for n in LINES.values()) + ''' }
  ?s wdt:P81 ?line; rdfs:label ?ja; rdfs:label ?en; wdt:P625 ?coord.
  FILTER(lang(?ja)="ja" && lang(?en)="en")
  OPTIONAL {?s wdt:P197 ?next. ?next wdt:P81 ?line.}
}'''
URL = 'https://query.wikidata.org/sparql?' + urlencode(dict(query=QUERY, format='json'))

# Endpoints, display names, illustrative colors and opening milestones.
# The last field is used only in Time Tunnel.
PATHS = [
    ('G', '渋谷', '浅草', 'Ginza', '#e18114', [1938, 1938, 1938, 1938, 1938, 1997, 1938, 1934, 1934, 1932, 1932, 1932, 1931, 1930, 1930, 1927, 1927, 1927, 1927]),
    ('H', '北千住', '中目黒', 'Hibiya', '#688291', [1962, 1961, 1961, 1961, 1961, 1961, 1962, 1962, 1962, 1963, 1963, 1963, 1963, 1964, 1964, 1964, 2020, 1964, 1964, 1964, 1964, 1964]),
    ('T', '中野', '西船橋', 'Tōzai', '#058dad', [1966, 1966, 1964, 1964, 1964, 1964, 1964, 1966, 1966, 1967, 1967, 1967, 1967, 1967, 1969, 1979, 1969, 1969, 1981, 1969, 2000, 1969, 1969]),
    ('Z', '渋谷', '押上', 'Hanzōmon', '#874ca9', [1978, 1978, 1978, 1979, 1982, 1989, 1989, 1989, 1989, 1990, 2003, 2003, 2003, 2003]),
    ('M', '池袋', '荻窪', 'Marunouchi', '#e73744', [1954, 1954, 1954, 1954, 1954, 1954, 1956, 1956, 1956, 1957, 1958, 1959, 1959, 1959, 1959, 1959, 1959, 1959, 1996, 1961, 1961, 1964, 1961, 1961, 1962]),
    ('Mb', '中野坂上', '方南町', 'Hōnanchō', '#e73744', [1961, 1961, 1961, 1962]),
    ('Y', '和光市', '新木場', 'Yūrakuchō', '#bd9742', [1987, 1983, 1983, 1983, 1983, 1983, 1983, 1983, 1974, 1974, 1974, 1974, 1974, 1974, 1974, 1974, 1974, 1974, 1974, 1980, 1988, 1988, 1988, 1988]),
    ('F', '池袋', '渋谷', 'Fukutoshin', '#995329', [2008, 2008, 2008, 2008, 2008, 2008, 2008, 2008, 2008, 2008, 2008, 2008, 2008, 2008, 2008, 2008]),
    ('N', '目黒', '赤羽岩淵', 'Namboku', '#00a383', [2000, 2000, 2000, 2000, 2000, 1997, 1997, 1996, 1996, 1996, 1996, 1996, 1996, 1991, 1991, 1991, 1991, 1991, 1991]),
    ('C', '北綾瀬', '代々木上原', 'Chiyoda', '#14994f', [1979, 1971, 1969, 1969, 1969, 1969, 1969, 1969, 1969, 1969, 1971, 1971, 1971, 1972, 1972, 1972, 1972, 1972, 1972, 1978]),
    ('S', '本八幡', '新宿', 'Shinjuku', '#8eb924', [1989, 1986, 1986, 1986, 1983, 1978, 1978, 1978, 1978, 1978, 1978, 1978, 1978, 1978, 1980, 1980, 1980, 1980, 1980, 1980, 1980]),
    ('E', '都庁前', '新宿', 'Ōedo', '#bc367a', [1997, 2000, 2000, 2000, 2000, 2000, 2000, 2000, 2000, 2000, 2000, 2000, 2000, 2000, 2000, 2000, 2000, 2000, 2000, 2002, 2000, 2000, 2000, 2000, 2000, 2000, 2000, 1997]),
    ('E2', '新宿', '光が丘', 'Ōedo west', '#bc367a', [1997, 1997, 1997, 1997, 1997, 1997, 1997, 1997, 1991, 1991, 1991, 1991]),
    ('I', '目黒', '西高島平', 'Mita', '#207dbc', [2000, 2000, 2000, 1973, 1973, 1973, 1973, 1972, 1972, 1972, 1972, 1972, 1972, 1972, 1968, 1968, 1968, 1968, 1968, 1968, 1968, 1968, 1968, 1968, 1968, 1976, 1976]),
    ('A', '西馬込', '押上', 'Asakusa', '#d45750', [1968, 1968, 1968, 1968, 1968, 1968, 1968, 1968, 1964, 1963, 1963, 1963, 1963, 1962, 1962, 1960, 1960, 1960, 1960, 1960]),
]


def name(raw):
    value = raw.split(' (')[0].removesuffix('駅').replace('ヶ', 'ケ')
    for prefix in ('東急電鉄・', '東京メトロ・', '東京メトロ', '有楽町線', '南北線', '都営地下鉄', '都営'):
        value = value.removeprefix(prefix)
    return '新宿' if value == '新線新宿' else value


def english(raw):
    value = raw.removesuffix(' Station')
    for prefix in ('Tokyu Railways, Tokyo Metro and Toei Subway ', 'Tokyu Railways and Tokyo Metro ',
                   'Tokyo Metro ', 'Toei Subway ', 'Shinsen-'):
        value = value.removeprefix(prefix)
    return value.replace('‐', '-')


def paths(edges, stops, terminal):
    """Enumerate simple paths, resolving express skips with the all-stop path."""
    if stops[-1] == terminal:
        yield stops
    else:
        for other in sorted(edges[stops[-1]] - set(stops)):
            yield from paths(edges, stops + [other], terminal)


def geography(rows):
    labels = {r['s']: name(r['ja']) for r in rows}
    ids = {'Q' + str(q): line for line, q in LINES.items()}
    links = defaultdict(lambda: defaultdict(set))
    coords, names = defaultdict(set), defaultdict(set)
    for r in rows:
        if r.get('next') not in labels:
            continue
        a, b = labels[r['s']], labels[r['next']]
        line = ids[r['line']]
        links[line][a].add(b)
        links[line][b].add(a)
        coords[a].add(tuple(map(float, r['coord'][6:-1].split())))
        names[a].add(english(r['en']))
    stations, lines = [], []
    for key, first, last, title, color, years in PATHS:
        options = list(paths(links[key[0]], [first], last))
        # The west section takes the direct Shinjuku–Tochōmae connection.
        if key == 'E2':
            options = [p for p in options if p[1] == '都庁前']
        route = max(options, key=len)
        if key == 'F':
            # Yūrakuchō and Fukutoshin serve the same first nine stations,
            # independently verified against Tokyo Metro F01–F09.
            trunk = lines[-1]['ids'][:9]
            if [stations[i] for i in trunk[::8]] != ['和光市', '池袋']:
                raise ValueError('Shared section changed')
            route = [stations[i] for i in trunk[:-1]] + route
        if len(route) != len(years) or len(set(route)) != len(route):
            raise ValueError(f'Review line {key}')
        for station in route:
            if station not in stations:
                stations.append(station)
        lines.append(dict(key='ty'+key, title=title, color=color, ids=[stations.index(s) for s in route], years=years))
    if len(stations) != 216 or any(len(names[s]) != 1 for s in stations):
        raise ValueError('Unexpected station set')
    points = [[round(mean(axis), 6) for axis in zip(*coords[s])] for s in stations]
    return dict(names=[next(iter(names[s])) for s in stations], japanese=stations, coords=points, lines=lines)


def build():
    req = Request(URL, headers={'User-Agent': 'MetroInMotion/1.0 (https://github.com/ambikc/metro) data preparation'})
    with urlopen(req, timeout=60) as response:
        source = json.load(response)
    rows = [{k: v['value'].split('/')[-1] for k, v in row.items()} for row in source['results']['bindings']]
    output = json.dumps(geography(rows), ensure_ascii=False, separators=(',', ':')).encode()
    if sha256(output).hexdigest() != 'e542a3f6703c0809d86e95507af4f7675650aedde281bb731985d8a09cfca222':
        raise ValueError('Review changed station geography and route order before updating the pin')
    Path('data/current/tokyo.json').write_bytes(output)


if __name__ == '__main__':
    build()
