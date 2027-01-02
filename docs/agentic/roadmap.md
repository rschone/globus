# Roadmap: planned, not built

[Index](README.md)

**None of this exists in the code**, except where a row says so. All of it is tested locally before anything is published.

| # | Plan | Notes |
|---|---|---|
| 1 | Sign-in to the live game by an e-mailed code | the [live game](features/live.md) is built, with a key per teacher instead; what is open is below |
| 2 | Star rating 1 to 5 with an optional private message | readable only by an admin, who signs in. Run locally first |
| 3 | Classes joined by a class code and a nickname | no personal data of children |
| 4 | A detailed map of Czechia: regions, towns, rivers, ranges | today's data are a world map's; check data and licences first |

Ideas from the school syllabus, grades 6 to 9, with data, licences and a suggested order (Czech): [napady-z-uciva.md](../napady-z-uciva.md).

In the "Vesmír" tab day and night, seasons and the Sun in the sky are published. The solar system and the first "Otázky z vesmíru" are in the code, switched off by `PART2` while they are being finished ([space](features/space.md)). Next in the order proposed in the ideas: distance and scale with "Proč mapa klame".

Tasks shared by a link are built, with ordering and guessing by clues among the question types ([tasks](features/tasks.md)).

Apart from the live game, the published app has no backend and no accounts. Question sets and an unfinished game stay in the user's browser; nothing is sent anywhere.

## The live game

Decided:

- Only teachers added by an administrator host.
- Results are not kept until classes exist.
- Points for speed are off by default.

Open:

- E-mailing keys: built for Brevo, never tried against the real service. An own domain or a plain mailbox address as the sender is not decided.
- A data processing agreement.
- What teachers are told about their stored name and e-mail address, beyond the one sentence on the request form.
- A try in a real school network.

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
