import { cardValue, evaluateHand } from './shoe.js';

export const DEALER_UPCARDS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'A'];

export const ACTION_LABELS_FR = {
  hit: 'Tirer',
  stand: 'Rester',
  double: 'Doubler',
  split: 'Séparer',
  surrender: 'Abandonner',
};

/**
 * Tableau de Stratégie de Base — 8 jeux, S17 (croupier s'arrête sur tous les 17),
 * ENHC (format européen sans carte cachée : sur un Blackjack croupier, doubles et splits sont perdus),
 * Double sur les 2 premières cartes, DAS (Double après Split), Late Surrender (optionnel).
 *
 * Codes :
 * - H  : Tirer (Hit)
 * - S  : Rester (Stand)
 * - D  : Doubler, sinon Tirer
 * - Dh : Doubler, sinon Tirer
 * - Ds : Doubler, sinon Rester
 * - P  : Séparer (Split)
 * - Rh : Abandonner si autorisé, sinon Tirer
 */
export const HARD_TABLE = {
  8:  ['H', 'H', 'H', 'H', 'H', 'H', 'H', 'H', 'H', 'H'],
  9:  ['H', 'D', 'D', 'D', 'D', 'H', 'H', 'H', 'H', 'H'],
  10: ['D', 'D', 'D', 'D', 'D', 'D', 'D', 'D', 'H', 'H'],
  11: ['D', 'D', 'D', 'D', 'D', 'D', 'D', 'D', 'H', 'H'],
  12: ['H', 'H', 'S', 'S', 'S', 'H', 'H', 'H', 'H', 'H'],
  13: ['S', 'S', 'S', 'S', 'S', 'H', 'H', 'H', 'H', 'H'],
  14: ['S', 'S', 'S', 'S', 'S', 'H', 'H', 'H', 'H', 'H'],
  15: ['S', 'S', 'S', 'S', 'S', 'H', 'H', 'H', 'Rh', 'H'],
  16: ['S', 'S', 'S', 'S', 'S', 'H', 'H', 'Rh', 'Rh', 'Rh'],
  17: ['S', 'S', 'S', 'S', 'S', 'S', 'S', 'S', 'S', 'S'],
};

export const SOFT_TABLE = {
  13: ['H', 'H', 'H', 'Dh', 'Dh', 'H', 'H', 'H', 'H', 'H'], // A,2
  14: ['H', 'H', 'H', 'Dh', 'Dh', 'H', 'H', 'H', 'H', 'H'], // A,3
  15: ['H', 'H', 'Dh', 'Dh', 'Dh', 'H', 'H', 'H', 'H', 'H'], // A,4
  16: ['H', 'H', 'Dh', 'Dh', 'Dh', 'H', 'H', 'H', 'H', 'H'], // A,5
  17: ['H', 'Dh', 'Dh', 'Dh', 'Dh', 'H', 'H', 'H', 'H', 'H'], // A,6
  18: ['S', 'Ds', 'Ds', 'Ds', 'Ds', 'S', 'S', 'H', 'H', 'H'], // A,7
  19: ['S', 'S', 'S', 'S', 'S', 'S', 'S', 'S', 'S', 'S'], // A,8
  20: ['S', 'S', 'S', 'S', 'S', 'S', 'S', 'S', 'S', 'S'], // A,9
};

export const PAIR_TABLE = {
  '2':  ['P', 'P', 'P', 'P', 'P', 'P', 'H', 'H', 'H', 'H'],
  '3':  ['P', 'P', 'P', 'P', 'P', 'P', 'H', 'H', 'H', 'H'],
  '4':  ['H', 'H', 'H', 'P', 'P', 'H', 'H', 'H', 'H', 'H'],
  '5':  ['D', 'D', 'D', 'D', 'D', 'D', 'D', 'D', 'H', 'H'],
  '6':  ['P', 'P', 'P', 'P', 'P', 'H', 'H', 'H', 'H', 'H'],
  '7':  ['P', 'P', 'P', 'P', 'P', 'P', 'H', 'H', 'H', 'H'],
  '8':  ['P', 'P', 'P', 'P', 'P', 'P', 'P', 'P', 'H', 'H'],
  '9':  ['P', 'P', 'P', 'P', 'P', 'S', 'P', 'P', 'S', 'S'],
  '10': ['S', 'S', 'S', 'S', 'S', 'S', 'S', 'S', 'S', 'S'],
  'A':  ['P', 'P', 'P', 'P', 'P', 'P', 'P', 'P', 'P', 'H'],
};

