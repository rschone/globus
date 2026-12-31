#!/bin/sh
# Downloads the sources of the map data into raw/ and prepares Python. Skips what is already there.
# Run from the project root; needs curl, unzip, python3 and npm install done. About 600 MB.
set -eu
mkdir -p raw/tiles
get() { [ -s "raw/$1" ] || { echo "$1"; curl -fsSL --retry 3 -o "raw/$1.part" "$2" && mv "raw/$1.part" "raw/$1"; }; }

NE=https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson
for f in ne_50m_admin_0_countries ne_50m_lakes ne_50m_rivers_lake_centerlines ne_50m_glaciated_areas \
  ne_10m_admin_0_countries ne_10m_lakes ne_10m_rivers_lake_centerlines ne_10m_rivers_europe; do
  get "$f.geojson" "$NE/$f.geojson"
done
for f in plates steps boundaries; do
  get "PB2002_$f.json" "https://raw.githubusercontent.com/fraxen/tectonicplates/master/GeoJSON/PB2002_$f.json"
done
get bm21600.jpg https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-topography-bathymetry/december/world.topo.bathy.200412.3x21600x10800.jpg

# The time zone release the app was built with; a newer one may change zone borders.
get tz.zip https://github.com/evansiroky/timezone-boundary-builder/releases/download/2026f/timezones-with-oceans-now.geojson.zip
[ -s raw/combined-with-oceans-now.json ] || unzip -oq raw/tz.zip -d raw
[ -s raw/tz-simple.json ] || NODE_OPTIONS=--max-old-space-size=6000 npx mapshaper raw/combined-with-oceans-now.json \
  -simplify weighted 3% keep-shapes -clean -o raw/tz-simple.json format=geojson

# Whole-world relief at zoom 5; build-tiles.py downloads the closer zooms itself.
if [ "$(find raw/tiles -name '*.png' | wc -l)" -lt 1024 ]; then
  for x in $(seq 0 31); do for y in $(seq 0 31); do
    echo "url=https://s3.amazonaws.com/elevation-tiles-prod/terrarium/5/$x/$y.png"
    echo "output=raw/tiles/$x-$y.png"
  done; done > raw/tiles.cfg
  curl -fsSL --parallel --parallel-max 24 --retry 3 -K raw/tiles.cfg
fi

[ -x raw/venv/bin/python ] || python3 -m venv raw/venv
raw/venv/bin/python -c 'import numpy, PIL' 2>/dev/null || raw/venv/bin/pip install -q -r scripts/requirements.txt
echo "raw/ is ready"
