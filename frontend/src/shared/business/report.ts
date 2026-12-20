/**
 * The Books summary for one company: profit and loss for a date range and the balance sheet at its end.
 * Both come from one snapshot of the journals (every entry recorded up to `now`), so they share one checkpoint.
 */
import type { BooksReport, Business } from './types.js';
import { isDate, readReport, refuse } from './rules.js';

/** The journals as they stood at `now`. An entry recorded later is not part of this snapshot. */
export const snapshot = (state: Business, now: string): Business => ({ ...state, journals: state.journals.filter((j) => j.at <= now) });

export function buildReport(state: Business, entity: string, from: string, to: string, now: string): BooksReport {
  if (!state.entities.some((e) => e.id === entity && e.kind !== 'self')) refuse(404, 'not_found');
  if (!isDate(from) || !isDate(to)) refuse(422, 'bad_date');
  if (from > to) refuse(422, 'bad_range');
  return readReport(snapshot(state, now), entity, from, to);
}

/** The checkpoint a report made now would carry. A report with any other checkpoint is out of date. */
export const ledgerCheckpoint = (state: Business, entity: string, now: string): string => readReport(snapshot(state, now), entity, '0001-01-01', '0001-01-01').checkpoint;
