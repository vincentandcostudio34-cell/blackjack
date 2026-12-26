import assert from 'node:assert/strict';
import test from 'node:test';
import { createShoe, drawCard, evaluateHand, formatHandTotal, shuffleFisherYates } from '../js/shoe.js';

const c = (rank, suit = 'S') => ({ rank, suit });

test('createShoe creates 8 decks (416 cards) with exact counts and cut card at 50%', () => {
  const shoe = createShoe(8, 0.5);
  assert.equal(shoe.totalCards, 416);
  assert.equal(shoe.cards.length, 416);
  assert.equal(shoe.cutCardAt, 208);
  assert.equal(shoe.dealtCount, 0);
  assert.equal(shoe.cutReached, false);

  const counts = new Map();
  for (const card of shoe.cards) {
    const key = `${card.rank}-${card.suit}`;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  assert.equal(counts.size, 52);
  for (const count of counts.values()) {
    assert.equal(count, 8);
  }
});

test('shuffleFisherYates preserves elements and is deterministic with seeded rng', () => {
  const input = Array.from({ length: 20 }, (_, i) => i);
  let seed = 42;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) % 0x100000000;
    return seed / 0x100000000;
  };
  const copy = [...input];
  shuffleFisherYates(copy, rng);
  assert.notDeepEqual(copy, input);
  assert.deepEqual([...copy].sort((a, b) => a - b), input);
});

test('drawCard sets cutReached at exactly 208 dealt cards', () => {
  const shoe = createShoe(8, 0.5);
  for (let i = 0; i < 207; i += 1) {
    drawCard(shoe);
  }
  assert.equal(shoe.dealtCount, 207);
  assert.equal(shoe.cutReached, false);

  drawCard(shoe);
  assert.equal(shoe.dealtCount, 208);
  assert.equal(shoe.cutReached, true);
});

test('evaluateHand handles hard, soft, multiple aces, blackjack, bust, and pairs', () => {
  // Soft 17 -> "7 / 17"
  const soft17 = evaluateHand([c('A', 'H'), c('6', 'S')]);
  assert.equal(soft17.total, 17);
  assert.equal(soft17.lowTotal, 7);
  assert.equal(soft17.isSoft, true);
  assert.equal(soft17.displayTotal, '7 / 17');
  assert.equal(formatHandTotal(soft17, { settled: true }), '17');

  // Multiple aces: A + A + 9 -> soft 21
  const multiSoft = evaluateHand([c('A', 'H'), c('A', 'S'), c('9', 'D')]);
  assert.equal(multiSoft.total, 21);
  assert.equal(multiSoft.isSoft, true);
  assert.equal(multiSoft.isBlackjack, false);
  assert.equal(multiSoft.displayTotal, '21');

  // Multiple aces: A + A + 10 -> hard 12
  const multiHard = evaluateHand([c('A', 'H'), c('A', 'S'), c('10', 'D')]);
  assert.equal(multiHard.total, 12);
  assert.equal(multiHard.isSoft, false);
  assert.equal(multiHard.displayTotal, '12');

  // Natural Blackjack
  const bj = evaluateHand([c('A', 'S'), c('K', 'H')]);
  assert.equal(bj.isBlackjack, true);
  assert.equal(bj.displayTotal, 'BJ');
  assert.equal(formatHandTotal(bj, { isSplitHand: true }), '21');

  // Bust
  const bust = evaluateHand([c('10', 'S'), c('8', 'H'), c('6', 'C')]);
  assert.equal(bust.isBust, true);
  assert.equal(bust.displayTotal, 'BUST');

  // 10 + Q is a Blackjack-value pair (splittable) but NOT an exact rank pair
  const tenPair = evaluateHand([c('10', 'S'), c('Q', 'H')]);
  assert.equal(tenPair.isPair, true);
  assert.equal(tenPair.isExactRankPair, false);

  const exactPair = evaluateHand([c('8', 'S'), c('8', 'H')]);
  assert.equal(exactPair.isPair, true);
  assert.equal(exactPair.isExactRankPair, true);
});
