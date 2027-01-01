# Time difference

[Index](../README.md). Tab "Časový rozdíl". Calculation: `src/timediff.js` (pure, tested). Panel and globe: `src/tools/time.js`, `src/tools/time.css`.

## What the user can do

- Choose place A and B by name, coordinates, a globe click or a ready-made pair. A click sets the outlined field, then the other one is next.
- Keep the current time, or set a date and time by the clocks at A.
- Read the answer and two clock faces with day or night, then the calculation in five steps. Choosing places or a time with a button scrolls the result into view; typing a date does not.
- Click a part of the year with a different difference and recalculate for it.

## The steps

Each place first gets its own chain that ends with a concrete offset from UTC; only then are the two compared.

| Step | Shows | From |
|---|---|---|
| 1, 2: chain of A and of B | meridian: longitude : 15, rounded | `placeTime().byMeridian` |
| | agreed zone, how it departs from the meridian, exceptions | `standard`, `notes` |
| | hemisphere and season on that day; none in the tropics | `season` |
| | whether that day falls in summer time, and why | `summer`, `changes` |
| | the sum as UTC offset, checked against the UTC clock of that moment | `offset` |
| 3 | offset B minus offset A on a number line | `offset` |
| 4 | clock at A plus the difference, with midnight crossings | `addHours` |
| 5 | parts of the year with different results | `periods` |

On the globe: both meridians, and the equator between them with a tick every 15 degrees from A. The equator part never crosses the 180th meridian, so it matches the sign of the offsets.

## Constraints and edge cases

- Offsets come from the browser's `Intl`; an old browser can have old rules.
- Bundled zones are merged by the rules valid from the data release on. Dates are therefore limited to this year and the next.
- Because of the merging a zone id does not name the country. `NOTES` match the Czech country name, plus the offset or zone. Tiny islands have no outline and match by zone only.
- Seasons use fixed dates (20 March, 21 June, 23 September, 21 December); the real ones move by a day or so.
- `toInstant` marks a local time skipped in spring (`gap`) or repeated in autumn (`twice`); the panel says so.
- Standard time is the lower of the January and July offsets.
- The north pole has no zone in the data and uses UTC.
- `periods` leaves out stretches under a day, when both places change on the same day.
- For a country the marked point counts. A note appears when at least 3 % of its area has another time.
- Live city clocks on the time zone map always show the present, not the chosen date.

## Tests

`test/timediff.test.js`: offsets of typical and exceptional places, clock changes, both odd hours, midnight, and that the steps equal the real clock. No UI tests.

## Extending

A new exception is a row in `NOTES` with a point in the test. Ready-made pairs are `PAIRS`.
