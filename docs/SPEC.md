# Song Psychic — Product & Technical Spec

A local-first, single-page React app for tagging a Spotify library with genres, moods, languages and any custom property, then building smart playlists from those tags and exporting them back to Spotify.

Local-first with cloud sync. Users sign in (required) and their library syncs to Supabase; IndexedDB holds a local working copy so the app is fast and works offline. (Accounts and sync are built in milestone 8; until then the app is local only.) All song data comes from files the user uploads. Built to be shared with friends: launch is when milestones 1–9 are done (see §10).

Hand-drawn layout sketches: `docs/sketches/MusicTrackerImages.pdf` (5 pages, described in §3).

---

## 1. Data flow

```
Spotify ──Exportify──▶ zip of CSVs ──upload──▶ Song Psychic ──CSV──▶ TuneMyMusic ──▶ Spotify
                                                 ▲      │
                                                 │      ▼
                                         tagged CSV   partial-tag CSV + prompt
                                                 ▲      │
                                                 └─ LLM ┘
```

1. **Import library**: user exports chosen playlists ("Sources") from Exportify as a zip with one CSV per playlist, and uploads the zip.
2. **Tag**: manually in the app (single + bulk), or via the LLM round-trip (export CSV → LLM fills tags → import CSV).
3. **Build playlists**: smart playlists defined by rules over metadata, audio features, tags and moods.
4. **Export playlists**: one CSV for TuneMyMusic, which recreates the playlists in Spotify.

### External dependencies and risks

**Exportify CSV columns** (reference sample: `test/fixtures/Liked_Songs.csv`)
- **Read:** Track URI, ISRC, Track Name, Album Name, Artist Name(s), Release Date, Duration (ms), Added At.
- **Read (audio features):** Danceability, Energy, Key, Loudness, Mode, Speechiness, Acousticness, Instrumentalness, Liveness, Valence, Tempo, Time Signature.
- **Shown** as table columns and filters: only Energy, Valence, Danceability, Tempo, Key and Mode. The others are imported and kept but not offered. Moods use only the shown features (decided at milestone 4). Similarity measures offer only the shown ones plus Year and Duration (decided at milestone 6).
- **Ignored:** Popularity, Explicit, Added By, Genres, Record Label and anything else.
- There are no Artist URI or Album URI columns.
- Multiple artists are joined with `;` (names may contain commas, e.g. "Tyler, The Creator").
- Release Date is `YYYY`, `YYYY-MM` or `YYYY-MM-DD`.
- The file starts with a UTF-8 BOM.
- Parse headers by name, never by position, and tolerate missing audio-feature columns.

**Local files** (`spotify:local:...` URIs) are skipped on import. The import preview reports how many were skipped.

**Audio features may disappear.** Spotify removed public access to its audio-features endpoint in Nov 2024. Exportify still provides them because its Spotify app had extended quota before the cutoff, but that access could be revoked at any time.
- Features are **nullable** everywhere: moods show "unknown" for songs without features.
- Features are **Spotify's data only**: users never enter, estimate or override them.
- A re-import that has no features for a song keeps the features already stored for it.

**TuneMyMusic**: accepts an uploaded CSV, and each upload *creates* playlists, so re-exporting makes duplicates in Spotify. This is a known limitation of v1. The user has tried its upload: it needs only three columns, **Title, Artist Name and Playlist name**. It finds the Spotify track from the first two, then puts the tracks into playlists of that name in the user's Spotify library (see §6.4).

---

## 2. Stack

| Concern | Choice |
|---|---|
| Build | Vite + React + TypeScript (strict) |
| UI | MUI (current major) with a custom "bubbly" theme in `src/app/theme.ts` |
| Table | `@tanstack/react-table` + `@tanstack/react-virtual`, rendered with MUI table components, wrapped in our own `<SongTable>`. (Material React Table was rejected: last release Mar 2025, built for MUI v6.) |
| State | Redux Toolkit; memoized selectors (`createSelector`) for all derived data |
| Undo | Custom history of the `user` part of the state (no `redux-undo`); see §7.3 |
| Routing | React Router with `HashRouter` |
| Auth + storage | Supabase (`@supabase/supabase-js`): Google + email magic-link sign-in using the PKCE flow; one `libraries` row per user (see §7) |
| Local cache | IndexedDB via idb-keyval |
| CSV / zip | PapaParse, JSZip |
| Validation | zod (uploaded CSVs, LLM output, library file, data loaded from Supabase/IndexedDB) |
| Charts | react-three-fiber (`three`, `@react-three/fiber`, `@react-three/drei`) for the Analyze tab, lazy-loaded (chosen at milestone 7 design; Plotly was the alternative) |
| Tests | Vitest (+ React Testing Library where useful) |
| Hosting | Cloudflare Pages: auto-deploy from `main`, preview URL per pull request |

### Theme direction
Minimal, rounded and Google-like:
- `shape.borderRadius: 20`; pill-shaped buttons and chips (`borderRadius: 999`).
- `textTransform: 'none'` on buttons; flat cards (`elevation 0` + 1px light border).
- Font: Figtree for everything, bundled via `@fontsource-variable/figtree` (no Google Fonts CDN). Lots of whitespace.
- Logo: "Song Psychic" as a text logo with one letter styled as a music note.

---

## 3. Layout (from sketches)

Top bar: pill-shaped tab switcher **Song Bank · Properties · Playlists · Analyze**, a sync status indicator and an account menu (sign out, download backup, restore from backup). The sketch's "Choose Source" control is dropped: every source is always included, and unwanted sources are removed.

The top bar is fixed to the top of the window in a slightly darker shade than the page, so the tabs are always in reach.

