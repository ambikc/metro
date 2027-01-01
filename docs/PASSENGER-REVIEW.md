# Passenger data review · 31 December 2026

Update 1 January 2027. [Switzerland](SWITZERLAND.md) uses the provisional BFS total with explicit partial coverage. The Eurostat figure remains excluded.

Bengaluru, Chennai, Delhi, Hyderabad and Mumbai now use [fully modeled flows](INDIA.md). The operator passenger records reviewed below remain excluded.

The December review required an unbroken three-calendar-month observation window between July and November 2026. December was still in progress at the time. The review used the latest qualifying window for each network. A published system total can support estimated flows if its scope matches the network. It cannot establish measured station traffic. The sources below remain outside the public replay.

## Three-month figures found

- **Switzerland** — [Eurostat rail_pa_quartal](https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/rail_pa_quartal?lang=en&geo=CH&unit=THS_PAS&time=2026-Q3), accessed 31 December 2026. The July–September total is 142,414 thousand passengers. Multiplying by 1,000 and dividing by 92 gives an estimated 1,547,978 passengers per day. This is one quarterly aggregate for detailed-reporting railway undertakings. [Metadata](https://ec.europa.eu/eurostat/cache/metadata/EN/rail_pa_esms_ch.htm) and [reuse terms](https://ec.europa.eu/eurostat/help/copyright-notice). The [Swiss timetable audit](#swiss-timetable-audit) confirmed regional and intercity service. The passenger series cannot be applied to all scheduled operators.
- **Chennai** — [CMRL monthly passenger table](https://chennaimetrorail.org/wp-content/uploads/2026/12/Media-wise-Ridership-details_April_2023-to-November_2026.pdf) and [press releases](https://chennaimetrorail.org/press-release/) cover September–November. Special event QR tickets are excluded. Account for the Yellow Line opening during the window. Seek [prior written permission](https://chennaimetrorail.org/terms-conditions/) for reuse.
- **Shanghai** — The Ministry of Transport publishes cumulative urban rail traffic in units of ten thousand trips. Subtract the preceding month using [August](https://xxgk.mot.gov.cn/jigou/zhghs/202609/t20260928_4225028.html), [September](https://xxgk.mot.gov.cn/jigou/zhghs/202610/t20261026_4226691.html), [October](https://xxgk.mot.gov.cn/jigou/zhghs/202612/t20261201_4229027.html) and [November](https://xxgk.mot.gov.cn/jigou/zhghs/202612/t20261231_4230810.html). Confirm coverage against Lines 1–18 and Pujiang and clarify [reuse rights](https://www.mot.gov.cn/wangzhangongneng/202512/t20251216_4181727.html).

## Missing qualifying observations

| Network | Latest check and useful input |
| --- | --- |
| Bengaluru | [BMRCL](https://english.bmrc.co.in/ridership/) showed a single day, 30 December. Request daily or monthly totals. |
| Hyderabad | [HMRL releases](https://hmrl.co.in/media-releases/) did not establish a complete series. Request all-line operator totals. |
| Delhi | [Official annual averages](https://www.data.gov.in/resource/year-wise-details-average-daily-ridership-delhi-metro-2021-22-2025-26) cannot supply calendar months. Ask DMRC whether transfers are counted separately. |
| Mumbai | [Government archive](https://www.data.gov.in/resource/ridership-data-metro-line-2a-and-7-01-01-2024-19-09-2025) ends in 2025 and covers only 2A and 7. Request all operators with consistent transfer rules. |
| London | [TfL periods](https://data.london.gov.uk/dataset/public-transport-journeys-by-type-of-transport-ep8ow) cross calendar boundaries. [DfT daily data](https://www.gov.uk/government/statistics/daily-domestic-transport-use-by-mode) covers all 91 days in September–November but uses a pre-pandemic comparison and includes some Elizabeth line trips. Request Underground-only absolute counts. |
| Paris | [Île-de-France Mobilités](https://data.iledefrance-mobilites.fr/explore/dataset/validations-reseau-ferre-nombre-validations-par-jour-3eme-trimestre/) returned September 2025 as the last Q3 record. Q2 ends in June 2026. Request Q3 2026 or newer Métro validations. |
| Tokyo | [MLIT monthly survey](https://www.e-stat.go.jp/stat-search/files?toukei=00600350&tstat=000001011026&cycle=1&layout=datalist) groups operators. Request matching passenger counts from Tokyo Metro and Toei Subway. |
| Helsinki–Espoo | [Operator station averages](https://kaupunkiliikenne.fi/liikennointi/metrolla/metroasemien-kayttajamaarat/) cover 2025. HSL returned HTTP 403. Request HSL metro-only totals. |

For each request, include the period, count definition, network scope, exclusions, attribution and terms for public web visualization and downloadable films. Aggregate totals suffice. No personal journey records or credentials are needed.

## Swiss timetable audit

Checked on 31 December 2026. The [2026](https://data.opentransportdata.swiss/dataset/timetable-2026-gtfs2020/permalink) and [2027](https://data.opentransportdata.swiss/en/dataset/timetable-2027-gtfs2020/permalink) SBB GTFS files downloaded directly from **opentransportdata.swiss** matched the MobilityData mirrors byte for byte. Both ZIPs passed integrity checks. These are timetable versions, so the 2027 file begins in December 2026.

| SBB feed version | Service dates checked | Days with qualifying trips | Distinct agency names | Distinct stop codes |
| --- | --- | ---: | ---: | ---: |
| 10 December 2026 | 1 July through 30 September 2026 | 92 | 52 | 1,723 |
| 19 December 2026 | 13 through 31 December 2026 | 19 | 41 | 1,710 |

Metro in Motion analysis by Ambarish KC. Apply calendar exceptions to scheduled trips, select rail route types 2 and 100–119 and count trips serving at least two distinct DiDok codes beginning with 85 where boarding or alighting is allowed. Count each code once across all platforms. Both samples include S, R, RE, IR and IC services. The two windows share 1,678 stop codes. These are checks of scheduled service, not evidence of actual ridership or a census of legal operators. The windows differ in duration and season.

**Passenger coverage remains incomplete.** The Swiss Federal Statistical Office (BFS), Public Transport Statistics (OeV), [table ta-d-11.07.01.100](https://statistik.admin.ch/de/asset/36947505), published 2 December 2026 and accessed 31 December 2026, reports a provisional 138.56 million passenger trips in Q3. Its [table note](https://datawrapper.dwcdn.net/2e48dd24cd115c1d1e92267600a4486a/3/) limits coverage to undertakings with at least 200 million passenger-kilometres annually and available figures for every compared quarter. Eurostat's 142.414 million also covers detailed reporting only. The difference cannot be explained from the aggregates alone. Neither figure establishes a total for all operators. Request an all-operator Q3 total or a matching list of included operators and service exclusions from the [BFS mobility statistics team](https://statistik.admin.ch/de/themen/mobilitaet-verkehr/personenverkehr) at verkehr@bfs.admin.ch before claiming all-operator coverage.

**Reuse and refresh.** The [Swiss platform terms](https://opentransportdata.swiss/en/terms-of-use/) permit processing and publication of open file data. Cite opentransportdata.swiss, identify the author of adaptations and keep data updated at the source frequency. The [GTFS publication schedule](https://opentransportdata.swiss/en/cookbook/timetable-cookbook/gtfs/) normally runs Mondays and Thursdays with exceptions. The BFS table is marked OPEN-BY. Retain the provider, statistic and access date. The downloaded inputs are excluded from the public build.
