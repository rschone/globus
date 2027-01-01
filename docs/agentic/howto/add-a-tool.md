# Add a tool

[Index](../README.md). Contract: [architecture](../architecture.md#module-contracts).

1. Create a module in `src/tools/` exporting `{id, name, mount, enter, exit, click}`. `src/tools/lines.js` is a compact example.
2. Add it to `tools` in `src/main.js`. Add its icon and short label (part of `name`) under its id in `src/icons.js`; start-up fails without it.
3. `mount` builds the panel once. Keep state on the object. Call `app.reveal(el)` after an action that puts an answer in `el`.
4. Draw with `globe.setOverlay('tool', ...)` and `labels.pin('tool', ...)`. Clear both in `exit`.
5. A `move` listener added in `mount` must check `app.tool === this`.
6. Build any user-supplied text with `textContent`.
7. Reuse the classes `chips`, `card`, `hint`, `check`, `field`, `search` from `src/style.css`.
8. Need to search places by name? Use `Combo`, `placeIndex` and `searchPlaces` from `src/combo.js`; `src/tools/time.js` shows two inputs side by side.
9. Put calculations in a module without DOM, as `src/timediff.js` does, and test them.
10. Check the tab row at desktop and phone width ([layout](../features/layout.md)).
11. Add a page under `docs/agentic/features/` and link it from the index.
