import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

// computeSlots is the pure core; getAvailability (which queries Postgres) is not
// covered here — there is no test database, by decision #10 in the spec.
import { computeSlots } from './availability.js';
import { SLOT_GRID, buildDateKeys, slotCountFor, spanFor } from './catalog.js';

// A date far enough ahead that the lead-time rule never applies.
const FUTURE = '2026-09-10';
const NOW = new Date('2026-08-18T03:05:00Z'); // 10:05 ICT on 2026-08-18

function claims(map) {
  return new Map(Object.entries(map).map(([barber, slots]) => [barber, new Set(slots)]));
}

function availableLabels(result) {
  return result.filter(s => s.available).map(s => s.label);
}

describe('slot grid', () => {
  it('runs 10:00 to 18:00 in 30-minute steps', () => {
    assert.equal(SLOT_GRID.length, 17);
    assert.equal(SLOT_GRID[0], '10:00');
    assert.equal(SLOT_GRID.at(-1), '18:00');
    assert.ok(SLOT_GRID.includes('13:30'));
  });
});

describe('slotCountFor', () => {
  it('rounds a part-slot service up', () => {
    assert.equal(slotCountFor('shave'), 1);   // 15 min
    assert.equal(slotCountFor('cut'), 1);     // 30 min
    assert.equal(slotCountFor('cutwash'), 2); // 45 min
    assert.equal(slotCountFor('color'), 3);   // 90 min
  });

  it('is null for an unknown service', () => {
    assert.equal(slotCountFor('nope'), null);
  });
});

describe('spanFor', () => {
  it('returns the consecutive labels a booking occupies', () => {
    assert.deepEqual(spanFor('14:00', 3), ['14:00', '14:30', '15:00']);
  });

  it('refuses a span that would run past closing', () => {
    assert.equal(spanFor('17:30', 3), null);
    assert.equal(spanFor('18:00', 2), null);
    assert.deepEqual(spanFor('18:00', 1), ['18:00']);
  });
});

describe('computeSlots — closing time', () => {
  it('will not start a 90-minute service at 17:30 or 18:00', () => {
    const labels = availableLabels(computeSlots({
      dateKey: FUTURE, barberId: 'b1', serviceId: 'color',
      claimedByBarber: new Map(), now: NOW,
    }));
    assert.ok(!labels.includes('17:30'));
    assert.ok(!labels.includes('18:00'));
    assert.equal(labels.at(-1), '17:00'); // 17:00 + 90min = 18:30 close
  });

  it('will start a 30-minute service at 18:00', () => {
    const labels = availableLabels(computeSlots({
      dateKey: FUTURE, barberId: 'b1', serviceId: 'cut',
      claimedByBarber: new Map(), now: NOW,
    }));
    assert.equal(labels.at(-1), '18:00');
  });
});

describe('computeSlots — existing claims', () => {
  it('blocks only the claimed slot for a one-slot service', () => {
    const labels = availableLabels(computeSlots({
      dateKey: FUTURE, barberId: 'b1', serviceId: 'cut',
      claimedByBarber: claims({ b1: ['11:00'] }), now: NOW,
    }));
    assert.ok(!labels.includes('11:00'));
    assert.ok(labels.includes('10:30'));
    assert.ok(labels.includes('11:30'));
  });

  it('blocks earlier start slots whose span would overlap the claim', () => {
    // b1 is busy at 11:00. A 90-minute service starting at 10:00 would span
    // 10:00/10:30/11:00 — it must be unavailable even though 10:00 is free.
    const labels = availableLabels(computeSlots({
      dateKey: FUTURE, barberId: 'b1', serviceId: 'color',
      claimedByBarber: claims({ b1: ['11:00'] }), now: NOW,
    }));
    assert.ok(!labels.includes('10:00'));
    assert.ok(!labels.includes('10:30'));
    assert.ok(!labels.includes('11:00'));
    assert.ok(labels.includes('11:30'));
  });

  it('ignores other barbers’ claims', () => {
    const labels = availableLabels(computeSlots({
      dateKey: FUTURE, barberId: 'b1', serviceId: 'cut',
      claimedByBarber: claims({ b2: ['11:00'], b3: ['11:00'] }), now: NOW,
    }));
    assert.ok(labels.includes('11:00'));
  });
});

describe('computeSlots — any barber', () => {
  it('is available while at least one barber is free', () => {
    const labels = availableLabels(computeSlots({
      dateKey: FUTURE, barberId: 'any', serviceId: 'cut',
      claimedByBarber: claims({ b1: ['11:00'], b2: ['11:00'] }), now: NOW,
    }));
    assert.ok(labels.includes('11:00')); // b3 is still free
  });

  it('is unavailable once every barber is claimed', () => {
    const labels = availableLabels(computeSlots({
      dateKey: FUTURE, barberId: 'any', serviceId: 'cut',
      claimedByBarber: claims({ b1: ['11:00'], b2: ['11:00'], b3: ['11:00'] }), now: NOW,
    }));
    assert.ok(!labels.includes('11:00'));
    assert.ok(labels.includes('11:30'));
  });

  it('needs one barber free for the WHOLE span, not one per slot', () => {
    // Each barber has a hole, but no barber has all three of 10:00-11:00 free.
    const labels = availableLabels(computeSlots({
      dateKey: FUTURE, barberId: 'any', serviceId: 'color',
      claimedByBarber: claims({ b1: ['10:00'], b2: ['10:30'], b3: ['11:00'] }), now: NOW,
    }));
    assert.ok(!labels.includes('10:00'));
  });
});

describe('computeSlots — lead time', () => {
  const TODAY = '2026-08-18'; // NOW is 10:05 ICT on this date

  it('hides slots inside the lead time on today', () => {
    const labels = availableLabels(computeSlots({
      dateKey: TODAY, barberId: 'b1', serviceId: 'cut',
      claimedByBarber: new Map(), now: NOW,
    }));
    assert.ok(!labels.includes('10:00')); // past
    assert.ok(!labels.includes('10:30')); // 10:05 + 30min lead = 10:35
    assert.equal(labels[0], '11:00');
  });

  it('does not apply to a future date', () => {
    const labels = availableLabels(computeSlots({
      dateKey: FUTURE, barberId: 'b1', serviceId: 'cut',
      claimedByBarber: new Map(), now: NOW,
    }));
    assert.equal(labels[0], '10:00');
  });

  it('leaves today with nothing available late at night', () => {
    const lateNight = new Date('2026-08-18T16:00:00Z'); // 23:00 ICT
    const labels = availableLabels(computeSlots({
      dateKey: '2026-08-18', barberId: 'b1', serviceId: 'cut',
      claimedByBarber: new Map(), now: lateNight,
    }));
    assert.deepEqual(labels, []);
  });
});

describe('booking window', () => {
  it('is 14 consecutive keys starting today in Bangkok', () => {
    const keys = buildDateKeys(NOW);
    assert.equal(keys.length, 14);
    assert.equal(keys[0], '2026-08-18');
    assert.equal(keys.at(-1), '2026-08-31');
  });

  it('starts tomorrow when Bangkok has already rolled over', () => {
    const keys = buildDateKeys(new Date('2026-08-18T18:30:00Z')); // 01:30 ICT 08-19
    assert.equal(keys[0], '2026-08-19');
  });
});
