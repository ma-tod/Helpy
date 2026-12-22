# Helpy website

SvelteKit website for Helpy. The browser only talks to the SvelteKit server, which calls the API.

Needs Node.js 24 or newer, pnpm 12 and a running API (see the [main README](../README.md)).

```sh
pnpm install
pnpm dev          # http://localhost:5173
```

| Command          | What it does                                                                |
| ---------------- | --------------------------------------------------------------------------- |
| `pnpm check`     | Type check                                                                  |
| `pnpm lint`      | Prettier and ESLint (`pnpm format` fixes the formatting)                    |
| `pnpm test`      | Unit tests                                                                  |
| `pnpm test:e2e`  | Browser tests with Playwright, see below                                    |
| `pnpm build`     | Production build in `build/`                                                |
| `pnpm api:types` | Regenerates the API types, run it after API changes (API has to be running) |

- **Texts** live in `messages/en.json` (source) and `messages/de.json`, used as `m.some_key()`.
- **Theme** (colors, fonts, radii): `src/routes/layout.css`.
- **UI components**: `src/lib/components/ui` comes from shadcn-svelte, add more with
  `pnpm dlx shadcn-svelte@latest add <name>`.
- **Configuration**: `API_URL`, see `.env.example`.
- **Rate limits**: every call to the API carries the browser's IP as `X-Forwarded-For` (`handleFetch` in
  `src/hooks.server.ts`), so the API can count its limits per person; it believes the header only from this server's
  IP (`TRUSTED_PROXIES` in the root `.env`). Behind a reverse proxy (nginx etc.) the website itself only sees the
  proxy: start it with `ADDRESS_HEADER=X-Forwarded-For XFF_DEPTH=1` (adapter-node), so it takes the browser's IP from
  the proxy's header.
- **Login**: the SvelteKit server keeps the API tokens in httpOnly cookies and loads the account in
  `src/hooks.server.ts`, which also decides who may see which pages (`src/lib/server/guard.ts`).

## Browser tests

`pnpm test:e2e` builds the website and starts it together with the API (port 8100, database
`helpy_e2e`, emptied before every run). Needs a running MongoDB (`DATABASE_URL` from the root
`.env`) and once `pnpm exec playwright install chromium`. If the API's Python isn't `python` on the
`PATH`, point `PYTHON` to it, e.g. `PYTHON=../.venv/Scripts/python.exe` on Windows.