**View and edit pages.** Moods, Filters (custom properties) and Playlists each have two pages. Clicking a card opens the **view page**: the thing as it is used. An **Edit** button opens the **edit page**, where everything that defines it is changed, with a **Done** button back to the view. (+) goes straight to the edit page of the new item.
- Mood view: name, the recipe in words, and every song ranked by fit. Edit: name, feature switches, a short "Best fits" preview, Delete.
- Filter view: name, type, settings in words and, for a list, each choice with its song count. Edit: name, settings, add/rename/merge/delete choices, Delete.
- Playlist view: name, description, the rules in words (one line per row, "or" between rows), the order, the song count, manual changes with Reset, and the ranked table where selected songs can be removed. Edit: name, description, the rule rows, the order, a preview of the first matching songs, Delete.

### Sign-in and onboarding (not in sketches)
- **Sign-in screen**: "Continue with Google" and "Email me a sign-in link". Shown before anything else.
- **First-run onboarding** (empty library): a short walkthrough of exporting playlists from Exportify as a zip, then an upload area. This matters because friends won't know Exportify.

### Tab 1: Song Bank (sketch p.1)
- "Import / Export" row of three rounded cards with a (?) help icon (playlist export lives on the Playlists tab):
  - **Import Library**: Exportify zip.
  - **Export Tags**: opens a modal (§6.2) to download a tag CSV and copy a prompt for the LLM.
  - **Import Tags**: LLM output.
- A (?) button beside the "Import / Export" header opens a modal of fixed size with scrollable text explaining how to import a library from Exportify and how the tag round-trip with an LLM works. Three short sections: (1) bring in your library: export playlists from Exportify as a zip and drop it in; (2) tag with an AI assistant: Export Tags, choose songs and columns, download the CSV, copy the prompt, upload the CSV and paste the prompt into the assistant; (3) bring the tags back: ask for the answer as a new CSV file, Import Tags, check the summary, apply, undo if needed. A note says that exporting sends the song list to whichever assistant the user picks. The wording is written when it is built.
- "Song Bank" section containing the full-library `<SongTable>`:
  - **Filter bar**, working like the playlist rule builder: a dropdown per property, plus Source and Artist (artists ordered by how many songs credit them, featured or not). Several picks in one dropdown mean "any of"; different dropdowns are AND'd. Each property dropdown offers "Untagged". Number fields (features, moods, number properties) filter by range. Each mood is an optional column (off by default, via Choose columns) and an optional range filter (via Add filter).
  - The filter bar is one **row**: a list of pills that must all match (a `Condition[]`). Each pill is one condition. It is the same row a playlist rule uses, run by the same engine, but unsaved.
  - **Search** over title, artist and album.
  - "Select" toggle for row selection, then actions on the selection: bulk tag, **Add to playlist…** and **Remove from playlist…** (each asks which playlist; more later). "Select all" means every row matching the filters, not only those on screen.
  - "Choose Columns" button.
  - Sortable headers (e.g. Title, Artist, Genre, Language, Date Added, Energy).

### Tab 2: Properties (sketch p.2)
- **Moods**: cards with name + recipe (e.g. "Chill · Low energy · Low danceability ×2"), a (+) button, and a (?) explaining mood scores. No song counts: moods have no threshold.
  - **Starter moods**: a library starts with **Chill** (Low energy, Low danceability ×2) and **Hype** (High energy, High danceability), editable and deletable. Existing libraries get them once, by the migration that introduces them.
  - **(+)** creates a mood named "New mood" ("New mood 2" if taken) with every feature Off and opens its page, with the name selected for typing. There is no separate save step: like every user change it is one undo step.
- **Genres**: a tree editor inside one rounded container (e.g. R&B → Soul, Contemporary R&B, Bedroom R&B; Rock → Indie, …), with (+) to add nodes.
- **Filters**: cards for other custom properties (e.g. Language), with (+) to create a new one. A card opens the property page.
- **Similarity Measures** (below Filters, not in sketches; milestone 6): cards with the name and the weighted features in words, with (+). A card opens the measure's view page; (+) creates "New measure" ("New measure 2" if taken) and opens its edit page with the name selected. Cards are alphabetical.

### Property page (not in sketches), e.g. "Language"
- Add, rename, merge and delete options, with song counts.
- Property settings: name, single or multiple values; for numbers, whole or decimal and optional limits.

### Mood detail page (sketch p.3), e.g. "Chill"
- The title is edited in place to rename. Names are unique and cannot match a property name.
- A Delete button asks for confirmation (the dialog says the mood will be removed; Undo also reverses it). Once playlists exist, a playlist rule that uses a deleted mood is broken (see Smart playlists).
- Always four rows, one per mood feature (Energy, Valence, Danceability, Mode), with no "Add feature" button. Each is Low / Off / High (Mode: Minor / Off / Major) and is Off in a new mood. A weight appears next to any row that is not Off: a small stepper of whole numbers from 1× to 5×, starting at 1×.
- `<SongTable>` of every song ranked by mood score (e.g. Sparks 0.92, … 0.84), with the score as the first column after the title and the usual columns and sorting. A mood with every feature Off shows a hint to turn one on.

### Similarity Measure pages (not in sketches)
Same view/edit pattern as moods (see §3, "View and edit pages").
- **Features:** Energy, Valence, Danceability, Tempo, Key, Mode, Year and Duration, one row each. Each is **Off** or weighted by a stepper of whole numbers 1× to 5× (starts at 1× when turned on), as in moods. All Off in a new measure.
- **View page:** the name, the weights in words ("Energy, Valence ×2, Tempo"), then a **song picker** ("Songs most like…") and a `<SongTable>` of every song ranked by similarity to the picked song, with the similarity (two decimals) as the first column after the title. The picked song itself is left out. Before a song is picked, or when every feature is Off, a hint says so. The picker defaults to nothing; the choice is not saved.
- **Edit page:** the name (renamed in place, unique among measures), the feature rows, the same song picker with a short top-5 preview underneath (to tune weights and see the effect), a Done button back to the view page, and Delete with a confirmation that names the playlists using it (they fall back to Date Added, newest first, with a warning).
- Songs missing a weighted value have no similarity and appear last, as "unknown".

