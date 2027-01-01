# Deploy the live game

[Index](../README.md). Background: [live game](../features/live.md). The app stays on GitHub Pages ([publish](publish.md)); the game server is a Cloudflare Worker from `server/`. **Every deployment and publish needs the user's explicit approval.**

## Who does what

| Step | Who |
|---|---|
| Cloudflare account, `wrangler login`, typing the secrets | the user, in their own terminal |
| Deploy, check, set `LIVE_URL`, publish | after the user's approval |

## Secrets

Set with `wrangler secret put`, which asks for the value. Never write them to a file, a commit or a chat.

| Secret | Value |
|---|---|
| `TEACHERS` | approved e-mail addresses, separated by commas. Without it nobody can sign in |
| `TEACHER_KEY` | one key shared by the teachers, at least 12 characters, random. Shorter counts as not set. Hand it over in person |

`ORIGINS` and `JURISDICTION` are plain values in `server/wrangler.jsonc`. `DEV_LOGIN` must never be set; `npm run deploy` refuses it.

## Order

All in `server/` unless said otherwise.

1. `npm install`, then `npx wrangler login`.
2. `npm run deploy`. Note the address it prints (`https://globus-live.<subdomain>.workers.dev`). Until the secrets are set, sign-in is off.
3. `npx wrangler secret put TEACHERS`, then `npx wrangler secret put TEACHER_KEY`.
4. `node check-deployed.mjs <address>`: every line must say `ok`, and the first one `by TEACHER_KEY`.
5. `gh variable set LIVE_URL -R rschone/globus --body <address>`.
6. Push and publish the app ([publish](publish.md)).
7. On the published page: sign in, create a game, join from two other devices, play it, close it.

## Changes

- Another teacher, or one fewer: put `TEACHERS` again. A removed one cannot create games any more.
- The key leaked: put `TEACHER_KEY` again. Sign-ins made with the old one last up to 12 h; remove the address from `TEACHERS` to end one.
- A new version of the server: `npm run deploy`, then step 4.

## Switch the game off

- On the web: `gh variable delete LIVE_URL -R rschone/globus`, then publish again. The buttons are gone; the server still runs.
- No new games at once: `npx wrangler secret delete TEACHERS`. Running games go on until closed or 24 h old.
- Everything, stored games included: `npx wrangler delete`. Cannot be undone.
