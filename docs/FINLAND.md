# Helsinki–Espoo Metro · December 2026

The current schematic connects 30 stations on two main services. M1 runs from Kivenlahti to Vuosaari. M2 runs from Tapiola to Mellunmäki. Both serve the trunk between Tapiola and Itäkeskus. Short turns, alternate termini and temporary service changes are omitted.

All passenger counts, station weights, hourly patterns, destinations and transfers are simulated. No historical passenger totals, station surveys or individual trips enter the model. The animation cannot establish actual passenger volumes or congestion.

## Sources and checks

[Wikidata contributors](https://www.wikidata.org/wiki/Wikidata:Licensing), structured data under [CC0](https://creativecommons.org/publicdomain/zero/1.0/), queried 31 December 2026. The adapter matches 30 station entities to coordinates (P625), rounds to six decimal places and verifies all 29 adjacent pairs in both directions (P197). Station names use their short Finnish forms. The map interpolates between these points.

We checked the network against [Helsinki Region Transport (HSL), public GTFS schedule](https://infopalvelut.storage.hsldev.com/gtfs/hsl.zip), feed version 31 December 2026 at 04:36:29, valid from 30 December 2026 through 27 February 2027. All 60 metro platforms matched their named stations within 145 metres. The 11,865 metro trip records collectively used exactly the 29 adjacent pairs in the map, including the M1B and M2B short services. This independent check contributed no GTFS rows, coordinates, timetable or passenger data to the distribution.

Run `python3 scripts/helsinki_geo.py` to regenerate `data/current/helsinki.json`. Review changes to the coordinates or network before updating the source pin.

## Illustrative volumes

The replay uses a visual scale of 5,000 simulated journeys per mapped station to set the overall volume. Station shares depend on the number and proximity of reachable stops, weighted by the square root of the number of adjacent stations. Starts follow two assumed daily peaks and destination weights decrease over longer paths. The estimates use no observed passenger counts. Do not interpret them as real-world ridership or compare their absolute values to other networks.
