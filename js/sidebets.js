import { SIDE_BETS_CONFIG } from './config.js';
import { cardColor } from './shoe.js';

const RANK_TO_NUM = {
  A: 1,
  2: 2,
  3: 3,
  4: 4,
  5: 5,
  6: 6,
  7: 7,
  8: 8,
  9: 9,
  10: 10,
  J: 11,
  Q: 12,
  K: 13,
};

function isStraight3(cards) {
  const nums = cards.map((c) => RANK_TO_NUM[c.rank]).sort((a, b) => a - b);
  // Suite classique (inclut As bas : A-2-3 -> 1,2,3)
  if (nums[1] === nums[0] + 1 && nums[2] === nums[1] + 1) {
    return true;
  }
  // Suite As haut : Q-K-A -> 12,13,14
  const numsAceHigh = cards
    .map((c) => (c.rank === 'A' ? 14 : RANK_TO_NUM[c.rank]))
    .sort((a, b) => a - b);
  if (numsAceHigh[1] === numsAceHigh[0] + 1 && numsAceHigh[2] === numsAceHigh[1] + 1) {
    return true;
  }
  return false;
}

/**
 * Évalue le Side Bet Perfect Pairs sur les 2 premières cartes du joueur.
 * Compare le rang EXACT (ex. 10 + J n'est PAS une paire).
 */
export function evaluatePerfectPairs(playerCards, config = SIDE_BETS_CONFIG.perfectPairs) {
  if (!playerCards || playerCards.length < 2) {
    return { won: false, key: null, code: null, label: null, multiplier: 0 };
  }
  const [c1, c2] = playerCards;
  if (c1.rank !== c2.rank) {
    return { won: false, key: null, code: null, label: null, multiplier: 0 };
  }

  let key = 'mixedPair';
  if (c1.suit === c2.suit) {
    key = 'perfectPair';
  } else if (cardColor(c1) === cardColor(c2)) {
    key = 'coloredPair';
  }

  const payout = config.payouts[key];
  return {
    won: true,
    key,
    code: payout.code || null,
    label: payout.label,
    multiplier: payout.multiplier,
  };
}

/**
 * Évalue le Side Bet 21+3 sur les 2 premières cartes du joueur + la carte du croupier.
 */
export function evaluate21Plus3(
  playerCards,
  dealerUpcard,
  config = SIDE_BETS_CONFIG.twentyOnePlusThree,
) {
  if (!playerCards || playerCards.length < 2 || !dealerUpcard) {
    return { won: false, key: null, code: null, label: null, multiplier: 0 };
  }

  const cards = [playerCards[0], playerCards[1], dealerUpcard];
  const allSameRank = cards[0].rank === cards[1].rank && cards[1].rank === cards[2].rank;
  const allSameSuit = cards[0].suit === cards[1].suit && cards[1].suit === cards[2].suit;
  const straight = isStraight3(cards);

  let key = null;
  if (allSameRank && allSameSuit) {
    key = 'suitedTrips';
  } else if (straight && allSameSuit) {
    key = 'straightFlush';
  } else if (allSameRank) {
    key = 'threeOfAKind';
  } else if (straight) {
    key = 'straight';
  } else if (allSameSuit) {
    key = 'flush';
  }

  if (!key) {
    return { won: false, key: null, code: null, label: null, multiplier: 0 };
  }

  const payout = config.payouts[key];
  return {
    won: true,
    key,
    code: payout.code || null,
    label: payout.label,
    multiplier: payout.multiplier,
  };
}

/**
 * Règle l'ensemble des Side Bets actifs à la distribution.
 * Retourne le détail par pari, le montant total reversé (mise + gain) et le profit net.
 */
export function settleSideBets(bets, playerCards, dealerUpcard, sideBetsConfig = SIDE_BETS_CONFIG) {
  const results = [];
  let totalStake = 0;
  let totalReturned = 0;

  const ppStake = Number(bets?.perfectPairs || 0);
  if (ppStake > 0) {
    const cfg = sideBetsConfig.perfectPairs;
    const outcome = evaluatePerfectPairs(playerCards, cfg);
    const returned = outcome.won ? ppStake + ppStake * outcome.multiplier : 0;
    const profit = returned - ppStake;
    totalStake += ppStake;
    totalReturned += returned;
    results.push({
      id: cfg.id,
      name: cfg.name,
      stake: ppStake,
      won: outcome.won,
      code: outcome.code || null,
      label: outcome.label,
      multiplier: outcome.multiplier,
      returned,
      profit,
    });
  }

  const tpStake = Number(bets?.twentyOnePlusThree || 0);
  if (tpStake > 0) {
    const cfg = sideBetsConfig.twentyOnePlusThree;
    const outcome = evaluate21Plus3(playerCards, dealerUpcard, cfg);
    const returned = outcome.won ? tpStake + tpStake * outcome.multiplier : 0;
    const profit = returned - tpStake;
    totalStake += tpStake;
    totalReturned += returned;
    results.push({
      id: cfg.id,
      name: cfg.name,
      stake: tpStake,
      won: outcome.won,
      code: outcome.code || null,
      label: outcome.label,
      multiplier: outcome.multiplier,
      returned,
      profit,
    });
  }

  return {
    results,
    totalStake,
    totalReturned,
    netProfit: totalReturned - totalStake,
  };
}
