# Layout and responsiveness

[Index](../README.md). Files: `index.html`, `src/style.css`, `src/records.css`, `src/tools/time.css`, `src/menu.js`, `src/rose.js`, `src/layers/grids.css`, `src/layers/water.css`, `src/layers/plates.css`.

## What the user sees

A side panel (map button, checkboxes, tabs) and the globe stage with view buttons, a compass rose, status line, scale bar, coordinate readout and a collapsible legend.

## Map menu (`src/menu.js`)

- The button shows the current map. It opens a popover with all maps under their `groups` headings, in as many columns as fit, scrolling when too tall.
- The popover is placed at the button, kept inside the window, and closes on a window resize. Browsers without popovers get the same menu through the `hidden` attribute (`src/menu.js`).
- Arrow keys try maps one after another with the menu open; a click or Enter chooses and closes.

## Compass rose (`src/rose.js`)

A fixed picture under the view buttons (top left corner, without the in-between letters, on a narrow portrait screen), hidden by the "Růžice" checkbox. It is true for the middle of the view: `Globe.lookAt` never rolls the camera, so north is up there. Map labels avoid it. If the camera ever rolls, the rose has to turn with it.

## How it adapts

| Condition | Effect | Where |
|---|---|---|
| any size | base font grows with the window, for projectors | `:root` in `src/style.css` |
| narrower window | narrower panel | media query |
| narrow portrait | globe on top, panel below, readout hidden, legend full width, small compass rose top left | media query |
| small stage | legend starts collapsed | `ResizeObserver` in `src/main.js` |
| wide stage | globe shifts left, away from the legend | `Globe.resize` |
| globe size | fits the narrower side of the stage | `Globe.resize` |

## Accessibility already in place

Keyboard control of the globe and tabs, a combobox pattern for search suggestions, a radio group for the map menu and the month switch, visible focus outline, live regions for cards and status, reduced motion respected by flights and current animation, non-colour cues for currents and plate boundaries.

## Constraints and edge cases

- `[hidden]` is forced with `!important`; hide elements with `hidden`.
- The stage gets class `dark` for dark maps. New overlays on the stage need a dark variant.
- Tabs wrap to a second row when they do not fit; check after adding one.
- Colours are CSS variables in `:root`; canvas and 3D colours are literals in the modules.

## Tests

None. Check in a browser at desktop, projector and phone portrait sizes.
