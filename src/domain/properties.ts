// Changes to property definitions, and what each does to tags and playlist rules.
// Every function returns new user data, and throws EditError with a message fit to show.
import { isBuiltIn } from './builtins';
import { newId } from './ids';
import { cleanName, nameProblem, RESERVED_PROPERTY_NAMES, sameName } from './names';
import { fitNumber, tidyValues } from './tags';
import { childrenOf, descendantsOf } from './tree';
import type { NodeId, PropertyDef, PropertyId, SmartPlaylist, SongId, TagValue, UserData } from './types';

export class EditError extends Error {}

export type NewProperty =
  | ({ type: 'number' } & NumberFormat)
  | { type: 'boolean' }
  | { type: 'select'; multi: boolean };

export interface NumberFormat {
  integer: boolean;
  min: number | null;
  max: number | null;
}

function get(user: UserData, id: PropertyId): PropertyDef {
  const def = user.properties[id];
  if (!def) throw new EditError('That property no longer exists.');
  return def;
}

const put = (user: UserData, def: PropertyDef): UserData => ({
  ...user,
  properties: { ...user.properties, [def.id]: def },
});

function checkName(name: string, taken: string[]) {
  const problem = nameProblem(name, taken);
  if (problem) throw new EditError(problem);
}

/** Names a property must differ from: other properties, moods and fixed columns. */
export const takenPropertyNames = (user: UserData, except?: PropertyId): string[] => [
  ...Object.values(user.properties).filter((def) => def.id !== except).map((def) => def.name),
  ...Object.values(user.moods).map((mood) => mood.name),
  ...RESERVED_PROPERTY_NAMES,
];

function checkFormat({ integer, min, max }: NumberFormat) {
  const limits = [min, max].filter((limit) => limit !== null);
  if (!limits.every(Number.isFinite)) throw new EditError('Enter numbers for the limits.');
  if (integer && !limits.every(Number.isInteger)) throw new EditError('Whole numbers need whole limits.');
  if (min !== null && max !== null && min >= max) {
    throw new EditError('The highest must be more than the lowest.');
  }
}

/** Rewrites one property's tag on every song; undefined or an empty list removes it. */
function mapTags(
  user: UserData,
  propertyId: PropertyId,
  change: (value: TagValue) => TagValue | undefined,
): UserData {
  const tags = { ...user.tags };
  for (const [songId, song] of Object.entries(user.tags)) {
    const current = song[propertyId];
    if (current === undefined) continue;
    const value = change(current);
    if (JSON.stringify(value) === JSON.stringify(current)) continue;
    const next = { ...song };
    if (value === undefined || (Array.isArray(value) && value.length === 0)) delete next[propertyId];
    else next[propertyId] = value;
    if (Object.keys(next).length > 0) tags[songId] = next;
    else delete tags[songId];
  }
  return { ...user, tags };
}

/** Re-applies the property's rules (known values, most specific node, one value) after `change`. */
function retag(user: UserData, propertyId: PropertyId, change: (ids: string[]) => string[] = (ids) => ids) {
  const def = get(user, propertyId);
  return mapTags(user, propertyId, (value) => (Array.isArray(value) ? tidyValues(def, change(value)) : value));
}

/** After a merge, playlist rules follow the value to its new home. */
function rewriteRules(user: UserData, propertyId: PropertyId, from: string, to: string): UserData {
  const rewrite = (playlist: SmartPlaylist): SmartPlaylist => ({
    ...playlist,
    rules: playlist.rules.map((group) =>
      group.map((condition) =>
        condition.field.kind === 'property' && condition.field.id === propertyId && condition.op === 'anyOf'
          ? { ...condition, values: [...new Set(condition.values.map((value) => (value === from ? to : value)))] }
          : condition,
      ),
    ),
  });
  const playlists = Object.fromEntries(Object.entries(user.playlists).map(([id, list]) => [id, rewrite(list)]));
  return { ...user, playlists };
}

export function createProperty(user: UserData, name: string, options: NewProperty): { user: UserData; id: PropertyId } {
  checkName(name, takenPropertyNames(user));
  const base = { id: newId('prop'), name: cleanName(name) };
  let def: PropertyDef;
  if (options.type === 'number') {
    checkFormat(options);
    def = { ...base, type: 'number', integer: options.integer, min: options.min, max: options.max };
  } else if (options.type === 'boolean') {
    def = { ...base, type: 'boolean' };
  } else {
    def = { ...base, type: 'select', multi: options.multi, options: [] };
  }
  return { user: put(user, def), id: def.id };
}

