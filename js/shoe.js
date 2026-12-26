import { CUT_CARD_RATIO, NUM_DECKS } from './config.js';

export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const SUITS = ['S', 'H', 'D', 'C'];

export const SUIT_META = {
  S: { symbol: '♠', color: 'black', nameFr: 'Pique' },
  C: { symbol: '♣', color: 'black', nameFr: 'Trèfle' },
  H: { symbol: '♥', color: 'red', nameFr: 'Cœur' },
  D: { symbol: '♦', color: 'red', nameFr: 'Carreau' },
};

function randomInt(maxExclusive, rng) {
  if (rng) {
    return Math.floor(rng() * maxExclusive);
  }
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    const array = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / maxExclusive) * maxExclusive;
    let value;
    do {
      globalThis.crypto.getRandomValues(array);
      value = array[0];
    } while (value >= limit);
    return value % maxExclusive;
  }
  return Math.floor(Math.random() * maxExclusive);
}

/**
 * Mélange de Fisher-Yates (en place) avec source aléatoire cryptographique si disponible.
 */
export function shuffleFisherYates(cards, rng) {
  for (let i = cards.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1, rng);
    const tmp = cards[i];
    cards[i] = cards[j];
    cards[j] = tmp;
  }
  return cards;
}

export function buildDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ rank, suit });
    }
  }
  return deck;
}

export function createShoe(numDecks = NUM_DECKS, cutRatio = CUT_CARD_RATIO, rng) {
  const cards = [];
  for (let d = 0; d < numDecks; d += 1) {
    cards.push(...buildDeck());
  }
  shuffleFisherYates(cards, rng);
  const totalCards = numDecks * 52;
  const cutCardAt = Math.floor(totalCards * cutRatio);
  return {
    cards,
    totalCards,
    dealtCount: 0,
    cutCardAt,
    cutReached: false,
  };
}

export function drawCard(shoe, rng) {
  if (!shoe.cards || shoe.cards.length === 0) {
    const fresh = createShoe(NUM_DECKS, CUT_CARD_RATIO, rng);
    shoe.cards = fresh.cards;
    shoe.totalCards = fresh.totalCards;
    shoe.dealtCount = 0;
    shoe.cutCardAt = fresh.cutCardAt;
    shoe.cutReached = false;
  }
  const card = shoe.cards.pop();
  shoe.dealtCount += 1;
  shoe.cutReached = shoe.dealtCount >= shoe.cutCardAt;
  return card;
}

export function cardValue(card) {
  if (card.rank === 'A') return 11;
  if (card.rank === 'K' || card.rank === 'Q' || card.rank === 'J' || card.rank === '10') return 10;
  return Number.parseInt(card.rank, 10);
}

export function cardColor(card) {
  return SUIT_META[card.suit]?.color ?? 'black';
}

export function evaluateHand(cards) {
  let total = 0;
  let acesAsEleven = 0;

  for (const card of cards) {
    const val = cardValue(card);
    total += val;
    if (card.rank === 'A') acesAsEleven += 1;
  }

  while (total > 21 && acesAsEleven > 0) {
    total -= 10;
    acesAsEleven -= 1;
  }

  const isSoft = acesAsEleven > 0 && total <= 21;
  const lowTotal = isSoft ? total - 10 : total;
  const isBust = total > 21;
  const isBlackjack = cards.length === 2 && total === 21;
  const isPair = cards.length === 2 && cardValue(cards[0]) === cardValue(cards[1]);
  const isExactRankPair = cards.length === 2 && cards[0].rank === cards[1].rank;

  const evalResult = {
    total,
    lowTotal,
    isSoft,
    isBust,
    isBlackjack,
    isPair,
    isExactRankPair,
  };

  evalResult.displayTotal = formatHandTotal(evalResult);
  return evalResult;
}

export function formatHandTotal(evalResult, { settled = false, isSplitHand = false } = {}) {
  if (evalResult.isBust) return 'BUST';
  if (evalResult.isBlackjack && !isSplitHand) return 'BJ';
  if (evalResult.total === 21) return '21';
  if (evalResult.isSoft && !settled && evalResult.total < 21) {
    return `${evalResult.lowTotal} / ${evalResult.total}`;
  }
  return String(evalResult.total);
}

export function formatCardLabel(card) {
  const sym = SUIT_META[card.suit]?.symbol ?? '';
  return `${card.rank}${sym}`;
}
