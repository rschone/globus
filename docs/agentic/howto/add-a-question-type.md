# Add a question type

[Index](../README.md). Background: [tasks](../features/tasks.md).

1. `src/quiz/model.js`: add it to `TYPES`, give it `blank`, a check in `checks` (copy known fields only), `cleanAnswer` and `grade`. List in `publicQuestion` only what a pupil may see before the answer.
2. `src/quiz/play.js`: the player's controls, the line with the verdict, the right answer in words, and what the reveal draws on the globe.
3. `src/quiz/build.js`: a row in `KINDS`, its form fields, and an error slot for every field the check can refuse.
4. `src/quiz/make.js` and `src/quiz/samples.js` if it can be filled from app data.
5. Tests in `test/quiz-model.test.js` and `test/quiz-session.test.js`: nothing of the answer is in `view` before the reveal.
6. Old copies of the app refuse a set with an unknown type with a message; they do not skip the question.