export const STRATEGY_CHART_DATA = {
  columns: DEALER_UPCARDS,
  hardRows: [
    { label: '5–8', key: 8, codes: HARD_TABLE[8] },
    { label: '9', key: 9, codes: HARD_TABLE[9] },
    { label: '10', key: 10, codes: HARD_TABLE[10] },
    { label: '11', key: 11, codes: HARD_TABLE[11] },
    { label: '12', key: 12, codes: HARD_TABLE[12] },
    { label: '13', key: 13, codes: HARD_TABLE[13] },
    { label: '14', key: 14, codes: HARD_TABLE[14] },
    { label: '15', key: 15, codes: HARD_TABLE[15] },
    { label: '16', key: 16, codes: HARD_TABLE[16] },
    { label: '17+', key: 17, codes: HARD_TABLE[17] },
  ],
  softRows: [
    { label: 'A,2 (13)', key: 13, codes: SOFT_TABLE[13] },
    { label: 'A,3 (14)', key: 14, codes: SOFT_TABLE[14] },
    { label: 'A,4 (15)', key: 15, codes: SOFT_TABLE[15] },
    { label: 'A,5 (16)', key: 16, codes: SOFT_TABLE[16] },
    { label: 'A,6 (17)', key: 17, codes: SOFT_TABLE[17] },
    { label: 'A,7 (18)', key: 18, codes: SOFT_TABLE[18] },
    { label: 'A,8 (19)', key: 19, codes: SOFT_TABLE[19] },
    { label: 'A,9 (20)', key: 20, codes: SOFT_TABLE[20] },
  ],
  pairRows: [
    { label: '2,2', key: '2', codes: PAIR_TABLE['2'] },
    { label: '3,3', key: '3', codes: PAIR_TABLE['3'] },
    { label: '4,4', key: '4', codes: PAIR_TABLE['4'] },
    { label: '5,5', key: '5', codes: PAIR_TABLE['5'] },
    { label: '6,6', key: '6', codes: PAIR_TABLE['6'] },
    { label: '7,7', key: '7', codes: PAIR_TABLE['7'] },
    { label: '8,8', key: '8', codes: PAIR_TABLE['8'] },
    { label: '9,9', key: '9', codes: PAIR_TABLE['9'] },
    { label: '10,10', key: '10', codes: PAIR_TABLE['10'] },
    { label: 'A,A', key: 'A', codes: PAIR_TABLE['A'] },
  ],
};

export function normalizeDealerUpcard(card) {
  if (card.rank === 'A') return 'A';
  if (card.rank === 'K' || card.rank === 'Q' || card.rank === 'J' || card.rank === '10') {
    return '10';
  }
  return card.rank;
}

function getDealerIndex(dealerUpcard) {
  const key = normalizeDealerUpcard(dealerUpcard);
  return DEALER_UPCARDS.indexOf(key);
}

function getPairKey(card) {
  if (card.rank === 'A') return 'A';
  if (cardValue(card) === 10) return '10';
  return card.rank;
}

function resolveCode(code, { canDouble, canSplit, canSurrender }, fallbackCode) {
  switch (code) {
    case 'H':
      return 'hit';
    case 'S':
      return 'stand';
    case 'D':
    case 'Dh':
      return canDouble ? 'double' : 'hit';
    case 'Ds':
      return canDouble ? 'double' : 'stand';
    case 'Rh':
      return canSurrender ? 'surrender' : 'hit';
    case 'P':
      if (canSplit) return 'split';
      return resolveCode(fallbackCode || 'H', { canDouble, canSplit: false, canSurrender });
    default:
      return 'hit';
  }
}

