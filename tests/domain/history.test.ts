import assert from 'node:assert/strict';
import { test } from 'node:test';

import { colorCounts, filterEntries } from '../../src/domain/history.ts';

const e = (date: string, rating: number | null, participation = 'full', created = 'a') => ({
  practice_date: date,
  created_at: created,
  rating,
  participation,
});
const list = [e('2026-12-01', 4), e('2026-12-03', 1), e('2026-12-02', null, 'absent'), e('2026-12-04', 4)];

test('newest first by default order, oldest on request', () => {
  assert.deepEqual(filterEntries(list, 'all', 'newest').map((x) => x.practice_date), ['2026-12-04', '2026-12-03', '2026-12-02', '2026-12-01']);
  assert.deepEqual(filterEntries(list, 'all', 'oldest').map((x) => x.practice_date), ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']);
});

test('filters by color and absence', () => {
  assert.equal(filterEntries(list, 4, 'newest').length, 2);
  assert.equal(filterEntries(list, 'absent', 'newest').length, 1);
  assert.equal(filterEntries(list, 2, 'newest').length, 0);
});

test('counts colors', () => {
  assert.deepEqual(colorCounts(list), { 4: 2, 3: 0, 2: 0, 1: 1, absent: 1 });
});

test('does not mutate the input', () => {
  const copy = [...list];
  filterEntries(list, 'all', 'oldest');
  assert.deepEqual(list, copy);
});

test('practices without an overall color count under their event colors', () => {
  const eventsOnly = { ...e('2026-12-05', null), events: [{ rating: 4 }, { rating: 2 }, { rating: 4 }] };
  const withOverall = { ...e('2026-12-06', 3), events: [{ rating: 1 }] };
  const all = [eventsOnly, withOverall];
  assert.deepEqual(filterEntries(all, 4, 'newest').map((x) => x.practice_date), ['2026-12-05']);
  assert.deepEqual(filterEntries(all, 1, 'newest'), []);
  assert.deepEqual(colorCounts(all), { 4: 1, 3: 1, 2: 1, 1: 0, absent: 0 });
});
