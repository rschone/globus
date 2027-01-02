# Live game

[Index](../README.md). A teacher hosts a game on a projector, children play it on their own phones or tablets. The published app has it only when the repository variable `LIVE_URL` points to a deployed server ([deploy](../howto/deploy-the-live-game.md), also how to switch it off). For a trial on one computer or a local network see [run locally](../howto/run-the-live-game.md).

## When it shows

Only in `npm run dev`, or in a build with `VITE_LIVE_URL` (the address of the game server; the publish workflow fills it from `LIVE_URL`). In dev the address is `http://<host of the page>:8787` unless the variable is set. Without either there is no button, and a `#hra=` address does nothing.

## Files

| File | Role |
|---|---|
| `src/live/protocol.js` | what client and server agree on: messages, limits, names, Czech error texts. No DOM |
| `src/live/qr.js` | the QR code of the join address (`lean-qr`, MIT, no dependencies), drawn in the page; loaded only by a host |
| `src/live/client.js` | `api` (HTTP) and `connect` (a socket that reconnects). No DOM |
| `src/live/ui.js`, `src/live/ui.css` | sign-in, creating, joining, both lobbies; mounts the game screens once it starts |
| `src/quiz/play.js`, `src/quiz/play-live.js` | the running game of the host and of a child |
| `src/quiz/session.js` | the rules, run by the server ([tasks](tasks.md)) |
| `src/quiz/reach.js` | `shapesFor`: shapes of globe targets, sent with the set, as the server has no map data |
| `server/` | Cloudflare Worker with two Durable Objects: `Lobby` (sign-in, teachers, requests, wrong PINs) and `Game` (one per PIN) |
| `server/src/mail.js` | the only sender of e-mail (Brevo); logs nothing of address, key or answer |

## Flow

