"""Pool September–November 2026 service days into an estimated daily OD table."""
import csv, gzip, hashlib, madrid
import json
from collections import Counter
from datetime import date, timedelta
from pathlib import Path
from zipfile import ZipFile
from urllib.request import urlopen
from shutil import copyfileobj
import taipei_current

ROOT = Path('private/quarter')
DAYS = [(date(2026,9,1)+timedelta(days=i)).isoformat() for i in range(91)]
MONTHS = ['09','10','11']
TRTC = ['0aa8d409-6a93-4c30-8379-f1c489bf3296', 'e0b3bc34-42ae-41ed-9ed8-06455c57ec9c', 'eb275f8c-646c-4deb-888c-bd892cc0e79d']
KTMB = 'https://storage.data.gov.my/transportation/ktmb/'


def fetch(name, url):
    path = ROOT/name
    if not path.exists():
        with urlopen(url, timeout=180) as src, path.with_suffix('.part').open('wb') as out:
            copyfileobj(src,out)
        path.with_suffix('.part').replace(path)
    return path


def average(counts):
    # Largest remainders conserve the rounded daily total, even for rare OD pairs.
    n = len(DAYS)
    cells = {k:v//n for k,v in counts.items()}
    remainder = round(sum(counts.values())/n)-sum(cells.values())
    for key in sorted(cells,key=lambda k:(-counts[k]%n or n,k))[:remainder]:
        cells[key]+=1
    return [[*k,v] for k,v in sorted(cells.items()) if v]


def build(city, source):
    data = json.loads(Path(source).read_text())
    data = {k:data[k] for k in ('names','codes','lines','unavailableExits') if k in data}
    names = data['names']
    cells, totals, official = Counter(), Counter(), {}
    if city == 'bay':
        lookup = {s.encode():i for i,s in enumerate(data['codes'])}
        for month in MONTHS:
            name = '2026'+month+'_FlatODbyHour_provisional'
            path = fetch('bay'+month+'.zip','https://ridership.bart.gov/data/hourly-od/'+name+'.zip')
            with ZipFile(path) as z, z.open(name+'.csv') as stream:
                assert next(stream).decode('utf-8-sig').startswith('Date,60 min - Exit,')
                for raw in stream:
                    d,h,a,b,v=raw.strip().split(b',')
                    if int(v):
                        assert 3<=int(h)<=26 and int(v)>0
                        totals[d.decode()]+=int(v)
                        cells[int(h),lookup[a],lookup[b]]+=int(v)
        official=totals
    elif city=='taipei':
        lookup={s:i for i,s in enumerate(names)}
        for k,v in {'大橋頭站':'大橋頭','BL板橋':'板橋','G大坪林':'大坪林','O景安':'景安','O頭前庄':'頭前庄'}.items():
            lookup[k]=lookup[v]
        lookup={k.encode():v for k,v in lookup.items()}
        coverage=Counter()
        for month,key in zip(MONTHS,TRTC):
            control=fetch('daily'+month+'.csv','https://data.taipei/api/dataset/660e3969-c011-481c-aa24-8a949ac2d62d/resource/'+key+'/download')
            for y,m,d,_,n in list(csv.reader(control.read_text('cp950').splitlines()))[1:]:
                official[date(int(y),int(m),int(d)).isoformat()]=int(n)
            path=fetch('taipei'+month+'.csv',taipei_current.FILES['od'][0].replace('202611','2026'+month))
            with path.open('rb') as stream:
                assert next(stream).decode('utf-8-sig').strip()=='日期,時段,進站,出站,人次'
                for raw in stream:
                    d,h,a,b,v=raw.strip().split(b',')
                    coverage[d]+=1
                    if v!=b'0':
                        assert lookup[b] not in data['unavailableExits'] and int(v)>0
                        cells[int(h),lookup[a],lookup[b]]+=int(v)
                        totals[d.decode()]+=int(v)
        assert all(coverage[d.encode()]==120*109*(22 if d=='2026-10-31' else 21) for d in DAYS)
        assert all(abs(totals[d]-official[d])<official[d]*.01 for d in DAYS)
    else:
        service='komuter' if city=='komuter' else 'komuter_utara'
        with fetch('ridership_ktmb_daily.csv',KTMB+'ridership_ktmb_daily.csv').open() as stream:
            official={r['date']:int(r['ridership']) for r in csv.DictReader(stream) if r['service']==service and r['date'] in DAYS}
        lookup={s.upper():i for i,s in enumerate(names)}
        filename=service+'_2026.csv'
        with fetch(filename,KTMB+filename).open() as stream:
            for raw in stream:
                if not DAYS[0]<=raw[:10]<=DAYS[-1]:continue
                d,t,a,b,v=raw.strip().split(',')
                totals[d]+=int(v)
                i,j=lookup.get(a.upper()),lookup.get(b.upper())
                if i is not None and j is not None:cells[int(t[:2]),i,j]+=int(v)
        assert totals==official
    assert sorted(totals)==DAYS==sorted(official) and min(totals.values())>0
    trips=average(cells)
    hours=sorted({h for h,a,b in cells})
    missing=data.get('unavailableExits',[])
    hourly=[[0 if h in hours and i not in missing else None for h in range(max(24,max(hours)+1))] for i in range(len(names))]
    origins=[0]*len(names)
    exits=[0]*len(names)
    for h,i,j,n in trips:
        hourly[j][h]+=n
        origins[i]+=n
        exits[j]+=n
    assert sum(origins)==sum(exits)==round(sum(cells.values())/len(DAYS))
    data.update(date=DAYS[-1],period='Sep–Nov 2026',hours=hours,trips=trips,origins=origins,exits=exits,
                hourlyExits=hourly,official=round(sum(official.values())/len(DAYS)),
                dailyTotals=[totals[d] for d in DAYS])
    if city=='bay':data['total']=sum(origins)
    if city=='taipei':data['mirrored']=sum(origins)
    print(city,sum(origins),data['official'],sum(totals.values()),len(trips),flush=True)
    return data


def finish(profiles):
    stations=json.loads(Path('data/current/catalog.json').read_text())
    catalog={}
    candidates={}
    for city in ('bay','komuter','utara','taipei','madrid'):
        first,last=DAYS[0],DAYS[-1]
        if city=='madrid':
            first,last='2026-08-01','2026-10-31'
            totals=madrid.demand(fetch('ine.csv',madrid.INE).read_bytes())
            data=json.loads(Path('data/current/madrid.json').read_text())
            services=[set() for _ in data['names']]
            for line in data['lines']:
                for i in line['ids']:services[i].add(line['title'].split()[0])
            weights=madrid.station_weights(data['lines'],services)
            daily=round(sum(totals.values())/92)
            raw=[daily*w/sum(weights) for w in weights]
            entries=list(map(int,raw))
            for i in sorted(range(len(entries)),key=lambda i:entries[i]-raw[i])[:daily-sum(entries)]:
                entries[i]+=1
            data['monthlyTotals']=totals
            data['samples']=[dict(id='2026-10',label='Aug–Oct 2026 · Estimated daily average',modeled=True,entries=entries)]
            print(city,daily)
        else:
            data=profiles[city]
        tail=b''
        if city=='taipei':
            n=len(data['names'])
            size=24*n*n
            counts=bytearray(2*size)
            for h,i,j,v in data.pop('trips'):
                assert 0<=h<24 and 0<v<=65535
                index=(h*n+i)*n+j
                counts[index]=v%256
                counts[index+size]=v//256
            tail=b'\n'+counts
        raw=json.dumps(data,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode()+tail
        path=ROOT/(city+('.bin' if tail else '.json'))
        candidates[path]=gzip.compress(raw,mtime=0) if tail else raw
        catalog[city]=dict(stations=stations[city]['stations'],first=first,last=last,digest=hashlib.sha256(raw).hexdigest())
    candidate=ROOT/'catalog.json'
    candidate.write_text(json.dumps(catalog,indent=2)+'\n')
    reviewed=json.loads(Path('data/averages.json').read_text())
    # swiss.py independently builds the Swiss quarterly profile.
    if catalog!={k:v for k,v in reviewed.items() if k!='switzerland'}:
        raise ValueError('Candidate changed. Review private/quarter/catalog.json before updating the public pins.')
    for path,payload in candidates.items():
        temp=path.with_suffix('.part')
        temp.write_bytes(payload)
        temp.replace(path)


if __name__=='__main__':
    if not __debug__:raise RuntimeError('Enable input checks')
    ROOT.mkdir(exist_ok=True,parents=True)
    profiles={}
    for city,day in [('bay','2026-11-30'),('komuter','2026-12-30'),('utara','2026-12-30'),('taipei','2026-11-30')]:
        profiles[city]=build(city,'public/'+city+'/'+day+'.json')
    finish(profiles)
