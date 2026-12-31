"""Builds public/textures/terrain.jpg and public/data/elevation.bin from terrarium tiles (raw/tiles)."""
import json
import numpy as np
from PIL import Image, ImageDraw

W, H, N = 8192, 4096, 32
Image.MAX_IMAGE_PIXELS = None

merc = np.empty((N * 256, N * 256), np.float32)
for x in range(N):
    for y in range(N):
        a = np.asarray(Image.open(f"raw/tiles/{x}-{y}.png").convert("RGB")).astype(np.float32)
        merc[y*256:(y+1)*256, x*256:(x+1)*256] = a[..., 0]*256 + a[..., 1] + a[..., 2]/256 - 32768

lat = np.radians(90 - (np.arange(H) + .5) * 180 / H)
clipped = np.clip(lat, -np.radians(85.05), np.radians(85.05))
row = (1 - np.arcsinh(np.tan(clipped)) / np.pi) / 2 * merc.shape[0] - .5
r0 = np.clip(np.floor(row).astype(int), 0, merc.shape[0] - 2)
f = np.clip(row - r0, 0, 1)[:, None].astype(np.float32)
elev = merc[r0] * (1 - f) + merc[r0 + 1] * f

# The tiles end at 85 degrees; the caps get one typical value (Arctic basin depth, South Pole altitude).
deg = np.degrees(lat)[:, None]
fade = np.clip((np.abs(deg) - 84) / 1.05, 0, 1).astype(np.float32)
elev = elev * (1 - fade) + np.where(deg > 0, -4100, 2835).astype(np.float32) * fade


def mask(path):
    im = Image.new("1", (W, H))
    d = ImageDraw.Draw(im)
    for ft in json.load(open(path))["features"]:
        g = ft["geometry"]
        for poly in g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]:
            for i, ring in enumerate(poly):
                d.polygon([((p[0]+180)/360*W, (90-p[1])/180*H) for p in ring], fill=int(i == 0))
    return np.asarray(im)


countries = mask("raw/ne_50m_admin_0_countries.geojson")
ice = mask("raw/ne_50m_glaciated_areas.geojson")
land = countries | ((elev > 3) & (np.abs(np.degrees(lat))[:, None] < 84))
ice = ice | (countries & (np.degrees(lat)[:, None] < -60))

# Bands and colours are mirrored by the legend in src/maps.js.
LAND = [(200, "#8cc084"), (500, "#d3dd9b"), (1000, "#f3dc95"), (2000, "#e2ac66"), (4000, "#bf7a45"), (1e9, "#8a4b2c")]
SEA = [(200, "#cfeaf5"), (2000, "#a5d3ea"), (4000, "#7ab8db"), (6000, "#4f97c6"), (1e9, "#2c6fa3")]
rgb = lambda h: [int(h[i:i+2], 16) for i in (1, 3, 5)]


def paint(v, bands):
    return np.array([rgb(c) for _, c in bands], np.float32)[np.digitize(v, [b for b, _ in bands[:-1]])]


# The filled cap keeps the colour band around it, otherwise it shows as a dark disc.
img = np.where(land[..., None], paint(np.maximum(elev, 0), LAND), paint(np.maximum(-np.where(fade > 0, np.maximum(elev, -3900), elev), 0), SEA))
img[ice] = rgb("#f4f8fb")

cell = 40075000 / W
dx = (np.roll(elev, -1, 1) - np.roll(elev, 1, 1)) / (2 * cell * np.maximum(np.cos(lat), .15)[:, None])
dy = np.gradient(elev, axis=0) / cell
k = np.where(land, 14, 5)
shade = (1 + k * (dx + dy) * .7) / np.sqrt(1 + (k * dx) ** 2 + (k * dy) ** 2)
img *= np.clip(.55 + .45 * shade, .55, 1.12)[..., None]
Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save("public/textures/terrain.jpg", quality=86, optimize=True)

small = np.where(land, np.maximum(elev, -430), np.minimum(elev, -1))[:4096, :8192].reshape(1024, 4, 2048, 4).mean((1, 3))
small.astype("<i2").tofile("public/data/elevation.bin")
