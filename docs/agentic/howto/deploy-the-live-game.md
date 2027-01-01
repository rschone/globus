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
| `ADMINS` | e-mail addresses of the administrators, separated by commas |
| `ADMIN_KEY` | their key, at least 12 characters, random. Shorter counts as not set |

### E-mailing keys (optional)

| Secret | Value |
|---|---|
| `MAIL_KEY` | API key of the Brevo account |
| `MAIL_FROM` | a sender address verified in that account: one at an own domain, or a plain mailbox address. Which of the two is not decided |

Without both, nothing is sent and the administrator is shown each key to hand over. In the Brevo account switch click and open tracking off before the first mail: the server does not ask for it, the account may add it by itself. The address of the app written into the mail is `APP_URL` in `server/wrangler.jsonc`. **Sending has never been tried against the real service**: after setting the secrets, add yourself as a teacher with "Poslat klíč e-mailem" and check that the mail arrives, also in spam, and that the key signs in.

Teachers are not secrets: an administrator adds them in the app, each with an own key ([live game](../features/live.md#who-may-host)).

`ORIGINS` and `JURISDICTION` are plain values in `server/wrangler.jsonc`. `DEV_LOGIN` must never be set; `npm run deploy` refuses it.

## Order

All in `server/` unless said otherwise.

1. `npm install`, then `npx wrangler login`.
2. `npm run deploy`. Note the address it prints (`https://globus-live.<subdomain>.workers.dev`). Until the secrets are set, sign-in is off.
3. `npx wrangler secret put ADMINS`, then `npx wrangler secret put ADMIN_KEY`.
4. `node check-deployed.mjs <address>`: every line must say `ok`.
5. `gh variable set LIVE_URL -R rschone/globus --body <address>`.
6. Push and publish the app ([publish](publish.md)).
7. To e-mail keys: `npx wrangler secret put MAIL_KEY`, then `npx wrangler secret put MAIL_FROM` ([above](#e-mailing-keys-optional)).
8. On the published page: sign in as administrator, add a teacher, sign in with that key elsewhere, create a game, join from two devices, play it, close it.

## From the shared key to own keys

Once, for a server that still has `TEACHERS` and `TEACHER_KEY`. The order matters: sign-in is off on a new server without the new secrets.

1. `npx wrangler secret put ADMINS`, then `npx wrangler secret put ADMIN_KEY`.
2. `npm run deploy`, publish the app, `node check-deployed.mjs <address>`.
3. `npx wrangler secret delete TEACHERS`, then `npx wrangler secret delete TEACHER_KEY`.
4. Add the teachers in the app and hand each their key. Earlier sign-ins have ended.

## Own domain

The order of all steps is in [publish](publish.md#own-domain). The server's part, each deploy with the user's approval:

1. Before anything else: `ORIGINS` names the new origins and keeps `https://rschone.github.io`; `npm run deploy`, then `node check-deployed.mjs <address>`.
2. Only when the new address answers over HTTPS: set `APP_URL`, the address written into mails, to it; `npm run deploy`. Change the expected value in `test/live-server.test.js` with it.

## Changes

- Teachers and requests for access: in the app, "Učitelé". A lost or leaked key: "Nový klíč".
- The administrator's key leaked: put `ADMIN_KEY` again. This ends the administrators' sign-ins.
- Stop e-mailing keys: `npx wrangler secret delete MAIL_KEY`.
- A new version of the server: `npm run deploy`, then `check-deployed.mjs`.

## Switch the game off

- On the web: `gh variable delete LIVE_URL -R rschone/globus`, then publish again. The buttons are gone; the server still runs.
- No new games at once: remove the teachers in the app and `npx wrangler secret delete ADMIN_KEY`, which turns sign-in off. Running games go on until closed or 24 h old.
- Everything, stored games included: `npx wrangler delete`. Cannot be undone.
