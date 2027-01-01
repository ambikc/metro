"""Rebuild the Helsinki–Espoo station geometry. See FINLAND.md."""
from hashlib import sha256
import json
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
POINTS = 'SELECT ?s ?sLabel ?coord WHERE { ?s wdt:P31 wd:Q928830; wdt:P17 wd:Q33; wdt:P625 ?coord. SERVICE wikibase:label { bd:serviceParam wikibase:language "fi,en". } }'

ADJACENT = 'SELECT ?s ?next WHERE { ?s wdt:P31 wd:Q928830; wdt:P17 wd:Q33; wdt:P197 ?next. }'

# Names in service order from the west to Itäkeskus, Vuosaari then Mellunmäki.
STOPS = [
    (18660079,'Kivenlahti'), (18658745,'Espoonlahti'), (18662069,'Soukka'),
    (18659729,'Kaitaa'), (18658765,'Finnoo'), (6787584,'Matinkylä'),
    (11161394,'Niittykumpu'), (7900501,'Urheilupuisto'), (7684657,'Tapiola'),
    (7108439,'Aalto-yliopisto'), (5487773,'Keilaniemi'), (6426380,'Koivusaari'),
    (11151829,'Lauttasaari'), (1775886,'Ruoholahti'), (1783591,'Kamppi'),
    (1800984,'Rautatientori'), (2605206,'Helsingin yliopisto'), (1801021,'Hakaniemi'),
    (1801003,'Sörnäinen'), (2079795,'Kalasatama'), (1800990,'Kulosaari'),
    (578210,'Herttoniemi'), (1801032,'Siilitie'), (1801025,'Itäkeskus'),
    (2079777,'Puotila'), (2291138,'Rastila'), (643636,'Vuosaari'),
    (2324228,'Myllypuro'), (1029180,'Kontula'), (2290795,'Mellunmäki'),
]


def download(url):
    with urlopen(Request(url, headers={'User-Agent': 'Metro-in-Motion/1.0 (github.com/ambikc/metro)'}), timeout=60) as response:
        return response.read()


def query(text):
    url = 'https://query.wikidata.org/sparql?' + urlencode({'format':'json', 'query':text})
    return json.loads(download(url))['results']['bindings']


def coordinates():
    rows = query(POINTS)
    points = {r['s']['value'].split('/')[-1]: r['coord']['value'] for r in rows}
    if len(rows) != 30 or sha256(json.dumps(points, sort_keys=True).encode()).hexdigest() != '0321100e29f382bd5c3240231764f88cfc1166abdf96bf51d32fa77125dd1160':
        raise ValueError('Review changed Wikidata station points')
    return [[round(float(n), 6) for n in points[f'Q{qid}'][6:-1].split()] for qid, _ in STOPS]


def build():
    profile = {
        'names': [name for _, name in STOPS],
        'coords': coordinates(),
        'lines': [
            {'key':'helM1','title':'M1','color':'#e35219','ids':list(range(27))},
            {'key':'helM2','title':'M2','color':'#ba3f1e','ids':[*range(8, 24), 27, 28, 29]},
        ],
    }
    ids = {f'Q{qid}': i for i, (qid, _) in enumerate(STOPS)}
    links = {(ids[r['s']['value'].split('/')[-1]], ids[r['next']['value'].split('/')[-1]])
             for r in query(ADJACENT)}
    expected = {(a, b) for line in profile['lines'] for a, b in zip(line['ids'], line['ids'][1:])}
    if links != expected | {(b, a) for a, b in expected}:
        raise ValueError('Review changed Wikidata metro links')
    return profile


if __name__ == '__main__':
    profile = build()
    output = ROOT/'data/current/helsinki.json'
    output.write_text(json.dumps(profile, ensure_ascii=False, separators=(',', ':'))+'\n', encoding='utf8')
