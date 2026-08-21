# local-task-tracker-pwa

Task Tracker — an offline-first PWA for tracking operational task workflows. All data
lives on the device in IndexedDB; there is no backend, no account, and no encryption.

## Commands

Package manager is **npm** (`package-lock.json` is the only lockfile — do not add others,
Vercel picks its package manager by lockfile).

- `npm run dev` — Vite dev server on port 8443, exposed on the LAN for phone testing
- `npm run build` — regenerates PWA icons via `prebuild`, then `vite build`
- `npm run preview` — serves `dist/`; use this to exercise the service worker
- `npm run typecheck` — `tsc --noEmit`
- `npm run generate:icons` — rewrites the PNG icons from `public/tracker-icon.svg`
- `npm run format` — oxfmt

## Project structure

- `src/main.tsx` — React entrypoint; imports `src/index.css`, mounts `src/App.tsx` into `#root`,
  and calls `navigator.storage.persist()` so IndexedDB survives storage pressure
- `src/App.tsx` — the entire UI: list, detail, create and edit screens plus shared components
- `src/db.ts` — Dexie schema, the `Task` shape, CRUD helpers, and the search index
- `src/useTasks.ts` — `useLiveQuery` hooks that feed the UI from Dexie
- `src/index.css` — global CSS, Tailwind v4 import, theme tokens, safe-area helpers
- `docs/task-tracker-design.md` — the original design brief the UI was built from

## Data layer

Dexie (IndexedDB), database name `TaskTrackerDB`. A task stores the user-entered fields
(`number`, `name`, `job`, `location`, `date`, `misc`, `status`), plus derived and audit data:
`numberKey` (lowercased `number` under a unique index, so numbers are case-insensitively
unique), `searchTokens` (multi-entry index powering search), `createdAt`, `updatedAt`,
`statusChangedAt` and a `history` array of status transitions.

Search intersects token prefix lookups per term (so multiple words behave as AND) and only
falls back to a substring table scan when the indexed lookup finds nothing.

**Changing the stored shape requires a new `db.version(n)`** with an `.upgrade()` that
backfills existing rows and re-tokenizes them — users already have data on their devices.

## Styling

Tailwind CSS v4 via the `@tailwindcss/vite` plugin; no `tailwind.config.js` and no PostCSS
config. `src/index.css` starts with its `@import` statements, then `@theme inline` tokens,
then global CSS. Use Tailwind utility classes in JSX.

The type scale uses CSS absolute-size keywords via arbitrary values (`text-[length:x-large]`,
`text-[length:large]`, `text-[length:medium]`) so text tracks the reader's browser font-size
preference. Layout is mobile-first with a 640px (`sm:`) breakpoint and an 800px max content width.

## PWA

`vite-plugin-pwa` in `autoUpdate` mode generates the manifest and a Workbox service worker at
build time, so there is no registration code in the app and updates install silently.

Icons are generated from `public/tracker-icon.svg` by `scripts/generate-pwa-icons.mjs` (sharp).
The generated PNGs are committed, and `prebuild` regenerates them on every build — if you edit
the SVG, the next build picks it up.

## Code quality

- Use double quotes for strings containing apostrophes, or escape them in single-quoted strings
- Export components as default exports from their module where there is a single component
- Run `npm run typecheck` after changes; the build does not type-check on its own