export function renameProperty(user: UserData, id: PropertyId, name: string): UserData {
  const def = get(user, id);
  if (isBuiltIn(id)) throw new EditError(`${def.name} cannot be renamed.`);
  checkName(name, takenPropertyNames(user, id));
  return cleanName(name) === def.name ? user : put(user, { ...def, name: cleanName(name) });
}

/** Playlist rules that use it are left in place, and count as broken. */
export function deleteProperty(user: UserData, id: PropertyId): UserData {
  if (isBuiltIn(id)) throw new EditError(`${get(user, id).name} cannot be deleted.`);
  const properties = { ...user.properties };
  delete properties[id];
  return { ...mapTags(user, id, () => undefined), properties };
}

export function playlistsUsing(user: UserData, id: PropertyId): SmartPlaylist[] {
  return Object.values(user.playlists).filter((playlist) =>
    playlist.rules.some((group) => group.some((c) => c.field.kind === 'property' && c.field.id === id)),
  );
}

export function addValue(
  user: UserData,
  propertyId: PropertyId,
  label: string,
  parentId: NodeId | null = null,
): { user: UserData; id: string } {
  const def = get(user, propertyId);
  if (def.type === 'select') {
    checkName(label, def.options.map((option) => option.label));
    const id = newId('opt');
    return { user: put(user, { ...def, options: [...def.options, { id, label: cleanName(label) }] }), id };
  }
  if (def.type === 'tree') {
    checkName(label, childrenOf(def.nodes, parentId).map((node) => node.label));
    const id = newId('node');
    return { user: put(user, { ...def, nodes: { ...def.nodes, [id]: { id, label: cleanName(label), parentId } } }), id };
  }
  throw new EditError(`${def.name} has no list of values.`);
}

export function renameValue(user: UserData, propertyId: PropertyId, valueId: string, label: string): UserData {
  const def = get(user, propertyId);
  if (def.type === 'select') {
    const others = def.options.filter((option) => option.id !== valueId);
    checkName(label, others.map((option) => option.label));
    const options = def.options.map((o) => (o.id === valueId ? { ...o, label: cleanName(label) } : o));
    return put(user, { ...def, options });
  }
  if (def.type === 'tree') {
    const node = def.nodes[valueId];
    if (!node) return user;
    const siblings = childrenOf(def.nodes, node.parentId).filter((other) => other.id !== valueId);
    checkName(label, siblings.map((other) => other.label));
    return put(user, { ...def, nodes: { ...def.nodes, [valueId]: { ...node, label: cleanName(label) } } });
  }
  return user;
}

const withoutNodes = (user: UserData, propertyId: PropertyId, ids: NodeId[]): UserData => {
  const def = get(user, propertyId);
  if (def.type !== 'tree') return user;
  const nodes = { ...def.nodes };
  for (const id of ids) delete nodes[id];
  return put(user, { ...def, nodes });
};

const setParent = (user: UserData, propertyId: PropertyId, nodeId: NodeId, parentId: NodeId | null): UserData => {
  const def = get(user, propertyId);
  if (def.type !== 'tree' || !def.nodes[nodeId]) return user;
  return put(user, { ...def, nodes: { ...def.nodes, [nodeId]: { ...def.nodes[nodeId], parentId } } });
};

/** Retags every song to the target, then deletes the source value. */
export function mergeValue(user: UserData, propertyId: PropertyId, fromId: string, toId: string): UserData {
  const def = get(user, propertyId);
  if (fromId === toId) throw new EditError('Choose a different value to merge into.');

  let next = user;
  if (def.type === 'select') {
    next = put(next, { ...def, options: def.options.filter((option) => option.id !== fromId) });
  } else if (def.type === 'tree') {
    if (descendantsOf(def.nodes, fromId).includes(toId)) {
      throw new EditError('A node cannot be merged into one of its own children.');
    }
    // Children move under the target; same-named ones merge too.
    for (const child of childrenOf(def.nodes, fromId)) {
      const current = get(next, propertyId) as typeof def;
      const twin = childrenOf(current.nodes, toId).find((node) => sameName(node.label, child.label));
      next = twin ? mergeValue(next, propertyId, child.id, twin.id) : setParent(next, propertyId, child.id, toId);
    }
  } else {
    return user;
  }
  // Retag before removing the node, so its ancestors are still known.
  next = mapTags(next, propertyId, (value) =>
    Array.isArray(value) ? value.map((id) => (id === fromId ? toId : id)) : value,
  );
  next = withoutNodes(next, propertyId, [fromId]);
  return rewriteRules(retag(next, propertyId), propertyId, fromId, toId);
}

