import { readFileSync } from 'node:fs';
import JSZip from 'jszip';
import { describe, expect, test } from 'vitest';
import { parseExportifyCsv, readExportifyFiles } from '../../src/io/exportify';

const fixture = readFileSync('test/fixtures/Liked_Songs.csv', 'utf8');

const HEADERS = [
  'Track URI', 'ISRC', 'Track Name', 'Album Name', 'Artist Name(s)', 'Release Date', 'Duration (ms)', 'Added At',
  'Danceability', 'Energy', 'Key', 'Loudness', 'Mode', 'Speechiness', 'Acousticness', 'Instrumentalness',
  'Liveness', 'Valence', 'Tempo', 'Time Signature',
];
const FEATURES = '0.5,0.6,2,-5.5,1,0.04,0.3,0,0.1,0.2,120,4';

const row = (over: Partial<Record<'uri' | 'isrc' | 'title' | 'artists' | 'date' | 'added' | 'features', string>> = {}) => {
  const r = {
    uri: 'spotify:track:aaa', isrc: 'USSM19400916', title: 'Song', artists: 'Someone',
    date: '1994-08-23', added: '2026-01-02T00:00:00Z', features: FEATURES, ...over,
  };
  return `${r.uri},${r.isrc},"${r.title}","Album","${r.artists}",${r.date},1000,${r.added},${r.features}`;
};
const csv = (...rows: string[]) => [HEADERS.join(','), ...rows].join('\n');

describe('parseExportifyCsv with the sample export', () => {
  const parsed = parseExportifyCsv('Liked_Songs.csv', fixture);

  test('reads every row despite the byte-order mark', () => {
    expect(parsed.name).toBe('Liked Songs');
    expect(parsed.fileKey).toBe('liked songs');
    expect(parsed.rowCount).toBe(450);
    expect(parsed.songs).toHaveLength(450);
    expect(parsed.entries).toHaveLength(450);
    expect(parsed.skipped).toEqual([]);
    expect(parsed.songs.every((song) => song.features !== null)).toBe(true);
  });

  test('splits artists on ";" and keeps commas inside names', () => {
    const names = new Map(parsed.artists.map((artist) => [artist.id, artist.name]));
    expect(names.get('artist:marlow, the younger')).toBe('Marlow, The Younger');
    expect(names.get('artist:nova reyes')).toBe('Nova Reyes');
  });

  test('uppercases ISRC', () => {
    expect(parsed.songs.some((song) => song.isrc === 'ZZXYZ1600042')).toBe(true);
  });
});

describe('parseExportifyCsv edge cases', () => {
  test('skips local files and counts them', () => {
    const parsed = parseExportifyCsv('a.csv', csv(row(), row({ uri: 'spotify:local:x:y:z:200', isrc: '' })));
    expect(parsed.localFiles).toBe(1);
    expect(parsed.songs).toHaveLength(1);
    expect(parsed.skipped).toEqual([]);
  });

  test('reports rows it cannot use, with a reason', () => {
    const parsed = parseExportifyCsv(
      'a.csv',
      csv(row({ isrc: '' }), row({ uri: 'spotify:episode:abc' }), row({ title: '' })),
    );
    expect(parsed.songs).toEqual([]);
    expect(parsed.skipped).toEqual([
      { row: 2, reason: 'No valid ISRC' },
      { row: 3, reason: 'Not a Spotify track' },
      { row: 4, reason: 'No title' },
    ]);
  });

  test('sets features to null when any is missing or out of range', () => {
    const missing = parseExportifyCsv('a.csv', csv(row({ features: '0.5,,2,-5.5,1,0.04,0.3,0,0.1,0.2,120,4' })));
    const bad = parseExportifyCsv('a.csv', csv(row({ features: '7,0.6,2,-5.5,1,0.04,0.3,0,0.1,0.2,120,4' })));
    expect(missing.songs[0]?.features).toBeNull();
    expect(bad.songs[0]?.features).toBeNull();
  });

  test('works with no audio feature columns at all', () => {
    const text = `${HEADERS.slice(0, 8).join(',')}\n${row().split(',').slice(0, 8).join(',')}`;
    expect(parseExportifyCsv('a.csv', text).songs[0]?.features).toBeNull();
  });

  test('keeps an unknown release date as empty', () => {
    expect(parseExportifyCsv('a.csv', csv(row({ date: '' }))).songs[0]?.releaseDate).toBe('');
  });

  test('keeps one entry per track, with the earliest date', () => {
    const parsed = parseExportifyCsv(
      'a.csv',
      csv(row({ added: '2026-05-01T00:00:00Z' }), row({ added: '2026-01-01T00:00:00Z' })),
    );
    expect(parsed.songs).toHaveLength(1);
    expect(parsed.entries).toEqual([{ songId: 'spotify:track:aaa', addedAt: '2026-01-01T00:00:00Z' }]);
  });

  test('rejects a file that is missing a required column', () => {
    expect(() => parseExportifyCsv('a.csv', 'Track URI,Track Name\nx,y')).toThrow(/ISRC/);
  });
});

describe('readExportifyFiles', () => {
  test('reads CSVs inside a zip and loose CSVs, ignoring macOS metadata', async () => {
    const zip = new JSZip();
    zip.file('Bangers.csv', csv(row()));
    zip.file('__MACOSX/._Bangers.csv', 'junk');
    const bytes = await zip.generateAsync({ type: 'uint8array' });

    const result = await readExportifyFiles([
      new File([bytes as BlobPart], 'export.zip'),
      new File([csv(row())], 'Chill_Mix.csv'),
    ]);

    expect(result.sources.map((source) => source.name)).toEqual(['Bangers', 'Chill Mix']);
    expect(result.errors).toEqual([]);
  });

  test('reports files it cannot read and keeps the good ones', async () => {
    const result = await readExportifyFiles([
      new File(['nope'], 'photo.png'),
      new File(['not a zip'], 'broken.zip'),
      new File(['a,b\n1,2'], 'other.csv'),
      new File([csv(row())], 'ok.csv'),
    ]);
    expect(result.sources).toHaveLength(1);
    expect(result.errors.map((error) => error.filename)).toEqual(['photo.png', 'broken.zip', 'other.csv']);
  });
});
