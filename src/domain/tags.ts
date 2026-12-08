import { ancestorsOf, descendantsOf, flattenTree, mostSpecific, pathLabel } from './tree';
import type { PropertyDef, PropertyId, SongId, TagValue, UserData } from './types';

type NumberLimits = { integer: boolean; min: number | null; max: number | null };

/** The nearest value the number property allows. */
export function fitNumber({ integer, min, max }: NumberLimits, value: number): number {
  const inside = Math.min(max ?? value, Math.max(min ?? value, value));
  return integer ? Math.round(inside) : inside;
}

/** "Whole number from 1 to 5" */
export function describeNumber({ integer, min, max }: NumberLimits): string {
  const kind = integer ? 'Whole number' : 'Decimal number';
  if (min !== null && max !== null) return `${kind} from ${min} to ${max}`;
  if (min !== null) return `${kind}, at least ${min}`;
  return max !== null ? `${kind}, at most ${max}` : kind;
}

export type TagEdit =
  /** Select and tree properties. For single-value ones, "add" sets the value. */
  | { type: 'add' | 'remove' | 'replace'; values: string[] }
  | { type: 'set'; value: TagValue }
  | { type: 'clear' };

const valueExists = (def: PropertyDef, id: string) =>
  def.type === 'tree' ? id in def.nodes : def.type === 'select' && def.options.some((option) => option.id === id);

/** Makes a list of option or node IDs obey the property's rules. */
export function tidyValues(def: PropertyDef, values: string[]): string[] {
  if (def.type !== 'select' && def.type !== 'tree') return [];
  let result = [...new Set(values)].filter((id) => valueExists(def, id));
  if (def.type === 'tree') result = mostSpecific(def.nodes, result);
  return def.multi ? result : result.slice(0, 1);
}

function nextValue(def: PropertyDef, current: TagValue | undefined, edit: TagEdit): TagValue | undefined {
  if (edit.type === 'clear') return undefined;
  if (def.type === 'number') {
    if (edit.type !== 'set' || typeof edit.value !== 'number' || !Number.isFinite(edit.value)) return current;
    return fitNumber(def, edit.value);
  }
  if (def.type === 'boolean') {
    return edit.type === 'set' && typeof edit.value === 'boolean' ? edit.value : current;
  }

  const have = Array.isArray(current) ? current : [];
  let values: string[];
  if (edit.type === 'set') {
    if (!Array.isArray(edit.value)) return current;
    values = edit.value;
  } else if (edit.type === 'replace') {
    values = edit.values;
  } else if (edit.type === 'add') {
    // A single-value property takes the new value in place of the old one.
    values = def.multi ? [...have, ...edit.values] : edit.values;
  } else {
    // Removing "Rock" also removes what is under it.
    const gone = new Set(
      def.type === 'tree' ? edit.values.flatMap((id) => [id, ...descendantsOf(def.nodes, id)]) : edit.values,
    );
    values = have.filter((id) => !gone.has(id));
  }
  const tidy = tidyValues(def, values);
  return tidy.length > 0 ? tidy : undefined;
}

const same = (a: TagValue | undefined, b: TagValue | undefined) => JSON.stringify(a) === JSON.stringify(b);

/** Returns `user` itself when nothing changes. Untagged means no entry at all. */
export function editTags(user: UserData, songIds: SongId[], propertyId: PropertyId, edit: TagEdit): UserData {
  const def = user.properties[propertyId];
  if (!def) return user;
  const tags = { ...user.tags };
  let changed = false;
  for (const songId of songIds) {
    const current = tags[songId]?.[propertyId];
    const value = nextValue(def, current, edit);
    if (same(current, value)) continue;
    changed = true;
    const song = { ...tags[songId] };
    if (value === undefined) delete song[propertyId];
    else song[propertyId] = value;
    if (Object.keys(song).length > 0) tags[songId] = song;
    else delete tags[songId];
  }
  return changed ? { ...user, tags } : user;
}

/** How many of the songs have each option or node. A node counts songs under it too. */
export function valueCounts(user: UserData, propertyId: PropertyId, songIds: SongId[]): Map<string, number> {
  const def = user.properties[propertyId];
  const counts = new Map<string, number>();
  for (const songId of songIds) {
    const value = user.tags[songId]?.[propertyId];
    if (!Array.isArray(value)) continue;
    const all = new Set(
      def?.type === 'tree' ? value.flatMap((id) => [id, ...ancestorsOf(def.nodes, id)]) : value,
    );
    for (const id of all) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}

/** What can be picked for a list or tree property, in display order. */
export function valueChoices(def: PropertyDef): { id: string; label: string }[] {
  if (def.type === 'select') return def.options;
  if (def.type !== 'tree') return [];
  return flattenTree(def.nodes).map(({ node }) => ({ id: node.id, label: pathLabel(def.nodes, node.id) }));
}
