# Globus

A local web app that shows and explains geography on a 3D globe to 6th-graders (11 to 12 years old). Vite, three.js, plain ES modules, no framework. The UI is in Czech.

**Read [docs/agentic/README.md](docs/agentic/README.md) before a change.** It routes you to the page about the function you are changing.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | dev server, opens a browser (`npx vite` does not open one) |
| `npm test` | all tests (`node --test`) |
| `npm run build`, `npm run preview` | build to `dist/`, serve the build |
| `npm run data` | rebuild the vector data from `raw/` ([howto](docs/agentic/howto/rebuild-data.md)) |

## Hard rules

- UI text is Czech, in plain words an 11-year-old understands, without em dashes.
- Never pass text a user typed or a link carried through `innerHTML`. Use `textContent` or the element builder `h` in `src/dom.js`.
- A disputed value in a record list carries a note that says so.
- Asset URLs start with `import.meta.env.BASE_URL`. Vite `base` is `./` so that the build works from any folder, not only from the root of the domain.
- App points are `(lat, lon)`. GeoJSON-style shapes are `[lon, lat]`.
- Publishing needs the user's explicit approval. The publish workflow is started by hand; a push does not run it ([howto](docs/agentic/howto/publish.md)).
- A change that makes a page in `docs/agentic/` false fixes that page too.

## Sandbox facts

- A dev server started inside the Claude Code sandbox does not see file changes and serves stale modules, even with `CHOKIDAR_USEPOLLING`. Restart it, or build and use `vite preview`.
- `window.app` exists only in dev mode. `NODE_ENV=development npx vite build --mode development` gives a build that has it.
- Node's `fetch` needs `NODE_USE_ENV_PROXY=1` in the sandbox.
- The Wikipedia API answers 429 when queried quickly.
