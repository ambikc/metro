# Malaysia · KTM Komuter and Komuter Utara

Estimated daily averages for September–November 2026 in Malaysia (UTC+8). These are commuter trains serving the Klang Valley and northern Peninsular Malaysia. The two networks are separate from Rapid Rail.

## Credit and reuse

Adapted from Malayan Railways Limited (Keretapi Tanah Melayu Berhad, KTMB) and Malaysia’s Ministry of Transport via data.gov.my. The aggregate records and static GTFS geography are licensed under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). Retain the attribution, source and license links and indicate changes. The data comes without warranty. This independent illustration does not imply operator endorsement.

- [KTM Komuter hourly origin–destination records](https://data.gov.my/data-catalogue/ridership_od_komuter) · [2026 CSV](https://storage.data.gov.my/transportation/ktmb/komuter_2026.csv)
- [Komuter Utara hourly origin–destination records](https://data.gov.my/data-catalogue/ridership_od_komuter_utara) · [2026 CSV](https://storage.data.gov.my/transportation/ktmb/komuter_utara_2026.csv)
- [Daily KTMB totals](https://data.gov.my/data-catalogue/ridership_ktmb_daily) · [CSV](https://storage.data.gov.my/transportation/ktmb/ridership_ktmb_daily.csv)
- [Malaysia static GTFS documentation and licensing](https://developer.data.gov.my/realtime-api/gtfs-static) · [KTMB feed](https://api.data.gov.my/gtfs-static/ktmb)

## What was measured

The KTMB Integrated Ticketing System supplies anonymous trip counts by origin, destination and transaction hour. A 09:00 record covers 09:00–09:59. The publisher does not specify which ticketing event sets the timestamp. The animation uses that hour as an approximate arrival window. Hourly station destination counts describe transactions grouped by destination. They cannot establish how many people crossed an exit gate during that hour. A rider can make multiple trips.

The hourly files sum exactly to the published daily series for both networks. This is an internal consistency check because the series derive from the same transaction system. To route a pair, both endpoints must be on the network. The difference includes records marked Unknown or Penalty and locations outside these services. A same-station trip has no known path. An unplaced trip has no compatible modeled train chain in the transaction window.

The 91 daily totals sum to 1,776,497 transactions in Klang Valley and 1,651,080 in the north. Estimated daily averages with both endpoints mapped are 19,481 and 18,126 respectively. We divide hourly pair totals by 91 and use largest remainders to conserve the rounded daily sum.

Both datasets cover all 24 transaction hours. Totals cover the full published day. The replay shows only the selected daytime window.

## Geography and timing assumptions

The GTFS calendar covers 30 December 2026, with weekday service in the Klang Valley and daily northern service. Each line follows the longest stopping sequence in each direction. Shorter patterns must preserve that order. The illustration joins actual GTFS stops with straight segments because the feed lacks track shapes. The same stop ID on two lines represents one station, yielding 58 stations in the Klang Valley and 23 in the north.

The display uses [Klang Valley](https://www.ktmb.com.my/komuter.html) and [Utara](https://www.ktmb.com.my/komuter-utara/) diagram labels, checked on 1 January 2027. All 81 locations and four sequences match the operator diagrams dated 10 November and 24 July 2026. We match transactions before adapting the seven differing station labels. The adapter maps seven GTFS spellings to their ticketing counterparts, including Tanjung Malim to Tanjong Malim and Pelabuhan Klang to Pelabuhan Klang Selatan. The latter is the corresponding port terminus in the two datasets. These are name matches rather than a published code crosswalk.

The model takes approximate route durations from full-length GTFS trips and applies uniform gaps. In the table, start times correspond to the first and last named endpoints respectively. These are simplifying assumptions that extend full-length service through the day. In reality there are variable waits, short turns and direction-specific durations. On shared tracks, the model stays aboard the service covering the longest continuous portion of the fewest-stop path. Ties are broken deterministically by station pair and path position. The long modeled Ipoh interval leaves many transaction hours without an eligible train. Unassigned trips remain visible in Data & method.

| Line | Duration in minutes | Gap in minutes | Modeled starts |
| --- | ---: | ---: | --- |
| Pulau Sebang – Batu Caves | 166 | 45 | 05:15 / 05:15 |
| Pelabuhan Klang – Tanjung Malim | 175 | 45 | 05:55 / 05:55 |
| Ipoh – Butterworth | 116 | 90 | 04:40 / 05:30 |
| Butterworth – Padang Besar | 111 | 55 | 05:20 / 05:20 |

## Reproduction

Run `python3 scripts/malaysia.py` from the repository. The adapter caches source files under `private/malaysia/` and creates dated JSON under `public/komuter/` and `public/utara/`. It pins the selected transaction rows, daily counts and final derived files, so later dates can be appended by the publisher without silently revising historical data. The inspected 30 December 2026 feed ZIP has SHA-256 `2a88e010bfe7507c5a3f579b2acadeaa0a54463526b73e3060cf1200ae4d4812`. The feed rotates. A later calendar may not cover this date. Preserve the cached feed to reproduce this release. Review updates before accepting a different network, period or digest.

Run `python3 scripts/quarterly.py` to apply the three-month transaction window to these stop lists.

## Archived connection tools

How Far Can I Go? and Last Train Home use scheduled stop times for 30 December 2026. Run `python3 scripts/timetable.py` with the pinned feed above. This derives station indices and local arrival and departure minutes for 92 weekday Komuter and 62 Komuter Utara trains. The public build includes only that transformation. Source and license links are above. Regeneration requires the original snapshot.

Connections assume a five-minute change at a shared stop and no delay. Direct journeys require no extra time between stops on the same train. The reverse search uses the latest available departure with a feasible onward itinerary. Times after midnight carry +1. The archive describes scheduled service only and cannot verify that a train operated or that this timetable still applies.
