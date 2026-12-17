# Milestone 4 plan: Moods

**Done when:** you can see the starter moods, make a mood of your own, set which features it leans toward and how much, see every song ranked by it, and use the mood as a column and a filter in the Song Bank. Undo reverses every change.

The design is settled in `docs/SPEC.md`: §3 (Properties tab, mood page, Song Bank filters) and §4 (Distance and Moods). This plan only says how it gets built. Not in this milestone: smart playlists that use moods (M5), similarity measures and the other distance rules such as tempo and key (M8).

## Before any code
- Work on the `milestone-4` branch. One commit per step below, and nothing is pushed until you ask.
- The first commit is the spec changes from the design talk.
- No new dependencies.
- The saved library changes shape slightly (a mood can only use Energy, Valence, Danceability or Mode, and libraries get the starter moods), so `schemaVersion` goes from 3 to 4 with a migration step.

## Steps

| # | Step | Check |
|---|---|---|
| 1 | **Mood data** (tests first): narrow the mood features to the four, `schemaVersion` 4, a migration that adds Chill and Hype to existing libraries, and the same two in a new empty library | Migration tests: old library gains both moods once, a v4 library is left alone, a library file with an unknown mood feature is rejected |
| 2 | **Scoring** (tests first): the weighted distance for 0..1 scores and Mode, and `scoreMood = 1 − distance`. A song with no features, or a mood with every feature Off, scores `null` | Unit tests with hand-worked scores, including weights and the null cases |
| 3 | **Editing moods** (tests first): add a mood ("New mood", "New mood 2", …), rename, set a feature Low / Off / High, set a weight 1× to 5×, delete. Names are unique and cannot match a property name or a fixed column name. Each is one undo step | Unit tests on the user slice; Undo restores each change |
| 4 | **Mood scores for the app:** one memoized selector gives each mood's score for every song, recomputed only when the mood or the catalog changes | A test that the selector returns the same result until the mood changes |
| 5 | **Moods on the Properties tab:** cards with the name and recipe, alphabetical, the (+) button, and the (?) explaining scores with Chill as the example | The starters appear; (+) opens a new mood's page |
| 6 | **Mood page:** editable title (selected for typing on a new mood), the four rows with Low / Off / High pills and the weight stepper, the Delete button with a confirmation, and a ranked song table with the score as its first column. Scores show two decimals, songs with no score show a dash and sort last | Change a pill and the ranking changes at once; delete then Undo; reload and it is still there |
| 7 | **Moods in the Song Bank:** each mood as an optional column in Choose columns and a range filter in Add filter (0 to 1) | Add the Chill column, sort by it, filter to 0.7 and up |
| 8 | **Final check:** typecheck, lint, tests, a walk-through of the "done when" line, and a speed check with 5,000 songs | Mood page and Song Bank stay responsive |

## Where the code goes
- `src/domain/features.ts` keeps the feature table and `MOOD_FEATURES`; `src/domain/distance.ts` (new) holds the distance and `scoreMood`; the starter moods sit with the built-in properties in `src/domain/builtins.ts`; the migration goes in `src/domain/migrate.ts`. All plain TypeScript with tests.
- The mood actions go in `src/store/userSlice.ts` and are applied through `useEditUser`, like every other change to user data.
- The Properties tab cards and the mood page live in `src/features/properties/`, with a route added in `src/app/routes.ts`.
- `distance.ts` only covers what moods use now. Milestone 8 adds the tempo, key, loudness, year and duration rules when similarity measures arrive.

## Small defaults set here
Say if you want any changed.
- Chill is Low energy plus Low danceability ×2. Hype is High energy plus High danceability.
- A new mood is called "New mood" and opens with every feature Off, so every song shows a dash until you turn a feature on, and the page says so.
- Scores are never stored. They are worked out from the mood and the song's features whenever needed.
- Mood names may not contain `;` or `>`, the same as property names, because the tag CSV uses them as separators.
