import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEALER_UPCARDS,
  HARD_TABLE,
  PAIR_TABLE,
  SOFT_TABLE,
  getOptimalStrategy,
} from '../js/strategy.js';

const c = (rank, suit = 'S') => ({ rank, suit });

function expectedAction(code, { canDouble, canSplit, canSurrender }) {
  if (code === 'H') return 'hit';
  if (code === 'S') return 'stand';
  if (code === 'D' || code === 'Dh') return canDouble ? 'double' : 'hit';
  if (code === 'Ds') return canDouble ? 'double' : 'stand';
  if (code === 'Rh') return canSurrender ? 'surrender' : 'hit';
  if (code === 'P') return canSplit ? 'split' : 'hit';
  throw new Error(`Unknown code: ${code}`);
}

const HARD_EXAMPLES = {
  8: [c('5', 'S'), c('3', 'H')],
  9: [c('5', 'S'), c('4', 'H')],
  10: [c('6', 'S'), c('4', 'H')],
  11: [c('7', 'S'), c('4', 'H')],
  12: [c('10', 'S'), c('2', 'H')],
  13: [c('10', 'S'), c('3', 'H')],
  14: [c('10', 'S'), c('4', 'H')],
  15: [c('10', 'S'), c('5', 'H')],
  16: [c('10', 'S'), c('6', 'H')],
  17: [c('10', 'S'), c('7', 'H')],
};

test('all HARD_TABLE cells match getOptimalStrategy with surrender ON and OFF', () => {
  for (const [totalKey, row] of Object.entries(HARD_TABLE)) {
    const cards = HARD_EXAMPLES[totalKey];
    for (let i = 0; i < DEALER_UPCARDS.length; i += 1) {
      const up = c(DEALER_UPCARDS[i], 'D');
      for (const canSurrender of [false, true]) {
        for (const canDouble of [true, false]) {
          const res = getOptimalStrategy({
            cards,
            dealerUpcard: up,
            canDouble,
            canSplit: false,
            canSurrender,
          });
          assert.equal(
            res.action,
            expectedAction(row[i], { canDouble, canSplit: false, canSurrender }),
            `Hard ${totalKey} vs ${up.rank} (double=${canDouble}, surr=${canSurrender})`,
          );
          assert.equal(res.category, 'hard');
          assert.ok(res.explanation.length > 10);
        }
      }
    }
  }
});

test('all SOFT_TABLE cells match getOptimalStrategy including double fallbacks', () => {
  for (const [totalKey, row] of Object.entries(SOFT_TABLE)) {
    const other = String(Number(totalKey) - 11);
    const cards = [c('A', 'H'), c(other, 'S')];
    for (let i = 0; i < DEALER_UPCARDS.length; i += 1) {
      const up = c(DEALER_UPCARDS[i], 'D');
      for (const canDouble of [true, false]) {
        const res = getOptimalStrategy({
          cards,
          dealerUpcard: up,
          canDouble,
          canSplit: false,
          canSurrender: false,
        });
        assert.equal(
          res.action,
          expectedAction(row[i], { canDouble, canSplit: false, canSurrender: false }),
          `Soft ${totalKey} vs ${up.rank} (double=${canDouble})`,
        );
        assert.equal(res.category, 'soft');
        assert.ok(res.explanation.length > 10);
      }
    }
  }
});

test('all PAIR_TABLE cells match getOptimalStrategy (DAS S17)', () => {
  for (const [pairKey, row] of Object.entries(PAIR_TABLE)) {
    const cards = [c(pairKey, 'H'), c(pairKey, 'S')];
    for (let i = 0; i < DEALER_UPCARDS.length; i += 1) {
      const up = c(DEALER_UPCARDS[i], 'D');
      const res = getOptimalStrategy({
        cards,
        dealerUpcard: up,
        canDouble: true,
        canSplit: true,
        canSurrender: false,
      });
      assert.equal(
        res.action,
        expectedAction(row[i], { canDouble: true, canSplit: true, canSurrender: false }),
        `Pair ${pairKey},${pairKey} vs ${up.rank}`,
      );
      assert.equal(res.category, 'pair');
      assert.ok(res.explanation.length > 10);
    }
  }
});

