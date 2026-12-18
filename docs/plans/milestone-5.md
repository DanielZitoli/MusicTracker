# Milestone 5 plan: Smart playlists and export

**Done when:** you can see your sources, make a smart playlist from rows of rules, fine-tune it by adding and removing songs by hand, order it, export the ones you pick as a TuneMyMusic CSV, and undo any of it.

The design is settled in `docs/SPEC.md`: §3 (Playlists tab, playlist page, Song Bank), §4 (Sources, Smart playlists) and §6.4 (export). This plan only says how it gets built. Not in this milestone: smooth ordering (M8) and accounts (M6).

## Before any code
- Work on the `milestone-5` branch. One commit per step below, and nothing is pushed until you ask.
- The first commit is the spec changes from the design talk.
- No new dependencies.
- The saved library changes slightly: a condition can carry an "or untagged" flag. `schemaVersion` goes from 4 to 5 with a step that changes no data (no playlists exist yet). Rules are now rows that are OR'd, with pills AND'd inside a row; the Song Bank filter is one such row.

## Steps

| # | Step | Check |
|---|---|---|
| 1 | **Rule engine** (tests first): a pill is one condition, with `orUntagged`. A row matches when all its pills do; a playlist matches when any row does. A broken pill makes its row match nothing, an empty row matches nothing, and the other rows keep working. `evaluatePlaylist`: rules, then remove `exclude`, then add `include`, then order (any field and direction, songs without a value last) | Unit tests for each rule above, `orUntagged` with and without Exclude, and include/exclude winning over rules |
| 2 | **Song Bank filter bar becomes one row of pills:** each pill is one condition, with an Exclude switch added. The bar becomes a component that takes its row and reports changes, so playlists can reuse it. The Song Bank looks and works as before, plus Exclude | The same picks give the same songs as before; Untagged still mixes with values |
| 3 | **Editing playlists** (tests first): create ("New playlist", unique names), rename, delete, description, add and remove rows, set a row's pills, set the order, include, exclude, reset. Each is one undo step | Unit tests on each change, name rules, and that include and exclude never overlap |
| 4 | **Playlist results for the app:** one memoized selector gives each playlist's songs in order, its count and how many rows need fixing | Test that the result is reused until a rule, a tag, a mood or the songs change |
| 5 | **Playlists tab:** source cards (count, Remove with confirmation, click opens the Song Bank on that source), playlist cards (name, count, description snippet, "needs fixing"), the (+) button and an Export Playlists button | (+) opens a new playlist; removing a source asks first; clicking a source filters the Song Bank |
| 6 | **Playlist page:** title and description, a filter-bar row per set of rules with an "or add another row" button, order controls, live count, the manual-changes line with Reset, Delete with confirmation, and the ranked table with a `#` column. Select songs there to remove them; songs added by hand carry a marker | Change a pill and the list changes at once; two rows give the union; Undo reverses each change; reload keeps everything |
| 7 | **Song Bank actions:** with songs selected, "Add to playlist…" and "Remove from playlist…" each ask for the playlist | Add three songs; they appear marked in the playlist; Undo removes them |
| 8 | **Export Playlists** (tests first for the CSV): the modal with a checkbox and song count per playlist (empty ones greyed out), the duplicate-playlists reminder, and the Export button that downloads the CSV with `Title, Artist Name, Playlist name`. The Export Playlists card leaves the Song Bank, and the help modal gains a short section on it | CSV test: one row per song per ticked playlist, first artist only, playlist order, no byte-order mark, commas and quotes escaped. Open the file in a text editor |
| 9 | **Final check:** typecheck, lint, tests, a walk-through of the "done when" line, and a speed check with 5,000 songs and 20 playlists | Playlists page and Song Bank stay responsive |

## Where the code goes
- `src/domain/conditions.ts` keeps the matching rules; `src/domain/playlistEngine.ts` (new) holds `evaluatePlaylist`; `src/domain/playlists.ts` (new) holds the edits, like `moods.ts`. All plain TypeScript with tests.
- `src/io/tuneMyMusic.ts` builds the CSV text; the download reuses `downloadText`.
- The filter bar stays in `src/features/songBank/` but is generalised so `src/features/playlists/` can use it; the playlist page, cards and export modal live in `src/features/playlists/`, with a route in `App.tsx`.
- `SongTable` gets two small options: a `#` column for position, and a set of song IDs to mark (the manually added ones).
- Edits go through `useEditUser`, so each is one undo step.

## Small defaults set here
Say if you want any changed.
- The Song Bank filter state is not saved between sessions, as now.
- A playlist's table sorting by header is a view only; the playlist's own order is the one set on the page, and it drives `#` and the export.
- Removing a source leaves any playlist pill that used it broken (red) rather than deleted.
- The export file is named `song-psychic-playlists.csv`.
