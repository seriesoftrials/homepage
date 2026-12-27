import assert from 'node:assert/strict';
import { test } from 'node:test';
import applications from '../content/applications.json' with { type: 'json' };
import { remainingTime } from '../grainy/src/recruitment-countdown.mjs';

const opening = Date.parse(applications.cohorts['2027-1'].opensAt);

test('cohort 2027-1 opens at 09:00 on January 18 in Seoul', () => {
  assert.equal(opening, Date.UTC(2027, 0, 18, 0));
  assert.deepEqual(remainingTime(opening, Date.UTC(2027, 0, 16, 21, 56, 56)), ['01', '02', '03', '04']);
  assert.deepEqual(remainingTime(opening, Date.UTC(2027, 0, 17, 15)), ['00', '09', '00', '00']);
});

test('the timer keeps the final second visible and stops at the opening instant', () => {
  assert.deepEqual(remainingTime(opening, opening - 1), ['00', '00', '00', '01']);
  assert.equal(remainingTime(opening, opening), null);
  assert.equal(remainingTime(opening, opening + 1), null);
});

test('an unscheduled cohort goes straight to the application menu', () => {
  assert.equal(remainingTime(Date.parse(''), Date.now()), null);
});
