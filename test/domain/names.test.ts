import { describe, expect, test } from 'vitest';
import { newId } from '../../src/domain/ids';
import { nameProblem, sameName } from '../../src/domain/names';

describe('naming rules', () => {
  test('compares names ignoring case and spacing', () => {
    expect(sameName('  Indie   Rock ', 'indie rock')).toBe(true);
    expect(sameName('Indie', 'Indie Rock')).toBe(false);
  });

  test('rejects blank, reserved characters and duplicates', () => {
    expect(nameProblem('  ', [])).toBeTruthy();
    expect(nameProblem('a; b', [])).toBeTruthy();
    expect(nameProblem('Rock > Indie', [])).toBeTruthy();
    expect(nameProblem('ROCK', ['Rock'])).toMatch(/already used/);
    expect(nameProblem('Pop', ['Rock'])).toBeNull();
  });

  test('makes distinct prefixed IDs', () => {
    expect(newId('node')).toMatch(/^node_[0-9a-z]{10}$/);
    expect(newId('node')).not.toBe(newId('node'));
  });
});
