import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { PRIZES, WHEEL, drawPrize, expectedSpinCost, prizeOdds, segmentFor, spinBudget, spinCap } from '../../src/app/core/prize-wheel';

const big = { subtotal: 5_000_000, platformShare: 500_000, poolLeft: 10_000_000, wonThisMonth: {} };

describe('prize wheel rules', () => {
  it('draws by the published odds', () => {
    assert.equal(drawPrize(0, big).id, 'cola');
    assert.equal(drawPrize(0.999, big).id, 'none');
    assert.equal(Math.round(prizeOdds().reduce((s, o) => s + o.pct, 0)), 100);
  });

  it('costs about 15% of the fee on an average booking', () => {
    // 4 mln booking: 400 000 fee, 60 000 for the wheel.
    assert.equal(spinBudget(4_000_000), 60_000);
    assert.ok(expectedSpinCost() <= 60_000, `expected cost ${expectedSpinCost()}`);
  });

  it('never gives what the limits do not allow; never shifts odds to other prizes', () => {
    const small = { ...big, subtotal: 900_000 };
    for (let i = 0; i < 1000; i++) assert.notEqual(drawPrize(i / 1000, small).kind, 'item', 'no items under 1 mln');
    const empty = { ...big, poolLeft: 0 };
    for (let i = 0; i < 1000; i++) assert.equal(drawPrize(i / 1000, empty).id, 'none', 'empty pool');
    assert.equal(drawPrize(0, { ...big, wonThisMonth: { cola: 60 } }).id, 'none', 'monthly item limit');
    assert.equal(spinCap({ ...big, platformShare: 30_000 }), 30_000, 'never more than our share');
  });

  it('every prize is on the wheel and segments match', () => {
    for (const p of PRIZES) assert.ok(WHEEL.includes(p.id), p.id);
    for (const p of PRIZES) assert.equal(WHEEL[segmentFor(p.id, 0.7)], p.id);
  });
});
