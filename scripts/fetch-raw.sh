#!/bin/sh
# Downloads the sources of the map data into raw/ and prepares Python. Skips what is already there.
# Run from the project root; needs curl, unzip, python3 and npm install done. About 1.5 GB.
set -eu
mkdir -p raw/tiles
get() { [ -s "raw/$1" ] || { echo "$1"; curl -fsSL --retry 3 -o "raw/$1.part" "$2" && mv "raw/$1.part" "raw/$1"; }; }

NE=https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson
for f in ne_50m_admin_0_countries ne_50m_lakes ne_50m_rivers_lake_centerlines ne_50m_glaciated_areas \
  ne_10m_admin_0_countries ne_10m_lakes ne_10m_rivers_lake_centerlines ne_10m_rivers_europe \
  ne_10m_geography_regions_polys ne_10m_geography_marine_polys; do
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

# Thematic maps (build-atlas.py).
for f in tmp pre; do get "cru_$f.dat.gz" "https://crudata.uea.ac.uk/cru/data/hrg/tmc/grid_10min_$f.dat.gz"; done
get ecoregions.zip https://storage.googleapis.com/teow2016/Ecoregions2017.zip
[ -s raw/eco/Ecoregions2017.shp ] || unzip -oq raw/ecoregions.zip -d raw/eco
get night.jpg https://assets.science.nasa.gov/content/dam/science/esd/eo/images/imagerecords/144000/144898/BlackMarble_2016_3km.jpg
QUAKES="https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson"
get quakes.json "$QUAKES&starttime=1976-01-01&endtime=2026-01-01&minmagnitude=6.5"
get quakes-great.json "$QUAKES&starttime=1900-01-01&endtime=1976-01-01&minmagnitude=8.3"
for page in $(seq 1 9); do
  get "volcanoes-$page.json" "https://www.ngdc.noaa.gov/hazel/hazard-service/api/v1/volcanolocs?page=$page&itemsPerPage=200"
done
get worldpop.tif https://data.worldpop.org/GIS/Population/Global_2000_2020/2020/0_Mosaicked/ppp_2020_1km_Aggregated.tif

# Rivers that Natural Earth lacks or has only in part, from OpenStreetMap (ODbL) through the Overpass API, chosen by Wikidata id:
# Jizera, Berounka, Lužnice, Otava, Bečva, Opava, Jihlava, Orlice, Mže, Radbuza, Paraguay, Vardar, Ipeľ, Rába, Murrumbidgee,
# Dráva, Tisa, Snake, Němen, Pripjať, Marica.
mkdir -p raw/osm-rivers
osm() {
  [ -s "raw/osm-rivers/$1.json" ] || {
    echo "osm-rivers/$1"
    curl -fsSL --retry 5 --retry-delay 30 -A globus-fetch -o "raw/osm-rivers/$1.part" https://overpass.kumi.systems/api/interpreter \
      --data-urlencode "data=[out:json][timeout:90];($2);out geom;" && mv "raw/osm-rivers/$1.part" "raw/osm-rivers/$1.json"
  }
}
osm rivers 'relation["type"="waterway"]["wikidata"~"^(Q827033|Q854608|Q748872|Q1598984|Q475597|Q704800|Q577026|Q45653|Q1507602|Q179396|Q1503349|Q182138|Q189596|Q279943)$"];relation["type"="waterway"]["name"="Jizera"](49.9,14.5,51,15.5);'
for id in Q171009 Q134350 Q272074 Q5622 Q157042 Q204347; do osm "$id" "relation[\"type\"=\"waterway\"][\"wikidata\"=\"$id\"];"; done

[ -x raw/venv/bin/python ] || python3 -m venv raw/venv
raw/venv/bin/python -c 'import numpy, PIL' 2>/dev/null || raw/venv/bin/pip install -q -r scripts/requirements.txt
echo "raw/ is ready"
