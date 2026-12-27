import {
  BLACKJACK_PAYOUT,
  CUT_CARD_RATIO,
  DEFAULT_BANKROLL,
  DEFAULT_FLAT_BET,
  DEFAULT_SETTINGS,
  MAIN_BET_CONFIG,
  MAX_SPLIT_HANDS,
  NUM_DECKS,
  RELOAD_AMOUNT,
  SIDE_BETS_CONFIG,
} from './config.js';
import { createShoe, drawCard, evaluateHand } from './shoe.js';
import { ACTION_LABELS_FR, getOptimalStrategy } from './strategy.js';
import { settleSideBets } from './sidebets.js';

function roundMoney(amount) {
  return Math.round(amount * 100) / 100;
}

export function createEmptyRound(phase = 'idle') {
  return {
    phase,
    playerHands: [],
    activeHandIndex: 0,
    dealerCards: [],
    feedback: null,
    sideBetResults: [],
    reshuffledNotice: false,
    isNaturalBlackjackRound: false,
    naturalOutcome: null,
  };
}

export function createInitialState(rng) {
  return {
    version: 1,
    bankroll: DEFAULT_BANKROLL,
    settings: { ...DEFAULT_SETTINGS },
    stats: {
      handsPlayed: 0,
      decisionsTotal: 0,
      decisionsCorrect: 0,
      currentStreak: 0,
      bestStreak: 0,
      elapsedSeconds: 0,
      netProfit: 0,
    },
    shoe: createShoe(NUM_DECKS, CUT_CARD_RATIO, rng),
    bets: {
      main: 0,
      perfectPairs: 0,
      twentyOnePlusThree: 0,
    },
    lastBets: {
      main: DEFAULT_FLAT_BET,
      perfectPairs: 0,
      twentyOnePlusThree: 0,
    },
    round: createEmptyRound('idle'),
  };
}

export function resetSession(state, rng) {
  state.bankroll = DEFAULT_BANKROLL;
  state.stats = {
    handsPlayed: 0,
    decisionsTotal: 0,
    decisionsCorrect: 0,
    currentStreak: 0,
    bestStreak: 0,
    elapsedSeconds: 0,
    netProfit: 0,
  };
  state.shoe = createShoe(NUM_DECKS, CUT_CARD_RATIO, rng);
  state.bets = { main: 0, perfectPairs: 0, twentyOnePlusThree: 0 };
  state.lastBets = { main: DEFAULT_FLAT_BET, perfectPairs: 0, twentyOnePlusThree: 0 };
  state.round = createEmptyRound(state.settings.bettingMode ? 'betting' : 'idle');
  return state;
}

export function reloadBankroll(state, amount = RELOAD_AMOUNT) {
  state.bankroll = roundMoney(state.bankroll + amount);
  return state;
}

export function isRoundInProgress(state) {
  return state.round.phase === 'player_turn' || state.round.phase === 'dealer_turn';
}

export function updateSettings(state, partial) {
  const prevBetting = state.settings.bettingMode;
  const prevTraining = state.settings.trainingMode;
  const locked = isRoundInProgress(state);

  if (typeof partial.allowSurrender === 'boolean') {
    state.settings.allowSurrender = partial.allowSurrender;
  }

  if (!locked) {
    if (typeof partial.bettingMode === 'boolean') {
      state.settings.bettingMode = partial.bettingMode;
      if (partial.bettingMode) {
        state.settings.trainingMode = 'full';
      }
    }

    if (partial.trainingMode === 'fast' || partial.trainingMode === 'full') {
      state.settings.trainingMode = partial.trainingMode;
      if (partial.trainingMode === 'fast') {
        state.settings.bettingMode = false;
      }
    }
  }

  // Transitions propres si on active/désactive le mode mises en dehors d'une main
  if (prevBetting !== state.settings.bettingMode) {
    if (state.settings.bettingMode) {
      if (state.round.phase === 'idle' || state.round.phase === 'fast_feedback') {
        state.bets = { main: 0, perfectPairs: 0, twentyOnePlusThree: 0 };
        state.round = createEmptyRound('betting');
      }
    } else if (state.round.phase === 'betting') {
      state.bets = { main: 0, perfectPairs: 0, twentyOnePlusThree: 0 };
      state.round = createEmptyRound('idle');
    }
  } else if (prevTraining !== state.settings.trainingMode && state.settings.trainingMode === 'fast') {
    if (state.round.phase === 'betting') {
      state.round = createEmptyRound('idle');
    }
  }

  return state;
}

