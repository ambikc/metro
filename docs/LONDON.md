# London Underground · Estimated flows

The replay uses the latest verified [Transport for London period total via London Datastore](https://data.london.gov.uk/dataset/public-transport-journeys-by-type-of-transport-ep8ow), published 30 November 2026. The 98.9 million Underground journeys reported for 18 October–14 November 2026 give a rounded average of 3,532,143 journeys per day. No station surveys are used. The model apportions journeys by connectivity and proximity within the current network. It estimates destinations, travel hours, train movements and transfers. These figures cannot establish observed station rankings.

## Sources and reuse

The Department for Transport [National Public Transport Access Nodes](https://www.data.gov.uk/dataset/ff93ffc1-6656-47d8-9155-85ea0b8f2251/national-public-transport-access-nodes-naptan) active station snapshot checked on 31 December 2026 covers 272 stations. All 377 modeled links on 11 Underground lines were checked against [Wikidata contributors](https://www.wikidata.org/wiki/Wikidata:Licensing) structured data, CC0. Unchanged station facts may have earlier revisions.

Contains public sector information licensed under the [Open Government Licence v2.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/2/) for the TfL period figure and [v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/) for NaPTAN, © Crown copyright. No endorsement is implied.

To rebuild, run `python3 scripts/london_geo.py` and `python3 scripts/london_verify.py`. Time Tunnel retains the separate opening chronology. The model never weights traffic by station age.

## Routes and milestones

The adapter defines 24 ordered paths to represent the 11 lines, including separate branches and loop-closing links. It checks that every mapped point is reachable in one connected graph. The endpoints of path fragments need not be service termini. Underground lines often share track. A shortest route in this simplified graph can change paths more often than actual through trains. The model treats links as bidirectional, including the Heathrow Terminal 4 loop, and includes limited-service stops such as Turnham Green on Piccadilly. It omits walking interchanges between separately identified stations. The Metropolitan line runs directly between Finchley Road and Wembley Park past several Jubilee stations.

The timeline uses a coarse 1960 starting footprint, including predecessor services on the displayed corridors. It adds Victoria stages from 1968 to 1972, the Heathrow extension in stages from 1975 through 2008, Jubilee in 1979 and 1999, Hammersmith & City under its own name from 1990, Wood Lane in 2008, the Circle extension in 2009 and the two Northern line stations in 2021. Years indicate selected milestones rather than first station openings. The historical model omits former branches, closures, diversions, ownership changes and some changes of service on shared sections.

Chronology references include [London rail chronology](https://www.cityrailtransit.com/timeline/london_timeline.htm), [Transport for London on Victoria](https://tfl.gov.uk/info-for/media/press-releases/2018/august/victoria-line-celebrates-50-years-of-serving-london), [London Transport Museum on Jubilee](https://www.ltmuseum.co.uk/collections/stories/transport/jubilee-line), [Hammersmith & City](https://www.ltmuseum.co.uk/collections/stories/transport/hammersmith-city-line) and [TfL on the Northern extension](https://art.tfl.gov.uk/projects/two-new-labyrinth-artworks-by-mark-wallinger/).

## Simulation assumptions

Assumed relative start weights from 06 through 22 local time are 2, 4, 8, 10, 7, 5, 4, 4, 4, 4, 5, 8, 10, 8, 5, 3, 2. Equal morning and evening peaks are an assumption. At each station and hour we distribute starts among other mapped stops. Published exits or their estimated shares inform relative destination weights. The simulated destination totals conserve entries, so they may differ from reported exits. Trains, boarding times, routes, transfers and carriage occupancy are modeled. Playback covers 08:00–21:00 local time. Full-day figures include times outside that window.
