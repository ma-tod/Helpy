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
| `pnpm build`     | Production build in `build/`                                                |
| `pnpm api:types` | Regenerates the API types, run it after API changes (API has to be running) |

- **Texts** live in `messages/en.json` (source) and `messages/de.json`, used as `m.some_key()`.
- **Theme** (colors, fonts, radii): `src/routes/layout.css`.
- **UI components**: `src/lib/components/ui` comes from shadcn-svelte, add more with
  `pnpm dlx shadcn-svelte@latest add <name>`.
- **Configuration**: `API_URL`, see `.env.example`.
