# Bengaluru · 12–14 August 2025

| August | Recorded entries | Recorded exits | Modeled journeys |
| --- | ---: | ---: | ---: |
| 12 | 778,020 | 776,725 | 772,735 |
| 13 | 800,230 | 798,392 | 794,422 |
| 14 | 843,684 | 840,435 | 835,715 |

The detailed accounting below uses 12 August. Each date is processed independently. The replay uses exit-hour pairs, while the separate station entry series supplies measured gate counts. The daily differences remain unresolved.

**Private, noncommercial study.** The historical observations are counts by date, hour, origin and destination. The map shows one possible movement of those groups. No source identifies individual riders, their exact journeys, train positions or carriage loads.

## Attribution and scope

- **Ridership** — Bangalore Metro Rail Corporation Limited (BMRCL), via Vivek Matthew (Vonter), [*Namma Metro (BMRCL) Hourly Ridership*](https://github.com/Vonter/bmrcl-ridership-hourly/tree/6c44579b5ff3428a88bddc44baf84e436a940612), version 2025.11.17. The [data dictionary and Right to Information provenance](https://github.com/Vonter/bmrcl-ridership-hourly/blob/6c44579b5ff3428a88bddc44baf84e436a940612/DATA.md) cover station pairs for 1–18 August. The [database license notice](https://github.com/Vonter/bmrcl-ridership-hourly/tree/6c44579b5ff3428a88bddc44baf84e436a940612#license) specifies ODbL 1.0 and flags BMRCL copyright in some contents. We have no separate BMRCL permission.
- **August station-pair workbook** — [OpenCity’s BMRCL dataset](https://data.opencity.in/dataset/bmrcl-station-wise-ridership-data) identifies the August data as obtained by RTI. Its [paired entry and exit XLSX resource](https://data.opencity.in/dataset/369f18e0-4342-4809-b380-44f1d21d904f/resource/e30ecb5f-e5f9-4971-8dd6-74d6966c33eb?view_id=a9ed2ec3-757e-48c5-b208-8fb8a8b393e1) names BMRCL as source and specifies [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) in the resource license ID. The published hash `9d35a50fb4efbf61802cb0460f449b8f` matches the MD5 of [Vonter’s raw August workbook](https://github.com/Vonter/bmrcl-ridership-hourly/blob/6c44579b5ff3428a88bddc44baf84e436a940612/raw/august/stationpair-hourly.xlsx). This supports a common source. Direct download from OpenCity returned HTTP 403, preventing a byte-for-byte comparison.
- **License scope** — For the OpenCity workbook, credit BMRCL and OpenCity, link the license, mark changes and share adaptations noncommercially under the same terms. The metadata does not establish BMRCL’s authorization for the license or extend it to Vonter’s processed CSV and the map database. Keep those sources and obligations distinct before publishing any derivative.
- **Geography** — © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. The simplified lines and route stops come through [mohitdhami/BangaloreMetroExplorer](https://github.com/mohitdhami/BangaloreMetroExplorer/tree/9b50c77f4b4f9e14cc3b7a51b1bd29854025fe85#data), referencing [Purple](https://www.openstreetmap.org/relation/1798771), [Green](https://www.openstreetmap.org/relation/1798772) and [Yellow](https://www.openstreetmap.org/relation/19421944). This later snapshot (25 October 2026) approximates 2025 alignments. The intermediary also cites other sources for metadata and fallback positions. The adapter requires on-route stops. It draws its own graphics.
- **Operating context** — [Launch service details](https://timesofindia.indiatimes.com/city/bengaluru/bengalurus-yellow-line-metro-inauguration/articleshow/123222224.cms) and [first passenger service, 11 August 2025](https://timesofindia.indiatimes.com/city/bengaluru/bengaluru-techies-cheer-as-namma-metro-yellow-line-from-r-v-road-to-bommasandra-begins-service-trains-every-25-minutes-ease-electronics-city-traffic-woes/articleshow/123229978.cms), *The Times of India*. The selected Tuesday follows the start of public Yellow service.
- **Chennai** — No CMRL data or map is bundled. The [CMRL terms](https://chennaimetrorail.org/terms-conditions/) require prior written permission for reuse of site material. A Chennai replay needs authorized aggregate station pairs and date-compatible geography.

## Derivation and checks for 12 August

[scripts/prepare.py](../scripts/prepare.py) verifies each cached or downloaded file against a pinned SHA-256 digest. It reads compressed CSV, the station order literal from upstream `enhance.py`, and the JSON payload in `metro-data.js`. It never runs downloaded Python or JavaScript. Run Python with assertions enabled.

1. Match station order to route sequence, reversing Purple. Insert the nearest point on each polyline for every station, checking ascending order and a gap under 0.003 degrees. The 37, 32 and 16 stops share two transfer stations, Majestic and RV Road, giving 83 unique stations. [src/tracks.ts](../src/tracks.ts) approximates local distances in metres.
2. Keep 83,465 station-pair rows for the calendar date. Sum by destination and hour and compare all 1,992 cells with the archive's exit table. This checks internal consistency. The [upstream parser](https://github.com/Vonter/bmrcl-ridership-hourly/blob/6c44579b5ff3428a88bddc44baf84e436a940612/parse.py#L657-L668) derives August exits from the same workbook. Its interpretation of hour as exit hour guides this model. The separate entry series totals 778,020 for the date. The reason for the difference is unresolved.
3. Keep the resulting JSON local. The counts below describe the entire input date, including hours beyond the visible playback window. Matching the published file does not establish complete coverage of every fare or service.

| Accounting item | Count |
| --- | ---: |
| Recorded station-pair journeys | 776,725 |
| Same origin and destination, held out | 2,613 |
| No complete assignment under modeled hours, held out | 1,377 |
| Assigned journeys | 772,735 |
| Additional boardings for transfers | 218,517 |
| Total modeled boardings, equal to alightings | 991,252 |

## Timing assumptions

[src/engine.ts](../src/engine.ts) chooses a path with the fewest stops. It splits records into groups of up to eight, distributes them across feasible arrivals in the source hour using a fixed seed, then chooses preceding trains backward with a three-minute minimum transfer. Each transfer adds a boarding without adding a new journey. No gate-to-platform time correction is applied.

| Line | First starts in IST | Minutes between trains | End to end in minutes |
| --- | --- | ---: | ---: |
| Purple | 05:00 both directions | 5 | 80 |
| Green | 05:00 both directions | 5 | 66 |
| Yellow | RV Road 07:10, Bommasandra 06:30 | 25 | 35 |

Yellow uses reported opening parameters. Purple and Green use simplified assumptions. The model gives each segment on a line equal time, including a 48-second modeled dwell (two seconds of normal playback). It omits short turns, timetable changes, last-train cutoffs, service interruptions and capacity constraints. Modeled loads can exceed real capacity. Station crowds and the distribution of groups among cars are visual estimates.

The renderer pools passengers into dots after routing. A full dot represents 25 journeys. Each smaller dot represents one remaining person. Six illustrated cars with 18 positions each can display 2,700 journeys. The largest modeled onboard load here is 2,374. This display limit has no effect on assignment. The animated groups near stops illustrate imminent boarding and alighting, so counting dots across a frame cannot recover the day's total.

## Before sharing

Keep the Bengaluru files, screenshots and film private pending review. Check rights to underlying contents and any intermediary data. Preserve notices, visible attribution and license links. For public use of a derivative database or a work made from one, review [ODbL 1.0 §§4.2–4.7](https://opendatacommons.org/licenses/odbl/1-0/), including share-alike and an accessible machine-readable offer of the adapted database or all required changes. Include credits with any standalone video. Neither a source-code license nor noncommercial intent resolves these obligations.
