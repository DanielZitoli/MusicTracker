// Changes to similarity measures. Every function returns new user data, and throws EditError with a message fit to show.
import { MEASURE_FEATURES, METRIC_LABELS } from './features';
import { newId } from './ids';
import { makeMetric } from './metric';
import { cleanName, nameProblem, sameName } from './names';
import { EditError } from './properties';
import { MAX_WEIGHT, MIN_WEIGHT } from './moods';
import type { MeasureId, MetricFeature, SimilarityMeasure, SmartPlaylist, Song, SongId, UserData } from './types';

export const NEW_MEASURE_NAME = 'New measure';

const takenNames = (user: UserData, except?: MeasureId): string[] =>
  Object.values(user.similarityMeasures).filter((measure) => measure.id !== except).map((measure) => measure.name);

function get(user: UserData, id: MeasureId): SimilarityMeasure {
  const measure = user.similarityMeasures[id];
  if (!measure) throw new EditError('That measure no longer exists.');
  return measure;
}

const put = (user: UserData, measure: SimilarityMeasure): UserData => ({
  ...user,
  similarityMeasures: { ...user.similarityMeasures, [measure.id]: measure },
});

/** "New measure", or "New measure 2", "New measure 3" … when that is taken. */
function freshName(user: UserData): string {
  const taken = takenNames(user);
  for (let n = 1; ; n++) {
    const name = n === 1 ? NEW_MEASURE_NAME : `${NEW_MEASURE_NAME} ${n}`;
    if (!taken.some((other) => sameName(other, name))) return name;
  }
}

/** A measure with every feature Off. */
export function createMeasure(user: UserData): { user: UserData; id: MeasureId } {
  const measure: SimilarityMeasure = { id: newId('sim'), name: freshName(user), weights: {} };
  return { user: put(user, measure), id: measure.id };
}

export function renameMeasure(user: UserData, id: MeasureId, name: string): UserData {
  const measure = get(user, id);
  const problem = nameProblem(name, takenNames(user, id));
  if (problem) throw new EditError(problem);
  return cleanName(name) === measure.name ? user : put(user, { ...measure, name: cleanName(name) });
}

/** A weight from 1 to 5 turns a feature on (whole numbers); null turns it Off. */
export function setWeight(user: UserData, id: MeasureId, feature: MetricFeature, weight: number | null): UserData {
  const measure = get(user, id);
  if (!MEASURE_FEATURES.includes(feature)) throw new EditError('A measure cannot use that feature.');
  const weights = { ...measure.weights };
  if (weight === null) {
    if (weights[feature] === undefined) return user;
    delete weights[feature];
  } else {
    const fitted = Math.min(MAX_WEIGHT, Math.max(MIN_WEIGHT, Math.round(weight)));
    if (weights[feature] === fitted) return user;
    weights[feature] = fitted;
  }
  return put(user, { ...measure, weights });
}

/** Playlists that order by it are left in place, and fall back to Date Added with a warning. */
export function deleteMeasure(user: UserData, id: MeasureId): UserData {
  get(user, id);
  const similarityMeasures = { ...user.similarityMeasures };
  delete similarityMeasures[id];
  return { ...user, similarityMeasures };
}

export function playlistsUsingMeasure(user: UserData, id: MeasureId): SmartPlaylist[] {
  return Object.values(user.playlists)
    .filter((playlist) => playlist.order.mode === 'smooth' && playlist.order.measureId === id)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export const sortedMeasures = (measures: Record<MeasureId, SimilarityMeasure>): SimilarityMeasure[] =>
  Object.values(measures).sort((a, b) => a.name.localeCompare(b.name));

/** "Energy · Tempo ×2", for a card. */
export function measureWords(measure: SimilarityMeasure): string {
  const parts = MEASURE_FEATURES.flatMap((feature) => {
    const weight = measure.weights[feature];
    if (weight === undefined) return [];
    return [`${METRIC_LABELS[feature]}${weight > 1 ? ` ×${weight}` : ''}`];
  });
  return parts.length > 0 ? parts.join(' · ') : 'No features on yet';
}

/**
 * The songs ranked by how like the picked song they are, best first, with the picked song left out.
 * A song with no similarity (a weighted value is missing) has a null score and goes last.
 */
export function rankBySimilarity(
  songs: Record<SongId, Song>,
  songIds: readonly SongId[],
  pickedId: SongId,
  weights: SimilarityMeasure['weights'],
): { songIds: SongId[]; scores: Map<SongId, number | null> } {
  const metric = makeMetric(weights);
  const picked = songs[pickedId];
  const origin = metric && picked ? metric.prepare(picked) : null;
  const scores = new Map<SongId, number | null>();
  for (const id of songIds) {
    if (id === pickedId) continue;
    const song = songs[id];
    const values = origin && metric && song ? metric.prepare(song) : null;
    scores.set(id, origin && metric && values ? 1 - metric.between(origin, values) : null);
  }
  const ranked = [...scores.keys()].sort((a, b) => {
    const x = scores.get(a) ?? null;
    const y = scores.get(b) ?? null;
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
    return y - x;
  });
  return { songIds: ranked, scores };
}
