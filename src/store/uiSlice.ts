import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { Condition, FieldRef } from '../domain/types';
import type { TableViews, TableViewState } from '../sync/deviceSettings';
import { libraryLoaded } from './actions';

export interface UiState {
  status: 'loading' | 'ready' | 'failed';
  /** Why loading or saving failed. */
  error: string | null;
  /** Per-device column settings, keyed by viewKey. */
  tableViews: TableViews;
  /** Not saved. One group per field; the groups are AND'd. */
  songBankFilters: Condition[][];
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
    /** Replaces the filter on one field; an empty group removes it. */
    filterChanged: (state, action: PayloadAction<{ field: FieldRef; group: Condition[] }>) => {
      const { field, group } = action.payload;
      const key = JSON.stringify(field);
      const index = state.songBankFilters.findIndex((other) => JSON.stringify(other[0]?.field) === key);
      if (group.length === 0) {
        if (index >= 0) state.songBankFilters.splice(index, 1);
      } else if (index >= 0) {
        state.songBankFilters[index] = group;
      } else {
        state.songBankFilters.push(group);
      }
    },
    filtersCleared: (state) => {
      state.songBankFilters = [];
    },
  },
  extraReducers: (builder) => {
    builder.addCase(libraryLoaded, (state) => {
      state.songBankFilters = [];
    });
  },
});

export const { loadSucceeded, loadFailed, saveFailed, tableViewChanged, filterChanged, filtersCleared } =
  uiSlice.actions;
export const uiReducer = uiSlice.reducer;