### Tab 3: Playlists (sketch p.4)
- **Sources**: cards for imported Exportify playlists with counts (e.g. "Liked Songs · 487", "Bangers · 49"), each with a remove action (§4 Sources). Clicking a card opens the Song Bank filtered to that source.
- **Playlists**: smart playlist cards (name, count, description snippet), with a (+) button and, beside it, an **Export Playlists** button that opens a modal (§6.4).
- **(+)** creates "New playlist" ("New playlist 2" if taken) with one empty row and opens its page with the name selected. There is no save step: like every user change it is one undo step. Cards are alphabetical.
- Source cards also show the song count and a Remove action with a confirmation (§4 Sources).

### Playlist detail page (sketch p.5), e.g. "Rock"
- Description field.
- The title is edited in place to rename; playlist names are unique. A Delete button asks for confirmation (Undo also reverses it).
- A row with no pills matches nothing (not every song), so a new playlist is empty until a pill is added. Only the Song Bank, which has no rows to choose between, shows every song when it has no pills.
- A live song count is shown, and "1 row needs fixing" when a row has a broken pill.
- **Rules are rows of pills**, each row built like the Song Bank filter bar. A song is in the playlist if it matches **any** row (rows are OR'd); within a row every pill must match (pills are AND'd). Each pill has an Exclude switch (NOT). Example, two rows:
  - Row 1: [Genre is Rock/Indie *or* Rock/Alt] AND [Language is English] AND [Energy ≥ 0.3] AND NOT [Artist is Red Hot Chili Peppers]
  - Row 2 (OR): [Genre is Jazz] AND [Chill ≥ 0.7]
- Under the rows, a line "Manual changes: 3 added, 2 removed" with a Reset button, shown when there are any (see Smart playlists).
- **Order**, edit page: a switch between **Sort by** (any column and a direction, defaulting to Date Added, newest first) and **Smooth** (a similarity measure picker; the algorithm chooses the starting song). The `#` column and the exported rows follow the playlist's order. On the view page the order line reads "Smooth by Smooth flow"; clicking a table header sorts the view only, and a third click returns to the playlist's own order. A playlist set to Smooth when no measure exists asks you to make one.
- `<SongTable>` of resulting songs in playlist order, with a `#` column.

