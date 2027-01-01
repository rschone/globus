# Publish

[Index](../README.md)

The app is live at https://rschone.github.io/globus/ from the public repository https://github.com/rschone/globus. **Every push and every new version needs the user's explicit approval.**

`.github/workflows/pages.yml` runs only on manual dispatch: `npm ci`, `npm test`, `npm run build`, upload `dist/`, deploy to GitHub Pages. A push publishes nothing. Keep it manual until the user decides otherwise.

The build takes the [live game](../features/live.md) server's address from the repository variable `LIVE_URL`; without it the site has no live game ([deploy](deploy-the-live-game.md)).

## Before asking for approval

1. `npm test` and `npm run build` pass.
2. `npm run preview` works, all maps and tabs, also zoomed in.
3. Credits and licences of the sources are shown ([roadmap](../roadmap.md), [sources](rebuild-data.md#sources)).
4. `raw/` is not committed.

## Steps after approval

1. `git push origin main`.
2. `gh workflow run pages.yml -R rschone/globus`, then `gh run list -R rschone/globus -L 1` for its state.
3. Open the live URL and check that every map, a search and a deep zoom load without errors.

The site lives in a subfolder. That works because Vite `base` is `./` and fetches use `import.meta.env.BASE_URL`.

## Own domain

Planned: `skolniglobus.cz`. It is not set up yet, and the app is at the address above. The build needs no change: `base` is `./`, so it works from the root of a domain as from `/globus/`. Each step needs the user's approval, in this order:

1. Allow the new origins on the game server: `ORIGINS` in `server/wrangler.jsonc`, then deploy ([live game](deploy-the-live-game.md#own-domain)).
2. Verify the domain for the GitHub account (Settings, Pages, "Add a domain"; it asks for a `TXT` record), so that nobody else can claim it.
3. Set the domain in the repository's Settings, Pages, "Custom domain". With the Actions workflow no `CNAME` file is needed.
4. Only then point DNS at GitHub Pages, as [GitHub's guide](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site) says.
5. Wait for the certificate and switch on "Enforce HTTPS".
6. Once the new address answers over HTTPS, change `APP_URL` ([deploy](deploy-the-live-game.md#own-domain)).

Own question sets and sign-ins are kept by the browser for each address, so they do not move to the new one. A set can be carried over by its share link.
