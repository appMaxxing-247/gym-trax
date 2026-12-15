import assert from 'node:assert/strict';
import { test } from 'node:test';

import { formatCountdown, localDate, nextPractice, practiceToLog } from '../../src/domain/practice.ts';

// Mon–Fri 3:30–8:00 PM, like Reese's schedule.
const weekdays = [1, 2, 3, 4, 5].map((weekday) => ({ weekday, start: 15 * 60 + 30, end: 20 * 60 }));
const tue = (h: number, m = 0) => new Date(2026, 11, 15, h, m); // Tue Dec 15 2026

test('next practice is later today before it starts', () => {
  const next = nextPractice(weekdays, tue(10));
  assert.equal(next?.inProgress, false);
  assert.equal(next?.start.getHours(), 15);
  assert.equal(localDate(next!.start), '2026-12-15');
});

test('a practice in progress is reported as such', () => {
  const next = nextPractice(weekdays, tue(17));
  assert.equal(next?.inProgress, true);
  assert.equal(localDate(next!.start), '2026-12-15');
});

test('after practice, next is tomorrow; Friday night skips to Monday', () => {
  assert.equal(localDate(nextPractice(weekdays, tue(21))!.start), '2026-12-16');
  assert.equal(localDate(nextPractice(weekdays, new Date(2026, 11, 18, 21))!.start), '2026-12-21');
});

test('no schedule means no next practice', () => {
  assert.equal(nextPractice([], tue(10)), null);
});

test("today's practice can be logged once it starts, until midnight", () => {
  assert.equal(practiceToLog(weekdays, tue(15)), null, 'not before it starts');
  assert.equal(practiceToLog(weekdays, tue(15, 30))?.slot.weekday, 2);
  assert.equal(practiceToLog(weekdays, tue(23, 59))?.slot.weekday, 2, 'still open late evening');
  assert.equal(practiceToLog(weekdays, new Date(2026, 11, 19, 18)), null, 'Saturday has no practice');
});

test('with two practices in a day, the latest started one is logged', () => {
  const twoADay = [{ weekday: 2, start: 6 * 60, end: 8 * 60 }, { weekday: 2, start: 16 * 60, end: 19 * 60 }];
  assert.equal(practiceToLog(twoADay, tue(12))?.slot.start, 360);
  assert.equal(practiceToLog(twoADay, tue(17))?.slot.start, 960);
});

test('countdowns read naturally', () => {
  assert.equal(formatCountdown(30_000), '1 min');
  assert.equal(formatCountdown(45 * 60_000), '45 min');
  assert.equal(formatCountdown(3 * 3600_000), '3 hr');
  assert.equal(formatCountdown(3 * 3600_000 + 20 * 60_000), '3 hr 20 min');
  assert.equal(formatCountdown(26 * 3600_000), '1 day 2 hr');
  assert.equal(formatCountdown(48 * 3600_000), '2 days');
});

test('practiceFor yesterday picks that day\'s last practice', async () => {
  const { practiceFor } = await import('../../src/domain/practice.ts');
  // 2026-12-15 is a Tuesday; Monday has two practices.
  const slots = [
    { weekday: 1, start: 9 * 60, end: 11 * 60 },
    { weekday: 1, start: 16 * 60, end: 19 * 60 },
  ];
  const now = new Date(2026, 11, 15, 8, 0);
  const y = practiceFor(slots, now, 'yesterday');
  assert.equal(y.date, '2026-12-14');
  assert.equal(y.occurrence?.slot.start, 16 * 60);
  const t = practiceFor(slots, now, 'today');
  assert.equal(t.date, '2026-12-15');
  assert.equal(t.occurrence, null);
});

test('laterToday finds a practice that has not started yet', async () => {
  const { laterToday } = await import('../../src/domain/practice.ts');
  const slots = [{ weekday: 2, start: 15 * 60 + 30, end: 20 * 60 }]; // Tuesdays 3:30–8:00 PM
  assert.equal(laterToday(slots, new Date(2026, 11, 15, 14, 27))?.slot.start, 15 * 60 + 30);
  assert.equal(laterToday(slots, new Date(2026, 11, 15, 16, 0)), null);
  assert.equal(laterToday(slots, new Date(2026, 11, 16, 14, 0)), null);
});
