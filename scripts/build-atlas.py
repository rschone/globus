"""Prepares the thematic maps: temperature, rain, population, biomes, earthquakes with volcanoes, night lights.

Run from the project root: raw/venv/bin/python scripts/build-atlas.py [part ...]
Parts: climate people biomes quakes night. All of them without an argument.
The part `cities` writes only the values of cities (climate includes it) and leaves the pictures alone.
"""
import gzip
import json
import os
import subprocess
import sys

import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
OUT = "public/data/atlas"
# Lower bounds of the classes; the colours are in src/layers/grids.js in the same order.
TEMPERATURE = [-30, -20, -10, 0, 10, 20, 30]
RAIN = [100, 250, 500, 1000, 2000]
PEOPLE = [1, 10, 50, 200, 1000]
NOTHING = 255


def dump(name, value):
    with open(f"{OUT}/{name}", "w") as f:
        json.dump(value, f, separators=(",", ":"), ensure_ascii=False)


def spread(grid, steps):
    """Carries values a few cells over the coast, so that the sharp coastline can cut them."""
    for _ in range(steps):
        known = ~np.isnan(grid)
        total = np.zeros_like(grid)
        count = np.zeros_like(grid)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                near = np.roll(grid, (dy, dx), (0, 1))
                ok = np.roll(known, (dy, dx), (0, 1))
                total += np.where(ok, near, 0)
                count += ok
        grid = np.where(known, grid, np.where(count > 0, total / np.maximum(count, 1), np.nan))
    return grid


