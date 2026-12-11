import { describe, expect, test } from 'vitest';
import { GENRE_ID, LANGUAGE_ID } from '../../src/domain/builtins';
import { emptyLibrary } from '../../src/domain/migrate';
import { defaultRoles, encodeTag, songsFor, tagTable, TAG_FIXED_COLUMNS } from '../../src/domain/tagExport';
import type { AudioFeatures, LibraryFile, Song } from '../../src/domain/types';

const features: AudioFeatures = {
  danceability: 0.5, energy: 0.64, valence: 0.3, speechiness: 0.1, acousticness: 0.2, instrumentalness: 0,
  liveness: 0.1, tempo: 120.5, loudness: -8, key: 5, mode: 1, timeSignature: 4,
};

function song(id: string, title: string, artists: string[], extra: Partial<Song> = {}): Song {
  return {
    id, isrc: 'ZZ0000000000', title, artistIds: artists.map((name) => `artist:${name.toLowerCase()}`),
    album: 'Album', releaseDate: '1993-05-17', durationMs: 1000, features, ...extra,
  };
}

function library(): LibraryFile {
  const lib = emptyLibrary();
  lib.catalog.songs = {
    s1: song('s1', 'One', ['Marlow, The Younger', 'Otto']),
    s2: song('s2', 'Two', ['Nova'], { features: null, releaseDate: '' }),
    s3: song('s3', 'Three', ['Nova']),
  };
  lib.catalog.artists = {
    'artist:marlow, the younger': { id: 'artist:marlow, the younger', name: 'Marlow, The Younger' },
    'artist:otto': { id: 'artist:otto', name: 'Otto' },
    'artist:nova': { id: 'artist:nova', name: 'Nova' },
  };
  lib.user.properties.rating = { id: 'rating', name: 'Rating', type: 'number', integer: false, min: null, max: null };
  lib.user.properties.seen = { id: 'seen', name: 'Seen live', type: 'boolean' };
  lib.user.properties.mood = {
    id: 'mood', name: 'Aa mood', type: 'select', multi: true,
    options: [{ id: 'calm', label: 'Calm' }, { id: 'loud', label: 'Loud' }],
  };
  return lib;
}

const genre = (lib: LibraryFile) => lib.user.properties[GENRE_ID]!;
const nodeId = (lib: LibraryFile, label: string) => {
  const def = genre(lib);
  if (def.type !== 'tree') throw new Error('expected a tree');
  return Object.values(def.nodes).find((node) => node.label === label)!.id;
};

describe('which properties start in the export', () => {
  test('fills in everything but numbers', () => {
    const roles = defaultRoles(library().user);
    expect(roles[GENRE_ID]).toBe('fill');
    expect(roles[LANGUAGE_ID]).toBe('fill');
    expect(roles.seen).toBe('fill');
    expect(roles.mood).toBe('fill');
    expect(roles.rating).toBe('none');
  });
});

describe('songsFor', () => {
  test('all songs, in library order', () => {
    const { catalog, user } = library();
    expect(songsFor(catalog, user, { kind: 'all' })).toEqual(['s1', 's2', 's3']);
  });

  test('selected songs keep the selection order and drop unknown ones', () => {
    const { catalog, user } = library();
    expect(songsFor(catalog, user, { kind: 'selected', songIds: ['s3', 'gone', 's1'] })).toEqual(['s3', 's1']);
  });

  test('songs missing a property have no tag for it, and false counts as tagged', () => {
    const lib = library();
    lib.user.tags = { s1: { seen: false, mood: ['calm'] }, s2: { seen: true } };
    expect(songsFor(lib.catalog, lib.user, { kind: 'missing', propertyId: 'seen' })).toEqual(['s3']);
    expect(songsFor(lib.catalog, lib.user, { kind: 'missing', propertyId: 'mood' })).toEqual(['s2', 's3']);
  });
});

describe('encodeTag', () => {
  test('writes labels, joined by "; "', () => {
    const lib = library();
    expect(encodeTag(lib.user.properties.mood!, ['loud', 'calm'])).toBe('Loud; Calm');
  });

  test('writes tree values as full paths', () => {
    const lib = library();
    const ids = [nodeId(lib, 'Indie Rock'), nodeId(lib, 'Rap')];
    expect(encodeTag(genre(lib), ids)).toBe('Rock > Indie Rock; Hip Hop > Rap');
  });

  test('writes booleans and numbers, and skips values that no longer exist', () => {
    const lib = library();
    expect(encodeTag(lib.user.properties.seen!, false)).toBe('false');
    expect(encodeTag(lib.user.properties.rating!, 7.5)).toBe('7.5');
    expect(encodeTag(lib.user.properties.mood!, ['gone', 'calm'])).toBe('Calm');
    expect(encodeTag(lib.user.properties.mood!, undefined)).toBe('');
  });
});

describe('tagTable', () => {
  const roles = { ...defaultRoles(library().user), rating: 'reference' as const, seen: 'none' as const };

  test('has the song columns, then the chosen properties: built-ins first, then by name', () => {
    const { catalog, user } = library();
    const { header } = tagTable(catalog, user, ['s1'], roles);
    expect(header).toEqual([...TAG_FIXED_COLUMNS, 'Genre', 'Language', 'Aa mood', 'Rating']);
  });

  test('writes one row per song, with existing tags filled in', () => {
    const lib = library();
    lib.user.tags = { s1: { [GENRE_ID]: [nodeId(lib, 'Punk')], rating: 3 } };
    const { header, rows } = tagTable(lib.catalog, lib.user, ['s2', 's1'], roles);
    const cell = (row: string[], column: string) => row[header.indexOf(column)];
    expect(rows).toHaveLength(2);

    const [two, one] = rows as [string[], string[]];
    expect(cell(one, 'song_id')).toBe('s1');
    expect(cell(one, 'title')).toBe('One');
    expect(cell(one, 'artist')).toBe('Marlow, The Younger; Otto');
    expect(cell(one, 'album')).toBe('Album');
    expect(cell(one, 'year')).toBe('1993');
    expect(cell(one, 'energy')).toBe('0.64');
    expect(cell(one, 'tempo')).toBe('120.5');
    expect(cell(one, 'Genre')).toBe('Rock > Punk');
    expect(cell(one, 'Rating')).toBe('3');
    expect(cell(one, 'Language')).toBe('');

    // No audio features and no release date leave their cells blank.
    expect(cell(two, 'year')).toBe('');
    expect(cell(two, 'energy')).toBe('');
    expect(cell(two, 'tempo')).toBe('');
  });
});
