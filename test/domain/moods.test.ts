import { describe, expect, test } from 'vitest';
import { emptyLibrary } from '../../src/domain/migrate';
import * as edit from '../../src/domain/moods';
import { EditError } from '../../src/domain/properties';
import { librarySchema } from '../../src/domain/schema';
import type { UserData } from '../../src/domain/types';

const user = (): UserData => emptyLibrary().user;
const CHILL = 'mood_chill';

describe('createMood', () => {
  test('starts with every feature Off and a name that is free', () => {
    const first = edit.createMood(user());
    expect(first.user.moods[first.id]).toMatchObject({ name: 'New mood', target: {}, weights: {} });
    const second = edit.createMood(first.user);
    expect(second.user.moods[second.id]?.name).toBe('New mood 2');
    const third = edit.createMood(second.user);
    expect(third.user.moods[third.id]?.name).toBe('New mood 3');
  });

  test('skips a name a property already uses', () => {
    const data = user();
    data.properties.prop_x = { id: 'prop_x', name: 'New mood', type: 'boolean' };
    const { user: next, id } = edit.createMood(data);
    expect(next.moods[id]?.name).toBe('New mood 2');
  });

  test('gives every mood its own id', () => {
    const a = edit.createMood(user());
    const b = edit.createMood(a.user);
    expect(a.id).not.toBe(b.id);
  });
});

describe('renameMood', () => {
  test('renames, tidying spaces', () => {
    expect(edit.renameMood(user(), CHILL, '  Mellow   out ').moods[CHILL]?.name).toBe('Mellow out');
  });

  test('refuses an empty name, another mood, a property or a fixed column name', () => {
    const data = user();
    for (const name of ['', 'hype', 'Genre', 'energy', 'a;b', 'a > b']) {
      expect(() => edit.renameMood(data, CHILL, name), name).toThrow(EditError);
    }
  });

  test('allows the same name with different case or spacing for the same mood', () => {
    expect(edit.renameMood(user(), CHILL, 'chill').moods[CHILL]?.name).toBe('chill');
  });

  test('returns the same data when the name does not change', () => {
    const data = user();
    expect(edit.renameMood(data, CHILL, 'Chill')).toBe(data);
  });

  test('refuses a mood that is gone', () => {
    expect(() => edit.renameMood(user(), 'mood_nope', 'X')).toThrow(EditError);
  });
});

describe('features', () => {
  test('turning a feature on gives it weight 1 and the chosen end', () => {
    const next = edit.setFeatureState(user(), CHILL, 'valence', 'high');
    expect(next.moods[CHILL]?.target.valence).toBe(1);
    expect(next.moods[CHILL]?.weights.valence).toBe(1);
  });

  test('switching Low to High keeps the weight', () => {
    const next = edit.setFeatureState(user(), CHILL, 'danceability', 'high');
    expect(next.moods[CHILL]?.target.danceability).toBe(1);
    expect(next.moods[CHILL]?.weights.danceability).toBe(2);
  });

  test('turning a feature Off removes both its target and weight', () => {
    const next = edit.setFeatureState(user(), CHILL, 'danceability', 'off');
    expect(next.moods[CHILL]?.target).toEqual({ energy: 0 });
    expect(next.moods[CHILL]?.weights).toEqual({ energy: 1 });
  });

  test('turning Off then on again forgets the old weight', () => {
    const off = edit.setFeatureState(user(), CHILL, 'danceability', 'off');
    expect(edit.setFeatureState(off, CHILL, 'danceability', 'low').moods[CHILL]?.weights.danceability).toBe(1);
  });

  test('setting the state it already has changes nothing', () => {
    const data = user();
    expect(edit.setFeatureState(data, CHILL, 'energy', 'low')).toBe(data);
    expect(edit.setFeatureState(data, CHILL, 'mode', 'off')).toBe(data);
  });

  test('a weight is a whole number from 1 to 5', () => {
    const w = (n: number) => edit.setFeatureWeight(user(), CHILL, 'energy', n).moods[CHILL]?.weights.energy;
    expect(w(3)).toBe(3);
    expect(w(9)).toBe(5);
    expect(w(0)).toBe(1);
    expect(w(2.4)).toBe(2);
  });

  test('a weight needs the feature to be on', () => {
    expect(() => edit.setFeatureWeight(user(), CHILL, 'mode', 2)).toThrow(EditError);
  });

  test('every edit leaves a library the schema accepts', () => {
    let data = edit.createMood(user()).user;
    const id = Object.keys(data.moods).find((key) => data.moods[key]?.name === 'New mood')!;
    data = edit.setFeatureState(data, id, 'mode', 'high');
    data = edit.setFeatureWeight(data, id, 'mode', 4);
    data = edit.setFeatureState(data, CHILL, 'energy', 'off');
    const library = { ...emptyLibrary(), user: data };
    expect(librarySchema.safeParse(library).success).toBe(true);
  });
});

describe('deleteMood', () => {
  test('removes the mood', () => {
    expect(edit.deleteMood(user(), CHILL).moods).not.toHaveProperty(CHILL);
  });
});

describe('moodRecipe and sortedMoods', () => {
  test('describes the features in a fixed order, with weights above 1', () => {
    expect(edit.moodRecipe(user().moods[CHILL]!)).toBe('Low energy · Low danceability ×2');
    const mood = { id: 'm', name: 'M', target: { mode: 1, valence: 0 }, weights: { mode: 1, valence: 3 } } as const;
    expect(edit.moodRecipe(mood)).toBe('Low valence ×3 · Major');
  });

  test('says so when nothing is on', () => {
    expect(edit.moodRecipe({ id: 'm', name: 'M', target: {}, weights: {} })).toBe('No features on yet');
  });

  test('sorts by name', () => {
    expect(edit.sortedMoods(user().moods).map((mood) => mood.name)).toEqual(['Chill', 'Hype']);
  });
});
