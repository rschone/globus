# Agent documentation

What is built today. Plans are only in [roadmap.md](roadmap.md). The code is the source of truth: fix a page that disagrees with it.

Start with [architecture.md](architecture.md), then open the page for your task.

## Pages

A new page gets one row here and, if it owns files, one row in Routing.

| Page | Contents |
|---|---|
| [architecture.md](architecture.md) | modules, start-up, app object, coordinates, rendering, contracts, invariants |
| [features/maps.md](features/maps.md) | switching maps and what each map does |
| [features/globe-and-zoom.md](features/globe-and-zoom.md) | turning, zooming, the sharp detail patch, scale bar |
| [features/areas.md](features/areas.md) | the fill over a whole country, continent, sea or range |
| [features/labels.md](features/labels.md) | names on the globe |
| [features/meridians-and-parallels.md](features/meridians-and-parallels.md) | meridians and parallels tab |
| [features/find-place.md](features/find-place.md) | search, coordinates, the card, Wikipedia links |
| [features/time-difference.md](features/time-difference.md) | time difference of two places, explained step by step |
| [features/records.md](features/records.md) | record lists and quiz mode |
| [features/tasks.md](features/tasks.md) | question sets: building, playing, links |
| [features/space.md](features/space.md) | the space tab: day and night, seasons, solar system, its sources |
| [features/live.md](features/live.md) | live game: flow, messages, what is stored |
| [features/layout.md](features/layout.md) | layout, small screens, projector, accessibility |
| [features/about.md](features/about.md) | "O aplikaci" dialog: authors, sources, licences |
| [howto/add-a-map.md](howto/add-a-map.md) | new map |
| [howto/add-a-tool.md](howto/add-a-tool.md) | new tab |
| [howto/add-a-record-list.md](howto/add-a-record-list.md) | new ranking |
| [howto/add-a-question-type.md](howto/add-a-question-type.md) | new kind of question |
| [howto/run-the-live-game.md](howto/run-the-live-game.md) | the live game on your machine |
| [howto/deploy-the-live-game.md](howto/deploy-the-live-game.md) | the live game on Cloudflare, and switching it off |
| [howto/add-places.md](howto/add-places.md) | new searchable places and their Wikipedia links |
| [howto/rebuild-data.md](howto/rebuild-data.md) | sources and build scripts |
| [howto/publish.md](howto/publish.md) | GitHub Pages |
| [roadmap.md](roadmap.md) | planned, not built |

## Routing

| I want to change | Read | Files |
|---|---|---|
| map colours, legend, explanation | [maps](features/maps.md) | `src/maps.js`, `src/paint.js` |
| temperature, rain, population | [maps](features/maps.md) | `src/layers/grids.js`, `scripts/build-atlas.py` |
| natural landscapes | [maps](features/maps.md) | `src/layers/biomes.js` |
| earthquakes and volcanoes | [maps](features/maps.md) | `src/layers/quakes.js`, `src/layers/quakes-data.js` |
| map menu, themes | [layout](features/layout.md) | `src/menu.js`, `src/maps.js` |
| water and currents | [maps](features/maps.md) | `src/layers/water.js`, `src/layers/currents.js` |
| lithospheric plates | [maps](features/maps.md) | `src/layers/plates.js`, `src/layers/plates-data.js` |
| zoom, dragging, flying, sharpness | [globe and zoom](features/globe-and-zoom.md) | `src/globe.js`, `src/detail.js` |
| highlighting a whole area, its shape | [areas](features/areas.md) | `src/areas.js`, `src/globe.js`, `scripts/build-areas.mjs` |
| lines, dots, arrows on the globe | [architecture](architecture.md) | `src/globe.js` |
| which names show and when | [labels](features/labels.md) | `src/labels.js`, `src/filter.js`, `src/names.js`, `src/places.js`, `src/places/` |
| space: Sun, Moon, planets, seasons | [space](features/space.md) | `src/space/`, `src/globe.js` |
| compass rose | [layout](features/layout.md) | `src/rose.js` |
| meridians, parallels | [meridians and parallels](features/meridians-and-parallels.md) | `src/tools/lines.js` |
| search, coordinate input, place card | [find a place](features/find-place.md) | `src/tools/place.js`, `src/combo.js`, `src/geo.js` |
| time difference, clock changes, exceptions | [time difference](features/time-difference.md) | `src/timediff.js`, `src/tools/time.js`, `src/data.js` |
| rankings, quiz | [records](features/records.md) | `src/tools/records.js`, `src/records/index.js` |
| tasks: sets, builder, game, links | [tasks](features/tasks.md) | `src/tools/tasks.js`, `src/quiz/`, `src/dom.js` |
| live game: sign-in, PIN, lobby, server | [live game](features/live.md) | `src/live/`, `server/`, `src/quiz/play-live.js` |
| authors, attribution, licences | [about](features/about.md) | `src/about.js` |
| page layout, styles | [layout](features/layout.md) | `src/style.css`, `src/records.css`, `index.html` |
