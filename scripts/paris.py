"""Build Île-de-France Mobilités Métro samples. See PARIS.md for rights and dates."""
import csv
import gzip
import hashlib
import io
import json
from collections import defaultdict
from pathlib import Path
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1] / 'private' / 'paris'
BASE = 'https://data.iledefrance-mobilites.fr/api/explore/v2.1/catalog/datasets/'
DAILY = 'validations-reseau-ferre-nombre-validations-par-jour-2eme-trimestre'
PROFILE = 'validations-reseau-ferre-profils-horaires-par-jour-type-2eme-trimestre'
STOPS = 'emplacement-des-gares-idf'
TRACKS = 'traces-du-reseau-ferre-idf'
DIGESTS = {
    DAILY: '3c1bbcaea1a73e8281f85590bb4d22d319b5e04e4980476dca8e7465ac9982d9',
    PROFILE: '39086946b61c7b68f1932c75ca9a4c4d2eefe07749d966e419301428dd2076ad',
    STOPS: '94acec75559da8fbe16817437e9354960461ec59b24e178071777cc27e85d47b',
    TRACKS: '1aa48b5631f0d8987baf4b78732ed0914bd2b6cfd57fa80ef20e7d92913277bf',
}
DATES = ['2026-06-09', '2026-06-10', '2026-06-11']
# First stop in display order, expected number of distinct station areas.
LINES = {
    1: ('La Défense', 25), 2: ('Porte Dauphine', 25), 3: ('Pont de Levallois', 25),
    '3bis': ('Gambetta', 4), 4: ('Porte de Clignancourt', 29),
    5: ('Bobigny Pablo Picasso', 22), 6: ('Charles De Gaulle-Étoile', 28),
    7: ('La Courneuve 8 Mai 1945', 38), '7bis': ('Louis Blanc', 8),
    8: ('Balard', 38), 9: ('Pont de Sèvres', 37),
    10: ('Boulogne - Pont de Saint-Cloud', 23), 11: ('Châtelet', 19),
    12: ("Mairie d'Issy", 31), 13: ('Châtillon-Montrouge', 32),
    14: ('Saint-Denis Pleyel', 21),
}


def rows(key):
    path = ROOT / (key + '.csv')
    if path.exists():
        raw = path.read_bytes()
    else:
        url = BASE + key + '/exports/csv' + ('?use_labels=true' if key in (DAILY, PROFILE) else '')
        with urlopen(url, timeout=90) as response:
            raw = response.read()
    if raw.startswith(b'\x1f\x8b'):
        raw = gzip.decompress(raw)
    # The IDFM export can reorder rows between requests.
    if hashlib.sha256(b"\n".join(sorted(raw.splitlines()))).hexdigest() != DIGESTS[key]:
        raise ValueError(f'Changed IDFM release, review {key} before updating')
    if not path.exists():
        path.write_bytes(raw)
    return csv.DictReader(io.TextIOWrapper(io.BytesIO(raw), encoding='utf-8-sig'), delimiter=';')


def routes(number, edges, stops, first):
    """Return simple paths partitioning the station edges of one service."""
    names = {s['nom_gares']: k for k, s in stops.items()}

    def connect(a, b):
        edges[a].add(b)
        edges[b].add(a)

    def reroute(a, b, c):
        # Match the passenger stop sequence at an off-platform junction.
        x, y, z = names[a], names[b], names[c]
        edges[x].remove(y)
        edges[y].remove(x)
        connect(x, z)

    if number == 7:
        reroute('Le Kremlin-Bicêtre', "Porte d'Italie", 'Maison Blanche')
    if number == 10:
        reroute('Michel Ange-Molitor', "Porte d'Auteuil", 'Boulogne - Jean Jaurès')
        reroute("Église d'Auteuil", 'Mirabeau', 'Javel - André Citroën')

    def path(start, end, avoid=None):
        queue = [[names[start]]]
        visited = {names[start], names.get(avoid)}
        for seq in queue:
            if seq[-1] == names[end]:
                return seq
            for stop in sorted(edges[seq[-1]] - visited):
                visited.add(stop)
                queue.append(seq + [stop])
        raise ValueError(f'Unreachable {end} from {start}')

    if number == 7:
        paths = [('', path(first, "Mairie d'Ivry")),
                 ('Villejuif', path('Maison Blanche', 'Villejuif - Louis Aragon'))]
    elif number == 13:
        paths = [('', path(first, 'Saint-Denis - Université')),
                 ('Courtilles', path('La Fourche', 'Les Courtilles'))]
    elif number == '7bis':
        paths = [('', path(first, 'Pré Saint-Gervais', 'Danube')),
                 ('Danube', path('Pré Saint-Gervais', 'Botzaris', 'Place des Fêtes'))]
    elif number == 10:
        paths = [('', path(first, "Gare d'Austerlitz", "Porte d'Auteuil")),
                 ('Auteuil', path('Javel - André Citroën', 'Boulogne - Jean Jaurès', 'Mirabeau'))]
    else:
        last, = (stops[k]['nom_gares'] for k in edges if len(edges[k]) == 1 and k != names[first])
        paths = [('', path(first, last))]

    segments = [frozenset((a, b)) for _, seq in paths for a, b in zip(seq, seq[1:])]
    assert len(set(segments)) == len(segments)
    assert set(segments) == {frozenset((a, b)) for a in edges for b in edges[a]}
    return paths


