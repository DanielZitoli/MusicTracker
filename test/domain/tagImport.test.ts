import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { GENRE_ID, LANGUAGE_ID } from '../../src/domain/builtins';
import { mergeImport } from '../../src/domain/importMerge';
import { emptyLibrary } from '../../src/domain/migrate';
import { readReply } from '../../src/domain/tagImport';
import type { Catalog, PropertyId, UserData } from '../../src/domain/types';
import { parseExportifyCsv } from '../../src/io/exportify';
import { readTagCsv } from '../../src/io/tagCsv';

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
