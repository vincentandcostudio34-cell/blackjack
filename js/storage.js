import { DEFAULT_BANKROLL, DEFAULT_SETTINGS, STORAGE_KEY } from './config.js';
import { createShoe } from './shoe.js';

function isValidCard(card) {
  return (
    card &&
    typeof card === 'object' &&
    typeof card.rank === 'string' &&
    typeof card.suit === 'string'
  );
}

function isValidShoe(shoe) {
  return (
    shoe &&
    typeof shoe === 'object' &&
    Array.isArray(shoe.cards) &&
    shoe.cards.every(isValidCard) &&
    typeof shoe.totalCards === 'number' &&
    shoe.totalCards > 0 &&
    typeof shoe.dealtCount === 'number' &&
    typeof shoe.cutCardAt === 'number'
  );
}

export function sanitizeState(raw, createFallback) {
  const fallback = createFallback();
  if (!raw || typeof raw !== 'object') return fallback;

  const settings = {
    trainingMode:
      raw.settings?.trainingMode === 'fast' || raw.settings?.trainingMode === 'full'
        ? raw.settings.trainingMode
        : DEFAULT_SETTINGS.trainingMode,
    allowSurrender: Boolean(raw.settings?.allowSurrender),
    bettingMode: Boolean(raw.settings?.bettingMode),
  };

  if (settings.bettingMode) {
    settings.trainingMode = 'full';
  }

  const bankroll =
    typeof raw.bankroll === 'number' && Number.isFinite(raw.bankroll) && raw.bankroll >= 0
      ? raw.bankroll
      : DEFAULT_BANKROLL;

  const stats = {
    handsPlayed: Math.max(0, Number(raw.stats?.handsPlayed) || 0),
    decisionsTotal: Math.max(0, Number(raw.stats?.decisionsTotal) || 0),
    decisionsCorrect: Math.max(0, Number(raw.stats?.decisionsCorrect) || 0),
    currentStreak: Math.max(0, Number(raw.stats?.currentStreak) || 0),
    bestStreak: Math.max(0, Number(raw.stats?.bestStreak) || 0),
    elapsedSeconds: Math.max(0, Number(raw.stats?.elapsedSeconds) || 0),
    netProfit: Number.isFinite(Number(raw.stats?.netProfit)) ? Number(raw.stats.netProfit) : 0,
  };

  const shoe = isValidShoe(raw.shoe) ? raw.shoe : createShoe();

  const bets = {
    main: Math.max(0, Number(raw.bets?.main) || 0),
    perfectPairs: Math.max(0, Number(raw.bets?.perfectPairs) || 0),
    twentyOnePlusThree: Math.max(0, Number(raw.bets?.twentyOnePlusThree) || 0),
  };

  const lastBets = {
    main: Math.max(5, Number(raw.lastBets?.main) || 10),
    perfectPairs: Math.max(0, Number(raw.lastBets?.perfectPairs) || 0),
    twentyOnePlusThree: Math.max(0, Number(raw.lastBets?.twentyOnePlusThree) || 0),
  };

  const validPhases = new Set([
    'idle',
    'betting',
    'player_turn',
    'dealer_turn',
    'round_over',
    'fast_feedback',
  ]);
  const round =
    raw.round && typeof raw.round === 'object' && validPhases.has(raw.round.phase)
      ? raw.round
      : fallback.round;

  return {
    version: 1,
    bankroll,
    settings,
    stats,
    shoe,
    bets,
    lastBets,
    round,
  };
}

export function loadState(createFallback) {
  try {
    const serialized = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (!serialized) return createFallback();
    const parsed = JSON.parse(serialized);
    return sanitizeState(parsed, createFallback);
  } catch {
    return createFallback();
  }
}

export function saveState(state) {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function clearState() {
  try {
    globalThis.localStorage?.removeItem(STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}
