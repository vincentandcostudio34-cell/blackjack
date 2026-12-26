export const STORAGE_KEY = 'bj_trainer_state_v1';

export const DEFAULT_BANKROLL = 1000;
export const RELOAD_AMOUNT = 1000;
export const DEFAULT_FLAT_BET = 10;

export const NUM_DECKS = 8;
export const CUT_CARD_RATIO = 0.5;
export const MAX_SPLIT_HANDS = 4;
export const BLACKJACK_PAYOUT = 1.5;

export const CHIP_VALUES = [5, 10, 25, 100];

export const MAIN_BET_CONFIG = {
  minBet: 5,
  maxBet: 1000,
};

export const DEFAULT_SETTINGS = {
  trainingMode: 'full', // 'full' | 'fast'
  allowSurrender: false,
  bettingMode: false,
};

/**
 * Configuration isolée des Side Bets.
 * Modifiez librement les libellés, limites de mise et multiplicateurs (ex. 25 = 25:1)
 * pour adapter l'application aux ratios exacts de votre casino / table.
 */
export const SIDE_BETS_CONFIG = {
  perfectPairs: {
    id: 'perfectPairs',
    name: 'Perfect Pairs',
    shortName: 'Pairs',
    description: 'Paire de rang identique sur vos 2 premières cartes',
    minBet: 5,
    maxBet: 500,
    payouts: {
      perfectPair: { code: 'PP', label: 'Paire Parfaite', multiplier: 25 },
      coloredPair: { code: 'CP', label: 'Paire Colorée', multiplier: 12 },
      mixedPair: { code: 'MP', label: 'Paire Mixte', multiplier: 6 },
    },
  },
  twentyOnePlusThree: {
    id: 'twentyOnePlusThree',
    name: '21+3',
    shortName: '21+3',
    description: 'Main de poker (vos 2 cartes + la carte du croupier)',
    minBet: 5,
    maxBet: 500,
    payouts: {
      suitedTrips: { code: 'ST', label: 'Brelan Assorti', multiplier: 100 },
      straightFlush: { code: 'SF', label: 'Quinte Flush', multiplier: 40 },
      threeOfAKind: { code: 'TK', label: 'Brelan', multiplier: 25 },
      straight: { code: 'S', label: 'Quinte (Suite)', multiplier: 10 },
      flush: { code: 'F', label: 'Couleur', multiplier: 5 },
    },
  },
};
