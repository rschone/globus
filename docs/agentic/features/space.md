# Space

[Index](../README.md). Tab "Vesmír". Code: `src/space/`, fetched only when the tab or a scene is opened.

## What the user can do

| Part | Scene | What it shows |
|---|---|---|
| 1 | Den a noc | the Earth lit from where the Sun is, the Sun and the Moon with its phase; rise, set and length of day of a chosen place |
| 1 | Roční období | the Earth on its orbit with a fixed axis, the four turning points, the same beam on Czechia and on the equator |
| 1 | Slunce na obloze | the Sun's arc over a chosen place, on the chosen day and on 21 June and 21 December, with the shadow of a pole |
| 2 | Sluneční soustava | the planets where they are on the date, orbits, a card for the Sun, each planet, the Moon and Pluto |
| 2 | Vznik a budoucnost | nine steps from the cloud to the white dwarf, on a slider |
| 2 | Otázky z vesmíru | three experiments with a guess first: stars of different mass, rocky and gas planets, why planets go round one way |

- `PART2` in `src/space/index.js` hides all three scenes of part 2, so part 1 can go out alone.
- The first four scenes share one clock: date, play and pause, speed, "Dnes". It pauses when a scene is left. With reduced motion "play" is one step.
- The ready set "Vesmír" (`src/quiz/samples.js`) uses the existing question types. It asks about part 1.

## The stage

`src/space/stage.js` draws with the globe's own renderer and canvas: no second WebGL context. `Globe.setView(view)` hands the canvas over and back; while a view is set, the globe ignores pointer, wheel and keys, and `#stage.in-view` hides its labels, scale, legend, rose and map button. The view buttons act on the scene, and "Celá Země" reads "Celý pohled".

- `createStage(globe)` is made anew on every showing of a scene and disposed on leaving it.
- A frame is drawn only after `invalidate()` or while something runs. Call it after every change.
- `userData.radius` of a body places its name above it and hides names behind it; `userData.pick` makes it clickable.
- Names are HTML with `textContent`; of two that would overlap, the one with the lower priority is hidden.

A scene module default-exports `{ id, name, speeds, speed, mount(panel, stage, clock, app), enter, exit }`; `speeds: false` means no time bar. It is listed in `SCENES` in `src/space/index.js`, which draws the switch and the time bar.

## The scales of the solar system

Two switches, for sizes and for distances (`src/space/system-logic.js`). The sentence under them says what the picture shows.

| Sizes | Distances | Drawing |
|---|---|---|
| easy to read | easy to read | sizes enlarged, distances by the square root |
| true | easy to read | bodies in true proportion to each other |
| easy to read | true | distances in true proportion, bodies enlarged less |
| true | true | one unit for both: the bodies are too small to see |

Directions from the Sun are true in every scale. The Moon and Pluto have a card but are not drawn.

## Positions

`src/space/astro.js` is pure. The planets come from JPL's approximate elements, valid 1800 to 2050 (`RANGE`), and the clock is clamped to that. Outside it the numbers still come and drift. The tests name their sources (US Naval Observatory, JPL Horizons) and tolerances.

## Story

"Vznik a budoucnost" is drawn in code, not computed: orbit radii, sizes and the slider's spacing are schematic, and the screen says it is an artist's view. The steps and texts are `STORY` in `src/space/bodies.js`.

## Questions

`src/space/why.js` holds twelve questions with guess, answer, control and what is uncertain. `src/space/questions.js` shows only those that have a scene in `SCENES`: `stars`, `snowline`, `spin`. To add one, write its function there; the list follows.

- The numbers of the pictures are in `src/space/questions-logic.js`. Star sizes, times and the cloud's turning are schematic, and each scene says so.
- The stars run on their own age slider, on a scale where every tenfold is equally long.
- The grain is moved by a slider, not dragged on the disc, as dragging turns the camera.
- What the three scenes draw alike with the other scenes (planets, grains, discs, orbits) is in `src/space/parts.js`.

## Sources of the facts

