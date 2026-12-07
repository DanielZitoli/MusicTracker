import { get, set } from 'idb-keyval';
import { z } from 'zod';

const tableViewSchema = z.object({
  columnVisibility: z.record(z.string(), z.boolean()),
  columnOrder: z.array(z.string()),
  sorting: z.array(z.object({ id: z.string(), desc: z.boolean() })),
});
const tableViewsSchema = z.record(z.string(), tableViewSchema);

export type TableViewState = z.infer<typeof tableViewSchema>;
export type TableViews = z.infer<typeof tableViewsSchema>;

const KEY = 'device/tableViews';

/** Settings are disposable: anything unreadable just resets to the defaults. */
export async function loadTableViews(): Promise<TableViews> {
  const result = tableViewsSchema.safeParse(await get(KEY));
  return result.success ? result.data : {};
}

export const saveTableViews = (views: TableViews) => set(KEY, views);