export function getTotalStagedBet(bets) {
  return roundMoney(
    (Number(bets.main) || 0) +
      (Number(bets.perfectPairs) || 0) +
      (Number(bets.twentyOnePlusThree) || 0),
  );
}

export function addChipToBet(state, spot, chipValue) {
  if (!['main', 'perfectPairs', 'twentyOnePlusThree'].includes(spot)) {
    return { ok: false, reason: 'Emplacement invalide.' };
  }
  const currentTotal = getTotalStagedBet(state.bets);
  if (currentTotal + chipValue > state.bankroll) {
    return { ok: false, reason: 'Solde insuffisant.' };
  }

  const maxBet =
    spot === 'main' ? MAIN_BET_CONFIG.maxBet : SIDE_BETS_CONFIG[spot].maxBet;
  if (state.bets[spot] + chipValue > maxBet) {
    return { ok: false, reason: `Mise maximale atteinte (${maxBet} €).` };
  }

  state.bets[spot] = roundMoney(state.bets[spot] + chipValue);
  return { ok: true };
}

export function clearBetSpot(state, spot) {
  if (['main', 'perfectPairs', 'twentyOnePlusThree'].includes(spot)) {
    state.bets[spot] = 0;
  }
  return state;
}

export function clearAllBets(state) {
  state.bets = { main: 0, perfectPairs: 0, twentyOnePlusThree: 0 };
  return state;
}

export function applyRebet(state) {
  const desired = {
    main: Math.max(0, Number(state.lastBets?.main) || DEFAULT_FLAT_BET),
    perfectPairs: Math.max(0, Number(state.lastBets?.perfectPairs) || 0),
    twentyOnePlusThree: Math.max(0, Number(state.lastBets?.twentyOnePlusThree) || 0),
  };
  const total = getTotalStagedBet(desired);
  if (total === 0) {
    return { ok: false, reason: 'Aucune mise précédente.' };
  }
  if (total > state.bankroll) {
    return { ok: false, reason: 'Solde insuffisant pour répéter la mise.' };
  }
  state.bets = desired;
  return { ok: true };
}

export function getActiveHand(state) {
  return state.round.playerHands[state.round.activeHandIndex] ?? null;
}

export function getHandOptions(state, hand = getActiveHand(state)) {
  if (!hand || state.round.phase !== 'player_turn') {
    return {
      canHit: false,
      canStand: false,
      canDouble: false,
      canSplit: false,
      canSurrender: false,
    };
  }
  const ev = evaluateHand(hand.cards);
  const firstTwo = hand.cards.length === 2;
  const enoughFunds = state.settings.trainingMode === 'fast' || state.bankroll >= hand.bet;

  // Après séparation des As, une seule carte est distribuée (pas de re-split ni double).
  const isSplitAce = hand.isSplitHand && hand.cards[0]?.rank === 'A';

  const canHit = !hand.stood && !ev.isBust && ev.total < 21;
  const canStand = !hand.stood && !ev.isBust;
  const canDouble = firstTwo && !isSplitAce && !hand.doubled && enoughFunds && !hand.stood;
  const canSplit =
    firstTwo &&
    ev.isPair &&
    state.round.playerHands.length < MAX_SPLIT_HANDS &&
    enoughFunds &&
    !hand.stood;
  const canSurrender =
    state.settings.allowSurrender && firstTwo && !hand.isSplitHand && !hand.stood;

  return { canHit, canStand, canDouble, canSplit, canSurrender };
}

