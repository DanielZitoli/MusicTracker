import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { TableViews, TableViewState } from '../sync/deviceSettings';

export interface UiState {
  status: 'loading' | 'ready' | 'failed';
  /** Why loading or saving failed. */
  error: string | null;
  /** Per-device column settings, keyed by viewKey. */
  tableViews: TableViews;
}

const initialState: UiState = { status: 'loading', error: null, tableViews: {} };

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
  },
});

export const { loadSucceeded, loadFailed, saveFailed, tableViewChanged } = uiSlice.actions;
export const uiReducer = uiSlice.reducer;
