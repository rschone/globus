# Add a question type

[Index](../README.md). Background: [tasks](../features/tasks.md).

1. `src/quiz/model.js`: add it to `TYPES`, give it `blank`, a check in `checks` (copy known fields only), `cleanAnswer` and `grade`. The common fields `view`, `show` and `borders` are checked for every type in `extras`. List in `publicQuestion` only what a pupil may see before the answer. Where something is stored in a list, its position must tell nothing: store it mixed. What the players share during a question (as uncovered clues) is state and an event in `src/quiz/session.js`.
2. `src/quiz/play.js`: the player's controls, the line with the verdict, the right answer in words, and what the reveal draws on the globe.
3. `src/quiz/build.js`: a row in `KINDS`, its form fields, an error slot for every field the check can refuse, the keys of its inputs in `use` (or the field complains too early), and what `draw` shows on the globe.
4. `src/quiz/make.js` and `src/quiz/samples.js` if it can be filled from app data; `compose.js` for its share in a set.
5. Also: the answer check of `src/live/protocol.js`, `play-live.js` for the phone and the projector, `answerOf` in `src/tools/tasks.js`, and a question of the type in `server/simulate.mjs`.
6. Tests in `test/quiz-model.test.js` and `test/quiz-session.test.js`: nothing of the answer is in `view` before the reveal.
7. Old copies of the app refuse a set with an unknown type with a message; they do not skip the question. The same holds for the deployed server, so deploy it first.
