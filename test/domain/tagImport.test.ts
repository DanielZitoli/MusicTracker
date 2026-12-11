import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { GENRE_ID, LANGUAGE_ID } from '../../src/domain/builtins';
import { mergeImport } from '../../src/domain/importMerge';
import { emptyLibrary } from '../../src/domain/migrate';
import { defaultRoles, songsFor, tagTable } from '../../src/domain/tagExport';
import { planTagImport, readReply, type ImportChoice } from '../../src/domain/tagImport';
import type { Catalog, PropertyId, UserData } from '../../src/domain/types';
import { parseExportifyCsv } from '../../src/io/exportify';
import { readTagCsv, tagCsvText } from '../../src/io/tagCsv';

const exportify = readFileSync('test/fixtures/Liked_Songs.csv', 'utf8');
const messy = readFileSync('test/fixtures/tag_reply_messy.csv', 'utf8');

const catalog: Catalog = mergeImport(
  emptyLibrary().catalog,
  [parseExportifyCsv('Liked_Songs.csv', exportify)],
  { replaces: {}, remove: [] },
  '2026-12-01T00:00:00Z',
);

function user(): UserData {
  const { user } = emptyLibrary();
  user.properties.seen = { id: 'seen', name: 'Seen live', type: 'boolean' };
  user.properties.rating = { id: 'rating', name: 'Rating', type: 'number', integer: true, min: 1, max: 5 };
  user.properties.era = {
    id: 'era', name: 'Era', type: 'select', multi: false,
    options: [{ id: 'old', label: 'Old school' }, { id: 'new', label: 'New wave' }],
  };
  return user;
}

const DONT_WAKE = 'spotify:track:K4nfzoIdJ6NKdKdnIizHJI';
const CANCAO = 'spotify:track:EvBLeFkv5A7eIWYvvEXefq';
const INK = 'spotify:track:kyriAIR9QxofjOaZlrjHLt'; // the reply has a damaged copy of this ID
const ETE = 'spotify:track:MemxN7LDhE8DtiUTDQGm7w';

const node = (data: UserData, label: string) => {
  const def = data.properties[GENRE_ID]!;
  if (def.type !== 'tree') throw new Error('expected a tree');
  return Object.values(def.nodes).find((n) => n.label === label)!.id;
};
const optionId = (data: UserData, propertyId: PropertyId, label: string) => {
  const def = data.properties[propertyId]!;
  if (def.type !== 'select') throw new Error('expected options');
  return def.options.find((o) => o.label === label)!.id;
};

describe('readReply with a messy reply', () => {
  const data = user();
  const reply = readReply(readTagCsv(messy), catalog, data);

  test('finds the property columns whatever their case, and lists the ones it ignores', () => {
    expect(reply.columns.map((c) => c.propertyId)).toEqual([GENRE_ID, LANGUAGE_ID, 'seen', 'rating', 'era']);
    expect(reply.ignored).toEqual(['Notes', 'Mood']);
  });

  test('matches rows by song_id, then by title and first artist, and lists the rest', () => {
    expect(Object.keys(reply.songs).sort()).toEqual([CANCAO, DONT_WAKE, INK, ETE].sort());
    expect(reply.unmatched).toEqual([{ row: 6, label: 'Nobody' }]);
  });

  test('turns labels and paths into IDs', () => {
    expect(reply.songs[CANCAO]).toEqual({
      [GENRE_ID]: [node(data, 'Bossa Nova')],
      [LANGUAGE_ID]: [optionId(data, LANGUAGE_ID, 'Portuguese')],
    });
    expect(reply.songs[INK]).toEqual({ [GENRE_ID]: [node(data, 'Bebop')] });
    // A bare name works when only one node has it; case does not matter.
    expect(reply.songs[ETE]).toEqual({
      [GENRE_ID]: [node(data, 'Rock')],
      [LANGUAGE_ID]: [optionId(data, LANGUAGE_ID, 'Instrumental')],
    });
  });

  test('the later row wins for a song that appears twice, but only for the cells it fills', () => {
    expect(reply.songs[DONT_WAKE]).toEqual({
      [GENRE_ID]: [node(data, 'Punk')],
      [LANGUAGE_ID]: [optionId(data, LANGUAGE_ID, 'English')],
      seen: true,
      rating: 5, // 4.6 rounded, as the property takes whole numbers
      era: ['old'], // one value only, so the first
    });
  });

  test('counts the songs behind each unknown value', () => {
    expect(reply.unknown).toEqual([
      { propertyId: GENRE_ID, value: 'Shoegaze', songs: 1 },
      { propertyId: LANGUAGE_ID, value: 'Klingon', songs: 1 },
    ]);
  });

  test('lists cells that could not be read', () => {
    expect(reply.unreadable).toEqual([
      { propertyId: 'seen', row: 3, text: 'maybe' },
      { propertyId: 'rating', row: 3, text: 'abc' },
    ]);
  });
});

