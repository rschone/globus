# Rebuild the data

[Index](../README.md)

The outputs in `public/` are part of the project. You need this only to change them.

`raw/` holds the downloaded sources and a Python environment. It is large, listed in `.gitignore` and not published. A fresh clone does not have it: `scripts/fetch-raw.sh` downloads everything and skips what is already there.

## Scripts (run from the project root)

| Command | Reads from `raw/` | Writes |
|---|---|---|
| `npm run data` (`scripts/build-data.mjs`) | Natural Earth GeoJSON (50m and 10m), `tz-simple.json`, `combined-with-oceans-now.json` | `public/data/` countries, lakes, rivers, timezones, and the same in `detail/` |
| `node scripts/build-river-paths.mjs` (also run by `npm run data`) | `ne_10m_rivers_lake_centerlines`, `ne_10m_rivers_europe`, `osm-rivers/`; river tables in the script; place points from `src/places.js` | `public/data/river-paths.json`; also adds lines and lowers ranks in `public/data/rivers.json` and `detail/rivers.json` |
| `node scripts/build-areas.mjs` | Natural Earth 50m countries, 10m rivers, 10m geography region and marine polygons; tables in the script | `public/data/areas.json` ([areas](../features/areas.md)) |
| `node scripts/build-hemispheres.mjs` | no raw files: `public/data/countries.json`; state lists in the script | `src/quiz/hemispheres.js` ([tasks](../features/tasks.md#states-and-hemispheres)); run it after a rebuild of the countries, a test compares them |
| `node scripts/build-plates.mjs` | `PB2002_*.json` | `public/data/plates.json` |
| `raw/venv/bin/python scripts/build-terrain.py` | `tiles/` (terrarium), Natural Earth countries and ice | `public/textures/terrain.jpg`, `public/data/elevation.bin` |
| `raw/venv/bin/python scripts/build-tiles.py` | `terrarium/` (downloads what is missing), `bm21600.jpg`, Natural Earth | rewrites `terrain/` and `satellite/` in `public/tiles/` (keeps other index entries), writes `public/textures/satellite.jpg` |
| `raw/venv/bin/python scripts/build-atlas.py [part ...]` | see below | `public/data/atlas/`, `public/textures/night.jpg`, `public/tiles/night/` |
| `node scripts/build-wiki.mjs` | no raw files, network | `src/wiki.json` ([add places](add-places.md)) |

Python package versions are pinned in `scripts/requirements.txt`; `scripts/fetch-raw.sh` installs them into `raw/venv`.

### `scripts/build-atlas.py` parts

No argument runs all of them.

| Part | Reads from `raw/` | Writes |
|---|---|---|
| `climate` | `cru_tmp.dat.gz`, `cru_pre.dat.gz`; city list from `src/places.js` through `node` | `january.png`, `july.png`, `rain.png`, `cities.json` |
| `cities` | the same, and `climate` includes it | `cities.json` only; run it after adding cities |
| `people` | `worldpop.tif` | `people.png` |
| `biomes` | `eco/Ecoregions2017.shp` (mapshaper, writes `biomes.geojson` to `raw/` on the way) | `biomes.json` |
| `quakes` | `quakes-great.json`, `quakes.json`, `volcanoes-*.json` | `quakes.json` |
| `night` | `night.jpg` | night texture, tiles, their entry in `public/tiles/index.json` |

A new river in `src/places.js` or `src/places/water.js` needs a row in `scripts/build-river-paths.mjs` (`RIVERS`, `MORE` or `OSM`), or an entry in `NO_LINE` in `test/rivers.test.js`. Names repeat across the world, so a `RIVERS` row may carry a box; a `MORE` river keeps only the part connected to its place point. A river that Natural Earth lacks or has only in part goes to `OSM` and to the Overpass query in `scripts/fetch-raw.sh`. The script then makes sure the maps draw every named river at the zoom of its name: it adds missing lines to both river files (marked `added`, replaced on the next run) and lowers the Natural Earth rank of lines along a named course. Natural Earth has the St. Lawrence only from Lake Ontario to near Montreal (`ne_10m_rivers_north_america` adds nothing), so it has no course.

`scripts/build-data.mjs` moves Crimea from Russia to Ukraine (`scripts/crimea.mjs`), as Czechia and the UN regard it; every other border follows Natural Earth's de facto view. The time zones keep Moscow time there, which the clocks show.

## Sources

| Data | Source | Licence note |
|---|---|---|
| countries, lakes, rivers, ice, named areas | Natural Earth | public domain |
| rivers that Natural Earth lacks or has only in part | OpenStreetMap through the Overpass API | ODbL; the three river files are offered for download |
| time zones | timezone-boundary-builder | derived from OpenStreetMap, ODbL |
| plates | Peter Bird PB2002, files by H. Ahlenius (github.com/fraxen/tectonicplates) | ODC-By 1.0 |
| relief and depth | terrarium elevation tiles (AWS open data) | attribution required by its contributors |
| satellite picture | NASA Blue Marble | NASA imagery terms |
| temperature, rain | CRU CL 2.0, University of East Anglia, 1961 to 1990 | ODbL; derived files are offered for download |
| biomes | RESOLVE Ecoregions 2017 | CC BY 4.0 |
| population | WorldPop and CIESIN 2020 | CC BY 4.0 |
| earthquakes | USGS earthquake catalog | credit "courtesy of the U.S. Geological Survey" |
| volcanoes | NOAA NCEI Global Volcano Locations Database | cited by DOI |
| night lights | NASA Black Marble 2016 | NASA imagery terms |

Verify the licence wording before quoting it in the app.

## After a rebuild

Run `npm test`, then look at every map near and far.
