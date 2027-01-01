# Taipei replay · September–November 2026

## Data attribution

Taipei Rapid Transit Corporation makes these datasets available under Taiwan’s [Open Government Data License, version 1.0](https://data.gov.tw/license). Reuse is subject to its conditions, including attribution. The [English terms](https://data.gov.tw/en/license) describe downstream reuse in §4. The application’s code license does not replace these terms. Keep this notice and source links with any distributed adaptation, including a published visualization.

| Agency | Release and resource | Use |
|---|---|---|
| Taipei Rapid Transit Corporation | [Statistics of hourly entries and exits at each Taipei MRT station](https://data.gov.tw/en/datasets/128506), September–November 2026 | Counts by exit hour, origin and destination |
| Taipei Rapid Transit Corporation | [Coordinates of Taipei MRT station entrances and exits](https://data.gov.tw/en/datasets/128428), 2026-08-04 resource version | Approximate station positions |
| Taipei Rapid Transit Corporation | [Taipei Metro Operating Route Station Information Service](https://data.gov.tw/en/datasets/131732), 2026-09-02 resource version | Stop order and transfer names |
| Taipei Rapid Transit Corporation | [Daily system passenger traffic](https://data.gov.tw/en/datasets/128641), [November 2026 file](https://data.taipei/api/dataset/660e3969-c011-481c-aa24-8a949ac2d62d/resource/eb275f8c-646c-4deb-888c-bd892cc0e79d/download) | Independent daily total |

Under §§2–4, adaptation and public distribution are allowed with attribution. Credit the provider, year, dataset title and version, and include the license link. The license excludes trademarks and patents. Use entails acceptance of the terms, including §6.3 on liability for wrongful use involving intent or negligence. No endorsement by the operator or the city is implied.

## Coverage

The [official monthly index](https://data.taipei/api/dataset/63f31c7e-7fc3-418b-bd82-b95158755b4d/resource/eb481f58-1238-4cff-8caa-fa7bb20cb4f4/download) listed November 2026 as its most recent month when checked on 31 December 2026. The adapter uses the original TRTC monthly CSV over HTTPS. Across 91 days the hourly pairs sum to 197,539,933 trips. The daily estimate of 2,170,768 differs from the separate daily series average of 2,172,951. The cause is unknown. We divide hourly pair totals by 91 and allocate integer remainders without scaling up to the separate series. Exit hours cover 00, 01 and 05–23 local time (UTC+8), plus 02 on 31 October. The matrix covers 120 origins and 109 exits. Eleven Circular line stations have no destination column. Their exits are unavailable and origins count trips to covered exits only. The animation estimates routes, boarding, transfers and train timing.

## Geography

The replay uses [entrance coordinates](https://data.taipei/dataset/detail?id=cfa4778c-62c1-497b-b704-756231de348b) and [service patterns](https://data.taipei/dataset/detail?id=733ff034-5a2b-442f-832a-c7d89add0ccb). It connects entrance centroids using schematic curves, includes R01 廣慈/奉天宮 and models the shared O01–O12 trunk once. Paths on branch services can introduce extra changes. At Banqiao, entrances 1–3 give BL07 and 4–5 give Y16. The [New Taipei Metro station directory](https://www.ntmetro.com.tw/basic/?node=10138) provides the Y07–Y20 sequence. No operator graphics are used.

## Reproduction

Run `python3 scripts/taipei_current.py` and `python3 scripts/quarterly.py` from the repository. The adapter checks the hashes of the geography inputs. It caches the sources locally and produces one losslessly packed estimated daily replay. Keep this notice alongside any distributed adaptation.

## Station review

On 1 January 2027 we compared the [Taipei Metro station selector](https://web.metro.taipei/pages/en/roadmap/station) in Traditional Chinese and English with all 136 station codes at 120 mapped locations. All nine route sequences match the six displayed lines when the two shuttles and the O12–O54 branch are treated separately. We also regenerated the station inventory from [TRTC station entrance coordinates](https://data.gov.tw/en/datasets/128428) and [operating route records](https://data.gov.tw/en/datasets/131732). The latest downloads matched the reviewed 2026 versions. See [Taipei attribution and data limitations](TAIPEI.md).

The official name of both Y16 and BL07 is 板橋 (Banqiao). The Y prefix on the internal Y板橋 traffic key distinguishes two separate reporting points. We show the station code alongside the name to keep both locations identifiable. The other 135 Chinese station-code labels agree exactly with the operator directory. The check covers the six mapped lines, excluding the airport MRT and other regional services.
