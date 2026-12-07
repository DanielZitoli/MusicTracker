import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { emptyLibrary } from '../domain/migrate';
import type { Catalog } from '../domain/types';
import { libraryLoaded } from './actions';

const catalogSlice = createSlice({
  name: 'catalog',
  initialState: (): Catalog => emptyLibrary().catalog,
  reducers: {
    catalogImported: (_state, action: PayloadAction<Catalog>) => action.payload,
  },
  extraReducers: (builder) => {
    builder.addCase(libraryLoaded, (_state, action) => action.payload.catalog);
  },
});

export const { catalogImported } = catalogSlice.actions;
export const catalogReducer = catalogSlice.reducer;
