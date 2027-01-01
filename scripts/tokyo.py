"""Adapt the MLIT Tokyo-area census data and Wikidata points."""
from collections import Counter
from hashlib import sha256
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from xml.etree import ElementTree as ET
from zipfile import ZipFile
import json

ROOT = Path(__file__).resolve().parents[1] / 'private/tokyo'
URL = 'https://www.mlit.go.jp/common/001178991.xlsx'
DIGEST = '35af9b4c64425af779eb3ac9a7208215d26a48370785e03c94c301848c60522a'
IC_URL = 'https://www.e-stat.go.jp/stat-search/file-download?statInfId=000040443413&fileKind=0'
IC_DIGEST = '5cabe64f394a5ed99254a3dc490e4a01168c1939b3df52f63c7a68da1b91a8c1'

# Opening of each stop on this corridor, not the earliest railway at the site.
LINES = {
    '銀座線': ('tyG', 'Ginza', '#e18114', [1938]*5+[1997,1938,1934,1934]+[1932]*3+[1931,1930,1930]+[1927]*4),
    '日比谷線': ('tyH', 'Hibiya', '#688291', [1962]+[1961]*5+[1962]*3+[1963]*4+[1964]*3+[2020]+[1964]*5),
    '東西線': ('tyT', 'Tōzai', '#058dad', [1966]*2+[1964]*5+[1966]*2+[1967]*5+
             [1969,1979,1969,1969,1981,1969,2000,1969,1969]),
    '半蔵門線': ('tyZ', 'Hanzōmon', '#874ca9', [1978]*3+[1979,1982]+[1989]*4+[1990]+[2003]*4),
    '丸ノ内線（１）': ('tyM', 'Marunouchi', '#e73744',
                  [1954]*6+[1956]*3+[1957,1958]+[1959]*7+[1996,1961,1961,1964,1961,1961,1962]),
    '丸ノ内線（２）': ('tyMb', 'Hōnanchō', '#e73744', [1961]*3+[1962]),
    '有楽町線': ('tyY', 'Yūrakuchō', '#bd9742', [1987]+[1983]*7+[1974]*11+[1980]+[1988]*4),
    '副都心線': ('tyF', 'Fukutoshin', '#995329', [2008]*16),
    '南北線': ('tyN', 'Namboku', '#00a383', [2000]*5+[1997]*2+[1996]*6+[1991]*6),
    '千代田線': ('tyC', 'Chiyoda', '#14994f', [1979,1971]+[1969]*8+[1971]*3+[1972]*6+[1978]),
    '新宿線': ('tyS', 'Shinjuku', '#8eb924', [1989]+[1986]*3+[1983]+[1978]*9+[1980]*7),
    '大江戸線': ('tyE', 'Ōedo', '#bc367a', [1997]+[2000]*18+[2002]+[2000]*7+[1997]),
    '三田線': ('tyI', 'Mita', '#207dbc', [2000]*3+[1973]*4+[1972]*7+[1968]*11+[1976]*2),
    '浅草線': ('tyA', 'Asakusa', '#d45750', [1968]*8+[1964]+[1963]*4+[1962]*2+[1960]*5),
}
TOEI = {'新宿線', '大江戸線', '三田線', '浅草線'}
# The workbook uses the same line label for Seibu and Toei Shinjuku.
SHINJUKU = set('本八幡 篠崎 瑞江 一之江 船堀 東大島 大島 西大島 住吉 菊川 森下 浜町 馬喰横山 岩本町 小川町 神保町 九段下 市ヶ谷 曙橋 新宿三丁目 新宿'.split())


def normalize(station):
    return station.replace('市ヶ谷', '市ケ谷')


def eligible(line, station):
    return line in LINES and (line != '新宿線' or station in SHINJUKU or station == '不明')


def fetch(path, url):
    p = ROOT / path
    if not p.exists():
        req = Request(url, headers={'User-Agent':'MetroInMotion/1.0 https://github.com/ambikc/metro'})
        with urlopen(req, timeout=60) as r:
            p.write_bytes(r.read())
    return p.read_bytes()


def sheet(z, number, strings):
    # The pinned workbook stores explicit cells for every column.
    with z.open(f'xl/worksheets/sheet{number}.xml') as f:
        for _, row in ET.iterparse(f):
            if not row.tag.endswith('}row'):
                continue
            values = []
            for cell in row:
                value = cell[0].text if len(cell) else None
                if value is not None:
                    value = strings[int(value)] if cell.get('t') == 's' else int(value)
                values.append(value)
            row.clear()
            yield values


def extract(rows, reverse):
    stations = {k: [] for k in LINES}
    pairs = Counter()
    first = next(rows)[0]
    assert '人／日・片道' in first and '鉄道定期券' in first
    assert next(rows)[0] == ('最終降車路線名' if reverse else '初乗り路線名')
    for a, b, c, _, *cells in rows:
        if a:
            line = a
        if b:
            stop = b
            if eligible(line,b) and b != '不明':
                stations[line].append(normalize(b))
        if eligible(line,stop) and c in LINES:
            for other, n in zip(cells[::2], cells[1::2]):
                if other and eligible(c,other):
                    assert isinstance(n, int) and n > 0
                    a,b = (other,stop) if reverse else (stop,other)
                    pairs[normalize(a),normalize(b)] += n
    return stations, pairs


