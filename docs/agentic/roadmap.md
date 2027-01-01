# Roadmap: planned, not built

[Index](README.md)

**None of this exists in the code.** All of it is tested locally before anything is published.

| # | Plan | Notes |
|---|---|---|
| 1 | Live game: code, nicknames, pupils' own phones | next. Needs a server; the game state and `view` are ready ([tasks](features/tasks.md#live-game-later)) |
| 2 | Star rating 1 to 5 with an optional private message | readable only by an admin. Login with roles teacher and admin. Supabase, run locally first |
| 3 | Classes joined by a class code and a nickname | no personal data of children |

Ideas from the school syllabus, grades 6 to 9, with data, licences and a suggested order (Czech): [napady-z-uciva.md](../napady-z-uciva.md).

Smaller steps for tasks, before or beside the above: add a found place to a set straight from its card, and make a whole set from a theme and a number of questions.

Tasks shared by a link are built, with ordering and guessing by clues among the question types ([tasks](features/tasks.md)).

Today the app has no backend and no accounts. Question sets and an unfinished game stay in the user's browser; nothing is sent anywhere.

## Before the first showing

The app is still being tuned and nobody reviews it yet. Open points for a later review by a teacher:

| Open point | Page |
|---|---|
| where Europe ends and Asia begins, and so where Elbrus lies | [areas](features/areas.md), [records](features/records.md) |
| "Austrálie" as a continent includes Oceania | [areas](features/areas.md) |
| an ocean includes its marginal seas | [areas](features/areas.md) |
| borders that follow who holds the land, other than Crimea: Northern Cyprus, Somaliland, Western Sahara | [rebuild the data](howto/rebuild-data.md) |
| names of the natural landscapes | [maps](features/maps.md) |
| wording of the exceptions in the time tab | [time difference](features/time-difference.md) |

Also open:

- Not tried on a real phone ([layout](features/layout.md)).
- The small Czech ranges and lowlands have no shape ([areas](features/areas.md)).
