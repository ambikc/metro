"""Extract only reviewed aggregate records from Sun et al.'s corrected archive."""
import csv, hashlib, io, json, urllib.request, zipfile, zlib
from collections import Counter
from pathlib import Path

ROOT = Path('private/shanghai')
URL = 'https://ndownloader.figshare.com/files/68207551'
PARTS = {
 'days': (50110665,85110664,'cbb564e458a0eceaee8047884ee6679e294999b9919675f522daf412b93d7dd2'),
 'gates': (0,3000000,'6dc668a2a547cc9738f2483292b32d7342b676c2e113d96f174bdd2ea7794cca'),
 'tail': (1211717670,1211783205,'811e8a153f77c2d90d11e9168cf77592511a7ea92f9ebebf8d3e7f07d9c181e0')
}
# Archive footprint, with branch paths, an eastern shuttle and the ring closure.
LINES = {
 'sh1':[2011,112,113,114,2027,2038,2029,2025,119,2017,2056,2028,2035,124,2039,2034,*range(127,139)],
 'sh2':[234,2014,2013,*range(237,241),2043,2054,2050,2041,2035,2019,247,248,2010,250,251,2052,*range(253,256)],
 'sh2east':list(range(255,264)),
 'sh3':[2027,312,2048,314,2051,2044,2046,2043,2009,2055,2024,2001,2034,2030,325,2005,*range(327,340)],
 'sh4':[2051,2044,2046,2043,2009,2055,2024,2001,2034,2030,2047,413,2032,415,416,2010,2049,2015,420,421,2002,423,2007,2006,426,2029],
 'sh4close':[2029,2051],
 'sh5':[2011,502,503,505,507,508,509,510,511,512,513],
 'sh6':[2040,*range(622,627),2023,628,629,2015,2049,2010,*range(633,641),2004,*range(642,649)],
 'sh7':[*range(721,736),2024,2020,738,2050,2017,2003,2006,2045,744,745,2016,747,2023,749,750,751,2052,753],
 'sh8':[*range(820,826),2040,827,828,2016,830,2002,2036,2008,834,2035,2021,837,838,2005,840,2018,*range(842,850)],
 'sh9':[*range(918,933),2051,2025,2003,2033,937,2031,2036,940,941,2010,943],
 'sh10':[2014,2013,*range(1043,1049),2044,2037,1051,2056,2053,2008,1055,2019,2026,1058,2047,1060,2018,*range(1062,1069)],
 'sh10branch':[1018,1019,1020,1045],
 'sh11':[*range(1131,1136),*range(1137,1145),2055,2057,2054,2037,2025,1150,2012,1152,1153,2040,1155,1156,1157,1159,2042,1161,1162,1163],
 'sh11branch':[*range(1114,1121),1134],
 'sh12':[*range(1220,1227),2038,2048,2012,2045,2007,2033,2056,2041,2039,2021,2026,1238,1239,2032,*range(1241,1247),2004,1248,1249,1250,2022],
 'sh13':[*range(1321,1327),2009,2057,1329,2020,1331,2039,1333,2041,2028,2053,2031,1338,1339],
 'sh16':[2052,1622,2042,*range(1624,1634)]
}

def read(key):
    a,b,digest = PARTS[key]
    file = ROOT/key
    if file.exists():
        data = file.read_bytes()
    else:
        req = urllib.request.Request(URL,headers={'Range':f'bytes={a}-{b}'})
        with urllib.request.urlopen(req,timeout=90) as r:
            data = r.read(b-a+2)
    if hashlib.sha256(data).hexdigest()!=digest:
        raise ValueError('Unexpected archive bytes')
    if not file.exists():
        file.write_bytes(data)
    return data