export function dealRound(state, rng) {
  let reshuffledNotice = false;
  if (state.shoe.cutReached) {
    state.shoe = createShoe(NUM_DECKS, CUT_CARD_RATIO, rng);
    reshuffledNotice = true;
  }

  let mainBet = DEFAULT_FLAT_BET;
  let sideBetResults = [];

  if (state.settings.bettingMode) {
    mainBet = Number(state.bets.main) || 0;
    const ppBet = Number(state.bets.perfectPairs) || 0;
    const tpBet = Number(state.bets.twentyOnePlusThree) || 0;
    const totalBet = roundMoney(mainBet + ppBet + tpBet);

    if (mainBet < MAIN_BET_CONFIG.minBet) {
      return {
        ok: false,
        reason: `Placez au moins ${MAIN_BET_CONFIG.minBet} € sur la mise principale.`,
      };
    }
    if (totalBet > state.bankroll) {
      return { ok: false, reason: 'Solde insuffisant pour cette mise.' };
    }

    state.bankroll = roundMoney(state.bankroll - totalBet);
    state.stats.netProfit = roundMoney(state.stats.netProfit - totalBet);
    state.lastBets = {
      main: mainBet,
      perfectPairs: ppBet,
      twentyOnePlusThree: tpBet,
    };
  } else if (state.settings.trainingMode === 'full') {
    // En mode Main complète sans mises manuelles, on applique une mise fixe automatique
    mainBet = DEFAULT_FLAT_BET;
    if (state.bankroll < mainBet) {
      return {
        ok: false,
        reason: `Solde insuffisant (${mainBet} € requis). Rechargez votre banque.`,
      };
    }
    state.bankroll = roundMoney(state.bankroll - mainBet);
    state.stats.netProfit = roundMoney(state.stats.netProfit - mainBet);
  }

  // Distribution européenne : Joueur 1, Croupier 1 (visible), Joueur 2
  const p1 = drawCard(state.shoe, rng);
  const d1 = drawCard(state.shoe, rng);
  const p2 = drawCard(state.shoe, rng);

  // Règlement immédiat des Side Bets dès la distribution
  if (state.settings.bettingMode) {
    const settled = settleSideBets(state.bets, [p1, p2], d1);
    sideBetResults = settled.results;
    if (settled.totalReturned > 0) {
      state.bankroll = roundMoney(state.bankroll + settled.totalReturned);
      state.stats.netProfit = roundMoney(state.stats.netProfit + settled.totalReturned);
    }
  }

  const playerHand = {
    cards: [p1, p2],
    bet: mainBet,
    isSplitHand: false,
    doubled: false,
    surrendered: false,
    stood: false,
    outcome: null,
    payout: 0,
    profit: 0,
  };

  state.round = {
    phase: 'player_turn',
    playerHands: [playerHand],
    activeHandIndex: 0,
    dealerCards: [d1],
    feedback: null,
    sideBetResults,
    reshuffledNotice,
    isNaturalBlackjackRound: false,
    naturalOutcome: null,
  };

  const ev = evaluateHand(playerHand.cards);
  if (ev.isBlackjack) {
    state.round.isNaturalBlackjackRound = true;
    if (state.settings.trainingMode === 'fast') {
      state.stats.handsPlayed += 1;
      state.round.phase = 'fast_feedback';
      state.round.feedback = {
        isCorrect: true,
        isBlackjack: true,
        chosenAction: null,
        optimalAction: null,
        title: 'Blackjack !',
        explanation: '21 naturel sur les 2 premières cartes — aucune décision à prendre.',
      };
    } else {
      playerHand.stood = true;
      const upVal = d1.rank === 'A' ? 11 : d1.rank === '10' || d1.rank === 'J' || d1.rank === 'Q' || d1.rank === 'K' ? 10 : Number(d1.rank);
      if (upVal >= 10) {
        // Le croupier peut faire Blackjack (format européen : on joue son tour)
        state.round.phase = 'dealer_turn';
      } else {
        settleRound(state);
      }
    }
  }

  return { ok: true, state };
}

function advanceToNextHandOrDealer(state) {
  for (let i = state.round.activeHandIndex + 1; i < state.round.playerHands.length; i += 1) {
    const hand = state.round.playerHands[i];
    const ev = evaluateHand(hand.cards);
    if (!hand.stood && !hand.surrendered && !ev.isBust && ev.total < 21) {
      state.round.activeHandIndex = i;
      return;
    }
    hand.stood = true;
  }
  state.round.phase = 'dealer_turn';
}

