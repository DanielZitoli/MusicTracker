import { z } from 'zod';
import { FEATURE_KEYS, MOOD_FEATURES } from './features';
import { SCHEMA_VERSION, type LibraryFile, type MoodFeature } from './types';

export const SONG_ID_PATTERN = /^spotify:track:[A-Za-z0-9]+$/;
export const ISRC_PATTERN = /^[A-Z]{2}[A-Z0-9]{3}\d{7}$/;
export const RELEASE_DATE_PATTERN = /^\d{4}(-\d{2}(-\d{2})?)?$/;

const id = z.string().min(1);
const songId = z.string().regex(SONG_ID_PATTERN);
const unit = z.number().min(0).max(1);
const bit = z.union([z.literal(0), z.literal(1)]);

export const audioFeaturesSchema = z.object({
  danceability: unit,
  energy: unit,
  valence: unit,
  speechiness: unit,
  acousticness: unit,
  instrumentalness: unit,
  liveness: unit,
  tempo: z.number().min(0),
  loudness: z.number(),
  key: z.number().int().min(-1).max(11),
  mode: bit,
  timeSignature: z.number().int().min(0),
});

const songSchema = z.object({
  id: songId,
  isrc: z.string().regex(ISRC_PATTERN),
  title: z.string(),
  artistIds: z.array(id),
  album: z.string(),
  releaseDate: z.union([z.literal(''), z.string().regex(RELEASE_DATE_PATTERN)]),
  durationMs: z.number().int().min(0),
  features: audioFeaturesSchema.nullable(),
});

const sourceSchema = z.object({
  id,
  fileKey: z.string(),
  name: z.string(),
  importedAt: z.string(),
  entries: z.array(z.object({ songId, addedAt: z.string() })),
});

const treeNodeSchema = z.object({ id, label: z.string(), parentId: id.nullable() });

const propertyBase = { id, name: z.string() };
const propertySchema = z.discriminatedUnion('type', [
  z.object({
    ...propertyBase,
    type: z.literal('number'),
    integer: z.boolean(),
    min: z.number().nullable(),
    max: z.number().nullable(),
  }),
  z.object({ ...propertyBase, type: z.literal('boolean') }),
  z.object({
    ...propertyBase,
    type: z.literal('select'),
    multi: z.boolean(),
    options: z.array(z.object({ id, label: z.string() })),
  }),
  z.object({
    ...propertyBase,
    type: z.literal('tree'),
    multi: z.boolean(),
    nodes: z.record(z.string(), treeNodeSchema),
  }),
]);

const tagValueSchema = z.union([z.number(), z.boolean(), z.array(id).min(1)]);

const moodFeature = z.enum(MOOD_FEATURES as [MoodFeature, ...MoodFeature[]]);
const metricFeature = z.enum([...FEATURE_KEYS, 'year', 'durationMs']);
const weight = z.number().positive();

const moodSchema = z
  .object({
    id,
    name: z.string(),
    target: z.partialRecord(moodFeature, bit),
    weights: z.partialRecord(moodFeature, weight),
  })
  .refine((mood) => Object.keys(mood.target).sort().join() === Object.keys(mood.weights).sort().join(), {
    message: 'Mood target and weights must use the same features',
  });

const measureSchema = z.object({ id, name: z.string(), weights: z.partialRecord(metricFeature, weight) });

const fieldRefSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('meta'),
    key: z.enum(['title', 'artist', 'album', 'year', 'durationMs', 'addedAt', 'source']),
  }),
  z.object({ kind: z.literal('feature'), key: z.enum(FEATURE_KEYS) }),
  z.object({ kind: z.literal('property'), id }),
  z.object({ kind: z.literal('mood'), id }),
]);

const conditionBase = { field: fieldRefSchema, negate: z.boolean().optional(), orUntagged: z.boolean().optional() };
const conditionSchema = z.discriminatedUnion('op', [
  z.object({ ...conditionBase, op: z.enum(['is', 'contains']), values: z.array(z.string()) }),
  z.object({ ...conditionBase, op: z.literal('anyOf'), values: z.array(z.union([z.string(), z.number()])) }),
  z.object({ ...conditionBase, op: z.enum(['gte', 'lte']), value: z.number() }),
  z.object({ ...conditionBase, op: z.literal('between'), min: z.number(), max: z.number() }),
  z.object({ ...conditionBase, op: z.enum(['before', 'after']), date: z.string() }),
  z.object({ ...conditionBase, op: z.literal('inLastDays'), days: z.number().int().positive() }),
  z.object({ ...conditionBase, op: z.literal('equals'), value: z.boolean() }),
  z.object({ ...conditionBase, op: z.literal('empty') }),
]);

const orderSchema = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('sort'), by: fieldRefSchema, dir: z.enum(['asc', 'desc']) }),
  z.object({ mode: z.literal('smooth'), measureId: id, startSongId: songId.optional() }),
]);

const playlistSchema = z.object({
  id,
  name: z.string(),
  description: z.string(),
  rules: z.array(z.array(conditionSchema)),
  include: z.array(songId),
  exclude: z.array(songId),
  order: orderSchema,
});

export const catalogSchema = z.object({
  songs: z.record(z.string(), songSchema),
  artists: z.record(z.string(), z.object({ id, name: z.string() })),
  sources: z.record(z.string(), sourceSchema),
});

export const userDataSchema = z.object({
  properties: z.record(z.string(), propertySchema),
  tags: z.record(z.string(), z.record(z.string(), tagValueSchema)),
  moods: z.record(z.string(), moodSchema),
  similarityMeasures: z.record(z.string(), measureSchema),
  playlists: z.record(z.string(), playlistSchema),
});

export const librarySchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  catalog: catalogSchema,
  user: userDataSchema,
});

// Compile-time check that the schema and the types in types.ts agree.
type Parsed = z.infer<typeof librarySchema>;
const _schemaMatchesTypes = (parsed: Parsed): LibraryFile => parsed;
const _typesMatchSchema = (library: LibraryFile): Parsed => library;
void _schemaMatchesTypes;
void _typesMatchSchema;
