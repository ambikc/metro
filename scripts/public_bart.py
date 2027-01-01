"""Build public November provisional replay from BART's CC BY archive and USDOT BTS layers.
See PUBLIC-BART.md. No agency GTFS download or operator artwork is used.
"""
from pathlib import Path
import hashlib
import json
from urllib.request import urlopen

import bart

CACHE = Path('private/public-bart')
SERVICE = 'https://services.arcgis.com/xOi1kZaI0eWDREZv/arcgis/rest/services/NTAD_National_Transit_Map_'
QUERY = '/FeatureServer/0/query?where=ntd_id%3D%2790003%27&outFields='
FILES = {
    'routes.json': (SERVICE + 'Routes' + QUERY + '*&returnGeometry=true&outSR=4326&f=json',
                    '8514bab726c45cc579f1e3c1d243e88588e96baeb3368d8a9a70a30dc35f0219'),
    'stations.json': (SERVICE + 'Stops' + QUERY + 'ntd_id,feed_id,stop_id,stop_name,stop_lat,'
                      'stop_lon,location_type,parent_station,download_date&returnGeometry=false&f=json',
                      'd0d86aa7e7fb40cc7ac8ca01d232a8ecd2582a3ac8548f8cf8e3514d1db51b58'),
    'od.zip': ('https://ridership.bart.gov/data/hourly-od/202611_FlatODbyHour_provisional.zip', 'f2912beff8ca62af2c9761e3def57ad436aa7b4509ad50d60c18ed80ed023852')
}
TOTALS = {'2026-11-30': 187519}


def verify():
    CACHE.mkdir(parents=True, exist_ok=True)
    for name, (url, expected) in FILES.items():
        file = CACHE / name
        if file.exists():
            data = file.read_bytes()
        else:
            with urlopen(url, timeout=90) as source:
                data = source.read()
        # ArcGIS can reorder records and vary whitespace between requests.
        checked = data
        if name.endswith('.json'):
            rows = json.loads(data)['features']
            rows.sort(key=lambda row: json.dumps(row, sort_keys=True))
            checked = json.dumps(rows, sort_keys=True, separators=(',', ':')).encode()
        if hashlib.sha256(checked).hexdigest() != expected:
            raise ValueError(f'Review new snapshot before changing digest for {name}')
        if not file.exists():
            file.write_bytes(data)


def features(name):
    data = json.loads((CACHE / name).read_text())
    if data.get('exceededTransferLimit') or any(f['attributes']['feed_id'] != '90003_1'
                                             for f in data['features']):
        raise ValueError('Incomplete BTS query')
    return data['features']


def project(point, path):
    """Return fractional path index of the nearest point on the route."""
    x, y = point
    def distance(i):
        a, b = path[i]
        u = (x-a)*88000
        v = (y-b)*111000
        dx = (path[i+1][0]-a)*88000
        dy = (path[i+1][1]-b)*111000
        t = max(0, min(1, (u*dx+v*dy)/(dx*dx+dy*dy))) if dx or dy else 0
        return ((u-t*dx)**2+(v-t*dy)**2)**.5, i+t
    return min(distance(i) for i in range(len(path)-1))


def network():
    stops = [f['attributes'] for f in features('stations.json') if f['attributes']['location_type']=='1']
    stations = {s['stop_id']:s for s in stops}
    codes = sorted(stations)
    if len(stops)!=50 or set(codes)!={s for _, route in bart.ROUTES.values() for s in route}:
        raise ValueError('Unexpected station inventory')
    lines = []
    for key, (shape, route) in bart.ROUTES.items():
        paths, = [f['geometry']['paths'] for f in features('routes.json') if f['attributes']['shape_id']==shape]
        path, = paths
        ordered = [(i, None, p) for i,p in enumerate(path)]
        last = -1
        for code in route:
            station = stations[code]
            point = [station['stop_lon'], station['stop_lat']]
            distance, index = project(point, path)
            if distance>300 or index<=last:
                raise ValueError(f'{key} {code} has a gap of {distance:.1f} m at {index}')
            last = index
            ordered.append((index, code, point))
        # Replace nearby route vertices with exact shared station anchors.
        anchors = [i for i,c,_ in ordered if c]
        line, indices, ids = [], [], []
        for i,c,p in sorted(ordered,key=lambda row:row[0]):
            if c:
                indices.append(len(line))
                ids.append(codes.index(c))
            elif not anchors[0]<i<anchors[-1] or i in anchors:
                continue
            line.append(p)
        lines.append(dict(key=key, path=line, ids=ids, indices=indices))
    return dict(names=[stations[c]['stop_name'] for c in codes], codes=codes, lines=lines)


if __name__=='__main__':
    verify()
    geo = network()
    out = Path('public/bay')
    out.mkdir(parents=True, exist_ok=True)
    # Reuse only the OD parser, selecting this process's own cache and dates.
    bart.CACHE, bart.TOTALS = CACHE, TOTALS
    for day in bart.read_days(geo['codes'], '202611_FlatODbyHour_provisional.csv'):
        print(day['date'], day['total'], len(day['trips']), 'positive cells')
        payload = json.dumps(dict(**geo, **day), separators=(',', ':'))
        (out / (day['date'] + '.json')).write_text(payload, encoding='utf8')
