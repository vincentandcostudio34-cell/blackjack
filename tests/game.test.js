import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addChipToBet,
  applyRebet,
  createInitialState,
  dealRound,
  finishDealerTurn,
  performPlayerAction,
  resetSession,
  updateSettings,
} from '../js/game.js';
import { sanitizeState } from '../js/storage.js';

const c = (rank, suit = 'S') => ({ rank, suit });

function stackShoe(state, cardsInDrawOrder) {
  // drawCard uses pop(), so reverse cardsInDrawOrder onto the top of the shoe
  state.shoe.cards = [...cardsInDrawOrder].reverse();
  state.shoe.totalCards = 416;
  state.shoe.dealtCount = 0;
  state.shoe.cutCardAt = 208;
  state.shoe.cutReached = false;
}

test('full round European deal: dealer stands on Soft 17 (S17) and hits 16', () => {
  const state = createInitialState();
  // p1=10, d1=A, p2=8 -> player 18 vs A; dealer draws 6 -> Soft 17 -> MUST STOP!
  stackShoe(state, [c('10', 'S'), c('A', 'H'), c('8', 'D'), c('6', 'C'), c('K', 'S')]);

  const dealRes = dealRound(state);
  assert.equal(dealRes.ok, true);
  assert.equal(state.round.dealerCards.length, 1); // European 1-card deal
  assert.equal(state.round.playerHands[0].cards.length, 2);

  performPlayerAction(state, 'stand');
  finishDealerTurn(state);

  assert.equal(state.round.phase, 'round_over');
  assert.equal(state.round.dealerCards.length, 2); // Stopped on A+6 (Soft 17)
  assert.equal(state.round.playerHands[0].outcome, 'win');
  assert.equal(state.bankroll, 1010); // +10 € flat bet
  assert.equal(state.stats.handsPlayed, 1);
  assert.equal(state.stats.decisionsTotal, 1);
  assert.equal(state.stats.decisionsCorrect, 1);
  assert.equal(state.stats.currentStreak, 1);
});

test('player natural Blackjack pays 3:2 when dealer has no BJ, pushes vs dealer BJ', () => {
  // Case 1: Win 3:2
  const state1 = createInitialState();
  stackShoe(state1, [c('A', 'S'), c('6', 'H'), c('K', 'D')]);
  dealRound(state1);
  assert.equal(state1.round.phase, 'round_over');
  assert.equal(state1.round.playerHands[0].outcome, 'blackjack');
  assert.equal(state1.bankroll, 1015); // +15 € on 10 € flat bet

  // Case 2: Push vs dealer BJ (upcard 10 -> dealer draws A)
  const state2 = createInitialState();
  stackShoe(state2, [c('A', 'S'), c('10', 'H'), c('K', 'D'), c('A', 'C')]);
  dealRound(state2);
  assert.equal(state2.round.phase, 'dealer_turn');
  finishDealerTurn(state2);
  assert.equal(state2.round.phase, 'round_over');
  assert.equal(state2.round.playerHands[0].outcome, 'push');
  assert.equal(state2.bankroll, 1000);
});

test('split Aces deals one card to each hand and auto-advances to dealer turn', () => {
  const state = createInitialState();
  // p1=A, d1=6, p2=A, splitA1=K (21), splitA2=9 (20), dealer2=10 (16), dealer3=10 (26 bust)
  stackShoe(state, [
    c('A', 'S'),
    c('6', 'H'),
    c('A', 'D'),
    c('K', 'C'),
    c('9', 'H'),
    c('10', 'S'),
    c('10', 'D'),
  ]);

  dealRound(state);
  const res = performPlayerAction(state, 'split');
  assert.equal(res.ok, true);
  assert.equal(res.feedback.isCorrect, true);
  assert.equal(state.round.playerHands.length, 2);
  assert.equal(state.round.phase, 'dealer_turn');

  finishDealerTurn(state);
  assert.equal(state.round.phase, 'round_over');
  assert.equal(state.round.playerHands[0].outcome, 'win');
  assert.equal(state.round.playerHands[1].outcome, 'win');
  assert.equal(state.bankroll, 1020);
});

