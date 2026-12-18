import type { MeasureId, MoodDef, MoodId, Option, PropertyDef, PropertyId, SimilarityMeasure, TreeNode, UserData } from './types';

export const GENRE_ID = 'prop_genre';
export const LANGUAGE_ID = 'prop_language';

/** Genre and Language cannot be deleted, renamed or retyped. Their values can. */
export const isBuiltIn = (id: PropertyId) => id === GENRE_ID || id === LANGUAGE_ID;

/** Genre and Language first, then the user's own by name. */
export const sortedProperties = (user: UserData): PropertyDef[] =>
  Object.values(user.properties).sort(
    (a, b) => Number(isBuiltIn(b.id)) - Number(isBuiltIn(a.id)) || a.name.localeCompare(b.name),
  );

const STARTER_GENRES: [string, string[]][] = [
  ['Pop', ['Dance Pop', 'Indie Pop', 'Synth-pop']],
  ['Rock', ['Alternative Rock', 'Indie Rock', 'Classic Rock', 'Punk', 'Metal']],
  ['Hip Hop', ['Rap', 'Trap', 'Boom Bap']],
  ['R&B', ['Soul', 'Contemporary R&B', 'Bedroom R&B']],
  ['Electronic', ['House', 'Techno', 'Ambient', 'Drum and Bass']],
  ['Latin', ['Reggaeton', 'Salsa', 'Bossa Nova', 'MPB']],
  ['Jazz', ['Vocal Jazz', 'Bebop', 'Jazz Fusion']],
  ['Classical', ['Baroque', 'Romantic', 'Modern Classical']],
  ['Folk and Country', ['Folk', 'Singer-Songwriter', 'Country', 'Americana']],
  ['Funk and Disco', ['Funk', 'Disco']],
  ['Reggae and Afrobeats', ['Reggae', 'Dancehall', 'Afrobeats']],
];

const STARTER_LANGUAGES = [
  'English', 'Spanish', 'Portuguese', 'French', 'Italian', 'German', 'Japanese',
  'Korean', 'Mandarin', 'Cantonese', 'Hindi', 'Punjabi', 'Arabic', 'Instrumental',
];

// Starter IDs are fixed, so the same upgrade gives the same library everywhere.
const slug = (label: string) => label.toLowerCase().replace(/[^a-z0-9]+/g, '_');

/** A new library starts with these. They can be edited and deleted like any mood. */
export function starterMoods(): Record<MoodId, MoodDef> {
  return {
    mood_chill: { id: 'mood_chill', name: 'Chill', target: { energy: 0, danceability: 0 }, weights: { energy: 1, danceability: 2 } },
    mood_hype: { id: 'mood_hype', name: 'Hype', target: { energy: 1, danceability: 1 }, weights: { energy: 1, danceability: 1 } },
  };
}

/** A new library starts with this one. It can be edited and deleted like any measure. */
export function starterMeasures(): Record<MeasureId, SimilarityMeasure> {
  return {
    sim_smooth_flow: {
      id: 'sim_smooth_flow',
      name: 'Smooth flow',
      weights: { energy: 1, valence: 1, danceability: 1, tempo: 1, key: 1 },
    },
  };
}

export function builtInProperties(): Record<PropertyId, PropertyDef> {
  const nodes: Record<string, TreeNode> = {};
  for (const [parent, children] of STARTER_GENRES) {
    const parentId = `node_${slug(parent)}`;
    nodes[parentId] = { id: parentId, label: parent, parentId: null };
    for (const child of children) {
      const id = `${parentId}__${slug(child)}`;
      nodes[id] = { id, label: child, parentId };
    }
  }
  const options: Option[] = STARTER_LANGUAGES.map((label) => ({ id: `opt_${slug(label)}`, label }));
  return {
    [GENRE_ID]: { id: GENRE_ID, name: 'Genre', type: 'tree', multi: true, nodes },
    [LANGUAGE_ID]: { id: LANGUAGE_ID, name: 'Language', type: 'select', multi: true, options },
  };
}