def rows(key, offset):
    # Pinned ZIP member offsets. Process only complete lines, up to May 5.
    stream = zlib.decompressobj(-15)
    chunk = read(key)
    pending = b''
    first = True
    for i in range(offset,len(chunk),65536):
        *lines,pending = (pending+stream.decompress(chunk[i:i+65536])).split(b'\n')
        for line in lines:
            if first:
                first = False
                continue
            d,t,start,end,*v = line.split(b',')
            if int(d)>20170504:
                return
            n = int(d)-20170501
            slot = int(t)-n*102
            assert 0<=n<4 and 0<=slot<102 and int(start)==(6+slot//6)*10000+slot%6*1000
            yield n,slot,int(v[0]),int(v[1]),int(v[2])
    raise ValueError('Incomplete archive window')

def main():
    ROOT.mkdir(parents=True,exist_ok=True)
    with zipfile.ZipFile(io.BytesIO(read('tail'))) as archive:
        stations = {int(r['stationID']):r for r in csv.DictReader(
            archive.read('MetroFlow/stationInfo.csv').decode().splitlines())}
    assert len(stations)==302
    ids = sorted(set().union(*LINES.values()))
    idx = {x:i for i,x in enumerate(ids)}
    assert set(ids) == set(stations)
    assert len({s['name'].strip() for s in stations.values()}) == 302
    # Audit both directions of every edge. See SHANGHAI.md for the
    # documented exceptions on lines 4, 5 and 11.
    edges = {(i, j) for i in ids for j in json.loads(stations[i]['neighbour'])}
    verified = {(a, b) for seq in LINES.values() for a, b in zip(seq, seq[1:])}
    verified |= {(b, a) for a, b in verified}
    assert edges - verified == {(505, 502), (505, 508)}
    assert verified - edges == {(505, 503), (505, 507), (426, 2029), (2029, 426),
                                (1157, 1159), (1159, 1157)}
    lines = []
    for key,seq in LINES.items():
        assert len(seq) == len(set(seq))
        coords = [[float(stations[i][k]) for k in ('lon','lat')] for i in seq]
        path = []
        indices = []
        for i,p in enumerate(coords):
            if i:
                x,y = coords[i-1]
                path.extend([[x+(p[0]-x)*j/10,y+(p[1]-y)*j/10] for j in range(1,10)])
            indices.append(len(path))
            path.append(p)
        lines.append(dict(key=key,ids=[idx[i] for i in seq],indices=indices,path=path))
    gates = {}
    for n,t,a,entry,exit_count in rows('gates',1234):
        assert a in stations and (n,t,a) not in gates
        gates[n,t,a] = entry,exit_count
    assert len(gates)==4*102*302
    totals = Counter()
    pairs = [Counter() for _ in range(4)]
    incoming = Counter()
    for n,t,a,b,count in rows('days',993):
        assert a in stations and b in stations and count>0,(a,b,count)
        incoming[n,t,a]+=count
        totals[n]+=count
        pairs[n][((6+t//6)*302+idx[a])*302+idx[b]]+=count
    # May 4 has an extreme drop to 11,016 and is excluded.
    expected = [(4407423,4407423,101331),(6643401,6643401,127709),(6843564,6843564,133668)]
    for n in range(3):
        date = f'2017-05-0{1+n}'
        diff = [incoming[n,t,a]-gates[n,t,a][0] for t in range(102) for a in stations]
        print(date,totals[n],sum(pairs[n].values()),len(ids),sum(diff),min(diff),max(diff),sum(x!=0 for x in diff))
        assert (totals[n],sum(pairs[n].values()),-sum(diff))==expected[n]
        assert max(diff)==0 and all(sum(incoming[n,t,a] for a in stations)>0 for t in range(102))
        print('Stations with no origins', [a for a in stations if not sum(incoming[n,t,a] for t in range(102))])
        print('Largest gaps',sorted((sum(gates[n,t,a][0]-incoming[n,t,a] for t in range(102)),a) for a in stations)[-6:])
        def hourly(k):
            return [[None]*6+[sum(gates[n,t,a][k] for t in range(h,h+6)) for h in range(0,102,6)]+[None] for a in ids]
        entries,exits = hourly(0),hourly(1)
        day = dict(date=date,names=[stations[i]['name'].strip() for i in ids],codes=list(map(str,ids)),
                   lines=lines,entryTotal=totals[n]-sum(diff),official=totals[n],basis='inferredEntry',hours=list(range(6,23)),hourlyEntries=entries,hourlyExits=exits,
                   entries=[sum(x[6:23]) for x in entries],exits=[sum(x[6:23]) for x in exits],
                   trips=[[k//(302*302), k//302%302, k%302, v] for k,v in sorted(pairs[n].items())])
        pairs[n].clear()
        dest = Path('public/shanghai')
        dest.mkdir(parents=True,exist_ok=True)
        (dest/(date+'.json')).write_text(json.dumps(day,separators=(',',':')))

if __name__=='__main__':
    if not __debug__:
        raise RuntimeError('Enable assertions')
    main()