def classes(name, grid, bounds, scale=1):
    """Saves the class of every cell as a grey picture; `scale` smooths the borders between classes."""
    empty = np.isnan(grid)
    if scale > 1:
        size = (grid.shape[1] * scale, grid.shape[0] * scale)
        filled = np.where(empty, np.nanmean(grid), grid).astype(np.float32)
        grid = np.asarray(Image.fromarray(filled).resize(size, Image.BICUBIC))
        empty = np.asarray(Image.fromarray(empty.astype(np.uint8)).resize(size, Image.NEAREST)) > 0
    out = np.digitize(grid, bounds).astype(np.uint8)
    out[empty] = NOTHING
    Image.fromarray(out).save(f"{OUT}/{name}.png", optimize=True)
    print(name, out.shape, os.path.getsize(f"{OUT}/{name}.png") // 1024, "kB")


def cru(name):
    """CRU CL 2.0: latitude, longitude, twelve months, on a 10 minute grid over land without Antarctica."""
    with gzip.open(f"raw/cru_{name}.dat.gz", "rt") as f:
        rows = np.array([line.split()[:14] for line in f], np.float32)
    grid = np.full((12, 1080, 2160), np.nan, np.float32)
    y = np.round((90 - rows[:, 0]) * 6 - .5).astype(int)
    x = np.round((rows[:, 1] + 180) * 6 - .5).astype(int) % 2160
    grid[:, y, x] = rows[:, 2:].T
    return grid


def cities():
    code = "import('./src/places.js').then(m=>console.log(JSON.stringify(m.places.filter(p=>p.kind==='city').map(p=>[p.name,p.lat,p.lon]))))"
    return json.loads(subprocess.check_output(["node", "-e", code]))


def grids():
    temperature, rain = cru("tmp"), cru("pre").sum(0)
    return [spread(g, 6) for g in (temperature[0], temperature[6], rain)]


def climate():
    january, july, rain = grids()
    classes("january", january, TEMPERATURE, 2)
    classes("july", july, TEMPERATURE, 2)
    classes("rain", rain, RAIN, 2)
    city_climate(january, july, rain)


def city_climate(january=None, july=None, rain=None):
    if january is None:
        january, july, rain = grids()
    out = {}
    for name, lat, lon in cities():
        at = int((90 - lat) * 6), int((lon + 180) * 6)
        if not np.isnan(january[at]):
            # Under mountains one cell says little about the city itself: its neighbours differ too much, so no number.
            around = tuple(slice(max(i - 1, 0), i + 2) for i in at)
            even = np.nanmax(rain[around]) <= 1.6 * np.nanmin(rain[around]) + 50
            level = all(np.nanmax(g[around]) - np.nanmin(g[around]) <= 5 for g in (january, july))
            out[name] = [round(float(january[at])) if level else None, round(float(july[at])) if level else None, round(float(rain[at]) / 10) * 10 if even else None]
    dump("cities.json", out)
    print(len(out), "cities; no temperature:", [n for n, v in out.items() if v[0] is None], "no rain:", [n for n, v in out.items() if v[2] is None])


def people():
    """WorldPop 2020: people per 30 arc second cell, summed to 5 minutes and divided by the area."""
    im = Image.open("raw/worldpop.tif")
    west, north = im.tag_v2[33922][3:5]
    step = im.tag_v2[33550][0]
    sums = np.zeros((2160, 4320), np.float64)
    cols = ((west + 180 + (np.arange(im.width) + .5) * step) * 12).astype(int) % 4320
    for top in range(0, im.height, 512):
        block = np.asarray(im.crop((0, top, im.width, min(top + 512, im.height)))).astype(np.float64)
        block[~(block > 0)] = 0
        rows = ((90 - north + (top + np.arange(len(block)) + .5) * step) * 12).astype(int)
        np.add.at(sums, rows, np.stack([np.bincount(cols, r, 4320) for r in block]))
    print("people", round(sums.sum() / 1e9, 2), "billion")
    lat = np.radians(90 - (np.arange(2160) + .5) / 12)
    density = sums / ((111.2 / 12) ** 2 * np.cos(lat))[:, None]
    classes("people", density.astype(np.float32), PEOPLE)


# Fourteen biomes of the source in twelve groups; names and colours are in src/layers/biomes.js.
BIOMES = {1: "rainforest", 14: "rainforest", 2: "monsoon", 3: "monsoon", 7: "savanna", 9: "wetland", 13: "desert", 12: "mediterranean",
          8: "steppe", 4: "temperate", 5: "temperate", 6: "taiga", 11: "tundra", 10: "alpine", 99: "ice"}


def biomes():
    lookup = json.dumps({str(k): v for k, v in BIOMES.items()})
    subprocess.check_call([
        "npx", "mapshaper-xl", "8gb", "raw/eco/Ecoregions2017.shp",
        "-each", f"g = ECO_ID < 1 || BIOME_NAME == 'N/A' ? 'ice' : ({lookup})[BIOME_NUM]",
        "-dissolve", "g", "-simplify", "weighted", "interval=3500", "keep-shapes", "-filter-islands", "min-area=60km2", "-clean",
        "-o", "raw/biomes.geojson", "format=geojson", "precision=0.01"])
    with open("raw/biomes.geojson") as f:
        features = json.load(f)["features"]
    out = []
    for f in features:
        g = f["geometry"]
        out.append({"id": f["properties"]["g"], "polys": g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]})
    dump("biomes.json", out)
    print([b["id"] for b in out], os.path.getsize(f"{OUT}/biomes.json") // 1024, "kB")


def quakes():
    events = []
    for name in ("quakes-great", "quakes"):
        with open(f"raw/{name}.json") as f:
            for e in json.load(f)["features"]:
                lon, lat, depth = e["geometry"]["coordinates"]
                year = int(np.datetime64(e["properties"]["time"], "ms").astype("datetime64[Y]").astype(int) + 1970)
                events.append([round(lon, 1), round(lat, 1), round(depth or 0), round(e["properties"]["mag"], 1), year])
    events.sort(key=lambda e: e[3])
    volcanoes = set()
    for page in range(1, 10):
        with open(f"raw/volcanoes-{page}.json") as f:
            # D1 to D3: the last known eruption came after 1800.
            volcanoes.update((round(v["longitude"], 1), round(v["latitude"], 1)) for v in json.load(f)["items"] if v.get("timeErupt") in ("D1", "D2", "D3"))
    dump("quakes.json", {"quakes": events, "volcanoes": sorted(volcanoes)})
    print(len(events), "earthquakes", len(volcanoes), "volcanoes")


def night():
    im = Image.open("raw/night.jpg").convert("RGB")
    im.resize((8192, 4096), Image.LANCZOS).save("public/textures/night.jpg", quality=82, optimize=True, progressive=True)
    side = im.width // 10
    os.makedirs("public/tiles/night/0", exist_ok=True)
    names = [(x, y) for y in range(5) for x in range(10)]
    for x, y in names:
        im.crop((x * side, y * side, (x + 1) * side, (y + 1) * side)).save(f"public/tiles/night/0/{x}_{y}.jpg", quality=80, optimize=True, progressive=True)
    with open("public/tiles/index.json") as f:
        index = json.load(f)
    index["night"] = [{"dir": "night/0", "deg": 36, "px": side, "tiles": [f"{x}_{y}" for x, y in names]}]
    with open("public/tiles/index.json", "w") as f:
        json.dump(index, f, separators=(",", ":"))
    print("night", im.size)


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for part in sys.argv[1:] or ["climate", "people", "biomes", "quakes", "night"]:
        {"climate": climate, "cities": city_climate, "people": people, "biomes": biomes, "quakes": quakes, "night": night}[part]()
