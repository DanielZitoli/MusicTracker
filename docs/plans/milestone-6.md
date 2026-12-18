# Milestone 6 plan: Similarity measures and smooth ordering

**Done when:** you can make a similarity measure on the Properties tab, pick a song and see which songs are most like it, set a playlist to Smooth order using a measure, and see the playlist's songs flow from one to the next. A 5,000-song playlist orders in a couple of seconds, and Undo reverses every change.

The design is settled in `docs/SPEC.md`: §3 (Similarity Measure pages, playlist Order), §4 (Distance, Similarity measures, Smart playlists and Smooth ordering). This plan only says how it gets built. Not in this milestone: the Analyze tab (milestone 7), accounts (milestone 8), UMAP.

## Before any code
- Work on a `milestone-6` branch cut from `main`. One commit per step below, and nothing is pushed until you ask.
- The first commit is the spec and plan changes from the design talk (already written; it also renumbers the milestones: Analyze is 7, accounts and sync are 8, launch is 9).
- No new dependencies.
- The saved library changes slightly: a smooth order no longer carries a start song (the algorithm picks it). No playlist can have one yet, so `schemaVersion` stays at 5 and nothing needs migrating. The "Smooth flow" starter measure is added to new libraries, and to an existing library the first time it is opened (a migration step that adds it only if the library has no measures yet; `schemaVersion` goes from 5 to 6).

## Steps

| # | Step | Check |
|---|---|---|
| 1 | **All feature differences** (tests first): extend `distance` beyond the 0..1 features with the table in §4: tempo on a log scale where half and double time are close, key by steps around the circle of fifths (relative major and minor coincide), mode equal or not, year over 30 years, duration over 5 minutes, all capped at 1. Mood scores must not change | Tests for each feature, null handling and symmetry; the existing mood tests still pass |
| 2 | **Similarity measures in the library** (tests first): create ("New measure", unique names), rename, delete, set a feature's weight (Off, or 1 to 5), each one undo step; `similarity(a, b) = 1 − distance`; a ranking of songs by similarity to one song; the "Smooth flow" starter; the schema step | Tests for each edit, the ranking order (unknown last), and the migration adding the starter once |
| 3 | **Smooth order** (tests first): `smoothOrder(songs, weights)` finds a short path (nearest neighbour from several starts, then 2-opt), deterministic, songs missing a weighted value last. Then `evaluatePlaylist` uses it, and falls back to Date Added when the measure is gone or every feature is Off | Tests: a tiny set where the best path is obvious; same input gives the same order; 5,000 songs finish in a couple of seconds (measured; move to a worker only if not) |
| 4 | **Playlist results use it:** the playlist results selector passes the measures through, and reports "measure missing" so the pages can warn | Existing playlist tests still pass; a deleted measure keeps the songs and warns |
| 5 | **Similarity Measures on the Properties tab:** cards under Filters (name, weights in words), the (+) button creating "New measure" and opening its edit page with the name selected | Create, see the card, Undo removes it |
| 6 | **Measure view page:** name, weights in words, Edit button, the "Songs most like…" picker and the ranked `<SongTable>` with a similarity column | Pick a song; its neighbours rank first; the picked song is left out; hints for no song or all Off |
| 7 | **Measure edit page:** rename in place, a row per feature (Off or 1× to 5×), the song picker with a top-5 preview, Done, Delete with a confirmation naming the playlists that use it | Changing a weight changes the preview; deleting warns; Undo brings it back |
| 8 | **Playlist order controls:** the Sort by / Smooth switch on the edit page with the measure picker; the view page's "Order: Smooth by …" line and warning; table header sorting stays view-only and a third click returns to the playlist's order | A smooth playlist's `#` column and export follow the smooth order; deleting its measure shows the warning and falls back |
| 9 | **Help and final check:** typecheck, lint, tests, a walk-through of the "done when" line, a speed check with a 5,000-song playlist, and a check on whether TuneMyMusic keeps row order (you try one upload and tell me what Spotify shows) | All pass; the order note in §6.4 records what you find |
