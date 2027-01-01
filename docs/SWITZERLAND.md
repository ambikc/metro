# Switzerland · Estimated passenger flows · Partial coverage

Metro in Motion by Ambarish KC. The passenger baseline excludes smaller operators. The network spans more operators than those in the passenger statistics. Every station count, route choice, train movement and transfer is an estimate.

Source for the provisional July–September 2026 baseline, retrieved 1 January 2027, is the Swiss Federal Statistical Office (BFS), Public Transport Statistics (OeV), [table ta-d-11.07.01.100](https://statistik.admin.ch/de/asset/36947505), 2 December 2026, OPEN-BY. The [published table](https://datawrapper.dwcdn.net/2e48dd24cd115c1d1e92267600a4486a/3/) covers only railways reporting at least 200 million passenger-kilometres per year with data for every comparison quarter. The 138.56 million journeys divided by 92 calendar days yield 1,506,087 estimated journeys per day. This represents the reporting subset. No extrapolation to an all-operator total is made.

Source for geography and service patterns is [opentransportdata.swiss](https://opentransportdata.swiss/), SBB [GTFS Static](https://data.opentransportdata.swiss/en/dataset/timetable-2027-gtfs2020), 19 December 2026. [Terms of use](https://opentransportdata.swiss/en/terms-of-use/). Preserve the source URL and identify adaptations. The author is responsible for the model. Use official journey planners for travel.

## How to read the replay

The December timetable supplies station geography and relative service frequency. It does not describe the exact services in the July–September passenger quarter. We select passenger rail calls at Swiss-coded stops from 13–31 December 2026, including regional and intercity trains. The map simplifies the network to 211 representative stopping patterns covering 1,710 stations. It omits other service variants and connects stops schematically.

Each station receives one estimated departure per day. We distribute the remaining journeys in proportion to scheduled calls, rounding by largest remainder. Within each connected part of the map the simulation samples up to eight destinations per origin and hour. Weights favor busy destinations, moderate distances and fewer transfers. The two daily peaks, half-hourly departures and three minutes per stop are illustrative. Express travel times can be much shorter than in reality. No measured station pairs or passenger counts by hour are available here.

## Source review

Run `python3 scripts/swiss.py --fetch` with Python 3.11 or newer and curl to retrieve the reviewed inputs while available. The daily read-only check compares both downloads with their approved hashes. The timetable normally updates on Mondays and Thursdays, with holiday exceptions. Review changes at that cadence, including source conditions and applicable dates, before updating the snapshot. A changed download blocks regeneration until reviewed. This replay is a dated study of 2026.

## Station details

Platform type summaries by Ambarish KC use [SBB open data at data.sbb.ch](https://data.sbb.ch/explore/dataset/perron/), updated 29 December 2026 and checked 1 January 2027. [SBB conditions](https://data.sbb.ch/page/licence/). We grouped 1,362 records at 750 locations by passenger platform type, excluding service platforms and auxiliary edges. Each count describes an inventory entry. It cannot establish the physical sequence of platforms, active tracks or floor heights. Indoor plans open separately on Trafimage. Some stations have no matching record. The daily source check compares the displayed counts to the live inventory. Grade classifications come from [Wikidata contributors](https://www.wikidata.org/wiki/Wikidata:Licensing), CC0.
