# Madrid · Estimated passenger flows

The replay uses the latest three complete published months. The underlying statistics cover Madrid's urban metro at network level. Station entries, destinations, hourly patterns, transfers and train movements are estimates. No day in the animation represents an observed service date.

## Passenger data

Elaboración propia con datos extraídos del sitio web del INE: www.ine.es

Instituto Nacional de Estadística (Spain), [table 20193](https://www.ine.es/jaxiT3/Tabla.htm?t=20193), updated 11 December 2026. [INE reuse conditions](https://www.ine.es/dyngs/AYU/index.htm?cid=125) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The adaptations below are independent of INE. No endorsement is implied.

| Reference month | Published passengers in thousands | Calendar days | Estimated trips per day |
| --- | ---: | ---: | ---: |
| August 2026 | 42,021 | 31 | 1,355,516 |
| September 2026 | 63,595 | 30 | 2,119,833 |
| October 2026 | 69,817 | 31 | 2,252,161 |

The combined 175,433,000 journeys over 92 days yield an estimated 1,906,880 trips per day.

The [CSV](https://www.ine.es/jaxiT3/files/t/es/csv_bdsc/20193.csv) uses periods as thousands separators. We select “Urbano por metro”, “28079 Madrid” and “Viajeros transportados”, multiply the reported figures by 1,000 and divide by calendar days, rounding once. Source figures can be revised. The apparent precision of the daily figures is arithmetic. They do not count unique people. A trip enters the model once, while a transfer contributes another train boarding.

## Geography

Station names, points and adjacencies come from [Wikidata contributors](https://www.wikidata.org/wiki/Q191987), [CC0](https://creativecommons.org/publicdomain/zero/1.0/), retrieved 31 December 2026. The query follows Madrid Metro's component lines (P527), station membership (P81), coordinates (P625) and adjacent stations on the same line (P197). It uses 242 stations with same-line neighbors. The query also returned four isolated records excluded from the network, Chamberí, Intercambiador de Canillejas, Madrid Río and Comillas.

The replay covers lines 1–12 and the Ramal. Two pedestrian interchanges each share one map point, Acacias / Embajadores and Noviciado / Plaza de España. Their coordinates are averaged and walking times are omitted. The resulting 240 stops use a single network snapshot for all three months. Metro Ligero, Cercanías and buses are excluded. Station order and positions are schematic. The model does not reconstruct temporary closures, precise track shapes or historical service changes.

Lines 7, 9 and 10 are split at Estadio Metropolitano, Puerta de Arganda and Tres Olivos respectively. A short separate path closes each circular line, 6 and 12. The 18 modeled paths preserve every adjacent pair but can introduce artificial transfers at the loop joins. Line colors are illustrative.

## Estimation and reproduction

Each station receives a weight equal to the sum of reciprocal shortest stop distances to all other stations, multiplied by the square root of the number of distinct metro lines serving it. This favors well-connected locations. A separate loop-closing path does not add another line to that weight. Largest-remainder allocation preserves the estimated daily total.

The shared passenger model spreads starts across 06:00–22:59 with assumed morning and evening peaks. Destination weights multiply the square root of estimated entries at the destination by d × exp(−d/5), where d is the shortest distance in stops. Trains use five-minute spacing and two minutes per stop. The viewer shows 08:00–21:00. These assumptions support an illustration of network movement and cannot establish actual station rankings, congestion or service levels.

Run `python3 scripts/madrid.py` to regenerate `data/current/madrid.json` from the INE CSV and Wikidata Query Service. The adapter checks the source CSV and the sorted, used Wikidata records against pinned SHA-256 digests before writing. If either changes, review the records, new reporting period, source terms and map topology before updating the pins. Run `python3 scripts/quarterly.py` to reuse the checked-in geography and replace the single-month sample with the pooled estimate.

## Station review · 1 January 2027

Compared all 240 mapped locations and 18 paths across the 12 metro lines and Ramal with [CRTM’s October 2026 Metro and Light Rail map](https://www.crtm.es/media/hmllv0q3/0a-esqmetro-oct26-copia.pdf). The order matches the map, including the split services on 7, 9 and 10 and the two circular lines. The map distinguishes Móstoles Central from Hospital de Móstoles. We use the schematic’s Avda. abbreviations on three lines and retain the Spanish accent in Rubén Darío. We group the linked pairs Acacias / Embajadores and Noviciado / Plaza de España into one point each. Separate Metro Ligero services are outside the replay. No operator artwork is included.
