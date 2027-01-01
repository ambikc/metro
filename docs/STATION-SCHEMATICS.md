# Station names and schematics · 1 January 2027

The public network includes 2,724 map points. We checked the spelling and service sequence of the stations in scope against operator maps and station lists. For Switzerland we used scheduled stop names and sequences from the national timetable. Where sources disagree, we favor passenger-facing names for the service shown. A linked pair can occupy one point. Different reporting codes can also share a name.

| Network | Locations | Shared points | Service paths | Reference for the check |
| --- | ---: | ---: | ---: | --- |
| [Bay Area](PUBLIC-BART.md) | 50 | 35 | 6 | BART October 2026 daytime map |
| [Klang Valley](MALAYSIA.md) | 58 | 4 | 2 | KTMB November 2026 route diagram |
| [Northern Malaysia](MALAYSIA.md) | 23 | 3 | 2 | KTMB July 2026 route diagram |
| [Taipei](TAIPEI.md) | 120 | 19 | 9 | TRTC station selector, 136 codes including two Banqiao locations |
| [Madrid](MADRID.md) | 240 | 45 | 18 | CRTM October 2026 Metro diagram, excluding light rail |
| [Switzerland](SWITZERLAND.md) | 1,710 | 341 | 211 | SBB December GTFS, representative passenger rail patterns |
| [Bengaluru](INDIA.md) | 88 | 3 | 4 | BMRCL schematic including the operational Pink section |
| [Chennai](INDIA.md) | 51 | 3 | 3 | CMRL phase plan, passenger directory and October service notice |
| [Hyderabad](INDIA.md) | 56 | 3 | 3 | HMRL September 2026 map, grouping the Parade Ground complex |
| [Delhi](INDIA.md) | 253 | 32 | 15 | DMRC September schematic and December coverage, including Rapid Metro |
| [Mumbai](INDIA.md) | 75 | 4 | 6 | MMMOCL diagrams, MMRDA status and MMRCL station list. Line 2B positions are approximate. |

## Reading the diagrams

See the [station layout and depth review](STATION-EVIDENCE.md) for official sources, coordinate gaps and limits on using floor plans.

A shared point appears on two or more service paths. This includes branch joins, shared corridors and split loops. The original diagrams preserve the sequence of stations on each path. They simplify distances and connections. The station data does not establish platform geometry, floor levels, walking times, accessibility or construction status inside a station. X-Ray uses service rows and modeled events. Use the operator’s current guidance to travel.

After a Pages build, run `node scripts/station-audit.mjs` to check names, route coverage, ordered track positions, station markers and connections in every diagram. Compare updated source labels and line sequences before changing the reviewed data. Keep display spelling changes separate from passenger matching keys. The [label crosswalk](../data/station-labels.json) covers BART, Madrid and KTMB. The Indian diagrams use reviewed labels directly in [src/india.ts](../src/india.ts). No operator artwork is distributed.

## A practical accuracy standard

1. **Service relationships.** Keep the existing abstract view for every station without stronger evidence. Preserve the distinction between an observed count and a modeled transfer. Taipei's eleven unavailable exit columns, for example, cannot be filled from entrance geography.
2. **Verified layout.** For each station, record the operator, source URL, revision, effective dates, reuse terms and which details are supported. Distinguish island and side platforms, direction, shared track, mezzanine and relative floor order. A station described as underground does not establish any particular depth. A floor number cannot be converted to metres.
3. **Verified paths.** Only draw a walk when its endpoints, fare boundaries and direction are documented. The [GTFS Schedule reference](https://gtfs.org/documentation/schedule/reference/#pathwaystxt) (revision 27 April 2026) defines entrances, platforms, walkways, gates, escalators, lifts and stairs. Its [level index](https://gtfs.org/documentation/schedule/reference/#levelstxt) is relative. Pathways are optional, so the existence of a feed alone proves no indoor coverage. Never infer step-free access, precise distances or safe walking directions from this visualization.

**First candidates for source verification** are Taipei Main Station for exit and line identifiers, Embarcadero for shared services and Majestic for a compact two-line example. Verify one complete station before expanding to a city. Check the plan against the replay date and test each direction independently. Leave unsupported details out. Keep the original visual language and [separate data rights](RIGHTS.md). A publicly viewable station map does not itself authorize copying its graphics, and a modern floor plan cannot establish historical pedestrian flows.
