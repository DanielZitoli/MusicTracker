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
  | { kind: 'choice'; choices: Choice[]; toGroup: (picked: string[]) => Condition[] }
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

function anyOf(field: FieldRef, values: (string | number)[], untagged = false): Condition[] {
  const group: Condition[] = [];
  if (values.length > 0) group.push({ field, op: 'anyOf', values });
  if (untagged) group.push({ field, op: 'empty' });
  return group;
}

/** The picks a group stands for. */
export function pickedIn(group: Condition[]): string[] {
  return group.flatMap((condition) => {
    if (condition.op === 'anyOf') return condition.values.map(String);
    if (condition.op === 'equals') return String(condition.value);
    return condition.op === 'empty' ? UNTAGGED : [];
  });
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
        toGroup: (picked) =>
          picked.map((id) =>
            id === UNTAGGED ? { field, op: 'empty' } : { field, op: 'equals', value: id === 'true' },
          ),
      });
    } else {
      main.push({
        ...base,
        kind: 'choice',
        choices: [untagged, ...valueChoices(def)],
        toGroup: (picked) =>
          anyOf(field, picked.filter((id) => id !== UNTAGGED), picked.includes(UNTAGGED)),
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
      toGroup: (picked) => anyOf(field, picked),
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
        ? { ...base, kind: 'choice', choices, toGroup: (picked) => anyOf(field, picked.map(Number)) }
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

export function rangeIn(group: Condition[], scale: number): Range {
  const range: Range = { min: '', max: '', untagged: false };
  const text = (value: number) => String(value / scale);
  for (const condition of group) {
    if (condition.op === 'gte') range.min = text(condition.value);
    if (condition.op === 'lte') range.max = text(condition.value);
    if (condition.op === 'between') [range.min, range.max] = [text(condition.min), text(condition.max)];
    if (condition.op === 'empty') range.untagged = true;
  }
  return range;
}

export function rangeGroup(field: FieldRef, { min, max, untagged }: Range, scale: number): Condition[] {
  const low = min.trim() ? Number(min) * scale : null;
  const high = max.trim() ? Number(max) * scale : null;
  const group: Condition[] = [];
  if (low !== null && high !== null) group.push({ field, op: 'between', min: low, max: high });
  else if (low !== null) group.push({ field, op: 'gte', value: low });
  else if (high !== null) group.push({ field, op: 'lte', value: high });
  if (untagged) group.push({ field, op: 'empty' });
  return group;
}

/** "Genre: Rock +2" or "Energy: 0.3 – 0.8" */
export function summarize(field: FilterField, group: Condition[]): string {
  if (group.length === 0) return field.label;
  if (field.kind === 'range') {
    const { min, max, untagged } = rangeIn(group, field.scale);
    const span = min && max ? `${min} – ${max}` : min ? `≥ ${min}` : max ? `≤ ${max}` : '';
    return `${field.label}: ${[span, untagged && 'untagged'].filter(Boolean).join(' or ')}`;
  }
  const labels = pickedIn(group).map((id) => field.choices.find((choice) => choice.id === id)?.label ?? id);
  return `${field.label}: ${labels[0]}${labels.length > 1 ? ` +${labels.length - 1}` : ''}`;
}
