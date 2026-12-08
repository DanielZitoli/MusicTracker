import { createReducer } from '@reduxjs/toolkit';
import { emptyLibrary } from '../domain/migrate';
import type { UserData } from '../domain/types';
import { libraryLoaded } from './actions';
import { userEdited } from './undo';

// Edits are worked out by the functions in src/domain, then stored whole.
export const userReducer = createReducer(
  (): UserData => emptyLibrary().user,
  (builder) => {
    builder.addCase(libraryLoaded, (_state, action) => action.payload.user);
    builder.addCase(userEdited, (_state, action) => action.payload.user);
  },
);
