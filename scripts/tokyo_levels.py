"""Build a Tokyo Metro grade lookup from reviewed station facts. See TOKYO.md."""

import hashlib
import json
import unicodedata
from pathlib import Path
from urllib.request import urlopen

SOURCE = 'https://cdn.jsdelivr.net/npm/metrostations@6.0.0/Tokyo/Stations/index.json'
SHA256 = 'bdfcb1c7e93f4b144417e49da784b8720316e3be9fcac433a7872dfaf10a7454'
LINES = {2: 'H', 3: 'G', 4: 'M', 5: 'T', 7: 'N', 8: 'Y', 9: 'C', 11: 'Z', 13: 'F'}
# Normalized source spelling -> normalized replay spelling.
ALIASES = {'gaienmae': 'gaiemmae', 'kodenmacho': 'kodemmacho'}


def key(name):
    return ''.join(c for c in unicodedata.normalize('NFD', name.lower()) if 'a' <= c <= 'z')


def match(profile, stations):
    names = profile['names']
    lookup = {key(name): name for name in names}
    if len(lookup) != len(names):
        raise ValueError('Ambiguous Tokyo station names')
    grades, lines = {}, {}
    for row in stations:
        raw = key(row['intl_name'])
        name = lookup[ALIASES.get(raw, raw)]
        grades.setdefault(name, set()).add(row['grade'])
        lines.setdefault(name, set()).update(LINES[i] for i in row['lines'])

    for idx, name in enumerate(names):
        expected = {line['key'][2] for line in profile['lines']
                    if idx in line['ids'] and line['key'][2] in LINES.values()}
        if name == 'Toranomon Hills':
            expected = set()  # no grade in this snapshot
        if name == 'Kokkai-gijidō-mae':
            expected.update('GN')  # source combines this stop with Tameike-Sannō
        if name == 'Tameike-Sannō':
            expected = set()  # never propagate a grade to the other name
        if lines.get(name, set()) != expected:
            raise ValueError(f'Line mismatch at {name}')
    return {name: ' / '.join(sorted(values)) for name, values in sorted(grades.items())}


def main():
    with urlopen(SOURCE, timeout=30) as response:
        raw = response.read()
    if hashlib.sha256(raw).hexdigest() != SHA256:
        raise ValueError('Unreviewed Tokyo station grades')
    profile = json.loads(Path('private/tokyo/profiles.json').read_bytes())
    grades = match(profile, json.loads(raw)['stations'])
    if len(grades) != 142:
        raise ValueError('Unexpected station coverage')
    Path('data/tokyo-levels.json').write_text(
        json.dumps(grades, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
