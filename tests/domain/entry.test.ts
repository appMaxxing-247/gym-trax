import assert from 'node:assert/strict';
import { test } from 'node:test';

import { emptyEntry, entryErrors, eventsToSave, setEventRating } from '../../src/domain/entry.ts';

test('a draft can be saved incomplete', () => {
  assert.deepEqual(entryErrors(emptyEntry, false), {});
});

test('submitting needs the overall color and coach', () => {
  const e = entryErrors(emptyEntry, true);
  assert.ok(e.rating && e.coach);
  assert.deepEqual(entryErrors({ ...emptyEntry, rating: 4, coachId: 'c1' }, true), {});
});

test('an absent practice needs no rating', () => {
  assert.deepEqual(entryErrors({ ...emptyEntry, participation: 'absent' }, true), {});
});

test('event colors default to the overall coach and need one', () => {
  const withCoach = setEventRating({ ...emptyEntry, coachId: 'c1' }, 'bars', 4);
  assert.equal(withCoach.events.bars.coachId, 'c1');
  const noCoach = setEventRating(emptyEntry, 'beam', 2);
  assert.ok(entryErrors({ ...noCoach, rating: 3, coachId: 'c1' }, true)['event:beam']);
});

test('changing an event color keeps its chosen coach', () => {
  let d = setEventRating({ ...emptyEntry, coachId: 'c1' }, 'bars', 4);
  d = { ...d, events: { ...d.events, bars: { ...d.events.bars, coachId: 'c2' } } };
  assert.equal(setEventRating(d, 'bars', 3).events.bars.coachId, 'c2');
});

test('only rated events are saved, and none when absent', () => {
  let d = setEventRating({ ...emptyEntry, coachId: 'c1' }, 'bars', 4);
  d = setEventRating(d, 'beam', null);
  assert.deepEqual(eventsToSave(d), [{ event_code: 'bars', rating: 4, coach_id: 'c1', notes: '' }]);
  assert.deepEqual(eventsToSave({ ...d, participation: 'absent' }), []);
});