Texts and numbers are in `src/space/bodies.js`. The sources are not shown on the screen.

- NASA: the [planetary fact sheets](https://nssdc.gsfc.nasa.gov/planetary/factsheet/) and the [Earth fact sheet](https://nssdc.gsfc.nasa.gov/planetary/factsheet/earthfact.html); JPL [physical parameters](https://ssd.jpl.nasa.gov/planets/phys_par.html), [moon discoveries](https://ssd.jpl.nasa.gov/sats/discovery.html) and the [small-body database](https://ssd-api.jpl.nasa.gov/doc/sbdb.html) (Pluto's orbit).
- science.nasa.gov: the facts pages of the Sun, the planets, the Moon and Pluto, the pages on moons, temperatures and stars, and "moon/weather-on-the-moon".
- [Imagine the Universe](https://imagine.gsfc.nasa.gov/science/objects/stars1.html) (supernovae), [Phys.org](https://phys.org/news/2015-02-sun-wont-die-billion-years.html) (the Sun brightening).
- English Wikipedia: the pages of each body, Apsis, Axial tilt, Solar System, Formation and evolution of the Solar System, Type II supernova, Stellar evolution, White dwarf, Planetary nebula, Far side of the Moon.

Where they differ:

| Value | Disagreement |
|---|---|
| moon counts | NASA's fact sheet is older (Jupiter 95, Saturn 274, Uranus 28); the app gives 115, 293 and 29 with the year |
| mean temperature | Mars −65 or −60 °C, Pluto −225 or −229 to −233 °C; the Moon's mean is left out (−20 or −53) |
| red giant | in about 5 billion years, within 4 to 7 |
| supernova | above about 7 or 8 masses of the Sun |

## Sources of the questions

English Wikipedia unless named otherwise.

| Question | Sources |
|---|---|
| stars | Main sequence (mass, radius, temperature, lifetime formula), Stellar evolution, Type II supernova; [Imagine the Universe](https://imagine.gsfc.nasa.gov/science/objects/stars1.html) and its "dwarfs" page; [NASA on stars](https://science.nasa.gov/universe/stars/) |
| snowline | Frost line; NASA [gas giants](https://science.nasa.gov/exoplanets/gas-giant/) and solar system facts |
| spin | Nebular hypothesis, Angular momentum, Formation and evolution of the Solar System; NASA facts on the solar system, Venus and Uranus |
| falling | Orbit, Newton's cannonball, Orbital speed; NASA [Basics of space flight](https://science.nasa.gov/learn/basics-of-space-flight/chapter3-4/) |
| eclipse, moonface | Solar eclipse, Tidal locking; NASA pages on eclipses and tidal locking |
| venus | Venus, Mercury; NASA Venus facts |
| round, craters | Hydrostatic equilibrium, Impact crater; NASA Space Place on round planets and craters |
| weight | Surface gravity and the planet pages; NASA [planet table](https://nssdc.gsfc.nasa.gov/planetary/factsheet/planet_table_ratio.html) |
| light | Speed of light; the distances of `src/space/bodies.js` |
| rings | Rings of Saturn, Roche limit; NASA Saturn facts |

- Disagreements: a supernova from 7 or 8 masses of the Sun, a black hole from about 20 to 25; a red dwarf lives hundreds of billions of years by the formula and up to 14 trillion by NASA; the formula gives the heaviest stars 1 million years, while they are said to live a few million, so 3 million is the floor; the snow line lies at 2.7 to 3.2 au; Jupiter's gravity is 2.4 or 2.5 of the Earth's; the Earth has about 180 or 190 known craters.
- From one source or computed: the lifetime formula, the disc temperature (280 / √au), the ring limit of 2.3 radii, the 65 days of a fall to the Sun.

## Tests

`test/space-astro.test.js`, `test/space-bodies.test.js`, `test/space-system.test.js`, `test/space-questions.test.js`, `test/space-clock.test.js`, `test/space-day.test.js`, `test/space-why.test.js`. The scenes have none: check them in a browser.
