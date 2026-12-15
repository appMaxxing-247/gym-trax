import assert from 'node:assert/strict';
import { test } from 'node:test';

import { addCoachName, optionalText, validateBirthYear, validateFirstName } from '../../src/domain/profile.ts';

test('first name is trimmed and required', () => {
  assert.deepEqual(validateFirstName('  Reese '), { ok: true, value: 'Reese' });
  assert.equal(validateFirstName('   ').ok, false);
  assert.equal(validateFirstName('x'.repeat(51)).ok, false);
});

test('birth year is a plausible 4-digit year', () => {
  assert.deepEqual(validateBirthYear('2013', 2026), { ok: true, value: 2013 });
  assert.equal(validateBirthYear('13', 2026).ok, false);
  assert.equal(validateBirthYear('2025', 2026).ok, false, 'too young');
  assert.equal(validateBirthYear('1900', 2026).ok, false);
});

test('optional text turns blanks into null', () => {
  assert.deepEqual(optionalText('  '), { ok: true, value: null });
  assert.deepEqual(optionalText(' Seattle '), { ok: true, value: 'Seattle' });
});

test('coach names are tidied and not duplicated', () => {
  assert.deepEqual(addCoachName([], '  Coach   Kim '), { ok: true, value: ['Coach Kim'] });
  assert.equal(addCoachName(['Coach Kim'], 'coach kim').ok, false);
  assert.equal(addCoachName([], ' ').ok, false);
});
