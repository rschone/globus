# Publish

[Index](../README.md)

The app is live at https://skolniglobus.cz/ from the public repository https://github.com/rschone/globus; https://rschone.github.io/globus/ redirects there. **Every push and every new version needs the user's explicit approval.**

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

The build works from the root of a domain and from a subfolder, because Vite `base` is `./` and fetches use `import.meta.env.BASE_URL`.

## Own domain

`skolniglobus.cz` is set in the repository's Settings, Pages, "Custom domain" and verified for the GitHub account (Settings, Pages, "Add a domain", a `TXT` record). With the Actions workflow no `CNAME` file is needed.

DNS is at the registrar WEDOS:

| Name | Records |
|---|---|
| `skolniglobus.cz` | GitHub Pages' four `A` and four `AAAA` records ([GitHub's guide](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site)) |
| `www` | `CNAME` to `rschone.github.io` |
| wildcard (`*`) | still points to WEDOS's parking page |

The server's side of the domain is in [deploy the live game](deploy-the-live-game.md#own-domain). The browser keeps own question sets and sign-ins for each address separately; a set is carried over by its share link.
