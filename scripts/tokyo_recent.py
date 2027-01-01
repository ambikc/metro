"""Join FY2024 MLIT S12 station activity to the two-operator subway network."""
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
from urllib.request import urlopen
from zipfile import ZipFile

ROOT = Path('private/tokyo')
URL = 'https://nlftp.mlit.go.jp/ksj/gml/data/S12/S12-25/S12-25_GML.zip'
DIGEST = '0785e932a32b3ec15e1a1345537ae145eafe1c07bf38d5c16c11ee2b391e7a28'


def read_activity():
    path = ROOT / 's12.zip'
    if not path.exists():
        with urlopen(URL, timeout=90) as r:
            path.write_bytes(r.read())
    if sha256(path.read_bytes()).hexdigest() != DIGEST:
        raise ValueError('Unreviewed station activity release')
    totals = Counter()
    with ZipFile(path) as z:
        records = json.loads(z.read('S12-25_GML/UTF-8/S12-25_NumberOfPassengers.geojson'))
    for feature in records['features']:
        p = feature['properties']
        if p['S12_002'] not in ('東京都', '東京地下鉄') or '号線' not in p['S12_003']:
            continue
        n = p['S12_061']
        assert p['S12_059'] == 1 and ((p['S12_058'] == 1 and n > 0) or
                                     (p['S12_058'] == 2 and n == 0))
        totals[p['S12_001']] += n
    assert len(totals) == 216 and sum(totals.values()) == 15545785
    return totals


def attach():
    data = json.loads((ROOT / 'input.json').read_text())
    totals = read_activity()
    names = [n.replace('ケ', 'ヶ') for n in data['japanese']]
    assert set(names) == set(totals), (set(names)-set(totals), set(totals)-set(names))
    activity = [totals[n] for n in names]
    # Split combined movements equally, alternating odd remainders.
    starts = []
    carry = 1
    for n in activity:
        value, carry = divmod(n + carry, 2)
        starts.append(value)
    missing = [i for i, n in enumerate(activity) if not n]
    assert len(missing) == 5 and sum(starts) == 7772893
    data['samples'].insert(0, dict(id='fy2024', label='FY2024 average', modeled=True,
                                   activity=activity, entries=starts, missing=missing))
    (ROOT / 'profiles.json').write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')))


if __name__ == '__main__':
    attach()
