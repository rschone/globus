# Labels

[Index](../README.md)

## What the user can do

Read names on the globe. More appear when zooming in. The "Názvy" checkbox hides map names; pinned ones (poles, the open tool's marks) stay.

## How it works (`src/labels.js`)

- Labels are HTML spans over the canvas, placed by `Labels.layout` on every `move`.
- Map labels come from `map.labels(data)` through `setMap`, sorted by `priority` (higher first), then rank. Earlier ones win a collision.
- Pinned labels come from `pin(id, list)`. They are placed first, ignore rank and the checkbox, and show even when no free position exists, except `quiet` ones (reference names such as "rovník"), which are then left out.
- `avoid(elements)` marks the legend, view buttons, rose, scale bar, month bar and first-visit hint as taken space. It re-measures through a `ResizeObserver` on them and the stage.
- `rank` sets the zoom where a label appears (`LIMIT`): 1 always, higher numbers only closer. Ranks 5 and 6 are for close zooms.
- `later` in `src/maps.js` and `towns` in `src/paint.js` delay cities on maps that are not about them.
- Labels behind the globe are hidden. Overlapping map labels are dropped.

| Field | Effect |
|---|---|
| `kind` | CSS class `k-<kind>` (`quake` is styled in `src/layers/plates.css`); `rank` markers are pushed apart and keep a leader line |
| `priority` | placed before lower ones (plate names) |
| `spots` | further `[lat, lon]` places; the last used, else the first free one |
| `above` | drawn above its point, below when taken (current names) |
| `anchor: 'side'` | placed beside its point, avoiding numbered markers and the left and right edge of the stage |
| `live` | function giving the current text, refreshed periodically |
| `color`, `on`, `onClick` | colour variable, highlighted state, click handler |
| `r` | distance from the centre, used by the pole labels above the surface |

## Constraints and edge cases

- Text is set with `textContent`.
- Width is measured once and cached. Call `remeasure` after anything that changes label size.
- The layer is `aria-hidden` and ignores pointer events, except rank markers.

## Tests

No direct tests. `test/data.test.js` checks that named places sit on what they name.

## Extending

A new kind needs a `.label.k-<kind>` style in `src/style.css` or the layer's CSS, including the `.dark` variant if it has its own background.