export function performPlayerAction(state, action, rng) {
  if (state.round.phase !== 'player_turn') {
    return { ok: false, reason: 'Aucune main en cours.' };
  }

  const hand = getActiveHand(state);
  const options = getHandOptions(state, hand);
  const allowedMap = {
    hit: options.canHit,
    stand: options.canStand,
    double: options.canDouble,
    split: options.canSplit,
    surrender: options.canSurrender,
  };

  if (!allowedMap[action]) {
    return { ok: false, reason: 'Action non disponible pour cette main.' };
  }

  // Calcul de la Stratégie de Base AVANT de modifier la main
  const optimal = getOptimalStrategy({
    cards: hand.cards,
    dealerUpcard: state.round.dealerCards[0],
    canDouble: options.canDouble,
    canSplit: options.canSplit,
    canSurrender: options.canSurrender,
  });

  const isCorrect = action === optimal.action;
  state.stats.decisionsTotal += 1;
  if (isCorrect) {
    state.stats.decisionsCorrect += 1;
    state.stats.currentStreak += 1;
    if (state.stats.currentStreak > state.stats.bestStreak) {
      state.stats.bestStreak = state.stats.currentStreak;
    }
  } else {
    state.stats.currentStreak = 0;
  }

  const feedback = {
    isCorrect,
    isBlackjack: false,
    chosenAction: action,
    chosenLabel: ACTION_LABELS_FR[action],
    optimalAction: optimal.action,
    optimalLabel: optimal.labelFr,
    code: optimal.code,
    category: optimal.category,
    title: isCorrect ? 'Correct !' : `Erreur · Jouez : ${optimal.labelFr}`,
    explanation: optimal.explanation,
  };
  state.round.feedback = feedback;

  // Mode Entraînement rapide : pas de résolution croupier
  if (state.settings.trainingMode === 'fast') {
    state.stats.handsPlayed += 1;
    state.round.phase = 'fast_feedback';
    return { ok: true, feedback, fastMode: true };
  }

  // Mode Main complète : exécute l'action choisie par le joueur
  if (action === 'hit') {
    hand.cards.push(drawCard(state.shoe, rng));
    const ev = evaluateHand(hand.cards);
    if (ev.isBust || ev.total === 21) {
      hand.stood = true;
      advanceToNextHandOrDealer(state);
    }
  } else if (action === 'stand') {
    hand.stood = true;
    advanceToNextHandOrDealer(state);
  } else if (action === 'double') {
    const extraBet = hand.bet;
    if (state.bankroll < extraBet) {
      return { ok: false, reason: 'Solde insuffisant.' };
    }
    state.bankroll = roundMoney(state.bankroll - extraBet);
    state.stats.netProfit = roundMoney(state.stats.netProfit - extraBet);
    hand.bet = roundMoney(hand.bet + extraBet);
    hand.doubled = true;
    hand.cards.push(drawCard(state.shoe, rng));
    hand.stood = true;
    advanceToNextHandOrDealer(state);
  } else if (action === 'split') {
    const extraBet = hand.bet;
    if (state.bankroll < extraBet) {
      return { ok: false, reason: 'Solde insuffisant.' };
    }
    state.bankroll = roundMoney(state.bankroll - extraBet);
    state.stats.netProfit = roundMoney(state.stats.netProfit - extraBet);

    const [c1, c2] = hand.cards;
    const isAceSplit = c1.rank === 'A';
    const cardA = drawCard(state.shoe, rng);
    const cardB = drawCard(state.shoe, rng);

    const hand1 = {
      cards: [c1, cardA],
      bet: extraBet,
      isSplitHand: true,
      doubled: false,
      surrendered: false,
      stood: isAceSplit,
      outcome: null,
      payout: 0,
      profit: 0,
    };
    const hand2 = {
      cards: [c2, cardB],
      bet: extraBet,
      isSplitHand: true,
      doubled: false,
      surrendered: false,
      stood: isAceSplit,
      outcome: null,
      payout: 0,
      profit: 0,
    };

    state.round.playerHands.splice(state.round.activeHandIndex, 1, hand1, hand2);

    if (isAceSplit) {
      // Sur un split d'As, une seule carte par main et on passe directement au croupier
      state.round.phase = 'dealer_turn';
    } else {
      const ev1 = evaluateHand(hand1.cards);
      if (ev1.total === 21) {
        hand1.stood = true;
        advanceToNextHandOrDealer(state);
      }
    }
  } else if (action === 'surrender') {
    hand.surrendered = true;
    hand.stood = true;
    const refund = roundMoney(hand.bet * 0.5);
    hand.payout = refund;
    hand.profit = roundMoney(-hand.bet * 0.5);
    hand.outcome = 'surrender';
    state.bankroll = roundMoney(state.bankroll + refund);
    state.stats.netProfit = roundMoney(state.stats.netProfit + refund);
    advanceToNextHandOrDealer(state);
  }

  return { ok: true, feedback, fastMode: false };
}

