# Rebuild the data

[Index](../README.md)

The outputs in `public/` are part of the project. You need this only to change them.

`raw/` holds the downloaded sources and a Python environment. It is large, listed in `.gitignore` and not published. A fresh clone does not have it: `scripts/fetch-raw.sh` downloads everything and skips what is already there.

## Scripts (run from the project root)

| Command | Reads from `raw/` | Writes |
|---|---|---|
| `npm run data` (`scripts/build-data.mjs`) | Natural Earth GeoJSON (50m and 10m), `tz-simple.json`, `combined-with-oceans-now.json` | `public/data/` countries, lakes, rivers, timezones, and the same in `detail/` |
| `node scripts/build-plates.mjs` | `PB2002_*.json` | `public/data/plates.json` |
| `raw/venv/bin/python scripts/build-terrain.py` | `tiles/` (terrarium), Natural Earth countries and ice | `public/textures/terrain.jpg`, `public/data/elevation.bin` |
| `raw/venv/bin/python scripts/build-tiles.py` | `terrarium/` (downloads what is missing), `bm21600.jpg`, Natural Earth | deletes and rewrites `public/tiles/`, writes `public/textures/satellite.jpg` |
| `node scripts/build-wiki.mjs` | no raw files, network | `src/wiki.json` ([add places](add-places.md)) |

Python package versions are pinned in `scripts/requirements.txt`; `scripts/fetch-raw.sh` installs them into `raw/venv`.

## Sources

| Data | Source | Licence note |
|---|---|---|
| countries, lakes, rivers, ice | Natural Earth | public domain |
| time zones | timezone-boundary-builder | derived from OpenStreetMap, ODbL |
| plates | Peter Bird PB2002, files by H. Ahlenius (github.com/fraxen/tectonicplates) | ODC-By 1.0 |
| relief and depth | terrarium elevation tiles (AWS open data) | attribution required by its contributors |
| satellite picture | NASA Blue Marble | NASA imagery terms |

Verify the licence wording before quoting it in the app.

## After a rebuild

Run `npm test`, then look at every map near and far.
