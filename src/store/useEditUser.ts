import { useCallback } from 'react';
import { useStore } from 'react-redux';
import type { RootState } from '../app/store';
import { EditError } from '../domain/properties';
import type { UserData } from '../domain/types';
import { userEdited } from './undo';

/**
 * Applies a change to user data as one undo step.
 * Returns why the change was refused, or null when it worked.
 */
export function useEditUser() {
  const store = useStore<RootState>();
  return useCallback(
    (label: string, edit: (user: UserData) => UserData): string | null => {
      try {
        const before = store.getState().user;
        const user = edit(before);
        if (user !== before) store.dispatch(userEdited({ user, label }));
        return null;
      } catch (error) {
        if (error instanceof EditError) return error.message;
        throw error;
      }
    },
    [store],
  );
}
