import { FEATURES, SHOWN_FEATURES } from '../../domain/features';
import { sortedMoods } from '../../domain/moods';
import type { FieldRef, UserData } from '../../domain/types';

export interface OrderField {
  label: string;
  field: FieldRef;
}

/** What a playlist can be ordered by: the columns that hold one sortable value. */
export function orderFields(user: UserData): OrderField[] {
  const meta = (label: string, key: 'addedAt' | 'title' | 'artist' | 'album' | 'year' | 'durationMs'): OrderField => ({
    label,
    field: { kind: 'meta', key },
  });
  return [
    meta('Date Added', 'addedAt'),
    meta('Title', 'title'),
    meta('Artist', 'artist'),
    meta('Album', 'album'),
    meta('Year', 'year'),
    meta('Duration', 'durationMs'),
    ...SHOWN_FEATURES.filter((key) => key !== 'key' && key !== 'mode').map((key) => ({
      label: FEATURES[key].label,
      field: { kind: 'feature', key } as FieldRef,
    })),
    ...sortedMoods(user.moods).map((mood) => ({ label: mood.name, field: { kind: 'mood', id: mood.id } as FieldRef })),
    ...Object.values(user.properties)
      .filter((def) => def.type === 'number')
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((def) => ({ label: def.name, field: { kind: 'property', id: def.id } as FieldRef })),
  ];
}

/** What to tell the user when a smooth order cannot be used, or null. */
export function orderProblemText(problem: 'missing measure' | 'no features' | null): string | null {
  if (problem === 'missing measure') return 'The measure this playlist was ordered by is gone. Choose another; until then songs show newest first.';
  if (problem === 'no features') return 'This measure has every feature Off, so nothing can be compared. Songs show newest first.';
  return null;
}
