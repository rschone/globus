# Areas on the globe

[Index](../README.md)

A translucent fill with an outline over a whole continent, country, ocean, sea, strait, lake, range, plain, desert, plateau, basin, island or peninsula. Capes and peaks are points only.

## How to use

```js
const data = { ...app.data, areas: await loadAreas() }   // src/areas.js
const area = areaOf(place, data)                          // null: no shape, mark the point only
globe.setOverlay('tool', [...areaFill(area.polys)])       // src/globe.js
const view = areaView(area, frame)                        // frame as fitView takes it
globe.flyTo(view.lat, view.lon, view.altitude)
```

`area.approx` is true for every range, plain, desert, plateau, basin, peninsula, trench and seafloor area: their edge is not a real line everywhere, so the card can say the shape is rough.

## Where the shapes come from

| Kind | Source |
|---|---|
| country | `data.countries` |
| lake | the polygon of `data.lakes` at the listed point; the Caspian Sea and lakes `lakes.json` lacks are in `areas.json` |
| island without its own shape | `data.countries` of the same name |
| continent | Natural Earth 50m countries, dissolved by `CONTINENT` |
| ocean, sea | Natural Earth 10m marine polygons |
| range, plain, desert, plateau, basin, island, peninsula | Natural Earth 10m geography region polygons |

`scripts/build-areas.mjs` writes `public/data/areas.json`. It holds the table from Czech names to source names for the places of `src/places.js`; the names added by `src/places/land.js` and `src/places/water.js` come from the `shapes` each of the two exports. A new name gets an area by adding it to `shapes` and running the script.

The added shapes are drawn more coarsely, which keeps the file under about 1 MB. Islands listed in `COUNTRY_ISLANDS` in the script are a whole country, so they are not stored twice. `SLIVERS` lists source polygons that cover only a scrap of what they are named after (Scotia Sea, Drake Passage, Luzon Strait); those places stay points.

The script also cuts off needles (a ring running out and back within a few km, not in the added shapes, where a long lake would pass for one) and mends rings that cross themselves, which would fill stray wedges.

## Choices a teacher may want to change

- Europe and Asia meet along the Ural mountains, the Ural river, the Caspian Sea, the Kuma-Manych depression, the Black Sea and the Bosporus. Elbrus and the whole Caucasus are in Asia, which matches the note in the mountain records. The Ural mountain crest is a hand-drawn line.
- "Austrálie" as a continent is Australia and Oceania, with western New Guinea and Hawaii.
- The Sinai is in Asia. The Canary Islands and Madeira are in Africa. French Guiana is in South America.
- An ocean includes its marginal seas: the Atlantic includes the Mediterranean and the Black Sea.
- The Mediterranean includes the Adriatic, Aegean, Ionian, Tyrrhenian, Ligurian, Balearic and Alboran seas. The Baltic includes the Gulf of Bothnia.

## Shapes that are only close

| Place | The shape is |
|---|---|
| Šumava | Böhmerwald, which reaches into the Český les and Bavaria |
| Panonská nížina | Alföld, the Great Hungarian Plain |
| Indoganžská nížina | the Ganges Plain, without the Indus part |
| Laplatská nížina | the Pampas |
| Arabská poušť | the Rub' al Khali and An Nafud only |

## Places without a shape

Of the places in `src/places.js`: the Bering Strait; Krkonoše, Tatry, Jeseníky, Beskydy, Orlické hory, Českomoravská vrchovina, Jizerské hory, Český les, Bílé Karpaty, Brdy; Východoevropská rovina, Severoněmecká nížina, Pádská nížina, Polabí, Hornomoravský úval, Dolnomoravský úval, Třeboňská pánev.

Natural Earth has either nothing for them or only a much wider shape (Sudetes for Krkonoše, a Western Carpathians polygon for Tatry, one plain from France to the Urals). The list is also in `test/areas.test.js`.

The geomorphological division of the Czech Republic (AOPK ČR) is not used: [its metadata record](https://metadata.nature.cz/record/basic/F2A91622-4AF9-41E7-B5DE-E4C2A0905C54) says "Copyright (všechna práva vyhrazena)". AOPK's [general page](https://portal23.nature.cz/publik_syst/ctihtmlpage.php?what=1012&nabidka=nadmodul) licenses its open data CC BY 4.0, but the dataset was not in its [open data catalogue](https://gis-aopkcr.opendata.arcgis.com/). Using it needs AOPK's written permission.

## Drawing (`areaFill` in `src/globe.js`)

- The fill is triangles, cut until they follow the sphere (`triangulate` in `src/areas.js`), so it stays sharp at any zoom and needs no texture.
- The fill is faint (opacity 0.18) so the classes of the map stay readable; the outline carries the highlight.
- It is depth-tested and lies below dots, lines and labels.
- The outline skips the cuts along the 180th meridian and at the poles.
- The largest area, the Pacific, takes a few tens of milliseconds to build on a fast laptop.
- `areaView` frames the main part of an area (France without French Guiana) and shows the whole globe when it cannot fit.

## Tests

`test/areas.test.js`: every place of `src/places.js` has a shape or is excepted, every name in `shapes` has one with its point in or by it, points inside and outside the continents, the triangles cover each area.
