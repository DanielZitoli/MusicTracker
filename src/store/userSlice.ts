import { createSlice } from '@reduxjs/toolkit';
import { emptyLibrary } from '../domain/migrate';
import type { UserData } from '../domain/types';
import { libraryLoaded } from './actions';

// Editing actions arrive with tagging (milestone 3).
const userSlice = createSlice({
  name: 'user',
  initialState: (): UserData => emptyLibrary().user,
  reducers: {},
  extraReducers: (builder) => {
    builder.addCase(libraryLoaded, (_state, action) => action.payload.user);
  },
});

export const userReducer = userSlice.reducer;
