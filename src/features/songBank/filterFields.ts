// What the filter bar offers, and how its picks turn into conditions.
import { sortedProperties } from '../../domain/builtins';
import { FEATURES, SHOWN_FEATURES } from '../../domain/features';
import { sortedMoods } from '../../domain/moods';
import { valueChoices } from '../../domain/tags';
import type { Catalog, Condition, FieldRef, UserData } from '../../domain/types';

export const UNTAGGED = '(untagged)';

export interface Choice {
  id: string;
  label: string;
}

export type FilterField = { label: string; field: FieldRef } & (
  /** `toCondition` turns the picks into one pill, or null when nothing is picked. */
  | { kind: 'choice'; choices: Choice[]; toCondition: (picked: string[], exclude: boolean) => Condition | null }
  /** `scale` turns what is typed into what is stored (minutes into milliseconds). */
  | { kind: 'range'; scale: number; allowUntagged: boolean }
);

const PITCHES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

const CATEGORIES: Record<string, Choice[]> = {
  key: PITCHES.map((label, index) => ({ id: String(index), label })),
  mode: [
    { id: '1', label: 'Major' },
    { id: '0', label: 'Minor' },
  ],
};

/** One pill: the picked values, "or untagged", and whether it is excluded. */
function anyOf(field: FieldRef, values: (string | number)[], picked: string[], exclude: boolean): Condition | null {
  const untagged = picked.includes(UNTAGGED);
  const flags = { ...(exclude ? { negate: true } : {}) };
  if (values.length === 0) return untagged ? { field, op: 'empty', ...flags } : null;
  return { field, op: 'anyOf', values, ...flags, ...(untagged && !exclude ? { orUntagged: true } : {}) };
}

/** The picks a pill stands for. */
export function pickedIn(pill: Condition | undefined): string[] {
  if (!pill) return [];
  const untagged = pill.op === 'empty' || pill.orUntagged ? [UNTAGGED] : [];
  if (pill.op === 'anyOf') return [...pill.values.map(String), ...untagged];
  if (pill.op === 'equals') return [String(pill.value), ...untagged];
  return untagged;
}

export const isExcluded = (pill: Condition | undefined) => pill?.negate === true;

const sameField = (a: FieldRef, b: FieldRef) => JSON.stringify(a) === JSON.stringify(b);

/** The pill a row has for a field. */
export const pillOf = (row: Condition[], field: FieldRef): Condition | undefined =>
  row.find((pill) => sameField(pill.field, field));

/** The row with this field's pill replaced; null removes it. */
export function withPill(row: Condition[], field: FieldRef, pill: Condition | null): Condition[] {
  const index = row.findIndex((other) => sameField(other.field, field));
  if (!pill) return index >= 0 ? row.filter((_, i) => i !== index) : row;
  return index >= 0 ? row.map((other, i) => (i === index ? pill : other)) : [...row, pill];
}