def network():
    stations = list(rows(STOPS))
    tracks = list(rows(TRACKS))
    index = {}
    data = dict(names=[], coords=[], years=[], lines=[], samples=[])
    for number, (first, size) in LINES.items():
        line = f'METRO {number}'
        stops = {int(s['id_ref_zdc']): s for s in stations if s['res_com'] == line}
        assert len(stops) == size
        coords = {k: json.loads(s['geo_shape'])['coordinates'] for k, s in stops.items()}

        def nearest(pt):
            dist = {k: ((x - pt[0]) * .66)**2 + (y - pt[1])**2 for k, (x, y) in coords.items()}
            k = min(dist, key=dist.get)
            assert dist[k] < .004**2, (number, pt, dist[k])
            return k

        edges = defaultdict(set)
        colors = set()
        for segment in tracks:
            if segment['res_com'] != line:
                continue
            colors.add(segment['colourweb_hexa'])
            path = json.loads(segment['geo_shape'])['coordinates']
            a, b = nearest(path[0]), nearest(path[-1])
            if a != b:
                edges[a].add(b)
                edges[b].add(a)
        assert len(colors) == 1 and set(edges) == set(stops)
        color = '#' + colors.pop()
        for branch, sequence in routes(number, edges, stops, first):
            assert len(set(sequence)) == len(sequence)
            ids, years = [], []
            for current in sequence:
                stop = stops[current]
                year = int(stop['date_mise'][:4])
                # Villejuif joined after the adjacent Line 14 sections opened.
                if number == 14 and current == 478860:
                    year = 2025
                if current not in index:
                    index[current] = len(index)
                    data['names'].append(stop['nom_gares'].replace('\u200b', ''))
                    data['coords'].append([round(x, 6) for x in coords[current]])
                    data['years'].append(year)
                i = index[current]
                data['years'][i] = min(data['years'][i], year)
                ids.append(i)
                years.append(year)
            title = f'Line {number}' + (' · ' + branch if branch else '')
            data['lines'].append(dict(key=f'paris{number}{branch}', title=title,
                                      color=color, ids=ids, years=years))
    assert len(index) == len(set(data['names'])) == 321
    return data, index


def station(row):
    """Crosswalk network and stop codes shared by both validation tables."""
    network_id = row['CODE_STIF_RES']
    if network_id not in ('110', '760', '761', '762'):
        return None
    if network_id == '760':
        assert row['LIBELLE_ARRET'] == "Aéroport d'Orly" and row['CODE_STIF_ARRET'] == '00490909'
        return 63284
    k = int(float(row['ID_ZDC']))
    if k == 62172:
        assert row['LIBELLE_ARRET'] == 'SAINT-FARGEAU' and row['CODE_STIF_ARRET'] == '764'
        return 71860
    if k == 73848:
        assert row['LIBELLE_ARRET'] == 'FUNICULAIRE'
        return None
    return k


def build():
    ROOT.mkdir(parents=True, exist_ok=True)
    data, index = network()
    values = {date: defaultdict(int) for date in DATES}
    categories = defaultdict(set)
    for r in rows(DAILY):
        date = r['JOUR']
        if date not in values:
            continue
        k = station(r)
        if k is None:
            continue
        key = (index[k], r['CODE_STIF_ARRET'])
        n = float(r['NB_VALD'])
        cells = categories[date, key]
        assert r['CATEGORIE_TITRE'] not in cells and n.is_integer() and n >= 0
        cells.add(r['CATEGORIE_TITRE'])
        values[date][key] += int(n)

    profiles = defaultdict(lambda: [0.0] * 24)
    seen = set()
    for r in rows(PROFILE):
        if r['CAT_JOUR'] != 'JOHV':
            continue
        k = station(r)
        if k is None:
            continue
        key = (index[k], r['CODE_STIF_ARRET'])
        if r["TRNC_HORR_60"] == "ND":
            assert float(r["Pourcentage_validations"]) == 0
            continue
        hour = int(r['TRNC_HORR_60'].split('H')[0])
        assert (key, hour) not in seen
        seen.add((key, hour))
        profiles[key][hour] = float(r['Pourcentage_validations'])
    assert all(99.8 < sum(row) < 100.2 for row in profiles.values())
    assert len(profiles) == 322

    for date, amounts in values.items():
        assert amounts.keys() == profiles.keys()
        entries = [0] * len(index)
        hourly = [[0.0] * 24 for _ in index]
        suppressed = []
        for key, count in amounts.items():
            i, _ = key
            entries[i] += count
            if len(categories[date, key]) != 7:
                assert date == '2026-06-10' and data['names'][i] in ("Église d'Auteuil", 'Botzaris')
                suppressed.append(i)
            # Weight separate gate groups by their daily volumes at interchanges.
            row = profiles[key]
            total = sum(row)
            for h, weight in enumerate(row):
                hourly[i][h] += count * weight / total
        missing = [i for i, n in enumerate(entries) if not n]
        assert missing == [index[73619]]
        assert all(min(row[8:22]) > 0 for i, row in enumerate(hourly) if i not in missing)
        # Store relative weights so a station with several gates still has
        # just one profile. Missing stations have no usable hourly profile.
        hourly = [[round(v * 100 / count, 6) for v in row] if count else row
                  for row, count in zip(hourly, entries)]
        data['samples'].append(dict(id=date, label=f'{int(date[-2:])} Jun 2026', entries=entries,
                                    hourly=hourly, missing=missing, suppressed=sorted(suppressed)))
        print(date, len(entries), sum(entries))
    assert [sum(s['entries']) for s in data['samples']] == [4298974, 4080522, 4326884]
    (ROOT / 'input.json').write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')


if __name__ == '__main__':
    build()
