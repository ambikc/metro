# Metro in Motion reuse guide

## Original software

Ambarish KC licenses the original Metro in Motion application code under the [MIT License](../LICENSE.md). This includes the renderer, simulation, controls, adapters, build scripts and tests. You can modify, distribute and use the software commercially. Include the copyright and permission notices in copies or substantial portions. Keep the full MIT text with builds.

## Dependencies

Third-party packages retain their own licenses and copyright notices. Keep the generated [THIRD-PARTY.txt](https://metro.ambarish.io/THIRD-PARTY.txt) with the bundled application. Check each package's own terms for separately distributed tools and dependencies. The project MIT notice cannot replace their notices.

## Data and geography

MIT covers the code that reads and draws the data. It grants no rights to source downloads, passenger counts, station records, schedules, coordinates, route shapes, generated datasets, third-party artwork or marks. A browser serving JSON distributes a copy of that data. Preserve attribution, source and license links and descriptions of changes, including when sharing maps or films based on the data. The linked source notes describe the specific versions, transformations and limitations.

| Hosted networks | Sources and terms |
| --- | --- |
| [San Francisco Bay Area](PUBLIC-BART.md) | BART hourly counts under CC BY, version unspecified by the portal. USDOT Bureau of Transportation Statistics National Transit Map stops and routes under [CC BY 3.0 US](https://creativecommons.org/licenses/by/3.0/us/). |
| [Klang Valley and northern Malaysia](MALAYSIA.md) | KTMB and Ministry of Transport Malaysia via data.gov.my. Transaction records, derived schedules and GTFS geography use [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). |
| [Switzerland](SWITZERLAND.md) | BFS OeV OPEN-BY, provisional and partial. SBB via [opentransportdata.swiss](https://opentransportdata.swiss/). Retain the provider URL, attribution, access date and adaptation credit. |
| [Bengaluru, Chennai, Delhi, Hyderabad and Mumbai](INDIA.md) | Wikidata CC0 station facts and original illustrations. All passenger flows are fully modeled. No operator counts or maps. |
| [Madrid](MADRID.md) | INE monthly passenger totals under CC BY 4.0 and Wikidata CC0 station geography. |
| [Taipei](TAIPEI.md) | Taipei Rapid Transit Corporation counts, station coordinates and route information under Taiwan's [Open Government Data License 1.0](https://data.gov.tw/license). Retain the exit coverage and discrepancy notice. |

## Private inputs and derived files

- The [Bengaluru passenger study](DATA-SOURCES.md) stays private. OpenCity labels the RTI workbook [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). Underlying BMRCL rights remain unresolved. Vonter's processed database and OpenStreetMap geography have separate [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) obligations, including attribution and applicable share-alike requirements. The MIT grant does not clear these files, their derived JSON, embedded review HTML, screenshots or video for redistribution. Keep them out of public builds.
- The [older BART GTFS study](BART.md) uses a separate developer agreement. Keep that feed and combined outputs private. The hosted Bay Area edition uses federal geography.
- A listing in [the research catalog](NETWORKS.md) grants no permission to redistribute the listed material. Check each new source independently.

## Metro profiles

- [Madrid](MADRID.md) · Adapted INE monthly passenger totals, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Retain the Spanish attribution and date. Wikidata geography is CC0.
- [Helsinki–Espoo](FINLAND.md) · Wikidata CC0. HSL GTFS used solely to check coverage.

- [London](LONDON.md) · Transport for London via London Datastore OGL 2.0, Department for Transport NaPTAN OGL 3.0.
- [Paris](PARIS.md) · Île-de-France Mobilités, Licence Ouverte 2.0. Preserve source revision dates.
- [Tokyo](TOKYO.md) · Wikidata CC0. Opening milestones are limited to Time Tunnel.

Keep the city notices with the derived profiles. Their terms are separate from the MIT software license.

## Station details

[data/station-details.json](../data/station-details.json) contains a reviewed 1 January 2027 snapshot. Wikidata contributors supply structured station classifications and platform track counts under CC0. The Swiss passenger platform summary by Ambarish KC uses [data.sbb.ch](https://data.sbb.ch/explore/dataset/perron/) under [SBB terms](https://data.sbb.ch/page/licence/). Keep the credit, source, scope and refresh check with the summary. MMRDA describes Line 2B as elevated. That label refers to the corridor. Operator references link out to current guides. The release includes no operator drawings, guide text, floor coordinates or OpenStreetMap extracts. See [the station review](STATION-EVIDENCE.md).
