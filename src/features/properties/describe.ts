import { describeNumber } from '../../domain/tags';
import type { PropertyDef } from '../../domain/types';

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** The line under a property's name. */
export function describeProperty(def: PropertyDef): string {
  if (def.type === 'number') return describeNumber(def);
  if (def.type === 'boolean') return 'Yes / No';
  return count(def.type === 'select' ? def.options.length : Object.keys(def.nodes).length, 'choice');
}
