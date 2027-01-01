# San Francisco Bay Area · March 3–5, 2026

This private test uses the San Francisco Bay Area Rapid Transit District’s hourly origin–destination records. BART counts exits by service date and hour. No ticket identifiers or individual movement traces are involved. The illustrations and movement model are independent work. This is neither an official product nor a journey planner.

## Sources and reuse

- [BART hourly ridership archive](https://ridership.bart.gov/data/hourly-od/) · [March 2026 CSV archive](https://ridership.bart.gov/data/hourly-od/202603_FlatODbyHour.zip). The adapter reads total exits using the origin and destination station codes.
- [BART GTFS schedules](https://www.bart.gov/schedules/developers/gtfs) · [agency feed ZIP](https://www.bart.gov/dev/schedules/google_transit.zip). The adapter reads only station names, IDs, coordinates and shape points.
- [February 2026 BART board workshop, service overview and network](https://www.bart.gov/sites/default/files/2026-02/%5BBART%20Board%20Workshop%2002-12-2026%5D%20Presentations.pdf#page=36) and [FY26 adopted budget, service assumptions](https://www.bart.gov/sites/default/files/2025-09/FY26%20Adopted%20Budget%20Memo_FINAL_1.pdf#page=18). These describe daytime service and shared corridors. No agency artwork is included.

The [BART Developer License Agreement](https://www.bart.gov/schedules/developers/developer-license-agreement) provides limited, revocable rights to use and redistribute agency data, subject to its terms. The District retains ownership, can change or withdraw the data and restricts use of agency trademarks and copyrighted materials. The app’s source license does not apply to this data. The [ridership portal](https://www.bart.gov/about/reports/ridership) specifies CC BY for its reports data. Credit BART and identify the transformations below. Review the separate GTFS terms and snapshot dates before distributing combined outputs.

## Reproduction

Place the March ZIP at `private/bart/od.zip` and the inspected GTFS ZIP at `private/bart/feed`. Run `python3 scripts/bart.py` from the repository root. It needs only the standard library and writes three local JSON files under `public/` named by ISO date. Git ignores these files, but a web build may copy them. Exclude them from deployments.

Both file digests are pinned in `scripts/bart.py`. The schedule URL rotates. A different feed requires review of its identifiers, geometry and terms before updating the checksum. The tested snapshot declared January–August 2026 in `feed_info.txt`, yet the actual service calendar begins in January 2027. No times or historical service claims are taken from that feed. Geometry is an approximation using the later snapshot. All 50 physical stations in the March records match the feed and the contemporary network. Each station is aligned to the nearest point of its route shape with a 300 m rejection threshold. The adapter checks station order and uniqueness. Interchanges share one ID across lines.

## Counts

| March | Total exits | Same station | Outside modeled schedule | Assigned journeys | Transfer boardings | Peak modeled load |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 3 | 212,256 | 3,927 | 627 | 207,702 | 7,471 | 1,757 |
| 4 | 209,527 | 3,898 | 632 | 204,997 | 7,494 | 1,653 |
| 5 | 215,054 | 4,303 | 626 | 210,125 | 7,774 | 1,613 |

- `origins` and `exits` use all reported journeys, including same-station records. Each sums independently to `total`. Origins are grouped by exit date. They do not measure the time of entry.
- `hourlyExits` is indexed by station and local service hour (America/Los_Angeles). The source provides hours 04–26. Hours 24–26 remain attached to their original service date and represent midnight through 02:59 the next day. Indices 0–3 are null. Missing pairs within an observed hour contribute zero to the reported sum. The adapter checks duplicate cells and confirms all 23 hour labels for each date.
- The [agency’s preliminary Ridership Watch figures](https://www.bart.gov/news/articles/2025/news20250109-1) use paid exits and are lower than these total-exit sums. The animation preserves the March hourly file as published.

## Movement assumptions

The model repeats daytime patterns from 05:00 in both directions. Durations are approximate end-to-end minutes, with uniform interstation time. Service gaps are minutes between modeled departures.

| Key | Modeled endpoints | Duration | Gap |
| --- | --- | ---: | ---: |
| bartYellow | Antioch – San Francisco International Airport | 105 | 20 |
| bartOrange | Berryessa – Richmond | 75 | 20 |
| bartGreen | Berryessa – Daly City | 78 | 20 |
| bartRed | Richmond – SFO – Millbrae | 80 | 20 |
| bartBlue | Dublin/Pleasanton – Daly City | 65 | 20 |
| bartAirport | Oakland International Airport – Coliseum | 8 | 6 |

This simplifies the weekday Yellow Line’s more frequent core service, the required Antioch transfer, short turns and evening service changes. The model treats SFO as one physical stop and the Oakland airport connector as a separate line. It assigns groups backward from a reported exit hour and allows at least three minutes to transfer.

Several lines share tracks. Along a fewest-stop path, the model selects the service that continues furthest along that path, breaking ties deterministically by station pair and position. Each full dot represents 25 journeys. Transfer boardings count additional rides within a journey. It does not enforce vehicle capacity. Carriage dots and queues illustrate the modeled assignment only. They cannot establish actual train loads, vehicle locations or platform crowds.
