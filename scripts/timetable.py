"""Derive scheduled connections from the reviewed CC BY 4.0 KTMB snapshot."""
import csv, hashlib, json, zipfile
from collections import defaultdict
from pathlib import Path
from malaysia import CACHE, NETWORKS, network

feed = CACHE / 'feed.zip'
assert hashlib.sha256(feed.read_bytes()).hexdigest() == '2a88e010bfe7507c5a3f579b2acadeaa0a54463526b73e3060cf1200ae4d4812'
def minutes(value):
    h, m, s = map(int, value.split(':'))
    assert s == 0
    return h*60+m

tables = {}
with zipfile.ZipFile(feed) as z:
    def rows(name):
        return csv.DictReader(z.read(name+'.txt').decode('utf-8-sig').splitlines())
    for key, (service, _, routes) in NETWORKS.items():
        _, lines, codes = network(key)
        trips = {r['trip_id']:list(routes).index(r['route_id']) for r in rows('trips') if r['service_id']==service}
        stops = defaultdict(list)
        for r in rows('stop_times'):
            t = r['trip_id']
            if t in trips:
                stops[t].append((int(r['stop_sequence']), codes.index(r['stop_id']), minutes(r['arrival_time']), minutes(r['departure_time'])))
        data = []
        for t in trips:
            seq = sorted(stops[t])
            assert len(seq)>1
            assert all(a<=d<=b for (_,_,a,d),(_,_,b,_) in zip(seq,seq[1:])),(t,seq)
            data.append([trips[t], *[x for _,id,a,d in seq for x in (id,a,d)]])
        tables['komuter' if key=='komuter' else 'utara']=data
        print(key,len(data),sum((len(r)-4)//3 for r in data))
Path(CACHE / 'connections.json').write_text(json.dumps(tables, separators=(',', ':'))+'\n')
