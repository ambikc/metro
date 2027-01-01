# India · Fully modeled passenger flows

These visualizations use December 2026 station geography. We use no operator passenger counts. A scale of 5,000 simulated boardings per station gives 440,000 in Bengaluru, 255,000 in Chennai, 1,265,000 in Delhi, 280,000 in Hyderabad and 375,000 in Mumbai. This sets the animation density. It cannot measure ridership or support comparisons of actual traffic.

## How the model works

We distribute the total over 06:00–22:59 with assumed morning and evening peaks. Each departure is weighted by the sum of reachable destination weights. A destination d stops ahead has weight d × exp(−d/4), doubled at interchanges. Largest remainders preserve integer totals. Each ride stays on one service. We assume two minutes per stop. Trains depart every 5, 6, 10 and 8 minutes respectively on Bengaluru’s Purple, Green, Yellow and Pink lines. In Chennai and Hyderabad they depart every 6, 6 and 10 minutes in the order listed below. Delhi uses assumed intervals of 4–10 minutes, including separate branches. See [service parameters](https://github.com/ambikc/metro/blob/main/src/india-lines.ts). All timings and flows are illustrative.

## Geography and limitations

We adapted [Wikidata structured data](https://www.wikidata.org/wiki/Wikidata:Licensing) under CC0. The map interpolates between approximate station points. The source repository retains station identifiers and route order in [src/india.ts](https://github.com/ambikc/metro/blob/main/src/india.ts).

### Bengaluru

The map uses 88 stations on Purple (37), Green (32), Yellow (16) and the operating portion of Pink (6). The shared stations are Majestic, Rashtreeya Vidyalaya Road and Jayadeva Hospital. [Wikidata contributors, CC0](https://www.wikidata.org/wiki/Wikidata:Licensing) supplied the station facts. The station identifiers in src/india.ts support daily checks of coordinates, line memberships and neighboring stations. A 1 January 2027 area search also found five additional stations on the [Pink Line](https://www.wikidata.org/wiki/Q39071562) with recorded openings of 13 November 2026. We include Kalena Agrahara through Suddagunte Palya, sharing Jayadeva Hospital with Yellow. The placements of Electronic City and Konappana Agrahara are approximate and follow corridor order. Passenger flows are fully modeled. No BMRCL passenger records are included. See the [operator’s copyright policy](https://english.bmrc.co.in/copyright-policy/).

### Chennai

[Chennai](https://metro.ambarish.io/?city=chennai) is **fully modeled**. The [CMRL terms](https://chennaimetrorail.org/terms-conditions/) require written permission to reproduce site material. We excluded the CMRL passenger tables and maps. The illustrative scale of 255,000 simulated boardings is 5,000 per mapped station, independent of reported patronage.

Chennai uses [Wikidata CC0](https://www.wikidata.org/wiki/Wikidata:Licensing) station facts retrieved 1 January 2027 for the network operating at the end of December. We selected stops with opening dates on Blue (Q19891160), Green (Q20647027) and Yellow (Q107354907) and followed their neighbor links. The 26 Blue, 17 Green and 11 Yellow stops give 51 unique locations after merging Chennai Central, Alandur and Vadapalani. The two coordinates at Vadapalani are averaged. The Yellow Line runs from Poonamallee Bypass to Vadapalani, directly linking Porur Junction and Vadapalani without intermediate stops. The map omits unopened stations.

### Hyderabad

The three mapped corridors have 27 Red, 23 Blue and 9 Green stops, with 56 distinct map points. Ameerpet and MG Bus Station each serve two lines. We group JBS Parade Ground (Q108874543) and Parade Ground (Q58814859) at the latter point. The Old City extension to Falaknuma is outside this snapshot. On 1 January 2027, the [Wikidata](https://www.wikidata.org/wiki/Wikidata:Licensing) CC0 coordinate, line and neighbor records matched the reviewed 31 December 2026 station graph in `src/india.ts`.

The [HMRL data portal](https://hmrl.co.in/open-data/) describes static service information. We could not verify a reusable passenger series after June 2026 in the portal or the [media releases](https://hmrl.co.in/media-releases/). No HMRL feed or passenger records are included. All passenger counts are fully modeled.

### Delhi

We mapped 253 distinct locations on Delhi Metro and Rapid Metro Gurugram using [Wikidata CC0](https://www.wikidata.org/wiki/Wikidata:Licensing) coordinates, line memberships and neighbor links checked on 1 January 2027. The [DMRC schematic](https://delhimetrorail.com/static/media/DMRC-NMRC-and-NCRTC-MAP-10.09.2026.165037e4.pdf) is dated 10 September 2026 and describes August service. Its operational line counts total 271 for DMRC plus 11 for Rapid Metro. The [DMRC site](https://delhimetrorail.com/) showed 303 including the separate 21-stop Noida Aqua Line in December. We exclude Aqua and the regional Namo Bharat and Meerut services. Our count merges shared stops. Station names and coordinates are approximate. We used the schematic to check coverage and drew the network ourselves.

The 15 simulated paths retain Blue and Green branches, split the Pink and Rapid loops, and keep Magenta’s two operating sections separate. Soorghat has no confirmed passenger opening in our sources, so the Pink path bypasses it. We omit construction and trial sections and do not model pedestrian links between separate stations. Train intervals, directions around loops, branch service and all passenger flows are illustrative.

### Mumbai

The December 2026 model covers 75 map points on Lines 1 (12 stops), 2A (17), 2B (6), 3 (27), 7 (14) and 9 (4). The simulation assumes departures every 5, 6, 10, 6, 6 and 8 minutes respectively. We use no operator passenger records. Suburban rail, the monorail and Navi Mumbai Metro are outside this network. [MMRDA’s 25 December update](https://mmrda.maharashtra.gov.in/sites/default/files/2026-12/thane_s_first_metro_connectivity_moves_a_step_closer_first_driverless_trainset_for_metro_lines_4_and_4a_rolls_out_and_is_dispatched_to_mumbai.pdf) describes the first trainset for 4 and 4A ahead of testing. We found no confirmation of passenger service on Lines 4, 4A, 5, 6, 7A or the remainder of 9.

On 1 January 2027 we checked [Wikidata CC0](https://www.wikidata.org/wiki/Wikidata:Licensing) station and neighbor facts against [MMMOCL’s operational schematics](https://www.mmmocl.co.in/network_under_operation), [MMRDA’s Line 1 overview](https://mmrda.maharashtra.gov.in/en/projects/transport/metro-line-1/overview), [MMRCL’s Line 3 station list](https://mmrcl.com/) and [MMRDA’s Line 9 status](https://mmrda.maharashtra.gov.in/en/projects/transport/metro-line-9/overview). Marol Naka connects 1 and 3. Dahisar East links 2A, 7 and 9. We combined the linked platforms at D.N. Nagar and Andheri West, and at Western Express Highway and Gundavali, using their midpoint. Asalpha is interpolated because its source position nearly coincides with Jagruti Nagar. We favor operator names over project-era labels, including Shimpoli and Bangur Nagar on 2A and Deonar on 2B. Punctuation and direction labels are normalized.

**Line 2B positions are approximate.** [MMRDA](https://mmrda.maharashtra.gov.in/en/projects/transport/metro-line-2b/overview) confirms the 13 August 2026 Chembur extension. The six stops from Chembur to Mandale form a separate section. We used the operational sequence and estimated each point from nearby landmarks. The six Wikidata identifiers in route order refer to vicinity anchors (VNP and RC Marg Junction, Chembur, Tata Institute of Social Sciences, Anushaktinagar, Mankhurd railway station and Kendriya Vidyalaya Mankhurd). They identify landmarks only. We have no verified platform coordinates for this section. Daily coordinate checks cover those anchors only. We have not reused operator artwork or route shapes.

### Station review on 1 January 2027

We checked the sequence and English names of each mapped stop against the reference diagrams. These diagrams include planned construction. We used operational corridors only, with original geometry based on Wikidata. Labels omit routine “Metro” suffixes and normalize capitalization, spacing and punctuation. Some operator pages and signs use alternate spellings.

- [Bengaluru](https://english.bmrc.co.in/schematic-route-map/) has 37 Purple, 32 Green, 16 Yellow and six Pink stops. Shared interchanges reduce the 91 line stops to 88 locations. The operating Pink segment ends at S. G. Palya. The diagram’s Green summary says Nagasandra but the line itself shows three additional operating stops to Madavara.
- [Chennai’s July 2026 plan](https://chennaimetrorail.org/wp-content/uploads/2026/11/Phase-I-II-Updated-Map_Name-change-28.07.2026.pdf) includes uncompleted stations. The [CMRL passenger directory](https://chennaimetrorail.org/) and [21 October service notice](https://chennaimetrorail.org/wp-content/uploads/2026/10/Press-Release-21.10.2026-English.pdf) support 26 Blue, 17 Green and 11 operating Yellow stops. The Yellow service goes from Poonamallee Bypass to Vadapalani and skips the planned intermediate stops beyond Porur Junction. Some station spellings differ between the phase plan and the passenger directory.
- [Hyderabad’s September 2026 route map](https://hmrl.co.in/wp-content/uploads/2026/09/HMRRouteMap_new_page-0001-1-1-scaled.jpg) shows 27 Red, 23 Blue and nine Green stops. Two shared stations and the linked Parade Ground and JBS Parade Ground complex produce 56 map points. Grouping these adjacent platforms simplifies the connection and omits the walk between them. We use the station names on the route map, without obsolete sponsor prefixes.
