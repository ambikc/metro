# Official station layout and depth sources

Research snapshot for 2,724 mapped locations on 1 January 2027. This inventory records what can be checked against official sources. No reviewed record established a post-June 2026 measurement from a defined local ground surface to a specific platform in metres. Keep unknown values empty. Do not infer depth from a station category, a drawing, a floor number or a routing coordinate.

Review each document's effective date and reuse terms separately before changing the visualization. Server timestamps, dates on index pages and the date of this review cannot establish an individual plan's revision. The current site excludes pre-July 2026 and undated layout evidence. The links here are for research. Operator artwork was excluded.

## Mumbai Line 2B coordinates

[MMRDA](https://mmrda.maharashtra.gov.in/en/projects/transport/metro-line-2b/overview) confirms an elevated corridor and the Chembur extension. The [MMMOCL station locator](https://www.mmmocl.co.in/locationNmap) supplied coordinates for Lines 1, 2A and 7 only. The Maharashtra remote sensing portal returned HTTP 503. No operator-confirmed station centres were available for the six mapped stops. Keep the [approximate positions](INDIA.md) labelled until a better source is cleared.

Community candidates exist for all six stops. Five station nodes predate July 2026. Keep this [ODbL material](https://www.openstreetmap.org/copyright) separate from the CC0 station file. The largest discrepancy was at Mankhurd, about 690 m. This difference does not measure accuracy. Request WGS84 coordinates with station IDs, point definitions, dates, horizontal accuracy and reuse terms from [MMMOCL](https://www.mmmocl.co.in/contact_us). For elevated stations request platform height relative to named street benchmarks.

## Coverage by network

### Bay Area

All 50 [BART station pages](https://www.bart.gov/stations) linked passenger map PDFs. All 50 loaded. Eleven had an extractable section-view label, for example [Embarcadero](https://511.org/media/504/show). Some documents cover the surrounding streets. Only 19 PDFs returned a Last-Modified timestamp after June 2026. Neither the in-service nor upcoming [GTFS archive](https://www.bart.gov/schedules/developers/gtfs) contained levels or pathways.

### Taipei

The [operator station selector](https://web.metro.taipei/pages/en/roadmap/station) matched 136 service codes to 120 station IDs. All 120 station information PDFs loaded and 120 station profile image links responded. Only 69 PDFs returned Last-Modified timestamps after June 2026. The operator's [accessibility guides](https://web.metro.taipei/pages/tw/roadmap/stationdisabledinfo) report 68 underground, 41 elevated, five at grade and six mixed locations. At G15/O08 the grade response identifies O08 alone. Retain that limitation. The grade responses lack revision dates.

### Klang Valley and Northern Malaysia

The [KTMB directory](https://www.ktmb.com.my/stations/) matched all 58 Klang Valley and 23 northern locations after reconciling six spelling variants. It describes facilities and addresses. No station floor plans or platform depths were verified.

### Switzerland

Metro in Motion by Ambarish KC. Analysis of SBB open data from [data.sbb.ch](https://data.sbb.ch/), retrieved 1 January 2027, matched to the December 2026 Swiss timetable by stop code and name. Of 1,710 mapped stops, 751 have a station plan reference or a public platform inventory. The remaining 959 have neither in the two SBB datasets checked. Swiss services include many operators outside SBB.

- [SBB platform inventory](https://data.sbb.ch/explore/dataset/perron/), updated 29 December 2026. After excluding service platforms and auxiliary edges, 1,362 records at 750 mapped stops describe platform types. The counts represent records. They do not establish a complete layout, a track assignment or a floor. Hausperron indicates a station-building platform, Aussenperron an outside platform, Mittelperron an island platform and Zwischenperron an intermediate platform.
- [Trafimage catalogue](https://data.sbb.ch/explore/dataset/haltestelle-karte-trafimage/) lists 61 matched stops. The dataset was processed on 29 July 2026 but its description still says April 2020. Neither date establishes a plan's revision. The [public interactive directory](https://backend.iabp.trafimage.geops.ch/api/v2/stations) yielded 34 published indoor plans with floor labels, including [Zürich HB](https://plans.trafimage.ch/zuerich-hb) and [Thun](https://plans.trafimage.ch/thun). The other 27 references are catalogue entries only. All 27 PDF header requests returned HTTP 403. Treat plans and floor labels as research pointers until the edition and rights are confirmed.
- The 19 December 2026 Swiss GTFS has no levels or pathways tables. No confirmed ground-to-platform depths were found in the examined sources. A plan label such as −2 has no conversion to metres.
- [SBB conditions](https://data.sbb.ch/page/licence/) require source attribution, named authorship and regular updates appropriate to the use. Refresh the inventory and review the terms before updating this dated analysis. Keep artwork and third-party plans outside the release.

### Madrid

[Metro de Madrid](https://www.metromadrid.es/es/linea/linea-1) provides station access lists and zonal map links on all 12 Metro line pages and the Ramal page. All 242 station entries match the 240 mapped locations, including separate references for Acacias and Embajadores, and for Noviciado and Plaza de España. The [sitemap](https://www.metromadrid.es/sitemap.xml) dates those pages from 1 October 2026 through 1 January 2027. Page updates do not date the underlying maps. These references cover entrances and surroundings. They do not establish interior floor plans.

The [operator's 3D routing service](https://gisserver.metromadrid.net/arcgis/rest/services/Rutas/MetroMultimodalCompleto3D/MapServer/9) provides no documented ground reference for its connection points. Of 664 connection records, 662 have Z values of either −10 or −20. Treat them as routing values with unknown physical meaning. The access pages and 18 relevant operator releases from July through December 2026 yielded no verified station-specific ground-to-platform measurements. [Metro's legal notice](https://www.metromadrid.es/es/aviso-legal) reserves rights in its materials. Link to official pages and omit drawings and copied descriptions.

### Indian stations

Checked 1 January 2027. The references below identify passenger information and geographic context. None of the reviewed sources established station-by-station depth in metres with a reference surface. Station guides can help identify circulation between levels. They do not establish precise floor geometry or accessibility. Links only, with no operator diagrams or text reproduced. These checks do not grant redistribution rights.

- **Mumbai** — All 27 [MMRCL](https://mmrcl.com/) Line 3 station records served gate, lift and platform entries. No revision date was established. The structured grade sometimes conflicts with the description, including at Science Centre. The [community feed documentation](https://github.com/TracksideTransport/Mumbai-Metro-GTFS/blob/main/docs/line3-portal-api.md) helped locate the operator feed. Each station was checked directly with the operator. MMRDA identifies the operating corridors for 1, 2A, 2B, 7 and the northern portion of 9 as elevated. This only describes those lines at shared points. No individual plans were verified for these corridors.
- **Chennai** — [CMRL](https://chennaimetrorail.org/) links 53 passenger guide pages across 51 stations, with separate service pages at Central and Alandur. Ten Yellow Line pages carry November 2026 modification dates. The other 43 pages carry 2024 or 2025 dates and were excluded from current inputs. [CMRL terms](https://chennaimetrorail.org/terms-conditions/) restrict reproduction.
- **Bengaluru** — The current [BMRCL schematic](https://english.bmrc.co.in/schematic-route-map/) shows 71 elevated symbols and six underground symbols among the mapped stops. Eleven interchange symbols obscure grade, which remains unknown here. The diagram includes the operating Pink segment but gives no explicit revision date. [Copyright policy](https://english.bmrc.co.in/copyright-policy/).
- **Hyderabad** — [HMRL technical criteria](https://hmrl.co.in/technical-criteria/) describe lifts between street, concourse and platform for all stations. The document gives a general standard. The former operator station guide service returned HTTP 503. No site-specific plan was verified for the 56 mapped points.
- **Delhi** — The [DMRC](https://delhimetrorail.com/) station interface includes gate, lift and platform sections. The station data service returned HTTP 403. No station-specific records were validated across the 253 mapped points including Rapid Metro.

## Published station details

The app uses the 1 January 2027 current structured [Wikidata](https://www.wikidata.org/wiki/Wikidata:Licensing) snapshot, following the same retrieval convention as the network geography. This date records the snapshot, not the original survey date. Wikidata is community maintained. Select the grade or track count to inspect its source. Use these labels for visualization only.

- Match Indian station IDs directly. Exclude the six Mumbai vicinity anchors from station queries and identify Line 2B by the MMRDA corridor classification alone. Withhold conflicting or ambiguous grade combinations.
- Match Madrid by station coordinates, omitting ambiguous merged locations. Check other station names and identifiers against geography and service, including the distinction between metro and commuter rail. Compare Taipei with operator classifications and omit conflicting or combined reporting points.
- Use explicit P31 classifications for elevated, surface and underground stations. Show multiple grades where verified. P1103 counts platform tracks. Exclude shared service points from track counts to avoid presenting partial records as totals. A train track count does not specify a platform arrangement.
- Use the [SBB platform summary](SWITZERLAND.md) by stop code and name. The 34 indoor plans open on Trafimage. Operator links provide access to current guides without importing their contents. Edition dates remain the operators' responsibility.
- Run the read-only comparison in scripts/daily_stations.py regularly. Review changed identities, data terms and effective dates before republishing. Run the station audit after the Pages build and tests/level_checks.py against the preview.

The published details cover 1,705 locations with at least one grade, platform detail or operator reference. Of these, 931 include a grade or explicit corridor classification. No measured depths are included.
