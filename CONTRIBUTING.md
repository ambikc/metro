# Contributing to Metro in Motion

You can change the player, map, themes or simulation without downloading any transit data.

## First run

Use Node.js 24 and npm. From the repository root run

```sh
npm ci --ignore-scripts
npm test
npm run build
npm run preview -- --port 4173
```

Open [Hyderabad on localhost](http://127.0.0.1:4173/?city=hyderabad). Its station geography and daily estimates ship with the code. Toggle **Map** and **Schematic**, then try **Explore → Ride a train**. For live editing, use `npm run dev` and append `?city=hyderabad` to the address Vite prints.

A fresh clone has no local Bengaluru study. The default URL can therefore show a setup message, and tests requiring absent files report skips. Include the skip count in your PR. The hosted edition needs additional inputs and has its own build command.

## Find the relevant code

| Area | Entry points |
| --- | --- |
| URL, city and date selection, playback, controls | [src/main.ts](src/main.ts), [index.html](index.html) |
| Appearance and responsive layout | [src/themes.ts](src/themes.ts), [src/style.css](src/style.css) |
| Day format, routing, trains, passenger counts | [src/engine.ts](src/engine.ts), [src/india-model.ts](src/india-model.ts), [src/profiles.ts](src/profiles.ts) |
| Geographic map, track projection and labels | [src/scene.ts](src/scene.ts), [src/tracks.ts](src/tracks.ts), [src/labels.ts](src/labels.ts) |
| Schematic layout and motion | [src/lanes.ts](src/lanes.ts), [src/diagram.ts](src/diagram.ts), [src/diagram-trains.ts](src/diagram-trains.ts) |
| Follow a train | [src/ride.ts](src/ride.ts) |
| Station-pair calculations and scenarios | [src/analysis.ts](src/analysis.ts) |
| Explore panels | [src/insights.ts](src/insights.ts) coordinates controls and updates. [insights/](src/insights/) contains the station map, ranking, controls and hourly pulse. |
| Stories, flow rivers and network history | [src/stories.ts](src/stories.ts), [src/rivers.ts](src/rivers.ts), [src/evolution.ts](src/evolution.ts) |
| Video capture | [src/clip.ts](src/clip.ts), [scripts/export.py](scripts/export.py) |
| Data inclusion and release builds | [scripts/releases.js](scripts/releases.js), [vite.config.js](vite.config.js), [HANDOFF.md](docs/HANDOFF.md) |

## Add a city

1. Document the publisher, exact release, geography, time zone, measured event, exclusions and redistribution terms. Review [RIGHTS.md](docs/RIGHTS.md). An operator's timetable tells you when trains run. It cannot tell you how many passengers traveled.
2. Write a reproducible adapter and pin or verify the input. Keep raw downloads under ignored `private/`. Never commit credentials, identifiable journeys, private study outputs or third-party map artwork.
3. Choose the closest existing data model.
   - **Dated hourly station pairs** use the [Day type](src/engine.ts) and [release list](scripts/releases.js). See [scripts/public_bart.py](scripts/public_bart.py).
   - **Station totals or daily pairs** use a [Profile](src/profiles.ts) and the profile list in [Vite](vite.config.js). See [scripts/paris.py](scripts/paris.py) and [scripts/tokyo.py](scripts/tokyo.py). Preserve typical-day or survey labels.
   - **System totals only** can support a clearly identified estimate. See [INDIA.md](docs/INDIA.md). Keep tools that require observed pairs disabled unless they explicitly support modeled data.
4. Connect the city selector and provenance panel in [src/main.ts](src/main.ts). Check projection, station order, interchange IDs, lane colors, train timing and credits in exported video. Add chronology only when the opening dates are supported.
5. Test source totals, exclusions, missing hours, station-level accounting, transfer balance and deterministic playback. Exercise each date, direct URL, view and applicable Explore panel. For the hosted build use the commands in [README.md](README.md) and the checks in [HANDOFF.md](docs/HANDOFF.md).

## Pull request policy

1. Start a topic branch from the latest `main`. External contributors should use a fork. Follow the [code of conduct](CODE_OF_CONDUCT.md) and report security issues [privately](SECURITY.md).
2. Explain the problem, scope and verification in the PR template. Document changes to data rights, browser behavior or build steps. Keep generated videos, local datasets and credentials out of Git.
3. Update the branch with `main` and wait for **Test and build**. CI audits the lockfile, checks Python syntax, runs the Node suite, type-checks the app and builds the demo. State which optional datasets were unavailable.
4. Resolve review conversations and obtain a code owner approval after the last substantive push. New commits can dismiss approvals. Only [@ambikc](https://github.com/ambikc) may bypass review through a pull request. Record the reason in the PR. CI remains mandatory for everyone.

Direct pushes, force pushes and deletion of `main` are blocked. A merge does not publish to Cloudflare.

## Submit a focused change

- Keep data transformations independent of DOM rendering. Give units and modeled assumptions meaningful names. Prefer small functions and explicit types at module boundaries. Avoid allocating work inside the animation loop when it can be prepared once.
- Keep keyboard navigation, reduced motion, mobile widths and theme contrast in scope for UI changes. Give a reproducible URL and viewport when reporting a bug.
- Use synthetic fixtures for isolated tests. Run `node --test tests/analysis-tests.mjs` for a focused example. Run `npm test` and `npm run build` before submitting.
- Run `git diff --check` and inspect `git diff --cached --stat`. The public source branch contains original code and documentation. Production assets are reviewed separately before deployment. Both `public/` and `private/` are ignored working directories.
- The [MIT license](LICENSE.md) covers original software. Preserve separate data and dependency notices. Describe any new dependency, its license and why existing code cannot cover the use case.
