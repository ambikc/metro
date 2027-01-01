# Maintainer handoff

## Start in a clean checkout

Use `ambikc/metro` on `main`. Cloudflare Pages serves [metro.ambarish.io](https://metro.ambarish.io/). Local film exports use the locked PixiJS dependency and the six reviewed snapshots in `data/film/`. Read README.md and TAIPEI.md before regenerating data. A clean checkout omits ignored data, including private inputs, approved runtime files and the pinned Malaysia timetable. Follow the hosted build steps with reviewed snapshots. Never stage the entire working tree. Keep attribution with public derivatives.

Use the Pages build steps in README. Check all stop placements and route connections with `node scripts/station-audit.mjs` after the build. Run `python3 tests/current_checks.py`, `python3 tests/pullback_checks.py` and `python3 tests/film_checks.py` on port 4188. Six networks use reviewed three-month aggregates in `data/averages.json`. Bengaluru, Chennai, Delhi, Hyderabad and Mumbai use geography from `src/india.ts` pinned in `data/current/catalog.json` and fully modeled counts. Older city studies and archive tests are private regression fixtures. Taipei uses a compressed average. In the packer the first line is UTF-8 JSON followed by 24 × N × N low bytes and then the corresponding high bytes, in hour, origin, destination order. Missing hours and exit columns are explicit in metadata.

## Responsive layout checks

Serve the Pages build on loopback port 4188 and run `python3 tests/polish_checks.py --port 4188 --screenshots`. This checks Map and Schematic across eleven networks, four themes, desktop and touch emulation. It also rotates a phone viewport with the station card open. Review the captures in `private/polish/`. Keep these local. Use `--city bay` for a shorter run.

## Opening camera and Explore input

Serve the Pages build on port 4188. Run `python tests/opening_checks.py` to check that three distinct stations, train cars and rider marks are drawn in the usable area at 390 and 1280 pixels in every default city. It checks the continuous pullback and continued travel at a tighter scale than Overview at 7.5 and 7.75 seconds, followed by two distinct six-second station holds. The motion tests check all stops and wraparound. This uses the Canvas backend with reduced motion for a repeatable first frame. The test matches drawn circles to platform coordinates and counts each station ID once, even where shared services use offset tracks. The counters measure rendered marks, never ridership. Check `python tests/label_checks.py` for label stability on the moving close-up and density in Overview.

Run `python tests/explore_input_checks.py` to exercise real mouse and touch input on labels, dragging, pinch, route selection and directional sums. Run `python tests/map_explore_checks.py` to verify returning from Explore preserves the clock and view. Each accepts `--live`. Film framing on the geographic map affects geographic clips only. Schematic clips retain the diagram.

## Keep local data local

Use `--mode pages` and the current build instructions in README.md. The digest checks in `scripts/averages.js` bind the inventory and passenger snapshots to the approved inputs. Publish only the reviewed `private/dist-pages/` static output and the repository's Pages Functions. Never add private caches or restore legacy dates to the public branch.

## Public launch

Run `python3 tests/current_checks.py` on the Pages preview. Repeat with `--desktop` and with `--live` after publication. Confirm that ineligible networks remain excluded. Verify the latest station source and underlying observation dates in each release. Older years are limited to Time Tunnel.

1. Use the [public build instructions](../README.md#build-the-hosted-edition) and the pinned lockfile. Run `npm test`. All 17 published accounting cases and three profile tests must execute. Tests involving private data may skip on a public checkout.
2. Check [BART and BTS](PUBLIC-BART.md), [Malaysia](MALAYSIA.md), [Madrid](MADRID.md) and [Taipei](TAIPEI.md). Investigate upstream changes. Preserve the [provider and dependency notices](RIGHTS.md). Check that LICENSE.txt matches the [original code MIT license](../LICENSE.md) and THIRD-PARTY.txt contains the bundled dependency notices.
3. Run `python3 tests/current_checks.py` against the production preview on port 4188. Confirm the date deep links, individual station counts, modeled transfer totals, unavailable state and no external runtime requests. Rebuild and compare file digests. Inspect for private bytes, credentials and unapproved licenses.
4. For an authorized production release, deploy the reviewed output from the repository root so Cloudflare includes `functions/` and the generated `_headers`. Check the project and production branch before publishing. Verify `/`, explicit city links, `/film`, social cards and response headers. Run `python3 tests/current_checks.py --live` against the matching release. Direct city links skip automatic location selection.

## Label and schematic regression checks

Run `python3 tests/theme_checks.py`, `python3 tests/label_checks.py` and `python3 tests/diagram_checks.py` against the pages preview on port 4188. After publication run both again with `--live`. For the separate private Bengaluru build, use `python3 tests/diagram_checks.py --private` on port 4173.

The label test samples real animation frames starting before the first paint in fresh Chromium contexts. It checks visible label counts, stationary overview positions, collisions, changes of anchor while visible, brief reappearances, resizing and label toggles. It includes desktop Bay Area, portrait Taipei and reduced-motion Madrid. The renderer keeps existing label placements first, checks continuous track segments and gives new placements extra clearance. A label may leave when space runs out. No physical Mac or Safari test is implied.

The schematic test preserves station and time selection across views, exercises the date picker and deep links and checks zoom, pan, reduced motion and playback. The Node tests check every route row and interchange against the day data, then count rendered weighted markers at nine times per prepared day. New route keys require a title, palette entry and row alignment in lanes.ts. The per-line station arrays remain in source order, including reversed display direction on KTM Padang.

## Historical frame checks

Run `python3 scripts/frame_profile.py --pages` with no encoding or competing benchmarks. In headless Chromium 156, Linux software Canvas, DPR 1, 40 measured frames after six warm-ups, the Bay Area and Shanghai overviews and both close-ups at 1280 × 800 and 390 × 844 each measured 16.7 ms median, 16.7–16.8 ms p95. Separate 11-second autoplay samples with labels and controls visible averaged 58.6 fps for Bay Area desktop and 59.5 fps for Shanghai portrait, both 16.7 ms median and 16.8 ms p95. These are short requestAnimationFrame samples on an emulated viewport. Physical phones, real GPU and long-run behavior remain unverified.

The renderer pools transfer links by the five-minute intervals they span. Amber dots follow the assigned passenger count from alighting through reboarding. Software Canvas draws buffered dots directly. GPU rendering retains pooled sprites. Visually overlapping services can obscure some dots in an overview. Use station cards for exact counts.

## Verify changes

1. Follow [README.md](../README.md) for setup. Use the committed lockfile with lifecycle scripts disabled. Inspect registry origins, integrity values, licenses and audit results when upgrading. Keep any optional export tooling separate from runtime dependencies.
2. Compare a regenerated Bengaluru day with the [accounting table](DATA-SOURCES.md). If an upstream file changes, investigate before updating its commit and digest. Check station order, terminal directions, transfer IDs, service dates and whether hour refers to entry or exit. Review the full rejection count and reason for each exclusion.
3. Run tests and build. In a browser, inspect the production build in both portrait and landscape. Check a transfer, both directions, seeking, pause, camera changes, hidden controls, keyboard operation and reduced motion. Check missing-data behavior and the network log. Measure interactive frame times separately from offline encoding speed.
4. Inspect `git diff --cached --stat` and `git diff --cached`. Keep fixtures small and clearly synthetic. Do not substitute fixtures when production data is unavailable.

## Adding another network

Document the provider, source URL, release, license, attribution, timezone and service day. Use only anonymized counts aggregated by station pair and hour. Reject passenger or ticket identifiers. The local day schema is in [src/engine.ts](../src/engine.ts). Each line has an ordered longitude/latitude path, station IDs and corresponding path indices. Reuse station IDs at genuine interchanges. Recheck the map projection and camera framing for each city.

Record whether the selected lines cover the whole system. Explain excluded destinations, express services and plausible alternatives to fewest-stop routing. Specify train times and directions, separating measured values from estimates. Add tests for disconnected stations, time boundaries and journey conservation. Publish the methodology alongside any permitted visualization.

## Standalone Taipei checks

The standalone March 2022 subset of the [public Taipei replay](https://metro.ambarish.io/?city=taipei) covers 119 stations on six lines. The [source notes](TAIPEI.md) document three official daily comparisons, unadjusted differences and the unavailable monthly original. Describe the counts as mirrored historical aggregates and the movements as modeled. Retain the Taipei Rapid Transit Corporation credit and the [Open Government Data License 1.0](https://data.gov.tw/license) link in the interface and with any exported visual.

The Bengaluru passenger study remains private pending review of [BMRCL content rights and ODbL obligations](DATA-SOURCES.md). Keep cross-city tests in a private working tree. Keep private files out of public CI, logs and artifact storage. Verify any additional dataset's redistribution terms before including it, including rights to deliver derived files to browsers. The [MIT license](../LICENSE.md) covers original software only.

### Build and inspect

Start from a clean checkout with no other city data. Run these commands from the repository root.

```sh
set -e
npm ci --ignore-scripts
python3 scripts/taipei.py
npm test
npm run build -- --mode taipei
for day in 2022-03-01 2022-03-02 2022-03-03; do
  cmp "public/$day.json" "dist-taipei/$day.json"
done
test ! -e dist-taipei/day.json
test -s dist-taipei/TAIPEI.txt
test -s dist-taipei/THIRD-PARTY.txt
```

The adapter stops if reviewed differences or input hashes change. If an authorized agency CSV becomes available, run `python3 scripts/taipei.py --compare private/taipei/original.csv` to check individual cells. Investigate mismatches before release.

Review every file in `dist-taipei/`, including assets, data and license notices. This is a standalone diagnostic build. The hosted site uses pages mode. Its relative URLs support the `/metro/` project path. Test the reviewed artifact on loopback under that path before updating hosting. Inspect the [GitHub Pages publishing source](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) before making any authorized change. Never force push.

### Date and station checks

1. Open [1 March](http://localhost:4175/?date=2022-03-01), [2 March](http://localhost:4175/?date=2022-03-02) and [3 March](http://localhost:4175/?date=2022-03-03) in the local Taipei preview. Hard-refresh each page. Match the displayed date, requested JSON and source totals to the intended day. Test the native calendar and ensure dates outside this range do not display mislabeled counts.
2. Open **Stations** on phone and desktop layouts. Check that every listed station can receive focus, including a terminal and a transfer. Test **Labels** and tapping a station. Verify **H** hides both controls and labels, then tap the map to restore controls.
3. Check the source panel and credits on every date. Ensure asset and data requests stay under the project path and the private Bengaluru file is absent. Test offline exports separately with labels hidden.

## Earlier standalone benchmarks and regression checks

Start the production previews on ports 4173 (Bengaluru) and 4175 (Taipei) after both builds. Use `npm run preview -- --mode taipei --port 4175` for the second. With Python Playwright and system Chromium installed, run `python3 tests/browser_checks.py`. It covers attribution, local-only playback, reduced motion, controls, frame repeatability and a missing JSON response. Both local adapters and both production builds reproduced byte-identical files on consecutive builds with the same inputs.

Run `python3 scripts/frame_profile.py` in isolation and use `python3 scripts/frame_profile.py webgl` to force WebGL for comparison. The software benchmark used Linux, four CPU cores of quota, headless Chromium 156.0.8078.79, DPR 1 and no recording. Each sample includes 40 requestAnimationFrame intervals after six warm-ups with controls hidden, sampling the fixed overview at 0 s and the interchange at 9 s. These are short frame-pacing samples, not a full camera-loop average. The portrait case emulates viewport size only.

| Scene | Original SwiftShader median / p95 (ms) | Automatic Canvas median / p95 (ms) |
| --- | ---: | ---: |
| Bengaluru 1280 × 800 overview | 183.3 / 216.6 | 33.3 / 50.0 |
| Bengaluru interchange | 50.0 / 66.7 | 16.7 / 16.8 |
| Taipei 390 × 844 overview | 266.7 / 516.7 | 16.7 / 33.4 |
| Taipei interchange | 83.3 / 116.7 | 16.7 / 16.8 |

With labels enabled, short software samples measured median / p95 frame intervals of 50 / 100 ms at 390 × 844 and 50 / 67 ms at 1280 × 800 in overview. Close views reached about 17 / 17 ms.

WebGL issued two indexed draws per sampled frame and no observed texture uploads after warm-up. Median submission took 0.9–5.9 ms. The high elapsed time was consistent with software rasterization, especially when thousands of sprites overlap in overview. Pixi Canvas improved pacing in this environment. The scene keeps paper static and reuses carriage and passenger sprites. Rail geometry changes only at quantized scale thresholds. Five-minute run buckets, cached platform poses and seat offsets reduce per-frame work. Moving pose calculations still allocate temporary values. Real GPU, high-DPR and physical phone tests remain necessary before promising sustained 60 fps.

## Explore regression checks

Run `python3 tests/feature_checks.py` on the Pages preview and add `--live` after publishing. It opens all twelve networks in signed-out Chromium, exercises dragging, ride tracking through a view change, analytics, scenario changes, history, and a six-second local recording. Recordings stay inside the temporary browser download directory. Retain the existing pages, schematic and cold-load checks. Verify publication includes the opening-year facts and no private inputs. See [the chronology](EVOLUTION.md) for provenance.

The rendered car rectangles in src/ride.ts use CSS pixels. Geographic dragging translates the current camera and does not change the simulation clock. Day changes clear follow and pan. The analysis module is independent of simulated train assignments. Test count conservation and uncovered hours in tests/analysis-tests.mjs whenever changing a source.

Run `python3 tests/experience_checks.py` and `python3 tests/explore_checks.py` against the Pages preview, then repeat with `--live`. Check the [map interactions](../README.md#start-on-the-map) with touch and mouse. Verify keyboard focus, Back, scroll restoration, reduced motion and older direct links.

| Entry | Expected behavior |
| --- | --- |
| Watch | A Day in Motion (`wake`), Take a Journey (`stories`) and Time Tunnel (`history`). Check the independent replay clock, simulated rider, train choice and year comparison. Last Train Home belongs with journeys on networks with verified schedules. |
| Explore | Station Lens (`lens`), Passenger Flows (`rivers`), Interchange X-Ray (`xray`) and Two Cities, One Clock (`twin`). Check the limits on destination data in the two India previews. |
| Experiment | Open What If? (`what`) directly. Check that closing it clears scenario edits. |
| Share | Open Cinematic (`film`) directly. Check the moving station close-up, recording and the Calm loop link. |

Use `python3 tests/map_explore_checks.py` for right-panel collapse and the portrait phone sheet. Run `python3 tests/explore_input_checks.py` for Explore gestures and `python3 tests/discovery_checks.py` for direct station selection, linked journeys and matching hover and touch counts. Inspect a carriage, an ordinary stop, an interchange and a segment separately. Select a pair of stations and check both endpoints of the animated journey. Dragging and pinching should leave the selected route intact. Use `python3 tests/lens_checks.py` and `python3 tests/postcard_checks.py` locally and with `--live` to verify pinning, peak counts and silent video downloads. Legacy links must not add retired features to the menus.

Run `python3 tests/additions_checks.py` against the Pages preview and repeat with `--live` after release. Check that all comparison networks load, person chapters move the camera, capacity responds to edits, and Malaysia uses the hash-pinned timetable. The data adapter and licensing details are in MALAYSIA.md. The local poster and film downloads must retain their source captions.
