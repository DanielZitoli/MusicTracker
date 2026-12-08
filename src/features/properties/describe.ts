import type { PropertyDef } from '../../domain/types';

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The line under a property's name. */
export function describeProperty(def: PropertyDef): string {
  if (def.type === 'number') return `Number from ${def.min} to ${def.max}`;
  if (def.type === 'boolean') return 'Yes / No';
  if (def.type === 'select') return count(def.options.length, 'choice');
  return count(Object.keys(def.nodes).length, 'entry', 'entries');
}
