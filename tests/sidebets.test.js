import assert from 'node:assert/strict';
import test from 'node:test';
import { SIDE_BETS_CONFIG } from '../js/config.js';
import { evaluate21Plus3, evaluatePerfectPairs, settleSideBets } from '../js/sidebets.js';

const c = (rank, suit) => ({ rank, suit });

test('evaluatePerfectPairs detects perfect, colored, mixed, and rejects non-exact rank pairs', () => {
  const perfect = evaluatePerfectPairs([c('Q', 'H'), c('Q', 'H')]);
  assert.equal(perfect.won, true);
  assert.equal(perfect.key, 'perfectPair');
  assert.equal(perfect.multiplier, SIDE_BETS_CONFIG.perfectPairs.payouts.perfectPair.multiplier);

  const colored = evaluatePerfectPairs([c('7', 'H'), c('7', 'D')]);
  assert.equal(colored.won, true);
  assert.equal(colored.key, 'coloredPair');
  assert.equal(colored.multiplier, SIDE_BETS_CONFIG.perfectPairs.payouts.coloredPair.multiplier);

  const mixed = evaluatePerfectPairs([c('K', 'S'), c('K', 'H')]);
  assert.equal(mixed.won, true);
  assert.equal(mixed.key, 'mixedPair');
  assert.equal(mixed.multiplier, SIDE_BETS_CONFIG.perfectPairs.payouts.mixedPair.multiplier);

  // 10 and J share value 10 but are NOT a Perfect Pair!
  const tenJack = evaluatePerfectPairs([c('10', 'S'), c('J', 'S')]);
  assert.equal(tenJack.won, false);
  assert.equal(tenJack.multiplier, 0);
});

test('evaluate21Plus3 detects all poker combinations with proper precedence and A-2-3 / Q-K-A', () => {
  const suitedTrips = evaluate21Plus3([c('A', 'S'), c('A', 'S')], c('A', 'S'));
  assert.equal(suitedTrips.key, 'suitedTrips');
  assert.equal(
    suitedTrips.multiplier,
    SIDE_BETS_CONFIG.twentyOnePlusThree.payouts.suitedTrips.multiplier,
  );

  const sfLow = evaluate21Plus3([c('A', 'H'), c('2', 'H')], c('3', 'H'));
  assert.equal(sfLow.key, 'straightFlush');

  const sfHigh = evaluate21Plus3([c('Q', 'C'), c('K', 'C')], c('A', 'C'));
  assert.equal(sfHigh.key, 'straightFlush');

  const trips = evaluate21Plus3([c('9', 'S'), c('9', 'H')], c('9', 'D'));
  assert.equal(trips.key, 'threeOfAKind');

  const straightLow = evaluate21Plus3([c('A', 'S'), c('2', 'H')], c('3', 'D'));
  assert.equal(straightLow.key, 'straight');

  const straightHigh = evaluate21Plus3([c('Q', 'S'), c('K', 'H')], c('A', 'D'));
  assert.equal(straightHigh.key, 'straight');

  const flush = evaluate21Plus3([c('2', 'D'), c('7', 'D')], c('K', 'D'));
  assert.equal(flush.key, 'flush');

  const none = evaluate21Plus3([c('2', 'S'), c('7', 'H')], c('K', 'D'));
  assert.equal(none.won, false);
  assert.equal(none.multiplier, 0);
});

test('settleSideBets uses custom config multipliers accurately', () => {
  const customCfg = {
    perfectPairs: {
      id: 'perfectPairs',
      name: 'Pairs Test',
      payouts: {
        perfectPair: { label: 'Parfaite', multiplier: 30 },
        coloredPair: { label: 'Colorée', multiplier: 15 },
        mixedPair: { label: 'Mixte', multiplier: 5 },
      },
    },
    twentyOnePlusThree: {
      id: 'twentyOnePlusThree',
      name: '21+3 Test',
      payouts: {
        suitedTrips: { label: 'Brelan Suited', multiplier: 120 },
        straightFlush: { label: 'Quinte Flush', multiplier: 50 },
        threeOfAKind: { label: 'Brelan', multiplier: 25 },
        straight: { label: 'Suite', multiplier: 10 },
        flush: { label: 'Couleur', multiplier: 5 },
      },
    },
  };

  const settled = settleSideBets(
    { perfectPairs: 10, twentyOnePlusThree: 5 },
    [c('8', 'H'), c('8', 'H')],
    c('8', 'H'),
    customCfg,
  );
  // PP: 10 + 10*30 = 310 ; 21+3: 5 + 5*120 = 605
  assert.equal(settled.totalStake, 15);
  assert.equal(settled.totalReturned, 915);
  assert.equal(settled.netProfit, 900);
});

