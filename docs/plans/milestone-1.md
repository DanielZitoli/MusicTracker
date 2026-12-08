 # Milestone 1 plan: Foundation

> Done. Later milestones were reordered after this plan was written (accounts moved from 2 to 6); `docs/SPEC.md` §10 has the current numbers.

**Done when:** importing a real Exportify zip shows all songs in the Song Bank, sortable with selectable columns, and a reload keeps them.

Not in this milestone: sign-in and sync (M2), tagging, filters, search, row selection and undo (M3), moods (M5), playlists (M6).

## Before any code
- Install Node 26 (LTS) with Homebrew.
- Add `.gitignore` (including `.DS_Store`, `node_modules`, `dist`, `.env*`).
- Blank the "Added By" values in `test/fixtures/Liked_Songs.csv` (your Spotify user ID; the app ignores the column).
- Work on a `milestone-1` branch. One commit per step below; nothing is pushed until you ask.

## Dependencies
Already in the spec: Vite, React, TypeScript, MUI, `@fontsource-variable/figtree`, Redux Toolkit, React Router, PapaParse, JSZip, zod, idb-keyval, TanStack Table and Virtual, Vitest.

**Need approval** (not listed in the spec):
- Required companions: `react-redux`, `@emotion/react`, `@emotion/styled`, `@mui/icons-material`, `@vitejs/plugin-react`, type packages
- Lint: `eslint`, `typescript-eslint`, `eslint-plugin-react-hooks`
- Testing: `@testing-library/react`, `jsdom`, `fake-indexeddb`

**Version pin:** TypeScript **6.0**, not the latest 7.0, because `typescript-eslint` only supports versions below 6.1.

## Steps

| # | Step | Check |
|---|---|---|
| 1 | **Scaffold:** Vite + React + strict TypeScript, ESLint, Vitest; `dev`, `build`, `test`, `typecheck`, `lint` scripts | All five scripts run |
| 2 | **Theme and shell:** theme, Figtree, top bar with four pill tabs, `HashRouter`, placeholder pages | Tabs switch in the browser |
| 3 | **Domain types:** `types.ts`, `features.ts`, zod `schema.ts`, `migrate.ts` for the full version 1 library, including the parts later milestones fill | Unit tests: valid and invalid libraries |
| 4 | **Exportify parsing** (tests first) | Your 450 songs parse; `;` artists, "Tyler, The Creator", BOM, lowercase ISRC, local files, missing features, bad rows |
| 5 | **Import merge** (tests first) | Replace, "this replaces X", remove source, same-name files, repeated tracks, kept features, dropped songs, `user` untouched |
| 6 | **Store and local saving:** slices, `LibraryStore` with IndexedDB, load through `migrate()` and zod, per-device table settings | Library survives a reload |
| 7 | **Import screen:** Import Library card (zip or CSV files), preview dialog with the choices from SPEC §6.1, skipped-row report. The other three cards show as "coming later" | Import your real zip |
| 8 | **`<SongTable>` on the Song Bank:** virtualized rows, multi-column sort, show/hide and reorder columns | Smooth with 5,000 generated songs |
| 9 | **Backup:** download and restore `library.json` from a top-bar menu | Download, clear storage, restore |
| 10 | **Final check:** typecheck, lint, tests, walk-through in the browser | The "done when" line above |

## Choices made here
- Default columns: Title, Artist, Album, Date Added, Energy. Year, Duration and the other features start hidden.
- An empty library shows a plain upload area. The guided Exportify walkthrough is M7.
- `mergeImport` also takes the preview choices (replacements and removals): `mergeImport(catalog, parsedSources, choices)`.
- TanStack Table 9 is a recent major version whose API differs from most online examples; work from its current docs.