def card_pairs(stations):
    # Use the operator as well as the station to exclude Nippori–Toneri
    # Liner, including its Nishi-nippori station shared with Chiyoda.
    names = {
        ('東京都交通局' if line in TOEI else '東京地下鉄') + ' ' + n
        for line, stops in stations.items() for n in stops
    }
    pairs = Counter()
    masked = numeric = 0
    with ZipFile(ROOT/'ic.xlsx') as z:
        rows = sheet(z,1,strings(z))
        assert next(rows)[0] == '■初乗り・最終降車駅間移動人員'
        assert next(rows) == ['出発駅','到着駅','移動人員']
        for origin, destination, count in rows:
            a,b = normalize(origin),normalize(destination)
            if a not in names or b not in names:
                continue
            if count == '*':
                masked += 1
                continue
            assert isinstance(count,int) and count > 0
            numeric += 1
            pairs[a.split()[1],b.split()[1]] += count
    assert (numeric,masked) == (31410,14396)
    assert len(pairs) == 29024 and sum(pairs.values()) == 1681300
    assert sum(n for (a,b),n in pairs.items() if a==b) == 15745
    return pairs


def geography(names):
    def queries():
        for i in range(0,len(names),55):
            labels = ' '.join('"'+n+'駅"@ja' for n in sorted(names)[i:i+55])
            yield f'full{i}.json', 'SELECT ?s ?ja ?en ?coord ?date WHERE { VALUES ?ja { '+labels+' } ?s rdfs:label ?ja; wdt:P625 ?coord; rdfs:label ?en. FILTER(lang(?en)="en") OPTIONAL { ?s wdt:P1619 ?date } }'
        yield 'ura.json', 'SELECT ?s ?ja ?en ?coord ?date WHERE { <https://en.wikipedia.org/wiki/Urayasu_Station_(Chiba)> schema:about ?s. ?s rdfs:label ?ja; wdt:P625 ?coord; rdfs:label ?en. FILTER(lang(?ja)="ja" && lang(?en)="en") }'
    points = {}
    for path, q in queries():
        url = 'https://query.wikidata.org/sparql?' + urlencode(dict(query=q,format='json'))
        for row in json.loads(fetch(path, url))['results']['bindings']:
            d = {k:v['value'] for k,v in row.items()}
            lon, lat = map(float,d['coord'][6:-1].split())
            if 139.55 < lon < 140.1 and 35.56 < lat < 35.83:
                name = d['ja'].split('駅')[0]
                item = (d['s'].split('/')[-1], d['en'].removesuffix(' Station'), [round(lon,6),round(lat,6)])
                if item[0] in ('Q7497865','Q906947'):  # former freight terminal and Seibu station
                    continue
                assert points.setdefault(name,item) == item
    assert set(points) == set(names)
    return [points[n] for n in names]


def build(stations, pairs, mirror):
    assert pairs == mirror and sum(pairs.values()) == 608428
    unknown = {a:pairs.pop((a,b)) for a,b in list(pairs) if b=='不明'}
    assert unknown == {'浦安':23, '王子':59, '北千住':19, '大島':10}
    assert len(pairs) == 4464 and sum(pairs.values()) == 608317
    # Heiwadai appears on the boarding worksheet only. Toranomon Hills
    # opened in 2020 and has no records in the older sample.
    stations['副都心線'].insert(3,'平和台')
    stations['日比谷線'].insert(16,'虎ノ門ヒルズ')
    ic = card_pairs(stations)
    names = list(dict.fromkeys(n for k in LINES for n in stations[k]))
    items = geography(names)
    assert len(names) == len(set(en for _,en,_ in items)) == 216
    lines = []
    def add(stops,key,title,color,years):
        ids = [names.index(n) for n in stops]
        assert len(ids) == len(years) == len(set(ids))
        lines.append(dict(key=key,title=title,color=color,ids=ids,years=years))
    for k,(key,title,color,years) in LINES.items():
        if k=='大江戸線':
            # Ōedo doubles back through Tochōmae. Two paths avoid duplicate
            # stops on one row without inventing a Shinjuku–Nishi link.
            add(stations[k][:28],key,title,color,years)
            add(['新宿','都庁前']+stations[k][28:],'tyE2','Ōedo west',color,[1997]*8+[1991]*4)
        else:
            add(stations[k],key,title,color,years)
    def indexed(data):
        return sorted([names.index(a),names.index(b),n] for (a,b),n in data.items())
    result = dict(names=[en for _,en,_ in items], japanese=names, coords=[xy for _,_,xy in items],lines=lines,
                  samples=[dict(id='2021-ic',label='2021 · IC cards',pairs=indexed(ic)),
                           dict(id='2015-pass',label='2015 · Rail passes',pairs=indexed(pairs),
                                missing=[names.index('虎ノ門ヒルズ')])])
    (ROOT/'input.json').write_text(json.dumps(result,ensure_ascii=False,separators=(',',':')),encoding='utf8')
    print(len(names),'stations,',len(ic),'IC pairs,',len(pairs),'rail-pass pairs')


def strings(z):
    return [''.join(t.text or '' for t in si.findall('{*}t') + si.findall('{*}r/{*}t'))
            for si in ET.fromstring(z.read('xl/sharedStrings.xml'))]


if __name__ == '__main__':
    ROOT.mkdir(exist_ok=True,parents=True)
    for file,url,digest in [('od.xlsx',URL,DIGEST),('ic.xlsx',IC_URL,IC_DIGEST)]:
        if sha256(fetch(file,url)).hexdigest() != digest:
            raise ValueError('Census workbook changed')
    with ZipFile(ROOT/'od.xlsx') as z:
        labels = strings(z)
        forward, pairs = extract(sheet(z,1,labels),False)
        stations, mirror = extract(sheet(z,2,labels),True)
    assert forward['副都心線'][3] == '平和台'
    build(stations,pairs,mirror)
