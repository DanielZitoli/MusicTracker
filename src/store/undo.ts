import { createAction, type Reducer, type UnknownAction } from '@reduxjs/toolkit';
import type { UserData } from '../domain/types';
import { libraryLoaded } from './actions';

const LIMIT = 50;

/** Any change to user data. The label is what the user sees: "Tagged 42 songs". */
export const userEdited = createAction<{ user: UserData; label: string }>('user/edited');
export const undo = createAction('history/undo');
export const redo = createAction('history/redo');
export const noticeClosed = createAction('history/noticeClosed');

interface Entry {
  user: UserData;
  label: string;
}

/** Session only: never saved or synced. */
export interface History {
  past: Entry[];
  future: Entry[];
  notice: { id: number; text: string; action: 'undo' | 'redo' } | null;
}

const empty: History = { past: [], future: [], notice: null };

let notices = 0;
const notice = (text: string, action: 'undo' | 'redo'): History['notice'] => ({ id: ++notices, text, action });

export const historyReducer = (state: History = empty) => state;

/**
 * Wraps the root reducer so that every change to `user` is recorded, whichever action made it.
 * Only loading a library is not: it clears the history.
 */
export function withHistory<S extends { user: UserData; history: History }>(
  reducer: Reducer<S>,
): Reducer<S, UnknownAction> {
  return (state, action) => {
    if (state && undo.match(action)) {
      const { past, future } = state.history;
      const entry = past[past.length - 1];
      if (!entry) return state;
      const history: History = {
        past: past.slice(0, -1),
        future: [{ user: state.user, label: entry.label }, ...future],
        notice: notice(`Undid: ${entry.label}`, 'redo'),
      };
      return { ...state, user: entry.user, history };
    }
    if (state && redo.match(action)) {
      const { past, future } = state.history;
      const [entry, ...rest] = future;
      if (!entry) return state;
      const history: History = {
        past: [...past, { user: state.user, label: entry.label }],
        future: rest,
        notice: notice(entry.label, 'undo'),
      };
      return { ...state, user: entry.user, history };
    }

    const next = reducer(state, action);
    if (libraryLoaded.match(action)) return { ...next, history: empty };
    if (noticeClosed.match(action)) return { ...next, history: { ...next.history, notice: null } };
    if (!state || next.user === state.user) return next;

    const label = userEdited.match(action) ? action.payload.label : 'Change';
    const history: History = {
      past: [...state.history.past, { user: state.user, label }].slice(-LIMIT),
      future: [],
      notice: notice(label, 'undo'),
    };
    return { ...next, history };
  };
}
