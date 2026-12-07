import { createAction } from '@reduxjs/toolkit';
import type { LibraryFile } from '../domain/types';

/** Replaces both parts of the library: startup load or backup restore. */
export const libraryLoaded = createAction<LibraryFile>('library/loaded');
