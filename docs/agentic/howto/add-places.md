# Add places

[Index](../README.md)

1. Add `[name, lat, lon, rank, extra]` under the right kind.
   - Most names: `src/places/settlements.js`, `src/places/land.js` or `src/places/water.js`. `extra` is an object `{note, height, depth, pop, capital, spots}`, all optional.
   - `src/places.js` holds the places whose position and shape the tests check against the map data. There `extra` is a number (height in metres), a note string (shown instead of the kind), or `'dup'` (a second label for the same thing, not searchable).
   - A name already used by the same family of kinds (`FAMILY` in `src/places.js`) is left out of the merge. The capitals among the cities of `src/places.js` are `capitals` in `src/places/settlements.js`.
   - Rank: see [labels](../features/labels.md).
2. Run `npm test`. `test/names.test.js` checks coordinates, ranks and duplicates, `test/data.test.js` that the places of `src/places.js` sit on what they name.
3. Update the Wikipedia links (needs network):

   ```shell
   node scripts/build-wiki.mjs                       # normal machine
   NODE_USE_ENV_PROXY=1 node scripts/build-wiki.mjs  # Claude Code sandbox
   ```

4. Read the printed list. `CHYBÍ` means no article was accepted. Check the others that were redirected or have no coordinates.
5. Fix an ambiguous one in `scripts/wiki-fixed.json`: `"kind:name": ["Exact title"]`. A fixed title skips the distance check, so open it. An empty array means "never link".
6. Rerun. Known entries in `src/wiki.json` are kept: delete a wrong entry before rerunning.
7. Add a surprising case to `test/wiki.test.js`.

Notes: the script skips disambiguation pages and articles whose coordinates are far from the place. It waits between requests because the API answers 429 when queried quickly. It reads countries from `public/data/countries.json`, so run it after a data rebuild.
