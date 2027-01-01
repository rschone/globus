"""Cuts the zoom tiles in public/tiles: relief from terrarium tiles (downloaded to raw/terrarium), satellite from raw/bm21600.jpg.

Run from the project root: raw/venv/bin/python scripts/build-tiles.py
"""
import json
import math
import os
import shutil
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache

import numpy as np
from PIL import Image, ImageDraw

Image.MAX_IMAGE_PIXELS = None
OUT = "public/tiles"
URL = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{}/{}/{}.png"
PX = 1024
# zoom, output tile size in degrees, covered window (west, south, east, north), JPEG quality
TERRAIN = [
    (6, 22.5, (-180, -90, 180, 90), 74),
    (7, 11.25, (-25, 34, 45, 72), 80),
    (8, 5.625, (2, 43, 26, 56), 82),
    (9, 2.8125, (12, 48, 19, 51.2), 82),
]
BASE_PPD = 8192 / 360


def cells(deg, window):
    west, south, east, north = window
    return [(x, y)
            for y in range(int((90 - north) // deg), math.ceil((90 - south) / deg))
            for x in range(int((west + 180) // deg), math.ceil((east + 180) / deg))]


def merc_row(lat, size):
    lat = np.radians(np.clip(lat, -85.05, 85.05))
    return (1 - np.arcsinh(np.tan(lat)) / np.pi) / 2 * size - .5


def centres(z, deg, x, y):
    """Longitudes and latitudes of the pixel centres, with a one pixel margin for the hillshade."""
    step = deg / PX
    i = np.arange(-1, PX + 1) + .5
    return -180 + x * deg + i * step, np.clip(90 - y * deg - i * step, -90, 90)


def sources(z, deg, x, y):
    size = 2 ** z * 256
    lon, lat = centres(z, deg, x, y)
    cols = (lon + 180) / 360 * size - .5
    rows = np.clip(merc_row(lat, size), 0, size - 1)
    tx = range(int(math.floor(cols[0])) // 256, (int(math.floor(cols[-1])) + 1) // 256 + 1)
    ty = range(int(rows.min()) // 256, min(int(rows.max()) + 1, size - 1) // 256 + 1)
    return size, cols, rows, lat, tx, ty


def path(z, x, y):
    return f"raw/terrarium/{z}/{x}-{y}.png"


def download(job):
    z, x, y = job
    target = path(z, x, y)
    for attempt in range(4):
        try:
            with urllib.request.urlopen(URL.format(z, x, y), timeout=60) as r:
                data = r.read()
            with open(target + ".part", "wb") as f:
                f.write(data)
            os.replace(target + ".part", target)
            return
        except OSError:
            if attempt == 3:
                raise


@lru_cache(maxsize=256)
def source(z, x, y):
    a = np.asarray(Image.open(path(z, x, y)).convert("RGB")).astype(np.float32)
    return a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768


def elevation(z, deg, x, y):
    size, cols, rows, lat, tx, ty = sources(z, deg, x, y)
    n = size // 256
    merc = np.block([[source(z, i % n, j) for i in tx] for j in ty])
    c = cols - tx[0] * 256
    r = np.clip(rows - ty[0] * 256, 0, merc.shape[0] - 1)
    c0 = np.clip(np.floor(c).astype(int), 0, merc.shape[1] - 2)
    r0 = np.clip(np.floor(r).astype(int), 0, merc.shape[0] - 2)
    fc = np.clip(c - c0, 0, 1).astype(np.float32)
    fr = np.clip(r - r0, 0, 1).astype(np.float32)[:, None]
    top, bottom = merc[r0], merc[r0 + 1]
    a = top[:, c0] * (1 - fc) + top[:, c0 + 1] * fc
    b = bottom[:, c0] * (1 - fc) + bottom[:, c0 + 1] * fc
    return a * (1 - fr) + b * fr, lat


def rings(file):
    out = []
    for ft in json.load(open(file))["features"]:
        g = ft["geometry"]
        for poly in g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]:
            pts = [np.asarray(r, np.float64)[:, :2] for r in poly]
            out.append((pts[0].min(0), pts[0].max(0), pts))
    return out


def mask(polys, deg, x, y):
    size, ppd = PX + 2, PX / deg
    west, north = -180 + x * deg - 1 / ppd, 90 - y * deg + 1 / ppd
    im = Image.new("1", (size, size))
    d = ImageDraw.Draw(im)
    for lo, hi, poly in polys:
        if hi[0] < west or lo[0] > west + size / ppd or lo[1] > north or hi[1] < north - size / ppd:
            continue
        for i, ring in enumerate(poly):
            d.polygon(((ring - (west, north)) * (ppd, -ppd)).ravel().tolist(), fill=int(i == 0))
    return np.asarray(im)


# Bands and colours are those of scripts/build-terrain.py and the legend in src/maps.js.
LAND = [(200, "#8cc084"), (500, "#d3dd9b"), (1000, "#f3dc95"), (2000, "#e2ac66"), (4000, "#bf7a45"), (1e9, "#8a4b2c")]
SEA = [(200, "#cfeaf5"), (2000, "#a5d3ea"), (4000, "#7ab8db"), (6000, "#4f97c6"), (1e9, "#2c6fa3")]
rgb = lambda h: [int(h[i:i+2], 16) for i in (1, 3, 5)]


def paint(v, bands):
    return np.array([rgb(c) for _, c in bands], np.float32)[np.digitize(v, [b for b, _ in bands[:-1]])]


def render(z, deg, x, y, countries, glaciers):
    elev, lat = elevation(z, deg, x, y)
    deg_lat = lat[:, None]
    fade = np.clip((np.abs(deg_lat) - 84) / 1.05, 0, 1).astype(np.float32)
    elev = elev * (1 - fade) + np.where(deg_lat > 0, -4100, 2835).astype(np.float32) * fade

    inside = mask(countries, deg, x, y)
    land = inside | ((elev > 3) & (np.abs(deg_lat) < 84))
    ice = mask(glaciers, deg, x, y) | (inside & (deg_lat < -60))
    img = np.where(land[..., None], paint(np.maximum(elev, 0), LAND), paint(np.maximum(-np.where(fade > 0, np.maximum(elev, -3900), elev), 0), SEA))
    img[ice] = rgb("#f4f8fb")

    cell = 40075000 / (PX / deg * 360)
    cos = np.maximum(np.cos(np.radians(lat)), .15)[:, None]
    dx = (np.roll(elev, -1, 1) - np.roll(elev, 1, 1)) / (2 * cell * cos)
    dy = np.gradient(elev, axis=0) / cell
    # Finer cells have steeper slopes; damping keeps the shading as strong as on the base texture.
    k = np.where(land, 14, 5) * (BASE_PPD / (PX / deg)) ** .35
    shade = (1 + k * (dx + dy) * .7) / np.sqrt(1 + (k * dx) ** 2 + (k * dy) ** 2)
    img *= np.clip(.55 + .45 * shade, .55, 1.12)[..., None]
    return Image.fromarray(np.clip(img[1:-1, 1:-1], 0, 255).astype(np.uint8))


def save(img, folder, x, y, quality):
    os.makedirs(folder, exist_ok=True)
    img.save(f"{folder}/{x}_{y}.jpg", quality=quality, optimize=True, progressive=True)


def main():
    jobs = set()
    for z, deg, window, _ in TERRAIN:
        os.makedirs(f"raw/terrarium/{z}", exist_ok=True)
        for x, y in cells(deg, window):
            *_, tx, ty = sources(z, deg, x, y)
            jobs.update((z, i % 2 ** z, j) for i in tx for j in ty)
    missing = sorted(j for j in jobs if not os.path.exists(path(*j)))
    print(f"{len(jobs)} source tiles, {len(missing)} to download", flush=True)
    with ThreadPoolExecutor(24) as pool:
        list(pool.map(download, missing))

    for part in ("terrain", "satellite"):
        shutil.rmtree(f"{OUT}/{part}", ignore_errors=True)
    countries = rings("raw/ne_10m_admin_0_countries.geojson")
    glaciers = rings("raw/ne_50m_glaciated_areas.geojson")
    index = {"terrain": [], "satellite": []}
    for z, deg, window, quality in TERRAIN:
        todo = cells(deg, window)
        for x, y in todo:
            save(render(z, deg, x, y, countries, glaciers), f"{OUT}/terrain/{z}", x, y, quality)
        index["terrain"].append({"dir": f"terrain/{z}", "deg": deg, "px": PX, "tiles": [f"{x}_{y}" for x, y in todo]})
        print("terrain", z, len(todo), flush=True)

    bm = Image.open("raw/bm21600.jpg").convert("RGB")
    bm.resize((8192, 4096), Image.LANCZOS).save("public/textures/satellite.jpg", quality=85, optimize=True, progressive=True)
    todo = cells(18, (-180, -90, 180, 90))
    for x, y in todo:
        save(bm.crop((x * 1080, y * 1080, (x + 1) * 1080, (y + 1) * 1080)), f"{OUT}/satellite/0", x, y, 80)
    index["satellite"].append({"dir": "satellite/0", "deg": 18, "px": 1080, "tiles": [f"{x}_{y}" for x, y in todo]})
    # build-atlas.py keeps its own pictures in the same index.
    if os.path.exists(f"{OUT}/index.json"):
        with open(f"{OUT}/index.json") as f:
            index = {**json.load(f), **index}
    with open(f"{OUT}/index.json", "w") as f:
        json.dump(index, f, separators=(",", ":"))


if __name__ == "__main__":
    main()
