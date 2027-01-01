# Meridians and parallels

[Index](../README.md). Tab "Poledníky a rovnoběžky". Code: `src/tools/lines.js`.

## What the user can do

Choose parallel or meridian, then set the degree by typing, a slider, chips with important lines, or a click on the globe. A card explains the line, gives its length or solar time difference, and lists the countries it crosses.

## How it works

- `setAxis` switches texts, ranges and chips. `set(value, options)` draws the line and the dashed reference line (equator or prime meridian), pins names, flies, and writes the card.
- The country list comes from `data.onParallel` or `data.onMeridian`, after a short delay so dragging the slider stays smooth.
- After a chip, a globe click, Enter or the hemisphere choice, the card is scrolled into view once the country list is in. Typing and the slider do not scroll.
- The turned-on grid is a separate overlay in `src/main.js`.

## Constraints and edge cases

- -180 is shown as 180. A parallel at 90 is a single point.
- Countries are found by sampling points along the line. A very small country can be missed.
- A click rounds to a whole degree.
- The last value of each axis is remembered while the page is open.
- The colours `LAT` and `LON` are exported and reused by find a place.

## Tests

`test/data.test.js` (countries on lines), `test/geo.test.js` (formatting). No UI tests.

## Extending

Important lines are `NAMED`, axis texts are `TEXT`.
