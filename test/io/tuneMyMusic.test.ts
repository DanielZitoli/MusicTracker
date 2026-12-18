import Papa from 'papaparse';
import { describe, expect, test } from 'vitest';
import { TUNE_MY_MUSIC_FILENAME, tuneMyMusicCsv } from '../../src/io/tuneMyMusic';
import type { Catalog, Song } from '../../src/domain/types';

const song = (id: string, title: string, artistIds: string[]): Song => ({
  id, isrc: 'USAAA0000001', title, artistIds, album: '', releaseDate: '', durationMs: 1000, features: null,
});

const catalog: Catalog = {
  artists: {
    a: { id: 'a', name: 'Tyler, The Creator' },
    b: { id: 'b', name: 'Júlia Marés' },
    c: { id: 'c', name: 'Feat Guest' },
  },
  songs: {
    one: song('one', 'Song, With "Quotes"', ['a', 'c']),
    two: song('two', 'Canção', ['b']),
    three: song('three', 'No Artist', []),
  },
  sources: {},
};

const parse = (text: string) => Papa.parse<string[]>(text, { skipEmptyLines: true }).data;

describe('tuneMyMusicCsv', () => {
  test('has the three columns TuneMyMusic reads', () => {
    expect(parse(tuneMyMusicCsv(catalog, []))).toEqual([['Title', 'Artist Name', 'Playlist name']]);
  });

  test('repeats each song once for every playlist it is in, in playlist order', () => {
    const rows = parse(
      tuneMyMusicCsv(catalog, [
        { name: 'Rock', songIds: ['two', 'one'] },
        { name: 'Chill', songIds: ['one'] },
      ]),
    );
    expect(rows.slice(1)).toEqual([
      ['Canção', 'Júlia Marés', 'Rock'],
      ['Song, With "Quotes"', 'Tyler, The Creator', 'Rock'],
      ['Song, With "Quotes"', 'Tyler, The Creator', 'Chill'],
    ]);
  });

  test('uses the first artist only, and a blank when a song has none', () => {
    const rows = parse(tuneMyMusicCsv(catalog, [{ name: 'P', songIds: ['one', 'three'] }]));
    expect(rows[1]?.[1]).toBe('Tyler, The Creator');
    expect(rows[2]).toEqual(['No Artist', '', 'P']);
  });

  test('skips songs that are no longer in the catalog', () => {
    expect(parse(tuneMyMusicCsv(catalog, [{ name: 'P', songIds: ['gone', 'two'] }]))).toHaveLength(2);
  });

  test('is plain UTF-8 with no byte-order mark and ends with a newline', () => {
    const text = tuneMyMusicCsv(catalog, [{ name: 'P', songIds: ['two'] }]);
    expect(text.charCodeAt(0)).not.toBe(0xfeff);
    expect(text.startsWith('Title,Artist Name,Playlist name\n')).toBe(true);
    expect(text.endsWith('\n')).toBe(true);
    expect(text).toContain('Canção');
  });

  test('has a fixed file name', () => {
    expect(TUNE_MY_MUSIC_FILENAME).toBe('song-psychic-playlists.csv');
  });
});
