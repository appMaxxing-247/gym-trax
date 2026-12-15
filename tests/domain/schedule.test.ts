import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  formatTime, fromPgTime, sortSlots, stepTime, toPgTime, validateSlot, type SlotDraft,
} from '../../src/domain/schedule.ts';

test('formats times on a 12-hour clock', () => {
  assert.equal(formatTime(0), '12:00 AM');
  assert.equal(formatTime(9 * 60 + 5), '9:05 AM');
  assert.equal(formatTime(12 * 60), '12:00 PM');
  assert.equal(formatTime(16 * 60 + 30), '4:30 PM');
});

test('round-trips Postgres time strings', () => {
  assert.equal(toPgTime(16 * 60 + 15), '16:15');
  assert.equal(fromPgTime('16:15:00'), 975);
  assert.equal(fromPgTime(toPgTime(7 * 60)), 420);
});

test('steps times by 15 minutes within the day', () => {
  assert.equal(stepTime(960, 1), 975);
  assert.equal(stepTime(0, -1), 0);
  assert.equal(stepTime(23 * 60 + 45, 1), 23 * 60 + 45);
});

test('rejects a practice that ends before it starts', () => {
  assert.match(validateSlot({ weekday: 1, start: 960, end: 960 }, []) ?? '', /end after/);
});

test('rejects overlapping practices on the same day only', () => {
  const others: SlotDraft[] = [{ weekday: 1, start: 960, end: 1140 }];
  assert.match(validateSlot({ weekday: 1, start: 1080, end: 1200 }, others) ?? '', /overlaps the Monday/);
  assert.equal(validateSlot({ weekday: 1, start: 1140, end: 1200 }, others), null, 'back-to-back is fine');
  assert.equal(validateSlot({ weekday: 3, start: 960, end: 1140 }, others), null);
});

test('sorts Monday first, Sunday last, then by start', () => {
  const sorted = sortSlots<SlotDraft>([
    { weekday: 0, start: 600, end: 700 },
    { weekday: 3, start: 960, end: 1000 },
    { weekday: 1, start: 1000, end: 1100 },
    { weekday: 1, start: 900, end: 950 },
  ]);
  assert.deepEqual(sorted.map((s) => [s.weekday, s.start]), [[1, 900], [1, 1000], [3, 960], [0, 600]]);
});
