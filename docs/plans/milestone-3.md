# Milestone 3 plan: LLM tag round-trip

**Done when:** you can export songs to a CSV with a prompt, have an AI assistant fill it in, import its reply, check a summary, apply it, and undo the whole import in one step.

The design is settled in `docs/SPEC.md` §3 (Song Bank), §6.2 (export) and §6.3 (import). This plan only says how it gets built. Not in this milestone: moods (M4), playlists (M5), accounts (M6). The app never talks to an assistant itself; you carry the files across.

## Before any code
- Work on the `milestone-3` branch. One commit per step below, and nothing is pushed until you ask.
- The first commits are the design-first rule in `CLAUDE.md` and the spec changes from the design talk.
- No new dependencies (PapaParse and zod are already in).
- The saved library keeps its shape, so no `schemaVersion` change.

## Steps

| # | Step | Check |
|---|---|---|
| 1 | **Export rules** (tests first): which songs (all, selected, missing a property), the columns for each Not included / Reference only / Fill in choice, value encoding, CSV text | Unit tests |
| 2 | **Prompt builder** (tests first): the generated text for a given choice of columns and options | Unit tests check what each option adds or removes |
| 3 | **Export Tags modal:** song choice, a three-way choice per property, the two prompt options, Download CSV and Copy prompt. The Export Tags card opens it, and the Song Bank passes in its selection | Download a CSV and read it; copy the prompt and read it |
| 4 | **Reading a reply** (tests first): headers by name, matching rows to songs, turning labels and paths into IDs, setting aside what cannot be used | Unit tests with messy sample replies in `test/fixtures/` |
| 5 | **Merge rules** (tests first): a choice per property (skip, fill blanks or overwrite), the counts for the summary, one change to `user` | Unit tests, including an export followed by an import of the same file that changes nothing |
| 6 | **Import Tags modal:** choose or drop a file, summary with a skip / fill blanks / overwrite choice per property, Apply. The Import Tags card opens it | Apply, reload, still tagged; one Undo reverts it all |
| 7 | **Help modal:** the (?) beside "Import / Export", with the three sections from the spec | Reads clearly; scrolls |
| 8 | **Trial with a real assistant:** you run a file of your own songs through your assistant, and I adjust the prompt wording to what comes back | The reply imports without hand editing |
| 9 | **Final check:** typecheck, lint, tests, walk-through with 5,000 songs | The "done when" line above |

## Where the code goes
- `src/io/tagCsv.ts` builds and reads the CSV; `src/io/tagPrompt.ts` builds the prompt.
- Choosing songs, matching, resolving names and merging are plain TypeScript in `src/domain/`, with tests.
- The modals live in `src/features/songBank/`. The cards in `ImportExportCards.tsx` are the only place that opens them.
- Applying an import goes through `useEditUser`, so it is one undo step named "Import tags". The reply is checked with zod.

## Test fixtures
Invented sample replies in `test/fixtures/`, none from your real library:
- a clean reply
- a reply with headers in a different case, an Excel byte-order mark and extra columns
- values that don't exist, rows that match no song, text in a number column, and several values in a single-value property

## Small defaults set here
Say if you want any changed.
- The file is named `song-psychic-tags.csv`.
- The export modal stays open after Download or Copy, so you can do both.
- "Songs missing a property" asks you to pick the property.
- Reply rows match on `song_id` first, then on title plus first artist.
- If a song appears twice in the reply, the later row wins.
- A single-value property keeps the first value if the reply gives several. A number outside the property's limits is moved to the nearest allowed value. Booleans are `true` or `false` in any case; anything else is unreadable.
- Reply columns that are not properties (an extra column, or a property you have since deleted) are ignored and listed in the summary. The song detail columns are ignored without a mention.
- A file that cannot be read as a tag CSV shows an error and changes nothing.
