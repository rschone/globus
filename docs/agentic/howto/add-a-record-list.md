# Add a record list

[Index](../README.md). Field rules: [records](../features/records.md#record-list-contract).

1. Add the list to the matching file in `src/records/` (land, water, or people and extremes). A new file must be spread into the default export of `src/records/index.js` and gets its own test.
2. Give a `source` and check every value against it. Where sources disagree, say so in `note`.
3. Order ranked items from rank 1. Set `states: true` for a list of states and `complete: true` only for one that holds everything there is, and add the id to `test/records-view.test.js`.
4. Put each point where the pupil should see it: on land, on the river line, inside the lake. The file's test enforces this, so read it first.
5. Write `keywords` as pupils would ask, without diacritics. If an ending is not stemmed, extend `PLURAL` or `SAME` in `src/records/index.js` and add a case to `test/records.test.js`.
6. For the questions made from it, add its id to the tables in `src/quiz/make.js`: `T` (wording, map, ranks safe to ask; required, `test/quiz-make.test.js` fails without it), `ORDERS` (ordering: direction and the least gap between two values) and `GROUP` or `EACH` (clues). A list left out of the last three gives no ordering or no clues; name one without ordering in the refused list of that test.
7. Run `npm test`.
