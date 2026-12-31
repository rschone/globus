# Add places

[Index](../README.md)

1. Add `[name, lat, lon, rank, extra]` under the right kind in `src/places.js`. `extra` is a number (height in metres), a note string (shown instead of the kind), or `'dup'` (a second label for the same thing, not searchable). Rank: see [labels](../features/labels.md).
2. Run `npm test`. `test/data.test.js` checks that the point sits on what it names.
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
