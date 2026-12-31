# Layout and responsiveness

[Index](../README.md). Files: `index.html`, `src/style.css`, `src/records.css`, `src/tools/time.css`, `src/layers/water.css`, `src/layers/plates.css`.

## What the user sees

A side panel (map menu, checkboxes, tabs) and the globe stage with view buttons, status line, scale bar, coordinate readout and a collapsible legend.

## How it adapts

| Condition | Effect | Where |
|---|---|---|
| any size | base font grows with the window, for projectors | `:root` in `src/style.css` |
| narrower window | narrower panel | media query |
| narrow portrait | globe on top, panel below, readout hidden, legend full width | media query |
| small stage | legend starts collapsed | `ResizeObserver` in `src/main.js` |
| wide stage | globe shifts left, away from the legend | `Globe.resize` |
| globe size | fits the narrower side of the stage | `Globe.resize` |

## Accessibility already in place

Keyboard control of the globe and tabs, a combobox pattern for search suggestions, visible focus outline, live regions for cards and status, reduced motion respected by flights and current animation, non-colour cues for currents and plate boundaries.

## Constraints and edge cases

- `[hidden]` is forced with `!important`; hide elements with `hidden`.
- The stage gets class `dark` for dark maps. New overlays on the stage need a dark variant.
- Tabs wrap to a second row when they do not fit; five already do at common widths.
- Colours are CSS variables in `:root`; canvas and 3D colours are literals in the modules.

## Tests

None. Check in a browser at desktop, projector and phone portrait sizes.