function getHardCode(total, dealerIdx) {
  if (total <= 8) return HARD_TABLE[8][dealerIdx];
  if (total >= 17) return HARD_TABLE[17][dealerIdx];
  return HARD_TABLE[total][dealerIdx];
}

function formatDealerFr(upcardKey) {
  return upcardKey === 'A' ? 'As' : upcardKey;
}

function buildExplanation({ category, action, code, evalResult, pairKey, upcardKey, canDouble }) {
  const dealerTxt = formatDealerFr(upcardKey);
  const dealerVal = upcardKey === 'A' ? 11 : Number.parseInt(upcardKey, 10);
  const total = evalResult.total;

  if (category === 'pair') {
    if (pairKey === 'A') {
      if (action === 'split') {
        return `On sépare les As face à ${dealerTxt} : deux chances de toucher 21.`;
      }
      return `En règle européenne (sans carte cachée), face à un As on ne sépare pas les As pour éviter de perdre les deux mises sur un Blackjack croupier : tirez.`;
    }
    if (pairKey === '8') {
      if (action === 'split') {
        return `On sépare les 8 face à ${dealerTxt} : deux mains partant de 8 valent bien mieux qu'un 16 dur.`;
      }
      return `En règle européenne (sans carte cachée), face à ${dealerTxt} on ne sépare pas les 8 à cause du risque de Blackjack croupier : tirez.`;
    }
    if (pairKey === '10') {
      return `20 est une main quasi gagnante : on ne sépare jamais deux cartes valant 10.`;
    }
    if (pairKey === '5') {
      if (action === 'double') {
        return `On ne sépare jamais les 5 : cela forme un 10 dur idéal à doubler face à ${dealerTxt}.`;
      }
      if (!canDouble && dealerVal <= 9) {
        return `On ne sépare jamais les 5 : sans pouvoir doubler, on tire sur 10 face à ${dealerTxt}.`;
      }
      return `On ne sépare jamais les 5 : face à ${dealerTxt}, il vaut mieux tirer sur ce 10 dur.`;
    }
    if (pairKey === '9') {
      if (action === 'stand') {
        return upcardKey === '7'
          ? `18 bat probablement le 17 attendu du croupier sur un 7 : restez sur votre paire de 9.`
          : `Face à ${dealerTxt}, mieux vaut sécuriser 18 plutôt que risquer de séparer.`;
      }
      return `Face à ${dealerTxt}, séparer les 9 améliore l'espérance de gain à long terme.`;
    }
    if (pairKey === '4') {
      if (action === 'split') {
        return `Avec le Double après Split (DAS), séparer les 4 face à ${dealerTxt} est rentable.`;
      }
      return `Sans avantage marqué face à ${dealerTxt}, on garde 8 et on tire simplement.`;
    }
    if (action === 'split') {
      return `Face à ${dealerTxt} (avec DAS autorisé), séparer la paire de ${pairKey} maximise la valeur de la main.`;
    }
    return `Face à une carte forte du croupier (${dealerTxt}), évitez de séparer les ${pairKey} et tirez.`;
  }

  if (category === 'soft') {
    const softLabel = `${evalResult.lowTotal}/${total}`;
    if (action === 'double') {
      return `Main souple (${softLabel}) sans risque de sauter : doubler face à ${dealerTxt} (carte fragile) est très rentable.`;
    }
    if (action === 'stand') {
      if (total >= 19) {
        return `${softLabel} est déjà une excellente main : on reste toujours face à ${dealerTxt}.`;
      }
      if (code === 'Ds' && !canDouble) {
        return `Sans option de double sur A,7 face à ${dealerTxt}, mieux vaut rester sur 18.`;
      }
      return `18 souple tient bien la route face à ${dealerTxt} : inutile de risquer de dégrader la main.`;
    }
    if (code === 'Dh' && !canDouble) {
      return `Sans pouvoir doubler sur ${softLabel} face à ${dealerTxt}, la meilleure option est de tirer.`;
    }
    if (total === 18) {
      return `Contre un ${dealerTxt}, un 18 souple est trop juste : tirez sans crainte de dépasser 21.`;
    }
    return `Main souple (${softLabel}) : vous ne pouvez pas sauter au prochain tirage, tirez pour améliorer face à ${dealerTxt}.`;
  }

  // Mains dures
  if (action === 'surrender') {
    return `${total} dur face à ${dealerTxt} perd trop souvent : abandonner récupère la moitié de la mise.`;
  }
  if (action === 'double') {
    if (total === 11) {
      return `11 est la meilleure main de départ pour doubler face à ${dealerTxt} (beaucoup de bûches dans le sabot).`;
    }
    if (total === 10) {
      return `10 dur face à ${dealerTxt} offre un fort avantage statistique pour doubler.`;
    }
    return `9 dur face à une petite carte du croupier (${dealerTxt}) est idéal pour doubler.`;
  }
  if (action === 'stand') {
    if (total >= 17) {
      return `${total} dur est déjà fort : tirer comporte un risque de sauter bien trop élevé.`;
    }
    return `Le croupier est en position fragile avec un ${dealerTxt} : restez sur ${total} pour le laisser sauter.`;
  }
  // action === 'hit'
  if (total === 11 && (upcardKey === '10' || upcardKey === 'A')) {
    return `En règle européenne (sans carte cachée), on ne double pas 11 face à ${dealerTxt} à cause du risque de Blackjack croupier : tirez.`;
  }
  if (code === 'D' && !canDouble) {
    return `Idéalement il faudrait doubler ce ${total} face à ${dealerTxt} ; sinon on tire.`;
  }
  if (total === 12 && (upcardKey === '2' || upcardKey === '3')) {
    return `12 contre ${dealerTxt} : le croupier saute un peu moins souvent qu'avec 4–6, il vaut mieux tirer.`;
  }
  if (total <= 11) {
    return `Avec ${total}, vous ne pouvez pas dépasser 21 : tirez pour améliorer votre main face à ${dealerTxt}.`;
  }
  if (code === 'Rh') {
    return `Face à ${dealerTxt} (sans abandon actif), ${total} reste perdant mais tirer est moins coûteux que rester.`;
  }
  return `Face à une carte forte du croupier (${dealerTxt}), rester sur ${total} perd trop souvent : il faut tirer.`;
}