test('split 8s allows DAS (Double after Split) and Surrender refunds half bet', () => {
  // DAS check
  const state = createInitialState();
  stackShoe(state, [
    c('8', 'S'),
    c('5', 'H'),
    c('8', 'D'),
    c('3', 'C'), // Hand 1 -> 11 vs 5 (Double!)
    c('2', 'H'), // Hand 2 -> 10
    c('10', 'S'), // Double card for Hand 1 -> 21
    c('9', 'D'), // Double card for Hand 2 -> 19
    c('10', 'H'), // Dealer -> 15
    c('10', 'C'), // Dealer -> 25 bust
  ]);
  dealRound(state);
  performPlayerAction(state, 'split');
  const d1 = performPlayerAction(state, 'double');
  assert.equal(d1.feedback.isCorrect, true);
  const d2 = performPlayerAction(state, 'double');
  assert.equal(d2.feedback.isCorrect, true);
  finishDealerTurn(state);
  assert.equal(state.bankroll, 1040); // Two doubled 20€ hands won -> +40€

  // Surrender check
  const sState = createInitialState();
  updateSettings(sState, { allowSurrender: true });
  stackShoe(sState, [c('10', 'S'), c('10', 'H'), c('6', 'D')]);
  dealRound(sState);
  const surr = performPlayerAction(sState, 'surrender');
  assert.equal(surr.feedback.isCorrect, true);
  finishDealerTurn(sState);
  assert.equal(sState.round.playerHands[0].outcome, 'surrender');
  assert.equal(sState.bankroll, 995); // Lost half of 10€
});

test('cut card reached triggers automatic reshuffle at start of next deal', () => {
  const state = createInitialState();
  state.shoe.dealtCount = 208;
  state.shoe.cutReached = true;

  const res = dealRound(state);
  assert.equal(res.ok, true);
  assert.equal(state.round.reshuffledNotice, true);
  assert.equal(state.shoe.dealtCount, 3);
  assert.equal(state.shoe.cutReached, false);
});

test('fast mode records feedback and skips dealer turn', () => {
  const state = createInitialState();
  updateSettings(state, { trainingMode: 'fast' });
  stackShoe(state, [c('10', 'S'), c('6', 'H'), c('9', 'D')]); // 19 vs 6 -> Stand
  dealRound(state);
  const res = performPlayerAction(state, 'hit'); // Mistake!
  assert.equal(res.fastMode, true);
  assert.equal(res.feedback.isCorrect, false);
  assert.equal(res.feedback.optimalAction, 'stand');
  assert.equal(state.round.phase, 'fast_feedback');
  assert.equal(state.stats.handsPlayed, 1);
  assert.equal(state.stats.decisionsTotal, 1);
  assert.equal(state.stats.decisionsCorrect, 0);
  assert.equal(state.bankroll, 1000); // Bankroll unchanged in fast mode
});

test('betting mode debits chips, pays side bets immediately on deal, supports rebet and reset', () => {
  const state = createInitialState();
  updateSettings(state, { bettingMode: true });
  assert.equal(state.settings.trainingMode, 'full');
  assert.equal(state.round.phase, 'betting');

  assert.equal(addChipToBet(state, 'main', 25).ok, true);
  assert.equal(addChipToBet(state, 'perfectPairs', 10).ok, true);
  assert.equal(addChipToBet(state, 'twentyOnePlusThree', 5).ok, true);

  // Deal Perfect Pair of 8s of Hearts + 8 of Hearts dealer -> Suited Trips too!
  stackShoe(state, [c('8', 'H'), c('8', 'H'), c('8', 'H')]);
  const res = dealRound(state);
  assert.equal(res.ok, true);
  // Staked: 25 + 10 + 5 = 40. PP returned: 10 + 250 = 260. 21+3 returned: 5 + 500 = 505.
  // Bankroll immediately after deal: 1000 - 40 + 260 + 505 = 1725
  assert.equal(state.bankroll, 1725);
  assert.equal(state.round.sideBetResults.length, 2);
  assert.equal(state.round.sideBetResults[0].won, true);
  assert.equal(state.round.sideBetResults[1].won, true);

  // Rebet restores lastBets
  state.bets = { main: 0, perfectPairs: 0, twentyOnePlusThree: 0 };
  assert.equal(applyRebet(state).ok, true);
  assert.deepEqual(state.bets, { main: 25, perfectPairs: 10, twentyOnePlusThree: 5 });

  // Reset wipes bankroll, stats, shoe, keeps settings
  state.stats.elapsedSeconds = 123;
  resetSession(state);
  assert.equal(state.bankroll, 1000);
  assert.equal(state.stats.handsPlayed, 0);
  assert.equal(state.stats.elapsedSeconds, 0);
  assert.equal(state.shoe.dealtCount, 0);
  assert.equal(state.settings.bettingMode, true);
});

test('state survives JSON serialization round-trip cleanly', () => {
  const state = createInitialState();
  dealRound(state);
  state.stats.elapsedSeconds = 45;
  const restored = sanitizeState(JSON.parse(JSON.stringify(state)), createInitialState);
  assert.equal(restored.bankroll, state.bankroll);
  assert.equal(restored.stats.elapsedSeconds, 45);
  assert.equal(restored.shoe.dealtCount, state.shoe.dealtCount);
  assert.equal(restored.round.phase, state.round.phase);
});
