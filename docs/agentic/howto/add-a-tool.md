# Add a tool

[Index](../README.md). Contract: [architecture](../architecture.md#module-contracts).

1. Create a module in `src/tools/` exporting `{id, name, mount, enter, exit, click}`. `src/tools/lines.js` is a compact example.
2. Add it to `tools` in `src/main.js`. It gets a tab by itself.
3. `mount` builds the panel once. Keep state on the object.
4. Draw with `globe.setOverlay('tool', ...)` and `labels.pin('tool', ...)`. Clear both in `exit`.
5. A `move` listener added in `mount` must check `app.tool === this`.
6. Build any user-supplied text with `textContent`.
7. Reuse the classes `chips`, `card`, `hint`, `check`, `field`, `search` from `src/style.css`.
8. Check the tab row still fits ([layout](../features/layout.md)).
9. Add a page under `docs/agentic/features/` and link it from the index.