export function getOptimalStrategy({
  cards,
  dealerUpcard,
  canDouble = false,
  canSplit = false,
  canSurrender = false,
}) {
  const evalResult = evaluateHand(cards);
  const upcardKey = normalizeDealerUpcard(dealerUpcard);
  const dealerIdx = getDealerIndex(dealerUpcard);

  let category = 'hard';
  let code = 'H';
  let pairKey = null;
  let fallbackCode = 'H';

  if (evalResult.isPair && canSplit) {
    pairKey = getPairKey(cards[0]);
    code = PAIR_TABLE[pairKey][dealerIdx];
    category = 'pair';
    fallbackCode = evalResult.isSoft && evalResult.total <= 20
      ? SOFT_TABLE[evalResult.total]?.[dealerIdx] ?? 'H'
      : getHardCode(evalResult.total, dealerIdx);
  } else if (evalResult.isSoft && evalResult.total >= 13 && evalResult.total <= 20) {
    code = SOFT_TABLE[evalResult.total][dealerIdx];
    category = 'soft';
  } else {
    code = getHardCode(evalResult.total, dealerIdx);
    category = 'hard';
  }

  const action = resolveCode(code, { canDouble, canSplit, canSurrender }, fallbackCode);
  const labelFr = ACTION_LABELS_FR[action];
  const explanation = buildExplanation({
    category,
    action,
    code,
    evalResult,
    pairKey,
    upcardKey,
    canDouble,
  });

  return {
    action,
    code,
    category,
    labelFr,
    explanation,
  };
}
