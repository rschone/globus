# Add a map

[Index](../README.md). Contract: [architecture](../architecture.md#module-contracts). Behaviour of existing maps: [maps](../features/maps.md).

1. Add an object to `maps` in `src/maps.js`. Set `group` to a key of `groups`; the menu shows maps by group, in array order within one. A new theme is a new `groups` entry. If it needs controls, overlays or own data, make a module in `src/layers/` like `src/layers/water.js` and import it.
   - `labels` returns every name it can show (`named` of `src/paint.js`) and `names` lists the categories on by default ([labels](../features/labels.md#categories)).
2. Write `draw` with sizes proportional to `W` (line widths as `n * W / 8192`). Use `pathOf`, `water`, `borders` from `src/paint.js` and the `data` argument. Paint the whole canvas, or set `image`.
3. A new `image` also needs tiles of the same name in `public/tiles/index.json` (`scripts/build-tiles.py`, or `scripts/build-atlas.py` as for `night`). Without them the detail patch is not opaque. Set `coarse` if the picture is coarser than the drawn maps.
   - A value on a world grid needs no image: add a `classes` picture in `scripts/build-atlas.py` and a map in `src/layers/grids.js`.
4. Write `text` and `legend()` in plain Czech. Explain every colour.
5. Own data: fetch in `load()` with `import.meta.env.BASE_URL`, cache it.
6. A control that changes what `draw` paints calls `app.redraw()`.
7. `mount` and `unmount` must mirror each other: overlays, pins, `move` listeners, timers, stage classes.
8. Set `dark: true` for a dark picture.
9. Add a data test if the map has its own data.
10. Check in a browser: switch to and from it quickly, zoom in deep, cross the 180th meridian, visit a pole.
11. A new source gets a line in `SOURCES` in `src/about.js`.
12. Update [maps](../features/maps.md).