/** `main` fields are always on the bar; `extra` ones are added when wanted. */
export function filterFields(catalog: Catalog, user: UserData): { main: FilterField[]; extra: FilterField[] } {
  const main: FilterField[] = [];
  const extra: FilterField[] = [];
  const untagged = { id: UNTAGGED, label: 'Untagged' };

  for (const def of sortedProperties(user)) {
    const field: FieldRef = { kind: 'property', id: def.id };
    const base = { label: def.name, field };
    if (def.type === 'number') {
      extra.push({ ...base, kind: 'range', scale: 1, allowUntagged: true });
    } else if (def.type === 'boolean') {
      main.push({
        ...base,
        kind: 'choice',
        choices: [{ id: 'true', label: 'Yes' }, { id: 'false', label: 'No' }, untagged],
        toCondition: (picked, exclude) => {
          const untagged = picked.includes(UNTAGGED);
          const answers = picked.filter((id) => id !== UNTAGGED);
          const flags = exclude ? { negate: true } : {};
          // Yes and No together mean "any answer", which is the opposite of untagged.
          if (answers.length === 2) return untagged ? null : { field, op: 'empty', negate: !exclude };
          const [answer] = answers;
          if (answer === undefined) return untagged ? { field, op: 'empty', ...flags } : null;
          return { field, op: 'equals', value: answer === 'true', ...flags, ...(untagged && !exclude ? { orUntagged: true } : {}) };
        },
      });
    } else {
      main.push({
        ...base,
        kind: 'choice',
        choices: [untagged, ...valueChoices(def)],
        toCondition: (picked, exclude) => anyOf(field, picked.filter((id) => id !== UNTAGGED), picked, exclude),
      });
    }
  }

  // Every artist credited on a song counts, not just the first.
  const songCounts = new Map<string, number>();
  for (const song of Object.values(catalog.songs)) {
    for (const id of new Set(song.artistIds)) songCounts.set(id, (songCounts.get(id) ?? 0) + 1);
  }

  /** Highest `rank` first, then by name. */
  const listed = (
    key: 'source' | 'artist',
    label: string,
    items: { id: string; name: string }[],
    rank: (id: string) => number = () => 0,
  ) => {
    const field: FieldRef = { kind: 'meta', key };
    main.push({
      label,
      field,
      kind: 'choice',
      choices: items
        .map((item) => ({ id: item.id, label: item.name }))
        .sort((a, b) => rank(b.id) - rank(a.id) || a.label.localeCompare(b.label)),
      toCondition: (picked, exclude) => anyOf(field, picked, picked, exclude),
    });
  };
  listed('source', 'Source', Object.values(catalog.sources));
  listed('artist', 'Artist', Object.values(catalog.artists), (id) => songCounts.get(id) ?? 0);

  for (const key of SHOWN_FEATURES) {
    const field: FieldRef = { kind: 'feature', key };
    const base = { label: FEATURES[key].label, field };
    const choices = CATEGORIES[key];
    extra.push(
      choices
        ? { ...base, kind: 'choice', choices, toCondition: (picked, exclude) => anyOf(field, picked.map(Number), picked, exclude) }
        : { ...base, kind: 'range', scale: 1, allowUntagged: false },
    );
  }
  extra.push(
    { label: 'Year', field: { kind: 'meta', key: 'year' }, kind: 'range', scale: 1, allowUntagged: false },
    { label: 'Duration (minutes)', field: { kind: 'meta', key: 'durationMs' }, kind: 'range', scale: 60_000, allowUntagged: false },
  );
  // A mood's score runs from 0 to 1, like the audio features.
  for (const mood of sortedMoods(user.moods)) {
    extra.push({ label: mood.name, field: { kind: 'mood', id: mood.id }, kind: 'range', scale: 1, allowUntagged: false });
  }
  return { main, extra };
}

export interface Range {
  min: string;
  max: string;
  untagged: boolean;
}

export function rangeIn(pill: Condition | undefined, scale: number): Range {
  const range: Range = { min: '', max: '', untagged: false };
  if (!pill) return range;
  const text = (value: number) => String(value / scale);
  if (pill.orUntagged || pill.op === 'empty') range.untagged = true;
  if (pill.op === 'gte') range.min = text(pill.value);
  if (pill.op === 'lte') range.max = text(pill.value);
  if (pill.op === 'between') [range.min, range.max] = [text(pill.min), text(pill.max)];
  return range;
}

export function rangeCondition(field: FieldRef, { min, max, untagged }: Range, scale: number, exclude = false): Condition | null {
  const low = min.trim() ? Number(min) * scale : null;
  const high = max.trim() ? Number(max) * scale : null;
  const flags = { ...(exclude ? { negate: true } : {}) };
  const orUntagged = untagged && !exclude ? { orUntagged: true } : {};
  if (low !== null && high !== null) return { field, op: 'between', min: low, max: high, ...flags, ...orUntagged };
  if (low !== null) return { field, op: 'gte', value: low, ...flags, ...orUntagged };
  if (high !== null) return { field, op: 'lte', value: high, ...flags, ...orUntagged };
  return untagged ? { field, op: 'empty', ...flags } : null;
}

/** "Genre: Rock +2", "Energy: 0.3 – 0.8", "Not Artist: Zed" */
export function summarize(field: FilterField, pill: Condition | undefined): string {
  if (!pill) return field.label;
  const label = `${isExcluded(pill) ? 'Not ' : ''}${field.label}`;
  if (field.kind === 'range') {
    const { min, max, untagged } = rangeIn(pill, field.scale);
    const span = min && max ? `${min} – ${max}` : min ? `≥ ${min}` : max ? `≤ ${max}` : '';
    return `${label}: ${[span, untagged && 'untagged'].filter(Boolean).join(' or ')}`;
  }
  const labels = pickedIn(pill).map((id) => field.choices.find((choice) => choice.id === id)?.label ?? '(deleted)');
  return `${label}: ${labels[0]}${labels.length > 1 ? ` +${labels.length - 1}` : ''}`;
}
