// Filtering and sorting the practice list on Home. Pure, tested under Node.

export type ColorFilter = 'all' | 4 | 3 | 2 | 1 | 'absent';
export type SortOrder = 'newest' | 'oldest';

type Listed = {
  practice_date: string;
  created_at: string;
  rating: number | null;
  participation: string | null;
};

export function filterEntries<T extends Listed>(entries: readonly T[], filter: ColorFilter, order: SortOrder): T[] {
  const kept = entries.filter((e) => {
    if (filter === 'all') return true;
    if (filter === 'absent') return e.participation === 'absent';
    return e.participation !== 'absent' && e.rating === filter;
  });
  const sign = order === 'newest' ? -1 : 1;
  return kept.sort(
    (a, b) =>
      sign * a.practice_date.localeCompare(b.practice_date) || sign * a.created_at.localeCompare(b.created_at),
  );
}

/** How many entries have each overall color, for the filter chips. */
export function colorCounts(entries: readonly Listed[]): Record<4 | 3 | 2 | 1 | 'absent', number> {
  const counts = { 4: 0, 3: 0, 2: 0, 1: 0, absent: 0 };
  for (const e of entries) {
    if (e.participation === 'absent') counts.absent++;
    else if (e.rating === 4 || e.rating === 3 || e.rating === 2 || e.rating === 1) counts[e.rating]++;
  }
  return counts;
}
