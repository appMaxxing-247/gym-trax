import assert from 'node:assert/strict';
import { test } from 'node:test';

import { emptyEntry, entryErrors, eventsToSave, setEventRating } from '../../src/domain/entry.ts';

test('a draft can be saved incomplete', () => {
  assert.deepEqual(entryErrors(emptyEntry, false), {});
});

test('submitting needs a color, and the overall color needs its coach', () => {
  assert.ok(entryErrors(emptyEntry, true).rating);
  assert.ok(entryErrors({ ...emptyEntry, rating: 4 }, true).coach);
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

test('overall-only athletes must give the overall color', async () => {
  const { entryErrors: errs } = await import('../../src/domain/entry.ts');
  const s = { showOverall: true, showEvents: false, hiddenEvents: [] };
  assert.ok(errs(emptyEntry, true, s).rating);
  assert.deepEqual(errs({ ...emptyEntry, rating: 4, coachId: 'c1' }, true, s), {});
});

test('events-only athletes need at least one event color, no overall', () => {
  const s = { showOverall: false, showEvents: true, hiddenEvents: [] };
  assert.ok(entryErrors(emptyEntry, true, s).events);
  const d = setEventRating({ ...emptyEntry }, 'bars', 4);
  const withCoach = { ...d, events: { bars: { ...d.events.bars, coachId: 'c2' } } };
  assert.deepEqual(entryErrors(withCoach, true, s), {});
});

test('with both, either kind of color is enough, and an overall color needs its coach', () => {
  const d = setEventRating({ ...emptyEntry }, 'beam', 3);
  assert.deepEqual(entryErrors({ ...d, events: { beam: { ...d.events.beam, coachId: 'c1' } } }, true), {});
  assert.ok(entryErrors({ ...emptyEntry, rating: 2 }, true).coach);
  assert.ok(entryErrors(emptyEntry, true).rating);
});

test('hidden events and events-off settings filter the form', async () => {
  const { visibleEvents } = await import('../../src/domain/entry.ts');
  const ev = [{ code: 'vault' }, { code: 'bars' }, { code: 'conditioning' }];
  assert.deepEqual(visibleEvents(ev, { showOverall: true, showEvents: true, hiddenEvents: ['conditioning'] }).map((e) => e.code), ['vault', 'bars']);
  assert.deepEqual(visibleEvents(ev, { showOverall: true, showEvents: false, hiddenEvents: [] }), []);
});