export function dealerNeedsMoreCards(state) {
  if (state.round.phase !== 'dealer_turn') return false;
  const anyActiveHand = state.round.playerHands.some(
    (hand) => !hand.surrendered && !evaluateHand(hand.cards).isBust,
  );
  if (!anyActiveHand) return false;

  // Format européen : le croupier n'a qu'1 carte au départ, on vérifie s'il doit tirer.
  const dealerEval = evaluateHand(state.round.dealerCards);
  // Si toutes les mains restantes sont un Blackjack naturel, le croupier ne tire qu'une carte pour tester le BJ
  const allRemainingNaturalBJ = state.round.playerHands
    .filter((h) => !h.surrendered && !evaluateHand(h.cards).isBust)
    .every((h) => !h.isSplitHand && evaluateHand(h.cards).isBlackjack);

  if (allRemainingNaturalBJ) {
    return state.round.dealerCards.length < 2;
  }

  // Règle S17 : tire jusqu'à 16 inclus, s'arrête sur TOUS les 17 (durs et souples)
  return dealerEval.total < 17;
}

export function playDealerStep(state, rng) {
  if (state.round.phase !== 'dealer_turn') {
    return { done: true, drew: false };
  }
  if (!dealerNeedsMoreCards(state)) {
    settleRound(state);
    return { done: true, drew: false };
  }
  const card = drawCard(state.shoe, rng);
  state.round.dealerCards.push(card);
  if (!dealerNeedsMoreCards(state)) {
    settleRound(state);
    return { done: true, drew: true, card };
  }
  return { done: false, drew: true, card };
}

export function finishDealerTurn(state, rng) {
  while (state.round.phase === 'dealer_turn') {
    playDealerStep(state, rng);
  }
  return state;
}

export function settleRound(state) {
  const dealerEval = evaluateHand(state.round.dealerCards);
  const dealerBJ = dealerEval.isBlackjack;

  for (const hand of state.round.playerHands) {
    if (hand.surrendered) continue;

    const pEval = evaluateHand(hand.cards);
    const playerBJ = pEval.isBlackjack && !hand.isSplitHand;
    let outcome = 'lose';
    let returned = 0;

    if (pEval.isBust) {
      outcome = 'bust';
      returned = 0;
    } else if (playerBJ && dealerBJ) {
      outcome = 'push';
      returned = hand.bet;
    } else if (playerBJ) {
      outcome = 'blackjack';
      returned = roundMoney(hand.bet + hand.bet * BLACKJACK_PAYOUT);
    } else if (dealerBJ) {
      // Règle européenne stricte ENHC (No Hole Card) :
      // sur un Blackjack croupier, toute la mise engagée est perdue (doubles et splits inclus).
      outcome = 'lose';
      returned = 0;
    } else if (dealerEval.isBust || pEval.total > dealerEval.total) {
      outcome = 'win';
      returned = roundMoney(hand.bet * 2);
    } else if (pEval.total === dealerEval.total) {
      outcome = 'push';
      returned = hand.bet;
    } else {
      outcome = 'lose';
      returned = 0;
    }

    hand.outcome = outcome;
    hand.payout = returned;
    hand.profit = roundMoney(returned - hand.bet);

    if (returned > 0) {
      state.bankroll = roundMoney(state.bankroll + returned);
      state.stats.netProfit = roundMoney(state.stats.netProfit + returned);
    }
  }

  state.stats.handsPlayed += 1;
  state.round.phase = 'round_over';
  return state;
}

export function prepareBettingPhase(state) {
  state.bets = { main: 0, perfectPairs: 0, twentyOnePlusThree: 0 };
  state.round = createEmptyRound('betting');
  return state;
}

export function getAccuracyPercent(stats) {
  if (!stats.decisionsTotal) return null;
  return Math.round((stats.decisionsCorrect / stats.decisionsTotal) * 100);
}
