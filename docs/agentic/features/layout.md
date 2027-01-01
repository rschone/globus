# Layout and responsiveness

[Index](../README.md). Files: `index.html`, `src/main.js`, `src/icons.js`, `src/style.css`, `src/records.css`, `src/tools/time.css`, `src/menu.js`, `src/rose.js`, `src/layers/grids.css`, `src/layers/water.css`, `src/layers/plates.css`.

## What the user sees

A side panel (heading, text size, map button, checkboxes, tabs) and the globe stage with view buttons, a compass rose, status line, scale bar, coordinate readout, a collapsible legend, a bar for a map's own switch (the month of the temperature map) and a first-visit hint.

## Tabs

Equal columns in one row, an icon above a short label, both from `src/icons.js`. The full name is the `title` and `aria-label`, so the short label has to be part of it.

The running game of [tasks](tasks.md) hides the tabs and the other controls of the panel. Joining a [live game](live.md) does the same, and on an upright phone or a low window covers the globe too.

## Name switches

The button next to "Názvy" opens a popover placed like the map menu (`src/popover.js`, `src/names.js`, [labels](labels.md)). It closes on a tap outside or Escape.

## Text size

Three buttons set `--zoom` on the root, which multiplies the base font, so everything sized in `rem` follows. Remembered as `globus-text` in `localStorage`. On a narrow portrait screen the stage buttons keep their size, or they would run into the rose.

## First-visit hint

Worded for a mouse or a touch screen, low on the stage. Using the panel, the legend or the month bar, or clicking the globe, hides it for this visit. It goes for good after the pupil's first drag or zoom (pointer, wheel, keys, zoom buttons); the app's flights do not count. Remembered as `globus-turned`.

## Showing answers

Tools call `app.reveal(el)` after a deliberate action: it scrolls the panel until `el` is in view or its start is at the top. Never call it while the pupil types or drags, or when a tab is entered.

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
| narrow portrait | globe on top, panel below, heading hidden visually, map button and text size in one row, readout hidden, month bar under the view buttons, scale bar hidden while the legend is open, legend full width, small compass rose top left | media query |
| small stage | legend starts collapsed | `ResizeObserver` in `src/main.js` |
| wide stage | globe shifts left, away from the legend | `Globe.resize` |
| globe size | fits the narrower side of the stage | `Globe.resize` |

## Accessibility already in place

Keyboard control of the globe and tabs, a combobox pattern for search suggestions, a radio group for the map menu and the month switch, visible focus outline, live regions for cards and status, reduced motion respected by flights and current animation, non-colour cues for currents and plate boundaries.

## Constraints and edge cases

- `[hidden]` is forced with `!important`; hide elements with `hidden`.
- The stage gets class `dark` for dark maps. New overlays on the stage need a dark variant.
- Tabs always share one row and get narrower; check after adding one.
- `localStorage` is used inside `try`: storage can be blocked.
- Colours are CSS variables in `:root`; canvas and 3D colours are literals in the modules.

## Tests

None. Check in a browser at desktop, projector and phone portrait sizes.