test('SIDE_BETS_CONFIG matches Evolution payouts with Brelan updated to 25:1 and screen codes', () => {
  assert.deepEqual(SIDE_BETS_CONFIG.perfectPairs.payouts.perfectPair, {
    code: 'PP',
    label: 'Paire Parfaite',
    multiplier: 25,
  });
  assert.deepEqual(SIDE_BETS_CONFIG.perfectPairs.payouts.coloredPair, {
    code: 'CP',
    label: 'Paire Colorée',
    multiplier: 12,
  });
  assert.deepEqual(SIDE_BETS_CONFIG.perfectPairs.payouts.mixedPair, {
    code: 'MP',
    label: 'Paire Mixte',
    multiplier: 6,
  });

  assert.deepEqual(SIDE_BETS_CONFIG.twentyOnePlusThree.payouts.suitedTrips, {
    code: 'ST',
    label: 'Brelan Assorti',
    multiplier: 100,
  });
  assert.deepEqual(SIDE_BETS_CONFIG.twentyOnePlusThree.payouts.straightFlush, {
    code: 'SF',
    label: 'Quinte Flush',
    multiplier: 40,
  });
  assert.deepEqual(SIDE_BETS_CONFIG.twentyOnePlusThree.payouts.threeOfAKind, {
    code: 'TK',
    label: 'Brelan',
    multiplier: 25,
  });
  assert.deepEqual(SIDE_BETS_CONFIG.twentyOnePlusThree.payouts.straight, {
    code: 'S',
    label: 'Quinte (Suite)',
    multiplier: 10,
  });
  assert.deepEqual(SIDE_BETS_CONFIG.twentyOnePlusThree.payouts.flush, {
    code: 'F',
    label: 'Couleur',
    multiplier: 5,
  });

  // Verify codes propagate through evaluatePerfectPairs, evaluate21Plus3, and settleSideBets
  assert.equal(evaluatePerfectPairs([c('Q', 'H'), c('Q', 'H')]).code, 'PP');
  assert.equal(evaluatePerfectPairs([c('7', 'H'), c('7', 'D')]).code, 'CP');
  assert.equal(evaluatePerfectPairs([c('K', 'S'), c('K', 'H')]).code, 'MP');
  assert.equal(evaluatePerfectPairs([c('10', 'S'), c('J', 'S')]).code, null);

  assert.equal(evaluate21Plus3([c('A', 'S'), c('A', 'S')], c('A', 'S')).code, 'ST');
  assert.equal(evaluate21Plus3([c('Q', 'C'), c('K', 'C')], c('A', 'C')).code, 'SF');
  assert.equal(evaluate21Plus3([c('9', 'S'), c('9', 'H')], c('9', 'D')).code, 'TK');
  assert.equal(evaluate21Plus3([c('9', 'S'), c('9', 'H')], c('9', 'D')).multiplier, 25);
  assert.equal(evaluate21Plus3([c('4', 'S'), c('5', 'H')], c('6', 'D')).code, 'S');
  assert.equal(evaluate21Plus3([c('2', 'D'), c('7', 'D')], c('K', 'D')).code, 'F');
  assert.equal(evaluate21Plus3([c('2', 'S'), c('7', 'H')], c('K', 'D')).code, null);

  const settled = settleSideBets(
    { perfectPairs: 10, twentyOnePlusThree: 10 },
    [c('9', 'S'), c('9', 'H')],
    c('9', 'D'),
  );
  assert.equal(settled.results[0].code, 'MP');
  assert.equal(settled.results[0].returned, 70); // 10 + 10*6
  assert.equal(settled.results[1].code, 'TK');
  assert.equal(settled.results[1].returned, 260); // 10 + 10*25
});
