# Where can we replay an actual day?

Source review · 31 December 2026

**Five networks use public station-pair archives for dated replays.** BART publishes hourly exits by origin and destination, daily station totals for reconciliation and a station-code reference. **Chennai remains the priority for an operator request.** Its passenger dashboard does not establish permission to reuse the figures or supply the dated station pairs needed here.

An eligible replay needs a local date, an hour with a defined meaning, an origin station, a destination station and a trip count. An origin–destination (OD) pair describes one trip between fare gates. A transfer may generate additional train boardings. Routes, transfers, queues and carriage occupancy remain modeled even with complete OD data.

The [India network previews](INDIA.md) for Bengaluru and Hyderabad use independent CC0 station geography with illustrative flows based on reported totals.

This is a source catalog. See the [three-month source review](PASSENGER-REVIEW.md) and [live coverage table](../README.md) for cities and dates, alongside a private Bengaluru adapter. The other entries describe the linked releases, without implying that the operators have no other datasets. Years refer to documented coverage or a specific example, not a promise of continuous data.

## Dated hourly station pairs

| Network | What the source measures | Reuse and next check |
| --- | --- | --- |
| Taipei MRT · Taiwan | [TRTC monthly index](https://data.gov.tw/en/datasets/128506). The [adapter](../scripts/taipei.py) reads 1–3 March 2022 from a historical extract. Each date has 119 × 119 pairs for 21 exit hours. The map covers 119 stations on six lines. | [Open Government Data License 1.0](https://data.gov.tw/en/license) requires attribution. The extract differs from [official daily totals](https://data.gov.tw/en/datasets/128641) by 372, 576 and 603 trips respectively. Compare against the original monthly CSV before claiming pair-level verification. [Provenance and comparison command](TAIPEI.md). |
| Bengaluru Namma Metro · India | [BMRCL records obtained under RTI](https://github.com/Vonter/bmrcl-ridership-hourly/blob/6c44579b5ff3428a88bddc44baf84e436a940612/DATA.md), 1–18 August 2025. The [adapter](../scripts/prepare.py) interprets the hour as exit hour and uses 12–14 August, after Yellow Line service began. | **Private study.** [Vonter](https://github.com/Vonter/bmrcl-ridership-hourly#license) lists ODbL 1.0 for the database. [OpenCity](https://data.opencity.in/dataset/bmrcl-station-wise-ridership-data) labels the underlying workbook CC BY-NC-SA 4.0. Confirm BMRCL content rights and separate map obligations before publication. [Detailed accounting](DATA-SOURCES.md). |
| San Francisco Bay Area BART · United States | [Ridership Data Portal](https://www.bart.gov/about/reports/ridership), 2018 onward. Choose **Hourly Data** for compressed CSVs of exits by station pair. **Daily Summaries** has exits by station from 1998. The monthly spreadsheets are a separate product. | [Developer agreement](https://www.bart.gov/schedules/developers/developer-license-agreement) grants revocable rights subject to conditions and restricts marks and artwork. The reports portal specifies CC BY. The [public viewer](PUBLIC-BART.md) uses federal CC BY 3.0 US route and station layers with all 50 stations. |
| KTM Komuter · Malaysia · commuter rail | [KTMB hourly OD](https://data.gov.my/data-catalogue/ridership_od_komuter). Annual CSV and Parquet, including 2026. Counts derive from anonymous ticketing transactions. The timestamp is truncated to the hour. | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Credit KTMB and identify changes. Confirm which transaction generated the timestamp before using it as an entry or exit. Keep this service distinct from Rapid Rail. |
| KTM Komuter Utara · Malaysia · commuter rail | [Hourly station pairs](https://data.gov.my/data-catalogue/ridership_od_komuter_utara) on a distinct northern network. | [Both KTM services](MALAYSIA.md) use CC BY 4.0 data. Each day reconciles to published totals. |
| Shanghai Metro · China | [Corrected MetroFlow](https://doi.org/10.6084/m9.figshare.33436675.v1). Ten-minute counts by inferred entry time in 2017. | [14 historical lines](SHANGHAI.md) on 1–3 May under CC BY 4.0. Anomalous May 4 omitted. |

## Station pairs or profiles with less time detail

These sources can support a separate view of daily demand or typical travel patterns. A representative weekday cannot establish what happened on a chosen Tuesday.

| Network | Resolution and dates | Suitable interpretation and terms |
| --- | --- | --- |
| Kuala Lumpur Rapid Rail · Malaysia | [Prasarana daily OD](https://data.gov.my/data-catalogue/ridership_od_rapidrail_daily), yearly files including 2026. Trips by station pair and calendar date. | CC BY 4.0. Show daily flows. The file supplies no hourly split and the KTM profile belongs to a different system. |
| Singapore MRT and LRT | [LTA DataMall API guide, Annex B](https://datamall.lta.gov.sg/content/dam/datamall/datasets/LTA_DataMall_API_User_Guide.pdf#page=61). Month × day type × hour × station pair. May 2018 is the guide's example, not a verified archive start. | The counts sum **all** matching weekdays or weekends/holidays. Preserve merged interchange codes. Review the [Singapore Open Data Licence](https://datamall.lta.gov.sg/content/datamall/en/SingaporeOpenDataLicence.html) and separate [API access terms](https://datamall.lta.gov.sg/content/datamall/en/request-for-api.html). |
| New York City Subway · United States | [MTA 2025 OD estimates](https://data.ny.gov/Transportation/MTA-Subway-Origin-Destination-Ridership-Estimate-2/y2qv-fytt) use inferred return trips by month, weekday and hour. Timestamps are representative. [2020–24 hourly station counts](https://data.ny.gov/Transportation/MTA-Subway-Hourly-Ridership-2020-2024/wujg-7c2s) lack destinations. | Label any OD view as estimated. The [2026 series](https://data.ny.gov/Transportation/MTA-Subway-Origin-Destination-Ridership-Estimate-B/28vm-gjqr/about_data) lists an unspecified license. Check permissions for the exact vintage. |
| London Underground · United Kingdom | [TfL NUMBAT](https://crowding.data.tfl.gov.uk/NUMBAT/Intro_to_NUMBAT.pdf) models 15-minute demand for typical autumn day types under an assumed timetable. [Annual releases](https://crowding.data.tfl.gov.uk/) cover several rail modes. | Label the year, day type and modeling assumptions. Review [TfL transport data terms](https://tfl.gov.uk/corporate/terms-and-conditions/transport-data-service) for the release. |

## Counts, dashboards or train service only

| Network | Source and granularity | What is missing or needs clearance |
| --- | --- | --- |
| Chennai Metro · India | [CMRL commuter resources](https://chennaimetrorail.org/commuters-corner/) and [passenger flow dashboard](https://commuters-data.chennaimetrorail.org/passengerflow). No reusable dated hourly OD archive verified. | [Website terms](https://chennaimetrorail.org/terms-conditions/) require prior written permission for reproduction. Request an authorized aggregate export and historical route geometry. |
| Hyderabad Metro · India | [HMRL static GTFS and terms](https://hmrl.co.in/open-data/). Routes, stops, fares and schedules. Check each feed's service dates. | No observed passenger pairs. Attribution and indemnity provisions apply. Review before access. |
| Kochi Metro · India | [KMRL feeds](https://corporate.kochimetro.org/open-data) describe planned service and live vehicle positions. No historical OD period established. | [KMRL terms](https://kochimetro.org/opendata/TermsOfUse.pdf) include attribution and indemnity. Check applicability to each feed. Train locations cannot establish occupancy. |
| Taichung MRT · Taiwan | [Operator station traffic](https://data.gov.tw/dataset/175718), monthly JSON including 2025. The agency addresses hourly and daily availability in its response on the catalog page. | Open Government Data License 1.0. Useful for monthly station comparisons. No paired hours. |
| Paris Métro and regional rail · France | [Île-de-France Mobilités, Q2 2026](https://www.data.gouv.fr/datasets/validations-sur-le-reseau-ferre-profils-horaires-par-jour-type-2eme-trimestre-2026-2). Validation profiles per stop, hour and day type. | Open Licence 2.0. Confirm mode coverage and credit the publisher. No destination or individual service date. |
| Buenos Aires Subte · Argentina | [SBASE turnstile records](https://data.buenosaires.gob.ar/en/dataset/subte-viajes-molinetes?resource_view_type=grouped), with [2021 listed in the history](https://data.buenosaires.gob.ar/dataset/activity/subte-viajes-molinetes). Station turnstile counts by fare class in 15-minute intervals. | Check the selected resource's license before reuse. Useful for station entry patterns. Destinations are absent. |
| Sydney Metro and trains · Australia | [Transport for NSW Opal trips](https://opendata.transport.nsw.gov.au/data/dataset/opal-trips-train) estimates monthly line totals. The allocation method changed in July 2024. | The [archived resource](https://opendata.transport.nsw.gov.au/dataset/opal-trips-train/resource/9a085560-b00c-4025-810d-21624e4f217c) lists Creative Commons Attribution. Check the current resource separately. Monthly line estimates cannot identify hourly station pairs. |

## First checks for a new city

1. **Confirm release rights.** Record the source version, attribution, permission to publish derived counts and visualizations, and any separate geometry license. A code license does not cover external data.
2. **Start with one ordinary service day.** Check station codes, opening dates and transfer connections against that day's network. Confirm local time, overnight service and hour boundaries. For BART, avoid a daylight-saving transition for the first test.
3. **Reconcile counts before animating.** For an exit-based file, sum across origins for every destination and hour, then compare each station's daily total to the operator's report. Record differences without scaling the OD rows. Keep missing periods distinct from measured zeroes.
4. **Keep the request aggregate.** Ask for date, hour, event definition, origin and destination codes, trip count, suppression rules and the station-code dictionary. Exclude card numbers, individual timestamps and passenger identifiers.

## European and Japanese candidates

- Paris region. Île-de-France Mobilités [daily validations](https://www.data.gouv.fr/datasets/validations-sur-le-reseau-ferre-nombre-de-validations-par-jour-1er-trimestre-2026) and [hourly day-type profiles](https://www.data.gouv.fr/datasets/validations-sur-le-reseau-ferre-profils-horaires-par-jour-type-2eme-trimestre-2026-2), Open Licence 2.0. Match quarters before disaggregating. Entries alone do not determine exits.
- London. [TfL NUMBAT](https://crowding.data.tfl.gov.uk/) models typical autumn days in 15-minute periods. Review [TfL terms](https://tfl.gov.uk/corporate/terms-and-conditions/transport-data-service) and distinguish representative demand from calendar-day playback.
- Tokyo, Nagoya and Osaka–Kyoto–Kobe regions. [MLIT metropolitan census](https://www.mlit.go.jp/sogoseisaku/transport/sosei_transport_tk_000035.html), 2015 table 2, first-to-final station survey flows. Check survey scope and reuse terms. [Tokyo Metro via ODPT](https://ckan.odpt.org/en/dataset/r_passenger_survey-tokyometro) offers separate station statistics under ODPT Basic License.
- [Osaka Metro](https://www.osakametro.co.jp/company/library/100331_research/20251111_subway_nt.pdf) reports boardings and alightings by station on 11 November 2025. [Yokohama](https://www.city.yokohama.lg.jp/faq/kukyoku/kotsu/kosoku-eigyo/20211022130757797.html) has monthly station figures. Check redistribution rights before use.

- [Sapporo](https://ckan.pf-sapporo.jp/group/gr-0400) publishes daily fare-gate boarding data for Sapporo, Odori and Susukino only. Verify resource coverage and licensing before use.

The expanded systems use [London period and station totals](LONDON.md), [Paris validation data](PARIS.md) and [Tokyo station activity and census pairs](TOKYO.md). Estimated station flows in [Madrid](MADRID.md) and [Helsinki–Espoo](FINLAND.md) use published system totals. Other sources remain research leads. Verify matching geography, time coverage, suppressed counts, attribution and derivative rights before release.

## European passenger data checked on 31 December 2026

These are the most recent observations verified in the sources below. Checks cover passenger counts separately from route maps and schedules. None of these extracts provides dated hourly origin–destination counts between metro stations.

| Country | Evidence available for reuse review | Limits for this project |
| --- | --- | --- |
| Switzerland | [SBB passenger frequencies](https://data.sbb.ch/explore/dataset/passagierfrequenz/) include 1,095 station records for 2025. [Terms](https://data.sbb.ch/page/licence/) require credit and updates. | Lausanne’s 97,500 average daily boardings and alightings refer to rail. The local métro needs its own figures. |
| Norway | [Statistics Norway](https://www.ssb.no/en/transport-og-reiseliv/landtransport/statistikk/kollektivtransport) published Q3 2026 public transport data on 15 December. | The rail category combines several modes. An Oslo T-bane replay needs separate counts. |
| Finland | [Espoo](https://hri.fi/data/en_GB/dataset/espoon-joukkoliikennenousut) has 11 metro stations in its 2025 file. [HSL](https://hri.fi/data/en_GB/dataset/hsl-n-nousijamaarat-pysakeittain) has average weekday boardings at 17 metro stations in November 2016. Both catalogs specify CC BY 4.0. | Confirm the averaging window for 2025. The snapshots cover different networks and years. Keep them separate. |
| Sweden | [Trafikanalys](https://api.trafa.se/api/data?query=t1203%7Car%7Ctraslag%7Cpastig) reports annual national boardings by mode. | The last numeric metro figure in this query was for 2021. [Trafiklab](https://www.trafiklab.se/) timetable data cannot supply demand. |
| Germany | 2025 U-Bahn totals from [Hamburg](https://www.hochbahn.de/de/unternehmen/unternehmensbericht) and [Munich](https://www.swm.de/unternehmen/presse/pressemitteilungen/2026/03-2026/mvg-fahrgastzahlen-2025) were 291.2 million and 442 million respectively. | Annual counts use operator-specific definitions. [Nuremberg](https://www.vag.de/ueber-uns/medien-publikationen/geschaeftsbericht) reports an all-mode figure. |
| Spain | [INE table 20193](https://www.ine.es/jaxiT3/Tabla.htm?t=20193) covers Madrid, Barcelona, Bilbao, Valencia, Seville, Málaga and Palma through October 2026. [CRTM](https://www.arcgis.com/home/item.html?id=a7210254c4514a19a51b1617cfd61f75) has provisional Madrid daily totals through 6 December 2026. | INE monthly totals and CRTM daily aggregates can differ. Preserve the source and reporting date. See [INE terms](https://www.ine.es/dyngs/AYU/index.htm?cid=125) and [CRTM terms](https://www.crtm.es/licencia-de-uso). |
