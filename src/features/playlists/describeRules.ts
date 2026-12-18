import { isBroken, type MatchContext } from '../../domain/conditions';
import type { Condition, FieldRef, SmartPlaylist } from '../../domain/types';
import { filterFields, summarize } from '../songBank/filterFields';

export interface RuleLine {
  /** "Genre: Rock · Energy: ≥ 0.9" */
  text: string;
  /** A pill points at something since deleted, so the row matches nothing. */
  broken: boolean;
}

const same = (a: FieldRef, b: FieldRef) => JSON.stringify(a) === JSON.stringify(b);

/** One line per row of rules, in words. */
export function describeRules(playlist: SmartPlaylist, context: MatchContext): RuleLine[] {
  const { main, extra } = filterFields(context.catalog, context.user);
  const fields = [...main, ...extra];
  const say = (pill: Condition) => {
    const field = fields.find((candidate) => same(candidate.field, pill.field));
    return field ? summarize(field, pill) : 'A deleted filter';
  };
  return playlist.rules.map((row) => ({
    text: row.length === 0 ? 'No filters yet, so no songs' : row.map(say).join(' · '),
    broken: row.some((pill) => isBroken(pill, context)),
  }));
}
