// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { Provider } from 'react-redux';
import { afterEach, beforeAll, describe, expect, test } from 'vitest';
import { makeStore } from '../../src/app/store';
import { SongTable } from '../../src/components/SongTable';
import { resolveView, SONG_COLUMNS } from '../../src/components/SongTable/columns';
import { mergeImport } from '../../src/domain/importMerge';
import { emptyLibrary } from '../../src/domain/migrate';
import { parseExportifyCsv } from '../../src/io/exportify';
import { catalogImported } from '../../src/store/catalogSlice';
import { tableViewChanged } from '../../src/store/uiSlice';

const parsed = parseExportifyCsv('Liked_Songs.csv', readFileSync('test/fixtures/Liked_Songs.csv', 'utf8'));
const catalog = mergeImport(emptyLibrary().catalog, [parsed], { replaces: {}, remove: [] }, 'now');
const defaults = ['title', 'artist', 'energy'];

// Property columns start visible; most of these tests only care about the others.
const hideProperties = { prop_genre: false, prop_language: false };

// jsdom has no layout, so give the scroll area a height for the virtualizer.
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => 600 });
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 800 });
});
afterEach(cleanup);

function renderTable() {
  const store = makeStore();
  store.dispatch(catalogImported(catalog));
  const view = { columnOrder: defaults, columnVisibility: hideProperties, sorting: [] };
  store.dispatch(tableViewChanged({ viewKey: 'test', view }));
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
    const handle = () => screen.getByRole('button', { name: 'Reorder Energy' });
    fireEvent.keyDown(handle(), { key: 'ArrowUp' });
    fireEvent.keyDown(handle(), { key: 'ArrowUp' });
    fireEvent.keyDown(screen.getByRole('checkbox', { name: 'Year' }), { key: 'Escape' });
    expect(headers()).toEqual(['Energy', 'Title', 'Year']);
  });

  test('ignores saved columns that no longer exist and adds new ones', () => {
    const view = resolveView(
      { columnOrder: ['gone', 'energy'], columnVisibility: { energy: false }, sorting: [{ id: 'gone', desc: true }] },
      defaults,
      SONG_COLUMNS,
    );
    expect(view.columnOrder).toContain('energy');
    expect(view.columnOrder).not.toContain('gone');
    expect(view.columnVisibility).toMatchObject({ title: true, artist: true, energy: false, album: false });
    expect(view.sorting).toEqual([]);
  });

  test('puts a newer default column where it belongs in an older saved view', () => {
    const columns = [...SONG_COLUMNS, { key: 'prop_x', label: 'X', width: 1, value: () => undefined }];
    const view = resolveView(
      { columnOrder: ['title', 'artist', 'album'], columnVisibility: {}, sorting: [] },
      ['title', 'artist', 'prop_x', 'energy'],
      columns,
    );
    expect(view.columnOrder.slice(0, 5)).toEqual(['title', 'artist', 'prop_x', 'energy', 'album']);
  });

  test('tags a song from its cell', () => {
    const store = renderTable();
    fireEvent.click(screen.getByRole('button', { name: 'Choose columns' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Language' }));
    fireEvent.keyDown(screen.getByRole('checkbox', { name: 'Language' }), { key: 'Escape' });

    const title = firstTitle();
    fireEvent.click(screen.getByRole('button', { name: `Edit Language for ${title}` }));
    fireEvent.click(screen.getByRole('option', { name: 'English' }));
    expect(Object.values(store.getState().user.tags)).toEqual([{ prop_language: ['opt_english'] }]);
    expect(store.getState().history.past).toHaveLength(1);
  });

  test('select all covers every searched row, not only those on screen', () => {
    const store = makeStore();
    store.dispatch(catalogImported(catalog));
    let selected: string[] = [];
    const onSelectionChange = (ids: string[]) => {
      selected = ids;
    };
    render(
      <Provider store={store}>
        <SongTable
          songIds={Object.keys(catalog.songs)}
          viewKey="test"
          defaultColumns={defaults}
          searchable
          selectable
          onSelectionChange={onSelectionChange}
        />
      </Provider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Select' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select all songs' }));
    expect(selected).toHaveLength(450);

    // Hidden rows drop out of the selection, so they cannot be changed unseen.
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search songs' }), { target: { value: 'cancao' } });
    expect(selected.length).toBeGreaterThan(0);
    expect(selected.length).toBeLessThan(20);
  });

  test('shift-click ticks, or unticks, every row in between', () => {
    const store = makeStore();
    store.dispatch(catalogImported(catalog));
    let selected: string[] = [];
    render(
      <Provider store={store}>
        <SongTable
          songIds={Object.keys(catalog.songs)}
          viewKey="test"
          defaultColumns={defaults}
          selectable
          onSelectionChange={(ids) => {
            selected = ids;
          }}
        />
      </Provider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Select' }));
    const boxes = () => screen.getAllByRole('checkbox', { name: /^Select (?!all)/ });
    fireEvent.click(boxes()[1]!);
    fireEvent.click(boxes()[5]!, { shiftKey: true });
    expect(selected).toHaveLength(5);
    fireEvent.click(boxes()[3]!, { shiftKey: true });
    expect(selected).toHaveLength(2); // rows 3 to 5 are unticked again
  });
});
