"""Independent daily controls for Taipei OD replay. See TAIPEI.md.

Taipei Rapid Transit Corporation, Statistics of the Taipei Metro system's
total passenger traffic, Nov 2025–Nov 2026. https://data.gov.tw/en/datasets/128641
Taiwan Open Government Data License v1.0 https://data.gov.tw/en/license
Resource IDs and SHA-256 checksums pin the originals independently of list order.
"""
import calendar
import csv
from datetime import date
import hashlib
import json
from pathlib import Path
from urllib.request import urlopen

CACHE = Path('private/tpe-year')
BASE = 'https://data.taipei/api/dataset/660e3969-c011-481c-aa24-8a949ac2d62d/resource/'
MONTHS = {
    '2025-11': ('03e69a85-35f8-47ba-98c1-6646030fbfea',
                '98a918604307a13c66603eb234854748c9e20fadef3849305c4f2474bbaa58f3'),
    '2025-12': ('b366b8dc-e84d-4239-8368-d512078e3ea6',
                '1ab571d70c206eb1a474df53fc6f90e0b75c1a2d6367625d147bdf075f952cfb'),
    '2026-01': ('9c4c26ed-4a5e-47a2-8cb2-e0e4bed8b88a',
                'b515c17433b2375ff9a01e75563d118b2131b6c764c70e274b72db18bd652e25'),
    '2026-02': ('8fa1857f-a4de-459b-9359-e0eb09bab01e',
                '5d3905390d3e15487e823104636fd35cad3420ac7ed7dbe37e077d601c055c38'),
    '2026-03': ('c9115d99-0cb4-4b93-ba95-779441f37584',
                '34c97990f4aad951d026b4b8b3b5ed738eb0e2abe7ec9829f3f1cc5c59a5f669'),
    '2026-04': ('78131227-e720-4858-9411-8edd2685780e',
                'f6b0cf4da98b78dcbe9aced9b1c282e8f8bad79bb441156766409bd6091983d0'),
    '2026-05': ('5b5f8aeb-4589-4d5a-94a9-62a7b556c401',
                'baeb02196f3e926fab24a7960d8f2aee53e98b6308785674bbf9c166fefd6d3f'),
    '2026-06': ('7eee8604-bb61-40bb-9af8-e13a2b98a09b',
                '976804610dbca90ba0a16bd4969224c3d51bf5f586cf0f3c0fe467ebec881465'),
    '2026-07': ('8d57deaf-3f3c-437b-9e9a-dca1262cff33',
                'ac0d4ded95171fd83b345e1ac15f18d7f79ef8dcf9f01b08e90c4cbdc996023a'),
    '2026-08': ('08759658-b0ef-4e08-b2c0-e0786abad1a3',
                '1761efcc7e87fd06c03418bed1fc962b98ebca78fc79331e32034ed18302555a'),
    '2026-09': ('0aa8d409-6a93-4c30-8379-f1c489bf3296',
                'daf8240c684b826b54bb2e3a90ba891211deaf93902d8d8c85a229d0e8c8ee2e'),
    '2026-10': ('e0b3bc34-42ae-41ed-9ed8-06455c57ec9c',
                '132464d3ccde93aa25ecd6602d50c02ec394a10d8ecc1897e8cbfa648f26039b'),
    '2026-11': ('eb275f8c-646c-4deb-888c-bd892cc0e79d',
                '553126f872004a864c34f4cc55159057a790f3631d9c6e9bf4a0fbbf06012810'),
}


def daily_totals():
    CACHE.mkdir(parents=True, exist_ok=True)
    totals = {}
    for month, (resource, digest) in MONTHS.items():
        path = CACHE / (month + '.csv')
        if path.exists():
            data = path.read_bytes()
        else:
            with urlopen(BASE + resource + '/download', timeout=45) as response:
                data = response.read()
        if hashlib.sha256(data).hexdigest() != digest:
            raise ValueError(f'Unreviewed daily source for {month}')
        if not path.exists():
            path.write_bytes(data)
        rows = csv.reader(data.decode('cp950').splitlines())
        if next(rows) != ['西元年', '月', '日', '星期', '人次']:
            raise ValueError(f'Unexpected daily schema for {month}')
        year, number = map(int, month.split('-'))
        expected = calendar.monthrange(year, number)[1]
        for y, m, d, _, count in rows:
            key = date(int(y), int(m), int(d)).isoformat()
            if not key.startswith(month) or key in totals or int(count) <= 0:
                raise ValueError(f'Unexpected daily observation {key}')
            totals[key] = int(count)
        if sum(key.startswith(month) for key in totals) != expected:
            raise ValueError(f'Incomplete daily source for {month}')
    return totals


if __name__ == '__main__':
    totals = daily_totals()
    (CACHE / 'daily.json').write_text(json.dumps(totals, sort_keys=True), encoding='utf8')
    print(min(totals), max(totals), len(totals), 'days,', sum(totals.values()), 'rides')
