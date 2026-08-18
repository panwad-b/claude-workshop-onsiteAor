import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { addDaysToKey, minutesToSlot, nowMinutes, slotToMinutes, todayKey } from './clock.js';

describe('todayKey', () => {
  it('formats as YYYY-MM-DD', () => {
    assert.equal(todayKey(new Date('2026-08-18T05:00:00Z')), '2026-08-18');
  });

  it('is already tomorrow in Bangkok late on a UTC evening', () => {
    // 18:30 UTC = 01:30 ICT the next day. This is the bug the frozen TODAY hid.
    assert.equal(todayKey(new Date('2026-08-18T18:30:00Z')), '2026-08-19');
  });

  it('is still yesterday in Bangkok just after UTC midnight', () => {
    // 00:30 UTC = 07:30 ICT the same day, not the previous one.
    assert.equal(todayKey(new Date('2026-08-19T00:30:00Z')), '2026-08-19');
  });
});

describe('nowMinutes', () => {
  it('reports Bangkok minutes-since-midnight, not UTC', () => {
    // 03:05 UTC = 10:05 ICT
    assert.equal(nowMinutes(new Date('2026-08-18T03:05:00Z')), 10 * 60 + 5);
  });

  it('wraps to the small hours of the next Bangkok day', () => {
    assert.equal(nowMinutes(new Date('2026-08-18T18:30:00Z')), 60 + 30); // 01:30 ICT
  });
});

describe('slot label arithmetic', () => {
  it('round-trips', () => {
    assert.equal(slotToMinutes('14:30'), 870);
    assert.equal(minutesToSlot(870), '14:30');
    assert.equal(minutesToSlot(600), '10:00');
  });
});

describe('addDaysToKey', () => {
  it('advances within a month', () => {
    assert.equal(addDaysToKey('2026-08-18', 1), '2026-08-19');
    assert.equal(addDaysToKey('2026-08-18', 13), '2026-08-31');
  });

  it('crosses a month boundary', () => {
    assert.equal(addDaysToKey('2026-08-31', 1), '2026-09-01');
  });

  it('crosses a year boundary', () => {
    assert.equal(addDaysToKey('2026-12-31', 1), '2027-01-01');
  });

  it('handles a leap day', () => {
    assert.equal(addDaysToKey('2028-02-28', 1), '2028-02-29');
    assert.equal(addDaysToKey('2028-02-29', 1), '2028-03-01');
  });

  it('is stable at offset 0', () => {
    assert.equal(addDaysToKey('2026-08-18', 0), '2026-08-18');
  });
});
