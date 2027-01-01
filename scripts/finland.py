"""Rebuild the Helsinki–Espoo estimated passenger profile. See FINLAND.md."""
import csv
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import sqlite3
from statistics import median
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from xml.etree import ElementTree as ET
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
YEARBOOK = 'https://www.hel.fi/static/avoindata/kanslia/tilastollinen_vuosikirja/Helsingin_tilastollinen_vuosikirja_2025.zip'
ESPOO = 'https://stakohaavoindata.azurewebsites.net/avoindata/joukkoliikennenousut_2025_epsg_3879.gpkg'
HELSINKI = 'https://opendata.arcgis.com/datasets/c26bd38e37eb41eab20941cbe5dc6bd5_0.csv'
POINTS = 'SELECT ?s ?sLabel ?coord WHERE { ?s wdt:P31 wd:Q928830; wdt:P17 wd:Q33; wdt:P625 ?coord. SERVICE wikibase:label { bd:serviceParam wikibase:language "fi,en". } }'

# Names in service order from the west to Itäkeskus, Vuosaari then Mellunmäki.
# HSL short codes join the November 2016 values to the original 17 stations.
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
CODES = 'RL KP RT KN HT SN KA KS HN ST IK PT RS VS MP KL MM'.split()


def download(url):
    with urlopen(Request(url, headers={'User-Agent': 'Metro-in-Motion/1.0 (github.com/ambikc/metro)'}), timeout=60) as response:
        return response.read()


def checked(url, digest):
    data = download(url)
    if sha256(data).hexdigest() != digest:
        raise ValueError(f'Review new source before changing the pin for {url}')
    return data


def coordinates():
    url = 'https://query.wikidata.org/sparql?' + urlencode({'format':'json', 'query':POINTS})
    rows = json.loads(download(url))['results']['bindings']
    points = {r['s']['value'].split('/')[-1]: r['coord']['value'] for r in rows}
    if len(rows) != 30 or sha256(json.dumps(points, sort_keys=True).encode()).hexdigest() != '0321100e29f382bd5c3240231764f88cfc1166abdf96bf51d32fa77125dd1160':
        raise ValueError('Review changed Wikidata station points')
    return [[round(float(n), 6) for n in points[f'Q{qid}'][6:-1].split()] for qid, _ in STOPS]


def average():
    data = checked(YEARBOOK, '8b3cb55444e9bcaabc5e14c560e47758dd88077ab7603f0637a4f8bcbb3766ab')
    with ZipFile(BytesIO(data)) as archive:
        book = archive.read('Helsingin_tilastollinen_vuosikirja_2025/Liikenne.xlsx')
    with ZipFile(BytesIO(book)) as xlsx:
        sheet = ET.fromstring(xlsx.read('xl/worksheets/sheet2.xml'))
        total = int(sheet.find(".//{*}c[@r='G24']/{*}v").text)
        if total != 204658:
            raise ValueError('Unexpected service-day average')
        return total


def estimates(total):
    data = checked(ESPOO, '310650c397dfefb35d9132ce138e34e4d1d5942c0de451f83bb3e6a616db8d6e')
    db = sqlite3.connect(':memory:')
    try:
        db.deserialize(data)
        db.execute('PRAGMA trusted_schema=OFF')
        western = dict(db.execute("SELECT stop_name,nousut_2025 FROM joukkoliikennenousut_2025_epsg_3879 WHERE type='metro'"))
    finally:
        db.close()
    data = checked(HELSINKI, '62c87af70d8878a963c392ad38f2ea88a9a1768907bc73f88436341357936744')
    old = {r['Lyhyt_tunn']: int(r['Nousijamaa']) for r in csv.DictReader(data.decode('utf-8-sig').splitlines())
           if r['Nimi'].endswith(' metroasema')}
    if set(old) != set(CODES) or len(western) != 11 or sum(old.values()) != 229279 or sum(western.values()) != 59740:
        raise ValueError('Unexpected station weight coverage')
    west = [int(western[name]) for _, name in STOPS[:11]]
    weights = west + [median(west)] * 2 + [old[c] for c in CODES]
    denominator = sum(weights)
    entries = [total*w//denominator for w in weights]
    order = sorted(range(len(entries)), key=lambda i: -(total*weights[i] % denominator))
    for i in order[:total-sum(entries)]:
        entries[i] += 1
    return entries


def build():
    total = average()
    return {
        'names': [name for _, name in STOPS],
        'coords': coordinates(),
        'lines': [
            {'key':'helM1','title':'M1','color':'#e35219','ids':list(range(27))},
            {'key':'helM2','title':'M2','color':'#ba3f1e','ids':[*range(8, 24), 27, 28, 29]},
        ],
        'samples': [{'id':'avg-2024','label':'2024 service-day average','modeled':True,'entries':estimates(total)}],
    }


if __name__ == '__main__':
    profile = build()
    output = ROOT/'data'/'finland.json'
    output.parent.mkdir(exist_ok=True)
    output.write_text(json.dumps(profile, ensure_ascii=False, separators=(',', ':'))+'\n', encoding='utf8')