1. Teacher: signs in ([below](#who-may-host)) from "Živá hra" on a set or beforehand: e-mail, own key (a 6-digit code in local trial mode). Then then the time per question (as in the set, 20 to 90 s, or no limit) and points for speed (off by default).
2. The lobby fills the window: QR code, PIN, web address, names, removing a child, "Začít". The code holds the app's address with `#hra=<PIN>`, so a scan leads to the nickname; it is not shown at a localhost address. During the game a click on the PIN shows it again.
3. Child: "Připojit se ke hře" on the tab "Úlohy" or the address `#hra=<PIN>`, then the PIN and a name. Nothing else is asked. While a child joins and waits, the map button, switches, tabs and "O aplikaci" are hidden; on an upright phone or a low window (500 px or less) the form takes the whole screen and the globe is only made invisible, so it keeps its size (`body.live-joining`).
4. The server reveals a question when its time is up or every connected child has answered; the host can do it earlier.
5. After the end the host closes the game, which deletes it.

Joining late is allowed until the end. A dropped connection or a reload keeps the place and the points. A taken name gets a number.

## Who may host

The way in for grown-ups is "Přihlášení pro učitele", below the sets on the tab "Úlohy"; "Živá hra" asks for the same sign-in. Signed in, that place shows the role, "Odhlásit" and, for an administrator, "Učitelé".

| Role | Who | Key |
|---|---|---|
| administrator | the addresses in the secret `ADMINS`; can also host | the secret `ADMIN_KEY`, 12 characters or more |
| teacher | added by an administrator in the app, at most 200 | own, made by the server |

- "Učitelé" adds, removes and gives a new key. A key is shown once, with a message ready to pass on; only its hash is kept. A teacher's key is typed with or without dashes, in any case; `ADMIN_KEY` must match exactly. The field says to type the key exactly as written, the same for everybody.
- Removing a teacher or making a new key ends that teacher's sign-ins at once. Running games go on.
- `ADMINS` and `ADMIN_KEY` cannot be changed in the app. Rights are checked on the server at every call.
- A wrong key, an unknown address and a removed teacher look the same. Wrong keys are limited in 10 minutes to 15 for an address from one IP, 20 for an IP and 50 for an address from everywhere; then `too-many` until 10 minutes after the last counted try.
- Under `npm run dev` of `server/` the second step is a 6-digit code shown on the screen; without `ADMINS` everybody who signs in is an administrator.

## Asking for access

1. "Požádat o přístup" on the sign-in form: name (2 to 60 characters) and e-mail, no sign-in. The form says what is kept. A slip such as `gmial.com` is offered for correction and may be ignored (`checkEmail`, `suggestEmail` in `protocol.js`; addresses with accents are refused).
2. The answer is the same for a new address, a teacher, an administrator and one already waiting, so nobody learns who is listed. Nothing is e-mailed at this point. 5 requests an hour from one network, 100 waiting at most.
3. The administrator sees the number on "Učitelé (n)" and, on that screen, approves or refuses. Refusing deletes the request; so does 30 days without an answer.
4. Approving makes the teacher and e-mails the key. The key is then not shown. When mail is not set up or sending fails, the teacher is added all the same and the key is shown once. Adding by hand and "Nový klíč" offer the same sending.

The mail is in Czech: from Glóbus, that access is approved, the app's address (`APP_URL`), how to sign in, the key, that it is personal, and what to do when nobody asked. Plain text and simple HTML with every value escaped. One try, 8 s timeout. At most 50 mails in 24 hours, counted in the `Lobby` before sending (a failed one counts); then the key is shown. Setting it up: [deploy](../howto/deploy-the-live-game.md#e-mailing-keys-optional).

## HTTP

| Call | Answer |
|---|---|
| `POST /auth/start {email}` | `{ok, mail, devCode?}`, or `{ok, mode: 'key', mail}`; `mail` says only whether keys can be e-mailed |
| `POST /requests {email, name}`, no sign-in | `{ok: true, mail}`, `bad-email`, `email-accents`, `bad-teacher-name`, `too-many`, `requests-full` |
| `POST /auth/verify {email, code}` (`code` is the key in key mode) | `{token, expires, role: 'admin'\|'teacher'}` (12 h) |
| `GET /me` with the token | `{role, email?}` or `login` |
| `GET /teachers` (administrator, as all below up to `/games`; else `not-admin`) | `{teachers: [{id, email, name, added, seen}]}`, times in ms, `seen` null = never, `name` may be null |
| `POST /teachers {email, name?, send?}` | `{teacher, key}`, `exists`, `teachers-full` |
| `POST /teachers/<id>/key {send?}` | `{key}` or `no-teacher` |
| `GET /requests` | `{requests: [{id, email, name, added}]}` |
| `POST /requests/<id>/approve` | `{teacher, sent, key?, why?}` or `no-request`; `why` is `mail-off`, `mail-limit` or `mail-failed`; `send: true` above answers the same way. A local server adds `devMail` |
| `DELETE /requests/<id>` | `{ok: true}` or `no-request` |
| `DELETE /teachers/<id>` | `{ok: true}` or `no-teacher` |
| `POST /games` with the token, `{set, shapes, options: {speed, seconds}}` | `{pin, hostKey}`; `seconds` null keeps the set's times, 0 takes the limit away |
| `GET /games/<pin>` | `{open: true}` or `bad-pin` |

Errors are `{error: code}`; the texts are `ERRORS` in `protocol.js`.

## Messages of `/games/<pin>/ws`

Keys never go in an address. The first message says who it is.

| From | Messages |
|---|---|
| host | `{type:'host', key}`, then `{type:'event', event}` with `start`, `clue`, `reveal`, `next`, `adjust`, `leave {id}`, `end`; `{type:'close'}` deletes the game |
| child | `{type:'join', name, key}` or `{type:'rejoin', id, key}`, then events `answer`, `leave`. The child's key is made on the device |
| server | `welcome {role, id?, key?, name?, now}`, `view {view, now}`, `error {code}`, `closed {reason: removed, ended, expired}` |

## What a child's device receives

`view(state, 'player', id)` and nothing more: the set's title, the current question without its answer, the child's own name, answer, points and place, and after the reveal the solution. No names or answers of other children. The host also gets all players and `online`.

A question of type `several` reaches a phone without the number of right options or `line`; how many chose each option is shown to the host only after the reveal. A server older than this type refuses a set that has it, so deploy the server before the app is published.

A question's `show.river` goes to a child's device before the answer only when the text names the river (`namesRiver` in `model.js`; unsure counts as no). Otherwise only the projector highlights it. `view` and `borders` go to every device, and so does `commonView`, the region the whole set lies in ([common view](tasks.md#the-common-view-of-a-set)); the projector and each phone fit it to their own screen.

At the end each child sees the own average in percent; the host sees it for every child ([points](tasks.md#points)). A game stored by a server with another `STATE_VERSION` that already has answers is closed as `expired`, so deploy between lessons.

## What is stored, and for how long

| Where | What | Until |
|---|---|---|
| `Game` | the set, shapes, names, ids, hashed keys, answers, points | "Zavřít hru" or "Zrušit hru", else 24 h after creation |
| `Lobby` | teachers: e-mail, name (may be missing), hash of the key, dates of adding and last sign-in | removed by an administrator |
| `Lobby` | requests for access: e-mail, name, date | approved (the name moves to the teacher), refused, or 30 days old |
| `Lobby` | hashes of codes, tokens, and of addresses and IPs that tried, times of sent codes and wrong keys | codes 10 min, tokens 12 h; an alarm deletes expired rows |
| teacher's tab, `sessionStorage` | `globus-teacher` (token), `globus-live` (PIN and host key) | the tab is closed |
| child's tab, `sessionStorage` | `globus-live` (PIN, id, key, name) | leaving the game, or the tab is closed |

Names and e-mail addresses of teachers and of requests are stored readable, as the administrator has to see them; no address is logged. A mailed key also passes through the mail service, with the address and name. Results are not kept. A deployed server keeps its objects in the EU (`JURISDICTION`) and has Cloudflare's request logs off (`server/wrangler.jsonc`).

## Tests

`test/live-protocol.test.js`, `test/live-client.test.js`, `test/live-server.test.js`, `test/quiz-session.test.js`, `test/quiz-reach.test.js`; `server/simulate.mjs` plays a game over real sockets. The screens have no tests: check them in a browser.
