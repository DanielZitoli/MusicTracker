// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { Provider } from 'react-redux';
import { afterEach, beforeAll, describe, expect, test } from 'vitest';
import { makeStore } from '../../src/app/store';
import { SongTable } from '../../src/components/SongTable';
import { resolveView } from '../../src/components/SongTable/columns';
import { mergeImport } from '../../src/domain/importMerge';
import { emptyLibrary } from '../../src/domain/migrate';
import { parseExportifyCsv } from '../../src/io/exportify';
import { catalogImported } from '../../src/store/catalogSlice';

const parsed = parseExportifyCsv('Liked_Songs.csv', readFileSync('test/fixtures/Liked_Songs.csv', 'utf8'));
const catalog = mergeImport(emptyLibrary().catalog, [parsed], { replaces: {}, remove: [] }, 'now');
const defaults = ['title', 'artist', 'energy'];

// jsdom has no layout, so give the scroll area a height for the virtualizer.
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => 600 });
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 800 });
});
afterEach(cleanup);

function renderTable() {
  const store = makeStore();
  store.dispatch(catalogImported(catalog));
  render(
    <Provider store={store}>
      <SongTable songIds={Object.keys(catalog.songs)} viewKey="test" defaultColumns={defaults} />
    </Provider>,
  );
  return store;
}

const headers = () => screen.getAllByRole('columnheader').map((cell) => cell.textContent);
const firstTitle = () => screen.getAllByRole('row')[1]!.querySelector('td')!.textContent!;

describe('SongTable', () => {
  test('renders only the rows near the screen, in the default columns', () => {
    renderTable();
    expect(headers()).toEqual(['Title', 'Artist', 'Energy']);
    expect(screen.getByText(/450 songs/)).toBeTruthy();
    expect(screen.getAllByRole('row').length).toBeGreaterThan(10);
    expect(screen.getAllByRole('row').length).toBeLessThan(50);
  });

  test('sorts from the header and remembers it', () => {
    const store = renderTable();
    fireEvent.click(screen.getByRole('button', { name: 'Title' }));
    const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });
    const smallest = Object.values(catalog.songs).map((song) => song.title).sort(collator.compare)[0];
    expect(firstTitle()).toBe(smallest);
    expect(store.getState().ui.tableViews.test?.sorting).toEqual([{ id: 'title', desc: false }]);

    fireEvent.click(screen.getByRole('button', { name: 'Energy' }), { shiftKey: true });
    expect(store.getState().ui.tableViews.test?.sorting.map((sort) => sort.id)).toEqual(['title', 'energy']);
  });

  test('shows, hides and reorders columns', () => {
    renderTable();
    fireEvent.click(screen.getByRole('button', { name: 'Choose columns' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Year' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Artist' }));
    fireEvent.click(screen.getByRole('button', { name: 'Move Energy earlier' }));
    fireEvent.click(screen.getByRole('button', { name: 'Move Energy earlier' }));
    fireEvent.keyDown(screen.getByRole('checkbox', { name: 'Year' }), { key: 'Escape' });
    expect(headers()).toEqual(['Energy', 'Title', 'Year']);
  });

  test('ignores saved columns that no longer exist and adds new ones', () => {
    const view = resolveView(
      { columnOrder: ['gone', 'energy'], columnVisibility: { energy: false }, sorting: [{ id: 'gone', desc: true }] },
      defaults,
    );
    expect(view.columnOrder[0]).toBe('energy');
    expect(view.columnOrder).not.toContain('gone');
    expect(view.columnVisibility).toMatchObject({ title: true, artist: true, energy: false, album: false });
    expect(view.sorting).toEqual([]);
  });
});
