# Metro in Motion

Watch trains move across 11 rail networks and see where passengers board, transfer and get off. The replay combines published ridership data and simulated journeys. Train positions are modeled.

[Open the map](https://metro.ambarish.io/) · [Create a film](https://metro.ambarish.io/film) · [Contribute](CONTRIBUTING.md) · [MIT license](LICENSE.md)

![Green and yellow trains meet at a clock in Metro in Motion](share/fork-card-v2.png)

## Run locally

Use Node.js 24 and npm. The Hyderabad demo works without downloading transit data.

```sh
npm ci --ignore-scripts
npm run dev
```

Open the URL printed by Vite with `?city=hyderabad` appended. The default local Bengaluru replay requires separate inputs. See [Contributing](CONTRIBUTING.md) for tests and a guide to the source files.

## Project guide

| Directory | Contents |
| --- | --- |
| [src](src/) | Interactive map, simulation, controls and styles |
| [film](film/) | Recording studio, camera and local film renderer |
| [functions](functions/) | Cloudflare Pages network selection |
| [scripts](scripts/) | Data preparation, verification and exports |
| [tests](tests/) | Node tests and browser checks |
| [docs](docs/) | Data sources, [reuse terms](docs/RIGHTS.md) and [release guide](docs/HANDOFF.md) |
| [data](data/) | Reviewed catalogs and public reference data |
| [brand](brand/) and [share](share/) | Logo, icons and link previews |

Run `npm test` and `npm run build` before submitting a change. Read the [pull request policy](CONTRIBUTING.md#pull-request-policy), [code of conduct](CODE_OF_CONDUCT.md) and [security policy](SECURITY.md).

## How the replay works

At 09:00 the camera starts at a busy station. It pulls back partway and glides to another station in the same city, then stays there for six seconds. The tour favors stations with high modeled boardings and exits during the upcoming close-up. When activity is similar, it favors different lines and areas. Shared stations appear once per cycle. Choose **Overview** for the whole network. Separate carriages follow curves and the black dots represent weighted groups. Each replay identifies its source and which quantities are estimated. Train times, transfers, queues and positions are modeled.

On mobile, tap **More** to reveal additional controls. After panning or zooming in cinema mode, the tour resumes after three seconds of inactivity. Use **Theme** to switch between Calm, Simple, Retro and Futuristic. The browser remembers the choice locally. The public homepage uses approximate Cloudflare location data to select a nearby network without cookies. A city or date in the URL takes precedence. During automatic pullbacks the map hides controls and labels until input or the end of the movement. After four seconds of uninterrupted playback, the secondary controls dim. Move the pointer, tap or use the keyboard to restore them. Reduced-motion preferences disable automatic playback, dimming and theme animations. [Contributing guide](CONTRIBUTING.md).

## Choose a network

[Open the live replay](https://metro.ambarish.io/). Six networks use three complete, reusable calendar months of 2026. The five Indian networks use fully modeled flows from station geography. The cutoff for passenger observations and station inventories is **1 July 2026**. The publication date of a report cannot make older counts eligible. Station inventories describe active networks as of the snapshot date, including stations built earlier. Only Time Tunnel uses older opening milestones. No station depths or grades currently meet the cutoff.

| Live network | Passenger basis | Mapped stations | Source and method |
| --- | --- | ---: | --- |
| [Bay Area](https://metro.ambarish.io/?city=bay) | Sep–Nov 2026 provisional | 50 | [BART hourly exits and federal geography](docs/PUBLIC-BART.md) |
| [Klang Valley](https://metro.ambarish.io/?city=komuter) | Sep–Nov 2026 | 58 | [KTM Komuter transactions](docs/MALAYSIA.md) |
| [Northern Malaysia](https://metro.ambarish.io/?city=utara) | Sep–Nov 2026 | 23 | [KTM Komuter Utara transactions](docs/MALAYSIA.md) |
| [Taipei](https://metro.ambarish.io/?city=taipei) | Sep–Nov 2026, partial exits | 120 | [TRTC hourly pairs](docs/TAIPEI.md) |
| [Madrid](https://metro.ambarish.io/?city=madrid) | Aug–Oct 2026 average | 240 | [INE, estimated flows](docs/MADRID.md) |
| [Switzerland](https://metro.ambarish.io/?city=switzerland) | Jul–Sep 2026 provisional, partial coverage | 1,710 | [BFS and SBB, estimated flows](docs/SWITZERLAND.md) |
| [Bengaluru](https://metro.ambarish.io/?city=bengaluru) | Fully modeled | 88 | [Wikidata CC0, December 2026](docs/INDIA.md) |
| [Chennai](https://metro.ambarish.io/?city=chennai) | Fully modeled | 51 | [Wikidata CC0, December 2026](docs/INDIA.md) |
| [Hyderabad](https://metro.ambarish.io/?city=hyderabad) | Fully modeled | 56 | [Wikidata CC0, December 2026](docs/INDIA.md) |
| [Delhi](https://metro.ambarish.io/?city=delhi) | Fully modeled | 253 | [Delhi Metro and Rapid Metro Gurugram](docs/INDIA.md) |
| [Mumbai](https://metro.ambarish.io/?city=mumbai) | Fully modeled | 75 | [Six operating corridors, approximate Line 2B positions](docs/INDIA.md) |

[Station review](docs/STATION-SCHEMATICS.md) covers spelling, route order and limitations at all 2,724 mapped locations. The diagram uses service rows, with caps for endpoints and linked rings for shared stations.

**Fully modeled** means no passenger counts were used. Each network uses 5,000 simulated boardings per station to set animation density. Station and hourly shares vary according to the model. These numbers cannot be used to compare actual ridership.

**Estimated flows** on the other networks represent an average day. BART, Taipei and both KTMB networks use hourly station pairs. Madrid uses system totals and modeled station shares. Switzerland uses a partial operator total spread across a broader rail map. Ineligible networks stay out of the release until coverage and reuse rights are verified. These include London, Paris, Tokyo, Shanghai and Helsinki.

**At stops** shows blue circles for boarding and green circles for exiting. Stops last two seconds during normal playback and 2.5 seconds while following a train. Exiting riders clear the doors before boarding starts. The readout holds one train at a time, prioritizing the followed train, selected station or nearest visible stop to the center. Tap the counts for a snapshot of all simultaneous visible stops. “Last” briefly retains the latest snapshot after departure. Each count is a modeled number of riders, including transfers, independent of the dot scale.

The legend shows each full dot’s weight. Small dots represent individual remaining riders. Amber dots follow linked transfers. **Stations** includes every mapped stop.

Wider bands show heavier estimated passenger flow for the selected hour in both views. The scale uses the square root of segment crossings relative to the busiest segment-hour on that service day. A person traveling three segments contributes to all three. The same rider can board more than once. Train cards describe one stop on one train. Station cards give totals for the day.

## Switch views

Scroll or pinch over a point to zoom there. Drag to pan. Use **Recenter** on the geographic map to resume the camera.

Choose **Map** or [**Schematic**](https://metro.ambarish.io/?city=bay&view=schematic) without changing the date, time, selected station or play state. The two views share one simulation. A schematic row follows one service in station order. Spacing is illustrative. The route badges stay on the left as you pan. A station can appear on several rows. Pale connectors join the same station across rows, and an unmarked crossing does not imply a connection. Amber groups represent modeled transfers, including waits.

Drag in either direction, use the horizontal slider or focus the diagram and use the arrow keys. Pinch, use **+** and **−**, or press **Fit** to see the whole network. At small scales, use **Detail** or **Stations** to read individual names. Tap a node for the station totals. Append `&view=schematic` to a city link to open that view directly.

## Start on the map

| Choose | What happens |
| --- | --- |
| A train | Follow the carriages through the next stop. See the modeled load and how many riders get off and board. |
| A station | Zoom to the station and inspect counts. Select another stop to move the focus. |
| An interchange | Zoom to the interchange. Choose **X-Ray** from its station card to see services. |
| Two stations | Choose **Journey from here**, then pick a destination to animate the route. |
| A stretch of track | Hover or tap between stations for estimated riders in both directions combined. Open Passenger Flows for the split. |

Tap a carriage in Map or Schematic to ride. Pause, scrub or switch views mid-ride. Choose **End ride** or press Escape to leave. Trains follow separate display lanes on shared tracks. At crossings, the followed train draws on top. The visual layers leave passenger counts unchanged.

On desktop and landscape screens, use the chevron to collapse the right panel. On portrait phones, tap the bottom handle to give the map more room, swipe up for more controls, or swipe down to shrink the panel. Station menus are also available. With the map focused, use arrow keys to pan, + and − to zoom, and Home to fit the network. Entering a feature holds the home clock. If you started in Schematic, closing the feature restores that view.

## Watch

- **[A Day in Motion](https://metro.ambarish.io/?city=bay&tool=wake)** compresses 08:00–21:00 local replay time into 60 seconds with stylized daylight. Switch to the heartbeat view to see the rhythm speed up as activity rises. Tap a station to inspect modeled boardings and exits in 15-minute windows. A transfer counts at both trains. The readout compares each interval with the city or station peak. Reduced motion starts paused.
- **[Take a Journey](https://metro.ambarish.io/?city=bay&tool=stories)** lets you trace a route, ride a train or follow one simulated passenger. The orange dot follows the chosen path. Rings mark changes. The simulated passenger allows two minutes for entry and at least three for transfers. No individual travel history is used. On the two Malaysian networks, **[Last Train Home](https://metro.ambarish.io/?city=komuter&tool=last)** uses an [archived timetable](docs/MALAYSIA.md). It compresses long waits and marks times past midnight with +1. Check current departures with the operator before travel.
- **[Time Tunnel](https://metro.ambarish.io/?city=bay&tool=history)** compares [opening milestones](docs/EVOLUTION.md) in the Bay Area. Pin one year and scrub to another to highlight new stations. The timeline is independent of the ridership date. Dashed project diagrams in the Bay Area show proposed extensions.

## Explore

- **[Station Lens](https://metro.ambarish.io/?city=bay&tool=lens)** magnifies nearby stops. Pin a station, choose an hour or jump to its busiest hour. Counts cover modeled boardings and exits from 08:00 to 21:00. They measure activity. Platform crowd density is unknown.
- **[Passenger Flows](https://metro.ambarish.io/?city=bay&tool=rivers)** shows estimated crossings along each segment. Tap a segment for both directions, or choose a station and then a neighbor. Moving dashes follow the stronger flow. Play successive hours to compare demand. Where station pairs are available, [view destinations](https://metro.ambarish.io/?city=bay&tool=destinations) for one origin by hour or day. Arcs connect leading destinations directly, regardless of train routes.
- **[Interchange X-Ray](https://metro.ambarish.io/?city=bay&tool=xray)** unfolds a shared station into schematic service levels. The physical layout may differ. Follow the orange ring through a modeled change. When no connections are modeled, the ring follows a boarding or exit instead. The panel gives the modeled integer counts. The animation samples up to 24 markers per boarding or exit and 16 per connection, independently of the city map legend. Scrub to inspect a moment or zoom out to select another interchange.
- **[Two Cities, One Clock](https://metro.ambarish.io/?city=bay&tool=twin)** compares the same local time in two networks. Each scale uses that network’s busiest 15 minutes of modeled boardings plus exits. Choose either side and jump to its peak. Dates, coverage and granularity can differ.

Destination totals use pairs with both ends on the map. Counts can differ from system totals. BART and Taipei use exit hours and KTMB uses transaction hours. Other hours are estimates.

## Experiment

**Experiment** opens **[What If?](https://metro.ambarish.io/?city=bay&tool=what)** directly. Close a station, suspend a service, connect two stops or sketch a new line through existing stations. Compare estimated journeys rerouted, shortened or disconnected. Trace one affected route. The fixed-demand model minimizes stop count and keeps an intact route on ties. The time estimate assumes two minutes per stop without waits and excludes disconnected trips.

Choose **Advanced · Capacity & queues** to stress-test a service using its original demand. Set people per train and compare regular departures with extra midpoint departures. Demand arrives in batches. Exits free seats first. The model serves the oldest arrivals first for both destination matching and platform queues. Transfer times stay fixed. The default capacity is 75% of modeled peak load. Closing the experiment discards the changes.

## Share

Choose **Share** to open **[Cinematic](https://metro.ambarish.io/?city=bay&tool=film)**. The live map preview centers on the station with the most modeled boardings and exits, including transfers. Choosing a **Station** sets the time to show the most modeled boardings and exits during the opening six seconds. Return to the first option marked **Busiest** to reset the station. Your station carries over to the Calm loop. Choose **Local time** between 08:00 and 21:00 to set the start of the preview, recording and 24-second Calm loop. Pan or zoom to adjust the framing. Closing Cinematic restores your previous view.

Record a silent clip in portrait (1080 × 1920) or landscape (1920 × 1080). Set the title and choose 6, 15 or 34 seconds. Optionally crop, then save before closing. Keep the tab visible and the window size fixed. The recorder targets 30 fps, depending on device speed.

Recording requires canvas capture and MediaRecorder support. Browser support determines WebM or MP4 availability. Export is disabled for private replays. Data rights remain separate from the code license.

## Build the hosted edition

Use Python 3.12 and Node 24. The [reviewed release catalog](data/averages.json) pins application inputs and records their underlying dates. See the individual notices above. The older single-day adapters supply station geography only. The final pooling step reads the three months of passenger inputs into ignored storage under `private/quarter`. Check the resulting catalog changes against the reviewed source totals before publishing. Changing public feeds may require the pinned cache or a fresh review.

```sh
npm ci --ignore-scripts
python3 scripts/public_bart.py
python3 scripts/malaysia.py
python3 scripts/timetable.py
python3 scripts/taipei_current.py
node scripts/taipei-pack.mjs
python3 scripts/quarterly.py
python3 scripts/swiss.py --fetch
npm test
npm run build -- --mode pages
node scripts/station-audit.mjs
npm run preview -- --mode pages --port 4188
```

With the preview running, use `python3 tests/current_checks.py` and `python3 tests/current_checks.py --desktop`. Run `python3 tests/polish_checks.py --port 4188` and `python3 tests/opening_checks.py` for layout and camera checks. The production site runs on Cloudflare Pages. Deploy from the repository root so Cloudflare includes `functions/`. Use only the reviewed output in `private/dist-pages` as static assets. Keep raw inputs and local exports out of the deployment.

[Daily checks](.github/workflows/daily-sources.yml) run at 10:23 UTC. They download public inputs, summarize candidate counts and compare geography to the reviewed sources. Changed, incomplete or unavailable inputs require review before repinning. The workflow fetches public sources without a GitHub token and cannot deploy. Historical adapters, local studies and legacy test fixtures stay outside the published build.

## Other local editions

Use Node 24, npm 11, Python 3.10+ and a modern browser. The adapters need internet access on first use. They cache verified inputs under `private/`. No external services are needed during playback. Run on loopback only.

```sh
npm ci --ignore-scripts
npm audit
npm run data
npm run dev
```

Open the printed local URL. The default city is **Bengaluru, 12 August 2025**, covering Purple, Green and Yellow. See [sources, rights and accounting](docs/DATA-SOURCES.md). Without data, the viewer displays setup instructions. Keep this build private.

For the private three-city edition, prepare Bengaluru, follow the [archived data setup](docs/HANDOFF.md#build-and-inspect) for Taipei, then place the [BART inputs](docs/BART.md) under `private/bart/`.

```sh
python3 scripts/bart.py
npm run build -- --mode world
node scripts/offline.mjs
```

Open `private/Metro-in-Motion.html` in a modern browser supporting gzip DecompressionStream, or serve `private/dist-world/` over loopback with `npm run preview -- --mode world`. Keep both private. The review file embeds all nine dates, credits and dependencies.

## Check and build

```sh
npm test
npm run build
npm run preview
```

The historical checks run for each prepared city and are marked skipped if its JSON is absent. Run all public adapters before release checks. Historical tests for private data require the separate local builds. Unit tests use tiny synthetic fixtures isolated from the app. Vite builds with relative URLs. The default output is `dist/`. Local builds include downloadable data. Read [handoff and hosting checks](docs/HANDOFF.md) before sharing anything.

## Optional private film

With Python Playwright 1.48+, Chromium, ffmpeg with libx264 and ffprobe already installed, run the following against the trusted local preview on port 4173.

```sh
python3 scripts/export.py --port 4173 --fps 24
```

The exporter captures deterministic frames starting at 09:00, with 48 simulated seconds per real second. It writes a silent 1080 × 1920 H.264 film under `private/portrait.mp4`. This replaces the previous local export. Use `--start 9 --seconds 1` for a one-second sample. Credits and model disclosures must travel with any authorized standalone presentation.

## Implementation and dependencies

Python standard-library adapters feed typed line geometry and hourly counts to a seeded simulation. PixiJS v8 prefers hardware WebGL and switches to Canvas for detected software rendering. It draws pooled sprites and procedural paper with no framework render cycle. Vite bundles TypeScript locally. The renderer scales the dot weight up in increments of five if peak demand exceeds the illustrated seating area. The six cars are a visual convention. Capacity limits and queues apply only to the optional What If? scenario.

Direct npm dependencies are pinned. PixiJS and Vite use MIT, TypeScript uses Apache-2.0. The initial lock review found only registry.npmjs.org HTTPS tarballs with SHA-512 integrity and declared MIT, Apache-2.0, BSD-3-Clause, ISC or MPL-2.0 licenses. npm audit reported zero known vulnerabilities during setup. Repeat checks before updates.

## License

The original application code is [MIT licensed](LICENSE.md), copyright © 2026 Ambarish KC. Keep the license notice with copies or substantial portions of the software. [Dependency, data and geography terms](docs/RIGHTS.md) apply separately. The private Bengaluru ridership study and local review builds remain excluded from public distribution. The public Bengaluru replay uses [modeled flows](docs/INDIA.md).

## Morning trains in the browser

Open [Cinematic trains](https://metro.ambarish.io/film) or choose **Share → Make a 24-second Calm loop** in any of the eleven public networks. Choose a city-local time (09:00 by default) and a format. By default the preview follows the station with the most modeled boardings and exits around that time. Selecting a specific station sets its busiest time. You can edit the time manually until you choose another station. Click **Record film** to visit a neighboring stop and return. Keep the tab visible for 24 seconds, then download. The browser determines frame rate and whether it saves MP4 or WebM. The live Share tool records silent films with @ambarish. The standalone generator also offers an optional bass and guitar track made with Sound. The camera pulls back partway, glides along the route and zooms back into the opening station. The incoming train reaches its starting position as the clip repeats. Set the player to repeat for continuous playback.

Choose **A · Station** or **B · Where to next?** to save a PNG in the selected format. Both variants show the same busy stop. Both covers use the selected time in the browser. A cover can feature a different train from the film. Keep the linked source credits with your post.

To make a portable copy, run `node --experimental-strip-types film/portable.mjs` after installing the locked dependencies. Open `exports/Morning-trains.html` in a modern browser with import map and canvas recording support. No local server is required.

## Render the MP4 shorts on macOS

On macOS with Swift command line tools and Node 22.17 or 24, run from the repo root. This command uses the checked-in India model and macOS media frameworks. The capture starts a temporary loopback server and a clean headless browser profile. It uses the existing Playwright Chromium 1248 shell or Google Chrome in Applications. Set `CHROME` to override the executable. Allow loopback and system H.264 encoder access. Use the locked dependencies installed during setup.

The camera uses the current [PixiJS scene](src/scene.ts) with the default Calm theme and the app’s replay clock. The exporter bundles the installed PixiJS dependency locally with Vite. The six public datasets outside India are included in [data/film](data/film/) with [source credits and terms](docs/RIGHTS.md).

```sh
npm run film -- --preview
npm run film -- --city bengaluru --story rush-hour
npm run film -- --city switzerland
npm run film -- --city bay
npm run film -- --city chennai
```

See [film/networks.js](film/networks.js) for city IDs and train selection. Run `node film/check.mjs` to verify both layouts, loop endpoints and covers for every network. A normal Vite Pages build includes both entry points. To add just the film tools to a matching existing Pages checkout, run `node --experimental-strip-types film/pages.mjs path/to/checkout`. This checks the six public data files against the reviewed snapshots before writing.

The preview writes PNGs. A full render replaces the named files in `exports/<city>-rush-hour/`. It creates a 24-second 30 fps film in two layouts, checks the frame count by decoding both movies and copies the 1080 × 1920 portrait master to YouTube Shorts. X uses 1080 × 1350. The folder includes a cover, suggested post copy and source credits. Nothing is uploaded.

For optional local audio, append `--music path/to/track.wav` after the npm argument separator. Audio starts at zero and is trimmed to the picture duration. With no argument, the renderer uses `private/music/score.wav` if present, otherwise it uses the bundled instrumental. Pass `--music=""` for a silent render.

The Chennai film follows the Blue Line through Chennai Central. The Bay Area film follows BART through Powell St. The Bengaluru story follows a Purple Line train into Majestic. The Swiss story follows the S9 through Zürich HB towards Hardbrücke. Most replays advance 24 simulated seconds per second. Northern Malaysia runs at twice that speed. Station positions are approximate and connected by simplified tracks. Trains, dwell times and riders are simulated. The counts at Majestic refer to the featured train. See [India data notes](docs/INDIA.md). The train selection, shot timing and layout live in [film/camera.js](film/camera.js). [film/render.swift](film/render.swift) encodes and verifies the captured frames. [film/build.mjs](film/build.mjs) orchestrates the export and creates the post files.
