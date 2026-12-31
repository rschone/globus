# Add a map

[Index](../README.md). Contract: [architecture](../architecture.md#module-contracts). Behaviour of existing maps: [maps](../features/maps.md).

1. Add an object to `maps` in `src/maps.js`. Its position is its place in the menu. If it needs controls, overlays or own data, make a module in `src/layers/` like `src/layers/water.js` and import it.
2. Write `draw` with sizes proportional to `W` (line widths as `n * W / 8192`). Use `pathOf`, `water`, `borders` from `src/paint.js` and the `data` argument. Paint the whole canvas, or set `image`.
3. A new `image` also needs tiles of the same name in `public/tiles/index.json` (`scripts/build-tiles.py`). Without them the detail patch is not opaque.
4. Write `text` and `legend()` in plain Czech. Explain every colour.
5. Own data: fetch in `load()` with `import.meta.env.BASE_URL`, cache it.
6. `mount` and `unmount` must mirror each other: overlays, pins, `move` listeners, timers, stage classes.
7. Set `dark: true` for a dark picture.
8. Add a data test if the map has its own data.
9. Check in a browser: switch to and from it quickly, zoom in deep, cross the 180th meridian, visit a pole.
10. Update [maps](../features/maps.md).
