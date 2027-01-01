# Shanghai Metro · Modeled passenger movement

This replay uses a schematic built from the 31 December 2026 network snapshot. All passenger quantities, timing and transfers are illustrative. They cannot establish actual ridership, queues or station rankings. No operator timetable, passenger records or historical station weights enter the model.

## Station geography

Source — [Wikidata contributors](https://www.wikidata.org/wiki/Q462201), structured data under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/), queried 31 December 2026 via [Wikidata Query Service](https://query.wikidata.org/). The latest station entity revision among the included records was 30 December 2026. Some unchanged records have earlier revisions. The snapshot describes the network reflected in Wikidata on the query date and may omit recent changes.

The schematic covers 415 station points on Lines 1–18 and the Pujiang line. Airport Link, maglev, suburban rail and trams are outside the model. Station names use English labels, with suffixes shortened for display. Coordinates are rounded to six decimals. The connecting paths and colors are illustrative.

- We select line membership (P81), station coordinates (P625) and adjacent stations (P197) with recorded opening dates (P1619) by the snapshot date. We exclude records without verified openings, including South Jiangyang Road and Longju Road.
- The former Zhuguang Road record duplicates the National Exhibition and Convention Center interchange. East Xujing has no current link in the selected graph. We use the combined station on Lines 2 and 17.
- Shanghai Railway Station has two separate mapped points for Line 1 and Lines 3/4. The model omits out-of-system walking connections. Xiangcheng Road on Line 4 and Pudian Road on Line 6 are distinct stations.
- We exclude the maglev connection between Longyang Road and Pudong Airport from Line 2 and the direct Line 12 connection between Hanzhong Road and West Nanjing Road from Line 13. The latter runs via Shanghai Natural History Museum.
- The 23 bidirectional paths include separate branches on Lines 5, 10 and 11 and a closing link on Line 4. These splits can add simulated changes. The 505 consecutive station pairs include links shared by multiple lines.

## Reproduction

Run `python3 scripts/shanghai_geo.py` to generate `data/current/shanghai.json`. The adapter validates the digest of the sorted station and adjacency facts, graph connectivity, line coverage and spacing. Review changes in station openings and service patterns before updating the digest. The raw query response and operator artwork are excluded.

## Illustrative volumes

The replay uses a visual scale of 5,000 simulated journeys per mapped station to set the overall volume. Station shares depend on the number and proximity of reachable stops, weighted by the square root of the number of adjacent stations. Starts follow two assumed daily peaks and destination weights decrease over longer paths. The estimates use no observed passenger counts. Do not interpret them as real-world ridership or compare their absolute values to other networks.
