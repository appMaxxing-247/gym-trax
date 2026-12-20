import assert from 'node:assert/strict';
import { test } from 'node:test';

import { coachDraftFrom, coachErrors, coachEventsToSend, takenByOthers } from '../../src/domain/coach-rating.ts';

const entry = {
  participation: 'limited',
  sentiment: 'focused',
  rating: 4,
  coach_id: 'kim',
  events: [
    { event_code: 'bars', rating: 3, coach_id: 'kim', notes: 'Kip!' },
    { event_code: 'beam', rating: 2, coach_id: 'lee', notes: null },
  ],
};

test('a coach starts from their own colors and the shared practice details', () => {
  const kim = coachDraftFrom(entry, 'kim');
  assert.equal(kim.rating, 4);
  assert.deepEqual(kim.events, { bars: { rating: 3, notes: 'Kip!' } });
  assert.equal(kim.participation, 'limited');
  const lee = coachDraftFrom(entry, 'lee');
  assert.equal(lee.rating, null);
  assert.deepEqual(Object.keys(lee.events), ['beam']);
});

test('a new report starts empty, full participation', () => {
  const d = coachDraftFrom(null, 'kim');
  assert.equal(d.participation, 'full');
  assert.equal(d.rating, null);
  assert.deepEqual(d.events, {});
});

test('other coaches colors are shown as taken', () => {
  const t = takenByOthers(entry, 'lee');
  assert.deepEqual(t.overall, { rating: 4, coachId: 'kim' });
  assert.deepEqual(Object.keys(t.events), ['bars']);
  assert.equal(takenByOthers(entry, 'kim').overall, null);
});

test('a coach sends at least one color, only their rated events', () => {
  const d = coachDraftFrom(null, 'kim');
  assert.ok(coachErrors(d));
  const withBars = { ...d, events: { bars: { rating: 4, notes: ' nice ' }, beam: { rating: null, notes: '' } } };
  assert.equal(coachErrors(withBars), null);
  assert.deepEqual(coachEventsToSend(withBars), [{ event_code: 'bars', rating: 4, notes: 'nice' }]);
});
