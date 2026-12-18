# Song Psychic

React SPA for tagging a Spotify library (imported from Exportify CSVs) with genres, moods, languages and custom properties, then building smart playlists exported back to Spotify via a TuneMyMusic CSV. Local-first (IndexedDB working copy) with sign-in and cloud sync through Supabase. Built to share with friends.

**Full spec: `docs/SPEC.md`.** Read the relevant sections before starting any feature or milestone. Layout sketches: `docs/sketches/MusicTrackerImages.pdf`.

## Stack
- Vite + React + TypeScript (strict)
- MUI (current major) with the custom theme in `src/app/theme.ts`; font Figtree via `@fontsource-variable/figtree`
- `<SongTable>` built on `@tanstack/react-table` + `@tanstack/react-virtual`, rendered with MUI table components
- Redux Toolkit; React Router (`HashRouter`)
- Supabase (`@supabase/supabase-js`): auth (Google + email magic link, PKCE flow) and library storage
- PapaParse, JSZip, zod; idb-keyval for the IndexedDB cache
- Vitest
- Hosting: Cloudflare Pages
- Analyze tab: react-three-fiber (`three`, `@react-three/fiber`, `@react-three/drei`), lazy-loaded

## Commands
- `npm run dev`: dev server
- `npm run build`: production build
- `npm run test`: Vitest
- `npm run typecheck`: `tsc --noEmit`
- `npm run lint`: ESLint

(Update this list if scripts change.)

## Architecture rules (do not break these)
1. **Catalog and user data are separate.** The library is `{ catalog, user }`. `catalog` (songs, artists, sources) is Spotify's data and is written only by Exportify imports, by removing a source and by restoring a backup. `user` (properties, tags, moods, similarity measures, playlists) is written only by explicit user actions or the tag-CSV import. Imports never touch `user`; other user actions never touch `catalog`. (Loading a library from the cloud or a backup replaces both.)
2. **Store only source-of-truth data.** Playlist contents, mood scores, counts, Date Added, year and filtered rows are derived with memoized selectors (`createSelector`) and never stored.
3. **Tags reference IDs, never labels.** Select options and tree nodes have stable IDs; renaming changes the label only.
4. **Trees are flat lists with `parentId`.** Songs are tagged with the most specific node; filters on a node match its descendants.
5. **Audio features are nullable and catalog-only** (`features: AudioFeatures | null`). Users never enter or override them. Every feature or mood code path must handle `null`.
6. **`src/domain/` is plain TypeScript** with no React, Redux or Supabase imports. Playlist evaluation, feature distance, mood scoring, smooth ordering, tree helpers, import merging and migrations live there and must have unit tests.
7. **All song tables go through `<SongTable>`** (`src/components/SongTable/`). Feature code never imports TanStack Table or Virtual directly.
8. **The library is versioned.** Any change to the `LibraryFile` shape bumps `schemaVersion` and adds a step to `migrate()`. Migration runs on every load (IndexedDB cache, Supabase, `library.json`), not only on file open.
9. **Validate all external input with zod** (Exportify CSVs, LLM tag CSVs, `library.json`, data loaded from Supabase and IndexedDB). Never trust column positions; read headers by name.
10. **Every change to user data is undoable.** Undo history covers the `user` part only, is session-only, and is never persisted or synced. Exportify imports are not undoable (they show a preview instead). Loading a library from the cloud or a backup clears the history.
11. **Persistence goes through `LibraryStore`.** Components and slices never call Supabase or IndexedDB directly. `catalog` and `user` are saved and uploaded separately. Last save wins: no revisions or conflict handling.

## Folder layout
```
src/app/         store, theme, routes, App
src/domain/      types, zod schemas, features, distance, metric, playlistEngine, moods, measures, smoothOrder, tree, importMerge, migrate
src/io/          exportify, tagCsv, tagPrompt, tuneMyMusic, libraryFile
src/sync/        LibraryStore interface, IndexedDB cache, Supabase store, auth
src/store/       slices, undo, selectors
src/components/  SongTable, TagChip, TreeEditor, RuleBuilder, ImportPreviewDialog
src/features/    auth, onboarding, songBank, properties, playlists, analyze
supabase/        SQL migrations (tables, row-level security)
test/fixtures/   sample Exportify CSVs/zip, sample LLM output
```

## Design
- Minimal, bubbly and Google-like:
  - large radii (`borderRadius` 20, pills at 999)
  - flat cards with a light border
  - no uppercase buttons
  - buttons are outlined by default; filled only for the main action or a toggle that is on; text only for Cancel-like buttons and back links
  - generous whitespace
- Put styling in the theme or `sx`. No ad-hoc CSS files and no hard-coded colours outside the theme.

## Workflow
- Work one milestone at a time (see `docs/SPEC.md` §10).
- Before writing up the plan for a milestone, talk through its design decisions with the user, one topic at a time: screens, flows, data rules and edge cases. Record what is decided in `docs/SPEC.md`. Only then propose the plan, then write code.
- Before saying something is done, run typecheck, lint and tests, and fix failures.
- Write domain logic test-first where practical, using fixtures in `test/fixtures/`.
- Keep commits small and focused, one feature or fix per commit.
- Ask before adding a dependency that isn't listed in the spec.
- Never commit secrets. The Supabase URL and anon key are public by design (row-level security protects data); the service-role key never goes in the app or the repo.
