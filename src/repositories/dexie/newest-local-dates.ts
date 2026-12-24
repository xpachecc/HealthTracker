// Newest days that have a live row (spec 016 FR-1): walks the `localDate` index from the newest day and stops once
// `limit` days are found, so a long history is never read whole.
import type { Table } from 'dexie';

export async function newestLocalDates<T extends { localDate: string; deletedAt?: string }>(
  table: Table<T, string>,
  limit: number,
): Promise<string[]> {
  const dates: string[] = [];
  await table
    .orderBy('localDate')
    .reverse()
    .until(() => dates.length >= limit)
    .each((row) => {
      if (row.deletedAt === undefined && dates[dates.length - 1] !== row.localDate) dates.push(row.localDate);
    });
  return dates.slice(0, limit);
}
