"""Build Île-de-France Mobilités Métro geometry. See PARIS.md for rights and dates."""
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
STOPS = 'emplacement-des-gares-idf'
TRACKS = 'traces-du-reseau-ferre-idf'
DIGESTS = {
    STOPS: '94acec75559da8fbe16817437e9354960461ec59b24e178071777cc27e85d47b',
    TRACKS: '1aa48b5631f0d8987baf4b78732ed0914bd2b6cfd57fa80ef20e7d92913277bf',
}
# First stop in display order, expected number of distinct station areas.
LINES = {
    1: ('La Défense', 25), 2: ('Porte Dauphine', 25), 3: ('Pont de Levallois', 25),
    '3bis': ('Gambetta', 4), 4: ('Porte de Clignancourt', 29),
    5: ('Bobigny Pablo Picasso', 22), 6: ('Charles De Gaulle-Étoile', 28),
    7: ('La Courneuve 8 Mai 1945', 38), '7bis': ('Louis Blanc', 8),
    8: ('Balard', 38), 9: ('Pont de Sèvres', 37),
    10: ('Boulogne - Pont de Saint-Cloud', 23), 11: ('Châtelet', 19),
    12: ("Mairie d'Issy", 31), 13: ('Châtillon-Montrouge', 32),
    14: ('Saint-Denis Pleyel', 21), 18: ('Massy – Palaiseau', 4),
}


def rows(key):
    ROOT.mkdir(parents=True, exist_ok=True)
    path = ROOT / (key + '.csv')
    if path.exists():
        raw = path.read_bytes()
    else:
        url = BASE + key + '/exports/csv'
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
    data = dict(names=[], coords=[], years=[], lines=[])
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
    assert len(index) == len(set(data['names'])) == 325
    return data


if __name__ == '__main__':
    output = Path(__file__).resolve().parents[1] / 'data/current/paris.json'
    output.write_text(json.dumps(network(), ensure_ascii=False, separators=(',', ':'))+'\n', encoding='utf8')
