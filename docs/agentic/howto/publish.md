# Publish

[Index](../README.md)

**Nothing has been published yet. Publishing needs the user's explicit approval.**

`.github/workflows/pages.yml` runs only on manual dispatch: `npm ci`, `npm test`, `npm run build`, upload `dist/`, deploy to GitHub Pages. A push publishes nothing. Keep it manual until the user decides otherwise.

## Before asking for approval

1. `npm test` and `npm run build` pass.
2. `npm run preview` works, all maps and tabs, also zoomed in.
3. Credits and licences of the sources are shown ([roadmap](../roadmap.md), [sources](rebuild-data.md#sources)).
4. `raw/` is not committed.

## Steps after approval

1. Create the GitHub repository (the project may not be under git yet).
2. In the repository settings set Pages source to "GitHub Actions".
3. Push `main`.
4. Open the URL from the workflow run and check that data, textures and tiles load.

The site lives in a subfolder. That works because Vite `base` is `./` and fetches use `import.meta.env.BASE_URL`.
