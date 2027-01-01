# Bay Area · September–November 2026 · Provisional

An independent visualization of San Francisco Bay Area Rapid Transit District (BART) passenger counts. Neither BART nor the U.S. Department of Transportation endorses this work. Do not use it to plan travel.

## Credits and licenses

- Hourly Ridership by Origin-Destination Pairs, San Francisco Bay Area Rapid Transit District. The [BART Ridership Data Portal](https://www.bart.gov/about/reports/ridership) identifies the hourly archive as [Creative Commons Attribution](https://opendefinition.org/licenses/cc-by/). Its attribution link does not specify a single version. We pooled September and October with the [November 2026 provisional CSV archive](https://ridership.bart.gov/data/hourly-od/202611_FlatODbyHour_provisional.zip), replaced station codes with indices, kept positive cells and summed station and daily counts.
- National Transit Map [Stops](https://www.arcgis.com/home/item.html?id=959b4adc3ff94bc6a46f2c1d515d09aa) and [Routes](https://www.arcgis.com/home/item.html?id=985bf490e9fa462f80b1cb8ad5f6e139), U.S. Department of Transportation, Bureau of Transportation Statistics, National Transportation Atlas Database, 23 September 2026. Both layer records specify [CC BY 3.0 United States](https://creativecommons.org/licenses/by/3.0/us/). We selected agency 90003, feed 90003_1, 50 station records and six representative route shapes. Each path is trimmed to its modeled endpoints and aligned to shared station coordinates. The maximum distance from a station to its selected route is under 66 metres.
- The map approximates this period using September federal geography. No operator artwork or direct agency GTFS file is used in this edition. The animation, timing and transfer choices are independent estimates. Keep these credits with adaptations. Code licensing is separate.

## Recorded and modeled journeys

Each row counts exits for a service date and exit hour, Pacific local time. Hours 24–26 belong to the preceding service date. The operator marks this archive provisional and may revise the figures. The 03:00 cells contain no exits and are omitted. The file includes reported hours 04–26 and all 50 stations as origins and destinations. Daily counts include same-station trips and journeys that cannot fit the modeled timetable. Transfers generate additional train boardings and alightings within a journey.

Across 91 days, 16,865,621 provisional exits yield an estimated 185,336 per day. Hourly station pairs are divided by 91 and rounded by largest remainder to preserve the daily total.

Gate origins are counted from the exit records. Boarding times, train choices and transfers are modeled. The model works backward from feasible arrivals in each exit hour. It uses fewest-stop paths and favors services continuing farther along shared tracks. It assumes a three-minute minimum transfer, departures from 05:00 every 20 minutes on five services and every six minutes on the Oakland airport connector. This simplifies evening changes, extra Yellow Line trains and the Antioch transfer. No actual vehicle positions, capacities or individual activity are measured.

## Reproduce

Run `python3 scripts/public_bart.py`. The script verifies the original archive and canonicalized federal feature records by SHA-256. It caches inputs under `private/public-bart/`, validates station order and conservation, then writes `public/bay/2026-11-30.json`. Federal layers rotate. Review changed snapshots before replacing any digest. The separate private GTFS test in `scripts/bart.py` is unnecessary. The public builder reuses its station order and archive reader only.

Run `python3 scripts/quarterly.py` after preparing geography to pool the three provisional archives.

## Station review · 1 January 2027

Compared all 50 stations and six daytime paths against [BART's October 2026 network map](https://www.bart.gov/sites/default/files/2026-10/BART-Detailed-Map-Web.pdf). Labels use the operator’s abbreviations, airport codes and spelling, including Berryessa/North San José. We retain the existing station codes, federal coordinates and service order. The illustration follows the daytime network through 21:00. It omits evening service changes, unbuilt extensions and the intermediate change of trains near Pittsburg/Bay Point. The latter is a transfer platform without a separate fare station. No operator artwork or timetable is included.