describe('readReply matching', () => {
  const twins = (): Catalog => {
    const copy = structuredClone(catalog);
    const original = copy.songs[DONT_WAKE]!;
    copy.songs['spotify:track:twin'] = { ...original, id: 'spotify:track:twin' };
    return copy;
  };
  const table = (title: string, artist: string) => ({
    fields: ['title', 'artist', 'Genre'],
    rows: [{ title, artist, Genre: 'Rock' }],
  });

  test('a title and artist shared by two songs is unmatched rather than guessed', () => {
    const reply = readReply(table("Don't Wake the House", 'Marlow, The Younger'), twins(), user());
    expect(Object.keys(reply.songs)).toEqual([]);
    expect(reply.unmatched).toHaveLength(1);
  });

  test('a title and artist that only one song has is matched', () => {
    const reply = readReply(table("Don't Wake the House", 'Marlow, The Younger'), catalog, user());
    expect(Object.keys(reply.songs)).toEqual([DONT_WAKE]);
  });

  test('blank cells and a tree value with a path that does not exist', () => {
    const data = user();
    const reply = readReply(
      { fields: ['title', 'artist', 'Genre', 'Language'], rows: [{ title: 'Été Indien', artist: 'Northern Parade', Genre: 'Rock > Nope', Language: '' }] },
      catalog,
      data,
    );
    expect(reply.songs[ETE]).toBeUndefined();
    expect(reply.unknown).toEqual([{ propertyId: GENRE_ID, value: 'Rock > Nope', songs: 1 }]);
  });
});

/** The same choice for every property. */
const every = (choice: ImportChoice, ids: string[]) => Object.fromEntries(ids.map((id) => [id, choice]));

