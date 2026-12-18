import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { removeSources } from '../domain/importMerge';
import { emptyLibrary } from '../domain/migrate';
import type { Catalog, SourceId } from '../domain/types';
import { libraryLoaded } from './actions';

const catalogSlice = createSlice({
  name: 'catalog',
  initialState: (): Catalog => emptyLibrary().catalog,
  reducers: {
    catalogImported: (_state, action: PayloadAction<Catalog>) => action.payload,
    /** Removes a source and the songs only it held. Not undoable. */
    sourceRemoved: (state, action: PayloadAction<SourceId>) => removeSources(state, [action.payload]),
  },
  extraReducers: (builder) => {
    builder.addCase(libraryLoaded, (_state, action) => action.payload.catalog);
  },
});

export const { catalogImported, sourceRemoved } = catalogSlice.actions;
export const catalogReducer = catalogSlice.reducer;