/**
 * Select options are simply removed. For tree nodes, "keep" moves the children and tagged songs
 * up to the parent; "branch" deletes everything under the node.
 */
export function deleteValue(
  user: UserData,
  propertyId: PropertyId,
  valueId: string,
  mode: 'keep' | 'branch' = 'keep',
): UserData {
  const def = get(user, propertyId);
  if (def.type === 'select') {
    const next = put(user, { ...def, options: def.options.filter((option) => option.id !== valueId) });
    return retag(next, propertyId);
  }
  if (def.type !== 'tree' || !def.nodes[valueId]) return user;

  if (mode === 'branch') {
    return retag(withoutNodes(user, propertyId, [valueId, ...descendantsOf(def.nodes, valueId)]), propertyId);
  }

  const parentId = def.nodes[valueId].parentId;
  let next = user;
  for (const child of childrenOf(def.nodes, valueId)) {
    const current = get(next, propertyId) as typeof def;
    const twin = childrenOf(current.nodes, parentId).find(
      (node) => node.id !== valueId && sameName(node.label, child.label),
    );
    next = twin ? mergeValue(next, propertyId, child.id, twin.id) : setParent(next, propertyId, child.id, parentId);
  }
  next = mapTags(next, propertyId, (value) =>
    Array.isArray(value) ? value.flatMap((id) => (id === valueId ? (parentId ? [parentId] : []) : [id])) : value,
  );
  return retag(withoutNodes(next, propertyId, [valueId]), propertyId);
}

export function moveNode(user: UserData, propertyId: PropertyId, nodeId: NodeId, parentId: NodeId | null): UserData {
  const def = get(user, propertyId);
  const node = def.type === 'tree' ? def.nodes[nodeId] : undefined;
  if (def.type !== 'tree' || !node || node.parentId === parentId) return user;
  if (parentId === nodeId || (parentId && descendantsOf(def.nodes, nodeId).includes(parentId))) {
    throw new EditError('A node cannot be moved inside itself.');
  }
  checkName(node.label, childrenOf(def.nodes, parentId).map((other) => other.label));
  return retag(setParent(user, propertyId, nodeId, parentId), propertyId);
}

export const countMultiValued = (user: UserData, propertyId: PropertyId, songIds: SongId[]) =>
  songIds.filter((songId) => {
    const value = user.tags[songId]?.[propertyId];
    return Array.isArray(value) && value.length > 1;
  }).length;

/** Switching to single-value keeps each song's first value. */
export function setMulti(user: UserData, propertyId: PropertyId, multi: boolean): UserData {
  const def = get(user, propertyId);
  if ((def.type !== 'select' && def.type !== 'tree') || def.multi === multi) return user;
  return retag(put(user, { ...def, multi }), propertyId);
}

/** How many songs' numbers would change under the new format. */
export const countAdjusted = (user: UserData, propertyId: PropertyId, format: NumberFormat, songIds: SongId[]) =>
  songIds.filter((songId) => {
    const value = user.tags[songId]?.[propertyId];
    return typeof value === 'number' && fitNumber(format, value) !== value;
  }).length;

/** Values the new format does not allow are rounded or moved to the nearest limit. */
export function setNumberFormat(user: UserData, propertyId: PropertyId, format: NumberFormat): UserData {
  const def = get(user, propertyId);
  if (def.type !== 'number') return user;
  checkFormat(format);
  if (def.integer === format.integer && def.min === format.min && def.max === format.max) return user;
  return mapTags(put(user, { ...def, ...format }), propertyId, (value) =>
    typeof value === 'number' ? fitNumber(format, value) : value,
  );
}