describe('planTagImport', () => {
  const IDS = [GENRE_ID, LANGUAGE_ID, 'seen', 'rating', 'era'];
  const setup = () => {
    const data = user();
    data.tags = {
      // Already has a genre and a "seen" answer of false, which still counts as tagged.
      [DONT_WAKE]: { [GENRE_ID]: [node(data, 'Metal')], seen: false },
      [CANCAO]: { [LANGUAGE_ID]: [optionId(data, LANGUAGE_ID, 'French')] },
    };
    return { data, reply: readReply(readTagCsv(messy), catalog, data) };
  };

  test('fill blanks only leaves every existing tag alone', () => {
    const { data, reply } = setup();
    const plan = planTagImport(reply, data, every('fill', IDS));
    expect(plan.user.tags[DONT_WAKE]).toEqual({
      [GENRE_ID]: [node(data, 'Metal')],
      seen: false,
      [LANGUAGE_ID]: [optionId(data, LANGUAGE_ID, 'English')],
      rating: 5,
      era: ['old'],
    });
    expect(plan.user.tags[CANCAO]).toEqual({
      [LANGUAGE_ID]: [optionId(data, LANGUAGE_ID, 'French')],
      [GENRE_ID]: [node(data, 'Bossa Nova')],
    });
  });

  test('counts the songs it changes, and how many per property', () => {
    const { data, reply } = setup();
    const plan = planTagImport(reply, data, every('fill', IDS));
    expect(plan.songsChanged).toBe(4);
    expect(plan.perProperty).toEqual({ [GENRE_ID]: 3, [LANGUAGE_ID]: 2, rating: 1, era: 1 });
  });

  test('overwrite replaces what is there, but only where the file has a value', () => {
    const { data, reply } = setup();
    const plan = planTagImport(reply, data, every('overwrite', IDS));
    expect(plan.user.tags[DONT_WAKE]).toEqual({
      [GENRE_ID]: [node(data, 'Punk')],
      seen: true,
      [LANGUAGE_ID]: [optionId(data, LANGUAGE_ID, 'English')],
      rating: 5,
      era: ['old'],
    });
    // The file says nothing about Cancao's seen or era, so nothing there is touched or erased.
    expect(plan.user.tags[CANCAO]).toEqual({
      [LANGUAGE_ID]: [optionId(data, LANGUAGE_ID, 'Portuguese')],
      [GENRE_ID]: [node(data, 'Bossa Nova')],
    });
  });

  test('takes nothing from a property that is not included', () => {
    const { data, reply } = setup();
    const plan = planTagImport(reply, data, { ...every('skip', IDS), [LANGUAGE_ID]: 'overwrite' });
    expect(Object.keys(plan.perProperty)).toEqual([LANGUAGE_ID]);
    expect(plan.user.tags[INK]).toBeUndefined();
    expect(plan.user.tags[DONT_WAKE]![GENRE_ID]).toEqual([node(data, 'Metal')]);
  });

  test('each property has its own choice', () => {
    const { data, reply } = setup();
    const plan = planTagImport(reply, data, { ...every('fill', IDS), [GENRE_ID]: 'overwrite', [LANGUAGE_ID]: 'skip' });
    // Genre is replaced, Language is not taken at all, "seen" keeps its existing false.
    expect(plan.user.tags[DONT_WAKE]![GENRE_ID]).toEqual([node(data, 'Punk')]);
    expect(plan.user.tags[DONT_WAKE]![LANGUAGE_ID]).toBeUndefined();
    expect(plan.user.tags[DONT_WAKE]!.seen).toBe(false);
    expect(plan.perProperty[LANGUAGE_ID]).toBeUndefined();
  });

  test('returns the same user data when nothing changes', () => {
    const { data, reply } = setup();
    const once = planTagImport(reply, data, every('overwrite', IDS));
    const again = planTagImport(reply, once.user, every('overwrite', IDS));
    expect(again.user).toBe(once.user);
    expect(again.songsChanged).toBe(0);
    expect(planTagImport(reply, data, {}).user).toBe(data);
  });

  test('importing an export of the same songs changes nothing, in either mode', () => {
    const data = user();
    data.tags = {
      [DONT_WAKE]: { [GENRE_ID]: [node(data, 'Punk'), node(data, 'Pop')], seen: false, rating: 3, era: ['new'] },
      [CANCAO]: { [LANGUAGE_ID]: [optionId(data, LANGUAGE_ID, 'Portuguese'), optionId(data, LANGUAGE_ID, 'French')] },
    };
    const roles = Object.fromEntries(Object.keys(data.properties).map((id) => [id, 'fill' as const]));
    const songIds = songsFor(catalog, data, { kind: 'all' });
    const csv = tagCsvText(tagTable(catalog, data, songIds, { ...defaultRoles(data), ...roles }));
    const reply = readReply(readTagCsv(csv), catalog, data);
    expect(reply.unmatched).toEqual([]);
    expect(reply.unknown).toEqual([]);
    expect(reply.unreadable).toEqual([]);
    for (const mode of ['fill', 'overwrite'] as const) {
      const plan = planTagImport(reply, data, every(mode, Object.keys(data.properties)));
      expect(plan.user).toBe(data);
    }
  });
});

describe('a large library', () => {
  test('exports, reads and merges 5,000 songs without noticeable delay', () => {
    const data = user();
    const big: Catalog = { songs: {}, artists: {}, sources: {} };
    const sample = catalog.songs[DONT_WAKE]!;
    for (let i = 0; i < 5000; i++) {
      const id = `spotify:track:big${i}`;
      big.songs[id] = { ...sample, id, title: `Song ${i}`, artistIds: [`artist:a${i % 300}`] };
      big.artists[`artist:a${i % 300}`] = { id: `artist:a${i % 300}`, name: `Artist ${i % 300}` };
      if (i % 2 === 0) data.tags[id] = { [GENRE_ID]: [node(data, 'Punk')] };
    }
    const roles = Object.fromEntries(Object.keys(data.properties).map((id) => [id, 'fill' as const]));

    const started = performance.now();
    const csv = tagCsvText(tagTable(big, data, songsFor(big, data, { kind: 'all' }), roles));
    const reply = readReply(readTagCsv(csv), big, data);
    const plan = planTagImport(reply, data, every('overwrite', Object.keys(data.properties)));
    const seconds = (performance.now() - started) / 1000;

    expect(reply.unmatched).toEqual([]);
    expect(plan.user).toBe(data);
    expect(seconds).toBeLessThan(3);
  });
});
