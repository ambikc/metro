# Paris Métro · December 2026

The map covers 325 station areas on 17 Métro lines, including 3bis, 7bis and the first four stops of Line 18. The two geometry files identify 409 line stops in total. Shared station areas appear once. The replay excludes RER, tramway, the Montmartre funicular and suburban rail.

## Passengers

All passenger counts, destinations, station weights, hourly patterns and transfers are simulated. No observed passenger records are included. These values cannot establish actual station rankings or service levels. The latest verified IDFM rail validations end on 30 June 2026. The Paris Mobility Observatory's quarterly bulletin updated on 11 December also ends with the second quarter.

## Attribution and terms

The following two sources are provided by Île-de-France Mobilités under the [Licence Ouverte / Open Licence 2.0](https://www.etalab.gouv.fr/wp-content/uploads/2017/04/ETALAB-Licence-Ouverte-v2.0.pdf). Retain attribution and source update dates when redistributing derived data. Metro in Motion is an independent adaptation.

| Source | Source update |
| --- | --- |
| [Station positions, names and service dates](https://data.iledefrance-mobilites.fr/explore/dataset/emplacement-des-gares-idf/information/) | 21 December 2026 |
| [Rail network segments and colors](https://data.iledefrance-mobilites.fr/explore/dataset/traces-du-reseau-ferre-idf/information/) | 21 October 2026 |

## Geometry

We match segment endpoints to the nearest station on that line within about 445 metres. Shared areas use the first selected corridor's coordinates. The drawing interpolates station positions. No operator artwork is included.

Each line's edges appear once across its rows. Separate rows model the Villejuif branch of Line 7, the Danube side of the 7bis loop, the Auteuil side of Line 10 and the Les Courtilles branch of Line 13. Every row is modeled bidirectionally, including the one-way sections on 7bis and 10. A change between rows can generate a modeled transfer even where a through train operates.

Line 18 connects Massy – Palaiseau, Polytechnique, Université Paris-Saclay and Christ de Saclay. Its initial segment has no connection to the other Métro lines within this map. Simulated trips stay within connected sections. The IDFM station records assign 2026 to these four stops.

Time Tunnel uses IDFM's date_mise years under present line definitions. Villejuif – Gustave Roussy uses [its actual opening in 2025](https://www.iledefrance-mobilites.fr/actualites/metro-ligne-14-villejuif-gustave-roussy). Reassignments can make these years differ from the first opening of a station. Temporary closures and historical route configurations are outside the model.

Run `python3 scripts/paris_geo.py` to regenerate `data/current/paris.json`. The adapter verifies SHA-256 of sorted CSV lines to tolerate changes in export order. Review changed snapshots before updating pins.

## Illustrative volumes

The replay uses a visual scale of 5,000 simulated journeys per mapped station to set the overall volume. Station shares depend on the number and proximity of reachable stops, weighted by the square root of the number of adjacent stations. Starts follow two assumed daily peaks and destination weights decrease over longer paths. The estimates use no observed passenger counts. Do not interpret them as real-world ridership or compare their absolute values to other networks.
