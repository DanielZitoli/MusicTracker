// Changes to moods. Every function returns new user data, and throws EditError with a message fit to show.
import { newId } from './ids';
import { cleanName, nameProblem, RESERVED_PROPERTY_NAMES, sameName } from './names';
import { EditError } from './properties';
import { MOOD_FEATURES } from './features';
import type { MoodDef, MoodFeature, MoodId, UserData } from './types';

export type FeatureState = 'low' | 'off' | 'high';

export const MIN_WEIGHT = 1;
export const MAX_WEIGHT = 5;
export const NEW_MOOD_NAME = 'New mood';

/** Names a mood must differ from: other moods, properties and fixed columns. */
export const takenMoodNames = (user: UserData, except?: MoodId): string[] => [
  ...Object.values(user.moods).filter((mood) => mood.id !== except).map((mood) => mood.name),
  ...Object.values(user.properties).map((def) => def.name),
  ...RESERVED_PROPERTY_NAMES,
];

function get(user: UserData, id: MoodId): MoodDef {
  const mood = user.moods[id];
  if (!mood) throw new EditError('That mood no longer exists.');
  return mood;
}

const put = (user: UserData, mood: MoodDef): UserData => ({ ...user, moods: { ...user.moods, [mood.id]: mood } });

/** "New mood", or "New mood 2", "New mood 3" … when that is taken. */
function freshName(user: UserData): string {
  const taken = takenMoodNames(user);
  for (let n = 1; ; n++) {
    const name = n === 1 ? NEW_MOOD_NAME : `${NEW_MOOD_NAME} ${n}`;
    if (!taken.some((other) => sameName(other, name))) return name;
  }
}

/** A mood with every feature Off. */
export function createMood(user: UserData): { user: UserData; id: MoodId } {
  const mood: MoodDef = { id: newId('mood'), name: freshName(user), target: {}, weights: {} };
  return { user: put(user, mood), id: mood.id };
}

export function renameMood(user: UserData, id: MoodId, name: string): UserData {
  const mood = get(user, id);
  const problem = nameProblem(name, takenMoodNames(user, id));
  if (problem) throw new EditError(problem);
  return cleanName(name) === mood.name ? user : put(user, { ...mood, name: cleanName(name) });
}

export function featureState(mood: MoodDef, feature: MoodFeature): FeatureState {
  const target = mood.target[feature];
  return target === undefined ? 'off' : target === 1 ? 'high' : 'low';
}

/** Turning a feature on starts it at weight 1; switching between Low and High keeps its weight. */
export function setFeatureState(user: UserData, id: MoodId, feature: MoodFeature, state: FeatureState): UserData {
  const mood = get(user, id);
  if (featureState(mood, feature) === state) return user;
  const target = { ...mood.target };
  const weights = { ...mood.weights };
  if (state === 'off') {
    delete target[feature];
    delete weights[feature];
  } else {
    target[feature] = state === 'high' ? 1 : 0;
    weights[feature] ??= MIN_WEIGHT;
  }
  return put(user, { ...mood, target, weights });
}

export function setFeatureWeight(user: UserData, id: MoodId, feature: MoodFeature, weight: number): UserData {
  const mood = get(user, id);
  if (mood.weights[feature] === undefined) throw new EditError('Turn the feature on first.');
  const fitted = Math.min(MAX_WEIGHT, Math.max(MIN_WEIGHT, Math.round(weight)));
  if (fitted === mood.weights[feature]) return user;
  return put(user, { ...mood, weights: { ...mood.weights, [feature]: fitted } });
}

/** Playlist rules that use it are left in place, and count as broken. */
export function deleteMood(user: UserData, id: MoodId): UserData {
  get(user, id);
  const moods = { ...user.moods };
  delete moods[id];
  return { ...user, moods };
}

export const sortedMoods = (moods: Record<MoodId, MoodDef>): MoodDef[] =>
  Object.values(moods).sort((a, b) => a.name.localeCompare(b.name));

const FEATURE_WORDS: Record<MoodFeature, [low: string, high: string]> = {
  energy: ['Low energy', 'High energy'],
  valence: ['Low valence', 'High valence'],
  danceability: ['Low danceability', 'High danceability'],
  mode: ['Minor', 'Major'],
};

/** "Low energy · Low danceability ×2", for a card. */
export function moodRecipe(mood: MoodDef): string {
  const parts = MOOD_FEATURES.flatMap((feature) => {
    const state = featureState(mood, feature);
    if (state === 'off') return [];
    const weight = mood.weights[feature] ?? MIN_WEIGHT;
    return [`${FEATURE_WORDS[feature][state === 'high' ? 1 : 0]}${weight > 1 ? ` ×${weight}` : ''}`];
  });
  return parts.length > 0 ? parts.join(' · ') : 'No features on yet';
}