### Tab 4: Analyze
A scatter plot of the library, drawn with react-three-fiber (a custom scene, so the look matches the app).
- **Songs:** the whole library, narrowed by a **Show** filter bar above the plot (the Song Bank's pills). Songs without a value on a chosen axis cannot be placed; a note says how many are hidden ("37 songs hidden: no audio features").
- **Axes:** X, Y and an optional Z. Each can be Energy, Valence, Danceability, Tempo, Key, Mode (the shown features), Year, Duration, any mood score or any number property. Z is **Off** by default: Off is a flat 2D plot (pan and zoom); a Z axis makes it 3D (drag to orbit, scroll to zoom). Defaults: X Energy, Y Valence, Z Off, colour by Genre. The choices are remembered in this browser.
- **Colour by:** nothing; a list property (one colour per choice); Genre (the top-level node); a yes/no property; a mood or number property (a gradient); source; or artist (the ten most common artists, the rest grey). A legend lists the colours; clicking an entry hides or shows that group. Songs with no value are grey.
- **Axes and labels** are drawn by the app: tick marks with values, axis titles, and a light grid.
- **Hover** shows title and artist. **Click** pins a side panel with the song's details (title, artists, album, year, tags, shown features, mood scores) and an "Open in Song Bank" link; the point is highlighted. Clicking empty space clears it.
- Handles the whole library (5,000+ songs) smoothly: all points are drawn as one instanced mesh.
- UMAP maps (similar songs close together) are left for later, since the axes would not be interpretable.
- `three`, `@react-three/fiber` and `@react-three/drei` (orbit and pan controls, text) are loaded only when the Analyze tab opens.

---

## 4. Data model

> **Status: reviewed** (data model and screen cross-check) before milestone 1.

Core rule: **the library has two parts, saved and synced separately.**

| | `catalog` | `user` |
|---|---|---|
| Contains | `songs`, `artists`, `sources` | `properties`, `tags`, `moods`, `similarityMeasures`, `playlists` |
| Owned by | Spotify (via Exportify) | the user |
| Written by | Exportify imports, source removal and backup restore only | explicit user actions and the tag-CSV import only |
| Size at ~5k songs | ~3.5 MB | ~1–1.7 MB |
| Changes | on re-import | on every edit |

Per-device settings (table column layouts) are **not** part of the library. They live in IndexedDB only.

```ts
type SongId = string;   // Spotify track URI as-is, e.g. "spotify:track:2takc..."
                        // Local files are skipped on import, so every SongId is a spotify:track URI.
                        // Different versions of a song (single vs album, remaster) are separate songs.

// all string IDs (see ID policy)
type SourceId = string; type PropertyId = string; type OptionId = string; type NodeId = string;
type MoodId = string; type MeasureId = string; type PlaylistId = string;

interface LibraryFile {
  schemaVersion: 3;              // 2 added the built-in properties; 3 reshaped trees and numbers
  catalog: {
    songs:   Record<SongId, Song>;
    artists: Record<ArtistId, Artist>;
    sources: Record<SourceId, Source>;
  };
  user: {
    properties: Record<PropertyId, PropertyDef>;
    tags:       Record<SongId, Record<PropertyId, TagValue>>;
    moods:      Record<MoodId, MoodDef>;
    similarityMeasures: Record<MeasureId, SimilarityMeasure>;
    playlists:  Record<PlaylistId, SmartPlaylist>;
  };
}

interface Song {
  id: SongId;                       // Track URI
  isrc: string;                     // required, uppercase; not unique across songs
  title: string;
  artistIds: ArtistId[];            // in CSV order
  album: string;                    // plain text; albums have no ID
  releaseDate: string;              // 'YYYY' | 'YYYY-MM' | 'YYYY-MM-DD', or '' if the CSV has none
  durationMs: number;
  features: AudioFeatures | null;   // all 12 or none; Spotify's data only: see §1 risks
}

// Derived from the name so it is identical on every import:
// "artist:" + name trimmed, whitespace collapsed, lowercased.
type ArtistId = string;
interface Artist { id: ArtistId; name: string }   // name = display spelling

interface AudioFeatures {
  // 0..1 scores: usable in rules, moods and similarity measures
  danceability: number; energy: number; valence: number;
  speechiness: number; acousticness: number; instrumentalness: number; liveness: number;
  // other numbers: usable in rules and similarity measures, not moods
  tempo: number;          // BPM
  loudness: number;       // dB, negative
  // categories: usable in rules and similarity measures; of these, only mode in moods
  key: number;            // 0..11 pitch class (-1 = unknown)
  mode: 0 | 1;            // 0 minor, 1 major
  timeSignature: number;
}
type FeatureKey = keyof AudioFeatures;

interface Source {
  id: SourceId;          // "source:" + fileKey when first created; never changes
  fileKey: string;       // cleaned filename, matches the next import (see Sources below)
  name: string;          // "Liked Songs": ".csv" removed, "_" shown as a space
  importedAt: string;
  entries: { songId: SongId; addedAt: string }[];   // in CSV order, one per song
}

type PropertyDef = { id: PropertyId; name: string } & (
  | { type: 'number';  integer: boolean; min: number | null; max: number | null }   // null = no limit
  | { type: 'boolean' }
  | { type: 'select';  multi: boolean; options: Option[] }
  | { type: 'tree';    multi: boolean; nodes: Record<NodeId, TreeNode> }            // Genre only
);

interface Option   { id: OptionId; label: string }
interface TreeNode { id: NodeId; label: string; parentId: NodeId | null }

type TagValue = number | boolean | string[];   // string[] = option/node IDs, NEVER labels
```

### ID policy
IDs in storage, readable names in anything a person or an LLM sees. IDs are never shown in the UI and never reused.

| Thing | ID |
|---|---|
| Song | Spotify track URI |
| Artist | derived from the name: `artist:jeff buckley` |
| Built-in properties | fixed, identical for every user: `prop_genre`, `prop_language` |
| User-created properties, options, tree nodes, moods, similarity measures, playlists | prefix + 10 random characters (`node_k3x9fa2mqp`), from one `newId(prefix)` helper using `crypto.getRandomValues` |

Because CSVs carry names that must resolve back to IDs, creating or renaming enforces:
1. Property names are unique and cannot reuse a fixed tag-CSV column name (`song_id`, `title`, `energy`, …).
2. Option names are unique within a property.
3. Sibling tree nodes have unique names (the same name under different parents is fine).
4. Names cannot contain `;` or `>`.
5. Uniqueness and matching ignore case and extra whitespace.

Mood names are unique and cannot reuse a property name (both appear as table columns). Similarity measure names are unique. Playlist names are unique, because the TuneMyMusic export groups tracks by playlist name.

### Rules
- **Genre** is a built-in `tree` property with `multi: true`, and the only tree. Language is a built-in `select` property with `multi: true`. Users can create list, number and yes/no properties.
- **Trees** are stored as a flat list where each node has a `parentId`.
  - A song is tagged with its most specific node(s) only; ancestors are implied.
  - A filter on a node matches songs tagged with it **or any descendant**.
- Renaming an option or node only changes the label; IDs are stable.
- Cards (moods, properties, similarity measures, sources, playlists) and sibling tree nodes are shown alphabetically; there are no saved positions. Select options keep their array order. `order` only ever means the song sequence of a playlist.
- **Date Added** in the Song Bank is the earliest `addedAt` across sources. When the Song Bank is filtered to exactly one source, use that source's own `addedAt`.
- Sources overlap: deduplicate songs by `SongId`.
- **Artists:** IDs are derived from names because user data (e.g. a playlist rule) references them and the catalog is rebuilt on import. Accepted limits: a renamed artist breaks references to the old name; two artists with the same name merge.
- **Removed songs:** the catalog mirrors the latest imports exactly, so a song that is no longer in any source leaves the catalog. Its tags stay in `user.tags` and reattach if the song comes back. Smart playlists only draw from the catalog, so removed songs drop out of them. Leftover tags are ignored by every view; a later "clean up N leftover tags" action may remove them.

### Properties
- No free-text property type, and no user-chosen colours on properties, options, nodes or moods.
- **Built-ins** (Genre, Language) cannot be deleted, renamed or retyped; their options and tree are freely editable.
- **Starter content:** Genre ships with a small tree (about 10 top-level genres with a few children each) and Language with a list of common languages, all editable and deletable, so the LLM prompt has allowed values from day one.
- **Editing a property that has tags** (all undoable):
  - Rename: free.
  - Change type: not allowed.
  - Single to multiple values: free. Multiple to single: warn with the number of affected songs; keep the first value.
  - Change a number's limits, or switch decimals to whole numbers: warn, then clamp and round.
  - Delete: confirm, listing the number of tagged songs and the playlists that use it.
- A playlist pill that references a deleted property is marked **broken**, and its row matches nothing until the pill is fixed or removed (see Smart playlists). Never silently drop a pill.

### Tags
- Untagged means **no entry**, never an empty array or `null` (so boolean `false` differs from untagged).
- Single-value select/tree properties also store an array, with one item.
- Trees keep only the most specific node: adding a descendant replaces an ancestor; adding an ancestor of an existing node does nothing; siblings can coexist. Re-apply this after moving or merging nodes.
- **Bulk tagging:** multi-value properties offer Add (default), Remove and Replace all; single-value, number and boolean offer Set and Clear. The dialog shows values that only some selected songs have.
- **Merge into…** (option or node): retag every song to the target, then delete the source value. Playlist rules are updated to the target.
- **Delete an option:** confirm with the number of songs that lose it.
- **Delete a tree node:** choose *Keep its contents* (default: children and tagged songs move to the parent; for a top-level node, children become top-level and songs tagged directly lose the tag) or *Delete the branch* (node, descendants and their tags).
- **Move a node:** tags follow, since they reference IDs.
- Playlist rules using a deleted value are marked broken (see Properties). Rule changes from a merge or delete are part of the same undo step.

### Sources
- The CSV has no playlist ID, so the filename identifies a playlist. `fileKey` = filename without `.csv`, `_` treated as a space, trimmed, whitespace collapsed, lowercased.
- A track listed twice in one playlist becomes one entry with the earliest `addedAt`.
- **Removing a source** (Playlists tab) changes `catalog` without an import. It asks for confirmation with the number of songs that will leave the library; their tags are kept. It is not undoable (re-import the CSV to bring it back).
- A playlist condition that references a removed source is broken (see Smart playlists). Re-importing the same CSV restores the same source ID.

### Distance (shared by moods and similarity measures)
```ts
type MetricFeature = FeatureKey | 'year' | 'durationMs';
type Weights       = Partial<Record<MetricFeature, number>>;   // > 0; absent = not used
type FeatureValues = Partial<Record<MetricFeature, number>>;   // raw units (BPM, dB, year, ms)

// distance = sqrt( Σ w·d² / Σ w ), 0..1   (weighted L2; no L1 option in the UI)
// null if either side lacks a weighted feature, or no feature is weighted
```
Per-feature difference `d`, always 0..1, against **fixed** scales (never relative to the library):

| Feature | Difference |
|---|---|
| 0..1 scores | absolute gap |
| `loudness`, `year`, `durationMs` | gap / fixed span (40 dB, 30 years, 5 minutes), capped at 1 |
| `tempo` | log-scale gap where half and double time count as close |
| `key` | steps around the circle of fifths / 6 (position depends on `mode`, so relative major/minor coincide) |
| `mode`, `timeSignature` | 0 if equal, else 1 |

The feature table in `src/domain/` holds each feature's label, scale and whether moods can use it. A feature's difference is the same for moods and similarity measures.

### Moods
A mood is a **computed property**: a score for every song, used to show, sort and filter. It has no threshold and no membership; a smart playlist sets any cutoff (`Chill ≥ 0.7`).
```ts
// only shown features with two meaningful extremes
type MoodFeature = 'danceability' | 'energy' | 'valence' | 'mode';

interface MoodDef {
  id: MoodId; name: string;
  target:  Partial<Record<MoodFeature, 0 | 1>>;    // dummy "song", e.g. { energy: 1, valence: 0 }
  weights: Partial<Record<MoodFeature, number>>;   // same feature keys as target
}
```
- `score = 1 − distance(song, target, weights)`.
- Low / High pills set a target of 0 / 1 (`mode`: 0 minor, 1 major).
- Moods cannot use tempo, loudness, year, duration, key or time signature: none has a natural extreme to compare against. Similarity measures can use all of them, because they compare two real songs.
- Songs missing a weighted value score `null` and appear as "unknown".
- **Display:** scores are shown as decimals with two places (0.92) in table columns and filtered by a 0–1 range. A song with no score shows a dash, and sorts after every scored song in either direction.
- A mood with every feature Off has no weighted feature, so every song scores `null`; the mood page says to turn a feature on.
- Scores are absolute, so some moods top out well below 1. The rule builder shows a live match count to help pick a cutoff.

### Similarity measures
A named set of weights saying what makes two songs alike. Same `Weights` and `distance` as moods, with the second song in place of the target.
```ts
interface SimilarityMeasure { id: MeasureId; name: string; weights: Weights }
```
- `similarity(a, b) = 1 − distance(a, b, weights)`.
- Used by smooth playlist ordering and the measure's preview.
- **Starter measure** "Smooth flow": equal weights on energy, valence, danceability, tempo and key; editable and deletable.
- Weightable features: the shown ones plus `year` and `durationMs` (the §4 Distance table already defines their differences). Names are unique among measures.

### Smart playlists
```ts
interface SmartPlaylist {
  id: PlaylistId; name: string; description: string;
  rules: Condition[][];               // rows are OR'd; the conditions (pills) inside a row are AND'd
  include: SongId[];                  // manual additions
  exclude: SongId[];                  // manual removals
  order:                              // final song sequence
    | { mode: 'sort';   by: FieldRef; dir: 'asc' | 'desc' }
    | { mode: 'smooth'; measureId: MeasureId };   // milestone 6
}

type Condition = { field: FieldRef; negate?: boolean; orUntagged?: boolean } & (
  | { op: 'is' | 'contains';  values: string[] }
  | { op: 'anyOf';            values: (string | number)[] }
  | { op: 'gte' | 'lte';      value: number }
  | { op: 'between';          min: number; max: number }
  | { op: 'before' | 'after'; date: string }
  | { op: 'inLastDays';       days: number }
  | { op: 'equals';           value: boolean }
  | { op: 'empty' }
);

type FieldRef =
  | { kind: 'meta'; key: 'title' | 'artist' | 'album' | 'year' | 'durationMs' | 'addedAt' | 'source' }
  | { kind: 'feature'; key: FeatureKey }
  | { kind: 'property'; id: PropertyId }
  | { kind: 'mood'; id: MoodId };
```

| Field | Operators |
|---|---|
| title, album | `is`, `contains` |
| artist (ArtistIds), source, select and tree properties, key, mode, timeSignature | `anyOf` (a tree node includes its descendants) |
| year, durationMs, other audio features, number properties, mood scores | `gte`, `lte`, `between` |
| addedAt (earliest across sources) | `before`, `after`, `inLastDays` |
| boolean properties | `equals` |
| audio features, moods, properties | `empty` |

- **`orUntagged`**: a song with no value also matches the pill (the pill "Genre: Rock, Pop or Untagged"). A pill whose only pick is Untagged is `{ op: 'empty' }`. With `negate`, the flag has no effect: a negated pill still never matches a song with no value.
- Every condition has a NOT toggle (the Exclude switch on a pill). There is no deeper nesting, and no rules that reference other playlists.
- **Missing values never match, negated or not** (`NOT Genre is Rock` leaves out untagged songs; add another row with `Genre is empty` to include them). `empty` is the exception: it tests for the missing value itself.
- A condition that references a deleted property, value, mood or source is **broken**. It is flagged in red, and **its row matches nothing** until the pill is fixed or removed; the playlist's other rows keep working. The playlist's card and page say how many rows need fixing. Never silently drop or ignore a condition.
- `include` and `exclude` are exclusive: adding a song to one removes it from the other. Included songs not in the catalog are ignored.
- Set from two places. Song Bank: select songs, then Add to playlist… (include) or Remove from playlist… (exclude). Playlist page: select songs in its table and remove them (exclude), and a line "Manual changes: 3 added, 2 removed" with a **Reset** button that clears both lists. Songs added by hand are marked in the playlist's table. Every change is one undo step.
- Songs missing the sort value go last.
- `inLastDays` depends on today's date, so `evaluatePlaylist` takes `now` as an argument.

Evaluation order: rules → remove `exclude` → add `include` → apply `order`. There is no size limit.

**Smooth ordering** finds a short path through the playlist's songs under a similarity measure: nearest neighbour from several starts, then 2-opt. `smoothOrder(songs: Song[], weights: Weights): SongId[]`.
- Deterministic: input is sorted by ID first, so the same songs and weights give the same order.
- Recomputed only when the member songs or weights change. The order is derived, never stored.
- Songs missing a weighted value go at the end.
- Must handle 5,000 songs in a couple of seconds: distances are computed on pre-scaled number arrays, not song objects, and the number of starts is reduced for large playlists. If it still blocks the page, move it to a Web Worker.
- If the measure was deleted, or has every feature Off, keep the songs, order by Date Added, newest first, and show a warning.
- Features describe whole tracks, so this matches overall feel, not one song's outro to the next one's intro.

---

## 5. Derived data (never stored)

Computed by memoized selectors from the stored data:
- playlist contents
- mood scores and song similarities
- smooth playlist order
- property value counts
- filtered and sorted table rows
- Song Bank "Date Added"
- year (from `releaseDate`)

`src/domain/` holds pure functions with no React or Redux imports, all unit-tested:
- `evaluatePlaylist(playlist, library, now): SongId[]`
- `distance(a, b, weights): number | null` and `scoreMood(mood, song): number | null`
- `smoothOrder(songs, weights): SongId[]`
- tree helpers (`descendantsOf`, `pathOf`, `resolvePath("Rock > Indie")`)
- `planImport(catalog, parsedSources)` and `mergeImport(catalog, parsedSources, choices, now): catalog` (the §6.1 preview and merge rules), plus `removeSources(catalog, ids)`

---

## 6. Import / export formats

### 6.1 Exportify import
- Accept a zip (JSZip) or loose CSVs. Each CSV is one Source, matched by `fileKey`.
- Strip the BOM, parse with PapaParse (header mode) and validate rows with zod. Report skipped rows with the reason.
- Split Artist Name(s) on `;` and derive artist IDs.
- Uppercase and trim ISRC, then require the format `^[A-Z]{2}[A-Z0-9]{3}\d{7}$`. Rows without a valid ISRC are skipped.
- If any audio feature is missing in a row, that row's `features` is `null`.
- Show a preview before merging, e.g. "4 sources · 1,212 rows · 1,040 unique songs · 37 new · 12 local files skipped".
- The preview handles each case:
  - `fileKey` matches an existing source: its songs are replaced.
  - New `fileKey`: add a new source, **or** choose "this replaces X" (renamed playlist, browser copy like `Liked_Songs (1).csv`). The source keeps its `id` and takes the new `fileKey` and name.
  - Existing source not in the upload: kept by default, with a checkbox to remove it.
  - Two files in one upload with the same `fileKey`: merged, and the preview says so.
- Merge (writes `catalog` only, never `user`):
  - Replace each re-imported source's `entries`.
  - Upsert songs from the import.
  - If a song already has features and the import has none for it, keep the stored features.
  - Remove songs that are no longer in any source (their tags stay; see §4 rules).
- Not undoable; the preview is the confirmation step.

### 6.2 Tag CSV export (for the LLM)
**Export Tags** is a modal opened from the Song Bank card. The user is never sent to another page, and the modal has no song table of its own.

Songs (choose one):
- **All songs**
- **Songs missing a property**: pick the property
- **Selected songs**: the rows selected in the Song Bank (so "select all" there covers every filtered song). Disabled, with a hint to select songs first, when nothing is selected.

Columns: each property has a three-way choice.
- **Not included**: no column in the CSV.
- **Reference only**: a column with the existing tags, as context for the LLM (e.g. Genre helping it choose Language). The prompt tells it to leave that column unchanged.
- **Fill in**: a column with the existing tags, which the prompt asks the LLM to fill. The prompt does not tell it to keep existing values: the user decides what to keep at import.

Genre, Language and the user's own list and yes/no properties start on Fill in; number properties start on Not included, since an LLM cannot know, say, a personal rating. The fixed song columns below are always included as reference.
- `song_id, title, artist, album, year`
- `energy, valence, danceability, tempo`
- then one column per property that is Reference only or Fill in, named by property name, with existing tags filled in.

Value encoding:
- multi-values separated by `; `
- tree values as full paths (`Rock > Indie Rock`)
- booleans `true` / `false`
- blank = untagged

Output: **one CSV with all the chosen songs**; no chunking and no zip. Multiple files can be added later if a real problem shows up.

Prompt: the modal also generates a prompt to copy. The user downloads the CSV, uploads it to their LLM of choice and pastes the prompt. The prompt:
- explains which columns to fill in and which are reference only, with advice on how
- lists each Fill in property, its type and its allowed values (the full genre tree for Genre)
- states the encoding rules
- always tells the LLM to fill the CSV using only the listed values, so the CSV never carries new genres or other new values
- always tells the LLM to leave a cell blank when nothing fits, to keep `song_id` and the row order unchanged, and to give its answer as a new CSV file (not text in the chat), since the import takes files only
- has two options in the modal:
  - a checkbox that adds: after the CSV, explore new subgenres for the songs that match none of the genres and discuss a better breakdown of my genre tree. That discussion happens in the chat afterwards, and the user changes their tree in the app themselves.
  - a free-text box whose contents are added to the prompt.
- Exact wording is settled when the prompt is built, and tried with a real LLM.

### 6.3 Tag CSV import (LLM output)
- **Import Tags** is a modal opened from the Song Bank card. It takes a CSV file only (dropped or chosen), with no paste box.
- Match by `song_id`, falling back to normalized title + first artist. Report unmatched rows.
- Resolve labels and paths to IDs (§4 ID policy). A tree value without a path resolves only if exactly one node has that name; otherwise it is unknown. A name renamed since export is also unknown. **Unknown values** are skipped, never created or mapped. The preview lists each one with the number of songs it affects; the user can add it to their list and import again.
- **Choice per property:** each property column in the file is set to **Skip** (its tags are not taken), **Fill blanks** (default; set only on songs with no value for it) or **Overwrite** (replace what is there). The LLM is not told to keep existing values, so this is where the user decides, column by column. The counts update when a choice changes.
- **Blank cells never erase existing tags.**
- The preview is a summary only, with no list of individual songs: a headline ("312 songs will change"), a line per property found in the file with its count and its Skip / Fill blanks / Overwrite choice, and, only when there are any, the problems (unmatched rows, skipped unknown values with song counts, ignored columns, unreadable cells such as text in a number column). It also holds the Apply button. After applying, the modal closes and the usual undo snackbar appears.
- Show a summary preview before applying, e.g. "312 songs change · 41 unknown values skipped · 3 unmatched rows".
- Applying it is one undo step.

### 6.4 TuneMyMusic export
- **Export Playlists** is a button on the Playlists tab, beside (+). It opens a modal listing every playlist with a checkbox and its song count. Empty playlists are greyed out. The **Export** button downloads the CSV; the modal then closes. It reminds the user that uploading again to TuneMyMusic creates duplicate playlists in Spotify.
- One CSV with three columns, **Title, Artist Name, Playlist name**: each song of each ticked playlist gets a row, repeated once per playlist it is in, with the playlist's name in the third column. Rows follow the playlist's order.
- Artist Name is the song's first (primary) artist, which is what matches best on Spotify.
- UTF-8, no byte-order mark.

### 6.5 Library file (backup)
- `library.json` = `LibraryFile`: a manual backup/export, not the main way of saving (Supabase is).
- **Download backup** from the account menu. **Restore from backup** loads a file and replaces the whole library (confirm first; not undoable); it then uploads like any other change.
- Validated with zod and run through `migrate()` on load.

---

## 7. Persistence and sync

### 7.1 Layers
- **`LibraryStore` interface** (`src/sync/`): `load()` / `saveCatalog()` / `saveUser()`. Components and slices never call Supabase or IndexedDB directly.
- **IndexedDB cache:** the latest `catalog` and `user`, written right away (debounced ~1s) so reloads are instant and the app works offline, plus a "not yet uploaded" flag for each part. Keyed by user ID, so a second account on the same browser never sees or uploads the first one's data. Also holds per-device settings.
- **Supabase:** the durable copy. Requires sign-in (Google or email magic link, PKCE flow).
- `migrate()` runs on **every** load: IndexedDB cache, Supabase and `library.json`. An app update must upgrade a friend's saved data in place.

### 7.2 Supabase storage
```
libraries
  user_id         uuid  primary key, references auth.users
  schema_version  int
  catalog         jsonb
  userdata        jsonb
  updated_at      timestamptz
```
- Row-level security: a user can only select/insert/update their own row.
- `catalog` uploads only after an import or source removal.
- **Save locally fast, upload less often:** IndexedDB is written within ~1s; `userdata` uploads after ~10s without edits, or when the tab is hidden.
- **On open:** show the local copy at once. For each part, if this device has changes not yet uploaded, upload them; otherwise download the cloud copy.
- **Last save wins.** No revision numbers, conflict prompt or merging: simplicity is preferred over protecting simultaneous use of two devices, and the loss is accepted.
- **No compression yet.** It can be added later inside `LibraryStore`.
- Size at ~5k songs: catalog ~3.3 MB, userdata ~0.9–1.7 MB.
- Warn on tab close if there are changes not yet uploaded.
- The Supabase URL and anon key are public by design; the service-role key never ships in the app.
- Launch checklist: separate dev and prod Supabase projects. Free-tier projects pause after ~7 days idle; keep prod awake with a scheduled ping (e.g. a weekly GitHub Action).

### 7.3 Undo
- Every change to `user` data is undoable: bulk or single edits, deletes, tag-CSV imports.
- Custom history of `user` snapshots (cheap thanks to structural sharing), capped at ~50 steps, with redo.
- Snackbar after each change ("Tagged 42 songs · Undo"), plus Cmd/Ctrl+Z and Shift+Cmd/Ctrl+Z.
- Text edits (names, descriptions) form one step on blur, not one per keystroke.
- Session-only: never persisted or synced. An undo is a normal change that saves and syncs.
- Loading a library (from the cloud or a backup) clears the history.
- The catalog is never part of undo.

---

## 8. `<SongTable>`: the reusable table

One component built on `@tanstack/react-table` (sorting, column visibility/order, selection) and `@tanstack/react-virtual` (row virtualization), rendered with MUI table components. Feature code never imports the TanStack libraries directly.

```ts
type ColumnKey = string;   // a meta key ('title', 'year', …), a FeatureKey, a PropertyId or a MoodId
interface ExtraColumn { key: ColumnKey; header: string; value: (id: SongId) => number | string | null }
interface RowAction   { label: string; onSelect: (id: SongId) => void }

interface SongTableProps {
  songIds: SongId[];
  viewKey: string;                 // column state saved per device under this key, e.g. "songBank", "playlist:<id>", "mood:<id>"
  defaultColumns: ColumnKey[];
  extraColumns?: ExtraColumn[];    // e.g. a mood score column on the mood page
  selectable?: boolean;
  searchable?: boolean;            // search box over title, artist, album; on for the Song Bank only
  showPosition?: boolean;          // "#" column = position in songIds; on for playlists
  onSelectionChange?: (ids: SongId[]) => void;
  rowActions?: RowAction[];
  dateAddedSourceId?: SourceId;    // show Date Added as it is in this one source
}
```

Requirements:
- Sorting on one or several columns. With no sort applied, rows follow `songIds`; clicking `#` returns to that order.
- Column show/hide and reordering, saved per `viewKey`.
- Virtualized rows (smooth with 5,000+ songs) and a sticky header.
- Row selection with actions on the selection; "select all" covers every filtered row.
- Optional search (`searchable`).
- Custom cells:
  - tags as chips (one neutral theme style)
  - tree values as `Rock › Indie`
  - small bar indicators for 0..1 features
  - inline editing of tags

---

## 9. Folder structure

```
src/
  app/          store.ts, theme.ts, routes.tsx, App.tsx
  domain/       types.ts, schema.ts (zod), names.ts (derived IDs), features.ts, builtins.ts, ids.ts, tags.ts, properties.ts, conditions.ts (rule matching), distance.ts, metric.ts (song-to-song distance), playlistEngine.ts, moods.ts, measures.ts, smoothOrder.ts, tree.ts, importMerge.ts, migrate.ts
  io/           exportify.ts, tagCsv.ts, tagPrompt.ts, tuneMyMusic.ts, libraryFile.ts
  sync/         libraryStore.ts (interface), indexedDbCache.ts, supabaseStore.ts, auth.ts, syncMiddleware.ts
  store/        catalogSlice.ts, userSlice.ts (properties/tags/moods/similarityMeasures/playlists), undo.ts, uiSlice.ts, selectors.ts
  components/   SongTable/, TagChip/, TreeEditor/, RuleBuilder/, ImportPreviewDialog/
  features/     auth/, onboarding/, songBank/, properties/, playlists/, analyze/
supabase/       SQL migrations (libraries table, row-level security)
test/fixtures/  small Exportify CSVs/zip, sample LLM output (including messy cases)
```

---

## 10. Milestones

Each milestone ends with typecheck, lint and tests passing, plus a manual check in the browser. Until milestone 8 there are no accounts: the library lives in one browser, and the backup file is the only copy elsewhere.

1. **Foundation**
   - Vite + TS + MUI theme (Figtree) + Redux store + HashRouter with 4 tab routes.
   - Domain types and zod schemas in the final `{ catalog, user }` shape.
   - Exportify zip import with preview and `mergeImport`.
   - `<SongTable>` (TanStack) on the Song Bank.
   - `LibraryStore` with the IndexedDB implementation; download/restore backup.
   - *Done when:* importing a real Exportify zip shows all songs, sortable with selectable columns, and a reload keeps them.
2. **Properties and manual tagging**
   - Properties tab: built-in Genre and Language plus custom property CRUD.
   - Genre tree editor.
   - Tag cells in the table; bulk tagging of selected rows; undo for all user-data changes.
   - Property page; Song Bank filter bar and search (builds the condition matcher that playlists reuse).
3. **LLM tag round-trip**
   - Tag CSV export modal: song choice, column choice, one CSV, generated prompt with options.
   - (?) help modal for the Import / Export row.
   - Tag CSV import with diff preview, unknown-value resolution and merge modes.
4. **Moods**
   - Shared feature table and weighted L2 `distance`.
   - Mood CRUD, Low/Off/High pills with weights, scoring, ranked mood detail page, mood columns.
5. **Smart playlists and export**
   - Sources and Playlists tab.
   - Playlist detail page with rule builder and order.
   - Include / exclude / reset actions on Song Bank selections.
   - TuneMyMusic CSV export (verify format first).
6. **Similarity measures and smooth ordering**
   - Similarity Measures section on the Properties tab, view and edit pages with a "songs most like…" preview.
   - `smoothOrder` and the Sort by / Smooth switch on playlists.
   - Verify that TuneMyMusic keeps row order, or this has no effect in Spotify.
7. **Analyze**
   - Scatter plot with axis pickers (X, Y, optional Z), colour-by, a Show filter, hover and a click-to-pin details panel; lazy-loaded.
   - *Done when:* the whole library plots smoothly in 2D and 3D and a point opens its details.
8. **Accounts and sync**
   - Supabase project (created by the user), `libraries` table and row-level security as SQL migrations.
   - Sign-in screen (Google + email magic link, PKCE); sign-out.
   - Supabase `LibraryStore`: separate catalog/user uploads, last save wins, sync status, unsynced-changes warning.
   - Move the library already saved in the browser (before accounts existed) into the first account that signs in there.
   - Deploy to Cloudflare Pages; register its URL as a Supabase redirect URL.
   - *Done when:* a library imported on one browser appears after signing in on another, and edits made offline upload on reconnect.
9. **Launch for friends**
   - First-run onboarding (how to use Exportify) and (?) help content.
   - Separate dev and prod Supabase projects; keep-awake ping for prod.
   - Final check in Chrome, Safari and Firefox.
10. **Album art** (optional, last)
   - Look up covers by ISRC via MusicBrainz / Cover Art Archive and store the image link in the catalog as an enrichment step; thumbnails in `<SongTable>`.
   - Verify rate limits, required client identification and browser access first.

---

## 11. Open questions

- Exact TuneMyMusic CSV columns (see §1).
- Later: direct Spotify Web API sync to update playlists in place instead of duplicating them via TuneMyMusic.
