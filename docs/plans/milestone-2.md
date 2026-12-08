# Milestone 2 plan: Properties and manual tagging

**Done when:** you can tag songs one at a time or in bulk, using your own properties and genre tree, filter the Song Bank by those tags, undo any change, and a reload keeps it all.

Not in this milestone: LLM export and import (M3), moods (M4), playlists and removing sources (M5), accounts (M6).

## Before any code
- Download a backup from the account menu. This milestone upgrades your saved library in place.
- Work on a `milestone-2` branch. One commit per step below; nothing is pushed until you ask.
- No new dependencies. The tree editor is built from MUI list components.

## Steps

| # | Step | Check |
|---|---|---|
| 1 | **Built-in properties:** Genre and Language with starter content, added to new and existing libraries (`schemaVersion` 2 and a `migrate()` step). `newId` and the naming rules. Ask the browser not to evict the saved library | A version 1 backup restores with Genre and Language added |
| 2 | **Tree and tag rules** (tests first): descendants, paths, most-specific tagging, bulk Add / Remove / Replace / Set / Clear | Unit tests |
| 3 | **Property editing rules** (tests first): rename, delete, merge, move a node, multiple to single, narrower number range, and the matching changes to playlist rules | Unit tests |
| 4 | **Undo:** history of `user` changes (50 steps, with redo), snackbar with Undo, Cmd/Ctrl+Z | Undo and redo restore exact data; loading a backup clears the history |
| 5 | **Properties tab:** genre tree editor, property cards, property page with options, settings and song counts | Create one property of each type; merge and delete values, then undo |
| 6 | **Tags in the table:** a column per property, chips, `Rock › Indie` paths, editing in the cell | Tag a song, reload, still tagged |
| 7 | **Filter bar and search:** the condition matcher that playlists will reuse, filters for properties, Source, Artist and number fields | Unit tests for the matcher; counts match in the browser |
| 8 | **Selection and bulk tagging:** Select toggle, "select all" covers every filtered song, bulk tag dialog | Filter, select all, tag, undo |
| 9 | **Final check:** typecheck, lint, tests, walk-through with 5,000 songs | The "done when" line above |

## Starter content
All of it can be edited or deleted afterwards. It is also the list of allowed values the LLM will see in M3.

**Genre**
| Top level | Children |
|---|---|
| Pop | Dance Pop, Indie Pop, Synth-pop |
| Rock | Alternative Rock, Indie Rock, Classic Rock, Punk, Metal |
| Hip Hop | Rap, Trap, Boom Bap |
| R&B | Soul, Contemporary R&B, Bedroom R&B |
| Electronic | House, Techno, Ambient, Drum and Bass |
| Latin | Reggaeton, Salsa, Bossa Nova, MPB |
| Jazz | Vocal Jazz, Bebop, Jazz Fusion |
| Classical | Baroque, Romantic, Modern Classical |
| Folk and Country | Folk, Singer-Songwriter, Country, Americana |
| Funk and Disco | Funk, Disco |
| Reggae and Afrobeats | Reggae, Dancehall, Afrobeats |

**Language:** English, Spanish, Portuguese, French, Italian, German, Japanese, Korean, Mandarin, Cantonese, Hindi, Punjabi, Arabic, Instrumental

## Choices made here
- Property, Source and Artist filters are always visible. Number fields (audio features, year, duration, number properties) are added through "Add filter", to keep the bar short.
- Tree nodes move with a "Move to…" menu, not drag and drop.
- Filters last while the app is open and are not saved.
- Default Song Bank columns become Title, Artist, Genre, Language, Date Added, Energy. Album stays available in "Choose columns".