test('key edge cases: 8,8 with canSplit=false, 5,5 never splits, surrender 15v10 and 16v9/10/A', () => {
  // 8,8 when split unavailable -> Hard 16 vs 10 -> surrender if allowed, else hit
  const eightsNoSplitSurr = getOptimalStrategy({
    cards: [c('8', 'S'), c('8', 'H')],
    dealerUpcard: c('10', 'D'),
    canDouble: false,
    canSplit: false,
    canSurrender: true,
  });
  assert.equal(eightsNoSplitSurr.action, 'surrender');
  assert.equal(eightsNoSplitSurr.category, 'hard');

  const eightsNoSplitNoSurr = getOptimalStrategy({
    cards: [c('8', 'S'), c('8', 'H')],
    dealerUpcard: c('10', 'D'),
    canDouble: false,
    canSplit: false,
    canSurrender: false,
  });
  assert.equal(eightsNoSplitNoSurr.action, 'hit');

  // 5,5 never splits -> double vs 9, hit vs 10
  assert.equal(
    getOptimalStrategy({
      cards: [c('5', 'S'), c('5', 'H')],
      dealerUpcard: c('9', 'D'),
      canDouble: true,
      canSplit: true,
    }).action,
    'double',
  );
  assert.equal(
    getOptimalStrategy({
      cards: [c('5', 'S'), c('5', 'H')],
      dealerUpcard: c('10', 'D'),
      canDouble: true,
      canSplit: true,
    }).action,
    'hit',
  );

  // Surrender specific spots
  assert.equal(
    getOptimalStrategy({
      cards: [c('10', 'S'), c('5', 'H')],
      dealerUpcard: c('K', 'D'),
      canSurrender: true,
    }).action,
    'surrender',
  );
  assert.equal(
    getOptimalStrategy({
      cards: [c('10', 'S'), c('5', 'H')],
      dealerUpcard: c('9', 'D'),
      canSurrender: true,
    }).action,
    'hit',
  );
});

test('ENHC (European No-Hole-Card) adjustments: 11v10, 8,8v10/A, A,AvA', () => {
  // 11 vs 10 -> hit, 11 vs A -> hit, 11 vs 9 -> double
  assert.equal(
    getOptimalStrategy({
      cards: [c('6', 'S'), c('5', 'H')],
      dealerUpcard: c('10', 'D'),
      canDouble: true,
    }).action,
    'hit',
  );
  assert.equal(
    getOptimalStrategy({
      cards: [c('6', 'S'), c('5', 'H')],
      dealerUpcard: c('A', 'D'),
      canDouble: true,
    }).action,
    'hit',
  );
  assert.equal(
    getOptimalStrategy({
      cards: [c('6', 'S'), c('5', 'H')],
      dealerUpcard: c('9', 'D'),
      canDouble: true,
    }).action,
    'double',
  );

  // 8,8 vs 10 -> hit, 8,8 vs A -> hit, 8,8 vs 9 -> split
  assert.equal(
    getOptimalStrategy({
      cards: [c('8', 'S'), c('8', 'H')],
      dealerUpcard: c('10', 'D'),
      canSplit: true,
    }).action,
    'hit',
  );
  assert.equal(
    getOptimalStrategy({
      cards: [c('8', 'S'), c('8', 'H')],
      dealerUpcard: c('A', 'D'),
      canSplit: true,
    }).action,
    'hit',
  );
  assert.equal(
    getOptimalStrategy({
      cards: [c('8', 'S'), c('8', 'H')],
      dealerUpcard: c('9', 'D'),
      canSplit: true,
    }).action,
    'split',
  );

  // A,A vs A -> hit, A,A vs 10 -> split
  assert.equal(
    getOptimalStrategy({
      cards: [c('A', 'S'), c('A', 'H')],
      dealerUpcard: c('A', 'D'),
      canSplit: true,
    }).action,
    'hit',
  );
  assert.equal(
    getOptimalStrategy({
      cards: [c('A', 'S'), c('A', 'H')],
      dealerUpcard: c('10', 'D'),
      canSplit: true,
    }).action,
    'split',
  );
});
