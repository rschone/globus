# Roadmap: planned, not built

[Index](README.md)

**None of this exists in the code.** All of it is tested locally before anything is published.

| # | Plan | Notes |
|---|---|---|
| 1 | Tasks a teacher shares by a link | the assignment is encoded in the URL, no login. Treat URL content as untrusted text |
| 2 | Star rating 1 to 5 with an optional private message | readable only by an admin. Login with roles teacher and admin. Supabase, run locally first |
| 3 | Classes joined by a class code and a nickname | no personal data of children |

Ideas from the school syllabus, grades 6 to 9, with data, licences and a suggested order (Czech): [napady-z-uciva.md](../napady-z-uciva.md).

Today the app has no backend, no accounts and stores nothing about its users.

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
