import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { Condition } from '../domain/types';
import type { TableViews, TableViewState } from '../sync/deviceSettings';
import { libraryLoaded } from './actions';

export interface UiState {
  status: 'loading' | 'ready' | 'failed';
  /** Why loading or saving failed. */
  error: string | null;
  /** Per-device column settings, keyed by viewKey. */
  tableViews: TableViews;
  /** Not saved. One row of pills (one per field); a song must match them all. */
  songBankFilters: Condition[];
}

const initialState: UiState = { status: 'loading', error: null, tableViews: {}, songBankFilters: [] };

const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {
    loadSucceeded: (state, action: PayloadAction<TableViews>) => {
      state.status = 'ready';
      state.tableViews = action.payload;
    },
    loadFailed: (state, action: PayloadAction<string>) => {
      state.status = 'failed';
      state.error = action.payload;
    },
    saveFailed: (state, action: PayloadAction<string>) => {
      state.error = action.payload;
    },
    tableViewChanged: (state, action: PayloadAction<{ viewKey: string; view: TableViewState }>) => {
      state.tableViews[action.payload.viewKey] = action.payload.view;
    },
    /** Replaces the Song Bank filter row. */
    filtersChanged: (state, action: PayloadAction<Condition[]>) => {
      state.songBankFilters = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder.addCase(libraryLoaded, (state) => {
      state.songBankFilters = [];
    });
  },
});

export const { loadSucceeded, loadFailed, saveFailed, tableViewChanged, filtersChanged } =
  uiSlice.actions;
export const uiReducer = uiSlice.reducer;
