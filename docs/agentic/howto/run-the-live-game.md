# Run the live game locally

[Index](../README.md). Background: [live game](../features/live.md). For the real server see [deploy](deploy-the-live-game.md).

1. Once: `cd server && npm install`.
2. Server, in `server/`: `ADMINS=admin@example.com npm run dev` (port 8787, `-- --port N` changes it). It listens on this computer only. Without `ADMINS` everybody who signs in is an administrator.
3. App, in the root, in a second terminal: `npm run dev`.
4. For phones on the same network, instead: `ADMINS=admin@example.com npm run dev -- --lan` in `server/` and `npx vite --host` in the root. Open the computer's network address on the projector too, as the lobby shows the address it was opened at. With `--lan` and no `ADMINS`, anyone on the network is an administrator.
5. On a set press "Živá hra", or sign in below the sets. The code is on the screen; no e-mail is sent.
6. "Požádat o přístup" on the sign-in form leaves a request; approve it as administrator under "Učitelé".

- `DEV_LOGIN` is set by `server/dev.mjs` only. Never set it on a deployment.
- Five codes per address in 10 minutes; then wait, or start the server with an empty state.
- `dev.mjs` allows the app's usual ports as origins; another one needs `ORIGINS=http://host:port`.
- No mail leaves a local server. A fake stands in and the app shows the text of the mail. `DEV_MAIL=off npm run dev` plays a server without mail, `DEV_MAIL=fail` a failed send.
- A server on another port than 8787 needs `VITE_LIVE_URL=http://host:port` for the app.
- `node simulate.mjs` in `server/` plays a whole game with 30 children.
