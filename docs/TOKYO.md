# Tokyo · Tokyo Metro and Toei Subway

## Station geography

[Wikidata contributors](https://www.wikidata.org/wiki/Wikidata:Licensing), [CC0](https://creativecommons.org/publicdomain/zero/1.0/), retrieved via [Wikidata Query Service](https://query.wikidata.org/) on 31 December 2026. This date identifies the network snapshot. The entries can be revised independently. We use structured data only, with no operator graphics, timetables, location traces or passenger records.

The adapter queries line membership (P81), coordinates (P625), adjacent stations (P197) and English and Japanese labels for all nine Tokyo Metro and four Toei lines. It follows the longest simple path between the specified terminals to prefer stopping patterns over express links. The Marunouchi branch to Hōnanchō is separate. Splitting the Ōedo loop through Tochōmae gives 15 modeled paths in total. That split can introduce an extra change at Shinjuku. On the Fukutoshin line the first nine stations follow the Yūrakuchō corridor from Wakōshi to Ikebukuro. We verified all 16 Fukutoshin stops in order against the [Tokyo Metro directory](https://www.tokyometro.jp/station/line_fukutoshin/index.html) on 31 December 2026.

We remove operator prefixes, normalize ケ and ヶ and group Shinsen-Shinjuku with Shinjuku. Same-name interchanges share one point at the mean of their distinct subway coordinates, rounded to six decimal places. The result has 216 named stations and 279 consecutive station pairs across the 15 paths. Differently named stations remain separate even where passengers can walk between them. The map interpolates station positions. It omits JR, suburban through services, trams, monorails and the Nippori–Toneri Liner.

## Opening milestones

Time Tunnel retains opening years from [Tokyo Metro's chronology](https://www.tokyometro.jp/lang_en/corporate/profile/history/index.html), [Toei's opening table](https://www.kotsu.metro.tokyo.jp/about/service/subway.html) and individual station opening dates. The years describe operation on the modeled corridor. Earlier service can predate that line. Shimbashi joined the Ginza sections in 1939. Fukutoshin is shown under its current name from 2008. These milestones do not supply ridership, station positions or service levels.

## Reproduction

Run `python3 scripts/tokyo_geo.py` with Python 3.10 or later. It downloads the structured records and writes `data/current/tokyo.json` after checking the station count, route lengths and SHA-256 digest of the normalized output. Review changes before updating the pin. Passenger movement is modeled independently of these records.

## Illustrative volumes

The replay uses a visual scale of 5,000 simulated journeys per mapped station to set the overall volume. Station shares depend on the number and proximity of reachable stops, weighted by the square root of the number of adjacent stations. Starts follow two assumed daily peaks and destination weights decrease over longer paths. The estimates use no observed passenger counts. Do not interpret them as real-world ridership or compare their absolute values to other networks.
