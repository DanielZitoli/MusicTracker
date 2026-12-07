import { combineReducers, configureStore } from '@reduxjs/toolkit';
import { useDispatch, useSelector } from 'react-redux';
import { catalogReducer } from '../store/catalogSlice';
import { uiReducer } from '../store/uiSlice';
import { userReducer } from '../store/userSlice';

const reducer = combineReducers({ catalog: catalogReducer, user: userReducer, ui: uiReducer });

export const makeStore = () =>
  configureStore({
    reducer,
    middleware: (getDefault) =>
      // The development checks walk the whole state; the catalog is too big for that.
      getDefault({
        immutableCheck: { ignoredPaths: ['catalog'] },
        serializableCheck: { ignoredPaths: ['catalog'], ignoredActionPaths: ['payload'] },
      }),
  });

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<typeof reducer>;
export type AppDispatch = AppStore['dispatch'];

export const useAppSelector = useSelector.withTypes<RootState>();
export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
