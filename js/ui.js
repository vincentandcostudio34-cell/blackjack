import { DEFAULT_FLAT_BET, MAIN_BET_CONFIG, SIDE_BETS_CONFIG } from './config.js';
import { SUIT_META, evaluateHand, formatHandTotal } from './shoe.js';
import { STRATEGY_CHART_DATA } from './strategy.js';
import { formatDuration } from './timer.js';
import { getAccuracyPercent, getHandOptions, isRoundInProgress } from './game.js';

const SUIT_SVGS = {
  S: '<svg viewBox="0 0 64 64" fill="currentColor" aria-hidden="true"><path d="M32 6C24 18 10 27 10 38c0 8 6 13 13 13 4 0 7-2 8-4-.5 5-3 9-7 11h16c-4-2-6.5-6-7-11 1 2 4 4 8 4 7 0 13-5 13-13C54 27 40 18 32 6z"/></svg>',
  H: '<svg viewBox="0 0 64 64" fill="currentColor" aria-hidden="true"><path d="M32 56C20 46 8 36 8 23c0-8 6-14 14-14 4.5 0 8.5 2.4 10 6 1.5-3.6 5.5-6 10-6 8 0 14 6 14 14 0 13-12 23-24 33z"/></svg>',
  D: '<svg viewBox="0 0 64 64" fill="currentColor" aria-hidden="true"><path d="M32 6L54 32 32 58 10 32z"/></svg>',
  C: '<svg viewBox="0 0 64 64" fill="currentColor" aria-hidden="true"><circle cx="32" cy="18" r="11"/><circle cx="19" cy="34" r="11"/><circle cx="45" cy="34" r="11"/><path d="M28 36h8l5 22H23z"/></svg>',
};

const OUTCOME_LABELS = {
  win: 'Gagné',
  blackjack: 'Blackjack !',
  push: 'Égalité',
  lose: 'Perdu',
  bust: 'Bust',
  surrender: 'Abandon',
};

export function formatMoney(amount) {
  const rounded = Math.round(amount * 100) / 100;
  const formatted = Number.isInteger(rounded)
    ? rounded.toLocaleString('fr-FR')
    : rounded.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${formatted} €`;
}

function createCardElement(card, animate = false) {
  const meta = SUIT_META[card.suit] ?? { symbol: '', color: 'black' };
  const el = document.createElement('div');
  el.className = `playing-card playing-card--${meta.color}${animate ? ' is-new' : ''}`;
  el.setAttribute('aria-label', `${card.rank} de ${meta.nameFr || card.suit}`);

  const top = document.createElement('div');
  top.className = 'card-corner';
  top.innerHTML = `<span class="card-rank">${card.rank}</span><span class="card-suit-sm">${meta.symbol}</span>`;

  const center = document.createElement('div');
  center.className = 'card-center-suit';
  center.innerHTML = SUIT_SVGS[card.suit] || meta.symbol;

  const bottom = document.createElement('div');
  bottom.className = 'card-corner card-corner--bottom';
  bottom.innerHTML = `<span class="card-rank">${card.rank}</span><span class="card-suit-sm">${meta.symbol}</span>`;

  el.append(top, center, bottom);
  return el;
}

export function getDomRefs() {
  return {
    bankrollBtn: document.getElementById('bankroll-btn'),
    bankrollValue: document.getElementById('bankroll-value'),
    statHands: document.getElementById('stat-hands'),
    statTime: document.getElementById('stat-time'),
    statAccuracy: document.getElementById('stat-accuracy'),
    statStreak: document.getElementById('stat-streak'),
    shoeFill: document.getElementById('shoe-fill'),
    shoeLabel: document.getElementById('shoe-label'),
    modeBadge: document.getElementById('mode-badge'),

    dealerTotal: document.getElementById('dealer-total'),
    dealerCards: document.getElementById('dealer-cards'),
    playerHandsContainer: document.getElementById('player-hands-container'),
    bettingSpots: document.getElementById('betting-spots'),
    spotPerfectPairs: document.getElementById('spot-perfectPairs'),
    spotMain: document.getElementById('spot-main'),
    spotTwentyOnePlusThree: document.getElementById('spot-twentyOnePlusThree'),
    spotValPerfectPairs: document.getElementById('spot-val-perfectPairs'),
    spotValMain: document.getElementById('spot-val-main'),
    spotValTwentyOnePlusThree: document.getElementById('spot-val-twentyOnePlusThree'),

    reshuffleToast: document.getElementById('reshuffle-toast'),
    sidebetBanner: document.getElementById('sidebet-banner'),
    feedbackNote: document.getElementById('feedback-note'),
    feedbackTitle: document.getElementById('feedback-title'),
    feedbackExplanation: document.getElementById('feedback-explanation'),
    tableHint: document.getElementById('table-hint'),

    dockIdle: document.getElementById('dock-idle'),
    dockPlay: document.getElementById('dock-play'),
    dockDealer: document.getElementById('dock-dealer'),
    dockNext: document.getElementById('dock-next'),
    dockNextSimple: document.getElementById('dock-next-simple'),
    dockNextBetting: document.getElementById('dock-next-betting'),
    dockBetting: document.getElementById('dock-betting'),
    betError: document.getElementById('bet-error'),
    dockReloadBar: document.getElementById('dock-reload-bar'),
    dockReloadMsg: document.getElementById('dock-reload-msg'),
    btnReloadInline: document.getElementById('btn-reload-inline'),
    btnStartDeal: document.getElementById('btn-start-deal'),
    btnNextHand: document.getElementById('btn-next-hand'),
    btnRebetDeal: document.getElementById('btn-rebet-deal'),

    btnHit: document.getElementById('btn-hit'),
    btnStand: document.getElementById('btn-stand'),
    btnDouble: document.getElementById('btn-double'),
    btnSplit: document.getElementById('btn-split'),
    btnSurrender: document.getElementById('btn-surrender'),

    settingsLockNote: document.getElementById('settings-lock-note'),
    segFull: document.getElementById('seg-full'),
    segFast: document.getElementById('seg-fast'),
    trainingModeDesc: document.getElementById('training-mode-desc'),
    toggleSurrender: document.getElementById('toggle-surrender'),
    toggleBetting: document.getElementById('toggle-betting'),
    sidebetsPayoutPreview: document.getElementById('sidebets-payout-preview'),

    chartRulesSubtitle: document.getElementById('chart-rules-subtitle'),
    chartTableWrap: document.getElementById('chart-table-wrap'),
    chartLegend: document.getElementById('chart-legend'),

    statsGrid: document.getElementById('stats-grid'),
  };
}

export function renderApp(refs, state, uiState) {
  const { round, stats, shoe, settings } = state;

  // Header & Bankroll
  const minNeeded = settings.bettingMode ? MAIN_BET_CONFIG.minBet : DEFAULT_FLAT_BET;
  refs.bankrollValue.textContent = formatMoney(state.bankroll);
  refs.bankrollBtn.classList.toggle(
    'is-low',
    settings.trainingMode === 'full' && state.bankroll < minNeeded,
  );

  // Mini stats
  refs.statHands.textContent = String(stats.handsPlayed);
  refs.statTime.textContent = formatDuration(stats.elapsedSeconds);
  const acc = getAccuracyPercent(stats);
  refs.statAccuracy.textContent = acc === null ? '—' : `${acc}%`;
  refs.statStreak.textContent = String(stats.currentStreak);

  // Shoe progress
  const remaining = Math.max(0, shoe.totalCards - shoe.dealtCount);
  const dealtPct = Math.min(100, (shoe.dealtCount / shoe.totalCards) * 100);
  refs.shoeFill.style.width = `${dealtPct.toFixed(1)}%`;
  refs.shoeFill.classList.toggle('is-cut', shoe.cutReached);
  if (shoe.cutReached) {
    refs.shoeLabel.textContent = `Coupe atteinte · ${remaining} cartes`;
    refs.shoeLabel.classList.add('is-cut-text');
  } else {
    refs.shoeLabel.textContent = `Sabot : ${remaining} / ${shoe.totalCards} cartes`;
    refs.shoeLabel.classList.remove('is-cut-text');
  }

  // Mode badge
  if (settings.bettingMode) {
    refs.modeBadge.textContent = 'Mises & Side Bets';
  } else if (settings.trainingMode === 'fast') {
    refs.modeBadge.textContent = 'Rapide';
  } else {
    refs.modeBadge.textContent = 'Main complète';
  }

  // Dealer cards
  renderDealer(refs, round, uiState);

  // Center banners
  renderCenter(refs, round);

  // Player area (hands vs betting spots)
  const isBetting = round.phase === 'betting';
  refs.bettingSpots.classList.toggle('hidden', !isBetting);
  refs.playerHandsContainer.classList.toggle('hidden', isBetting);

  if (isBetting) {
    renderBettingSpots(refs, state, uiState.selectedSpot);
  } else {
    renderPlayerHands(refs, state, uiState);
  }

  // Bottom dock
  renderDock(refs, state, uiState);

  // Settings controls sync
  const modeLocked = isRoundInProgress(state);
  refs.settingsLockNote.classList.toggle('hidden', !modeLocked);
  refs.segFull.disabled = modeLocked;
  refs.segFast.disabled = modeLocked;
  refs.toggleBetting.disabled = modeLocked;
  refs.toggleBetting.closest('.setting-row')?.classList.toggle('is-disabled', modeLocked);
  refs.segFull.classList.toggle('is-active', settings.trainingMode === 'full');
  refs.segFast.classList.toggle('is-active', settings.trainingMode === 'fast');
  refs.toggleSurrender.checked = settings.allowSurrender;
  refs.toggleBetting.checked = settings.bettingMode;
  refs.trainingModeDesc.textContent =
    settings.trainingMode === 'fast'
      ? 'Enchaîne directement la main suivante après validation de votre décision.'
      : "Le croupier joue sa main pour voir l'issue réelle et mettre à jour la banque.";
}

function renderDealer(refs, round, uiState) {
  const prevCount = uiState.prevDealerCardCount ?? 0;
  refs.dealerCards.innerHTML = '';
  refs.dealerCards.classList.toggle('is-crowded', round.dealerCards.length >= 4);

  round.dealerCards.forEach((card, idx) => {
    const animate = uiState.animateDeal && idx >= prevCount;
    refs.dealerCards.appendChild(createCardElement(card, animate));
  });

  if (round.dealerCards.length === 0) {
    refs.dealerTotal.classList.add('hidden');
  } else {
    const ev = evaluateHand(round.dealerCards);
    const settled = round.phase === 'round_over';
    refs.dealerTotal.textContent = formatHandTotal(ev, { settled });
    refs.dealerTotal.classList.remove('hidden', 'total-badge--bj', 'total-badge--bust');
    if (ev.isBlackjack) {
      refs.dealerTotal.classList.add('total-badge--bj');
    } else if (ev.isBust) {
      refs.dealerTotal.classList.add('total-badge--bust');
    }
  }
}

function renderCenter(refs, round) {
  refs.reshuffleToast.classList.toggle('hidden', !round.reshuffledNotice);

  // Side bets pills
  const hasSideBets = round.sideBetResults && round.sideBetResults.length > 0;
  if (hasSideBets) {
    refs.sidebetBanner.innerHTML = '';
    for (const res of round.sideBetResults) {
      const pill = document.createElement('span');
      if (res.won) {
        pill.className = 'sidebet-pill sidebet-pill--win';
        pill.textContent = `${res.code ? `[${res.code}] ` : ''}${res.name} : ${res.label} +${formatMoney(res.profit)}`;
      } else {
        pill.className = 'sidebet-pill sidebet-pill--lose';
        pill.textContent = `${res.name} : —`;
      }
      refs.sidebetBanner.appendChild(pill);
    }
    refs.sidebetBanner.classList.remove('hidden');
  } else {
    refs.sidebetBanner.classList.add('hidden');
  }

  // Le centre du tapis reste épuré (mention de règle casino)
  refs.tableHint.classList.toggle('hidden', hasSideBets);

  // Note discrète de conseil en bas d'écran
  if (round.feedback) {
    refs.feedbackNote.classList.remove(
      'hidden',
      'feedback-note--ok',
      'feedback-note--err',
      'feedback-note--bj',
    );
    if (round.feedback.isBlackjack) {
      refs.feedbackNote.classList.add('feedback-note--bj');
      refs.feedbackTitle.textContent = 'Blackjack !';
    } else if (round.feedback.isCorrect) {
      refs.feedbackNote.classList.add('feedback-note--ok');
      refs.feedbackTitle.textContent = '✓ Correct';
    } else {
      refs.feedbackNote.classList.add('feedback-note--err');
      refs.feedbackTitle.textContent = `Conseil : ${round.feedback.optimalLabel}`;
    }
    refs.feedbackExplanation.textContent = ` — ${round.feedback.explanation}`;
  } else {
    refs.feedbackNote.classList.add('hidden');
  }
}

function renderBettingSpots(refs, state, selectedSpot) {
  const { bets } = state;
  const spots = [
    { el: refs.spotPerfectPairs, valEl: refs.spotValPerfectPairs, key: 'perfectPairs' },
    { el: refs.spotMain, valEl: refs.spotValMain, key: 'main' },
    { el: refs.spotTwentyOnePlusThree, valEl: refs.spotValTwentyOnePlusThree, key: 'twentyOnePlusThree' },
  ];

  for (const s of spots) {
    const amt = Number(bets[s.key]) || 0;
    s.valEl.textContent = formatMoney(amt);
    s.el.classList.toggle('is-selected', selectedSpot === s.key);
    s.el.classList.toggle('has-bet', amt > 0);
  }
}

function renderPlayerHands(refs, state, uiState) {
  const { round, settings } = state;
  const prevCounts = uiState.prevPlayerCardCounts || [];
  refs.playerHandsContainer.innerHTML = '';

  const isSplit = round.playerHands.length > 1;
  round.playerHands.forEach((hand, hIdx) => {
    const box = document.createElement('div');
    const isActive = round.phase === 'player_turn' && hIdx === round.activeHandIndex && isSplit;
    box.className = `player-hand-box${isSplit ? ' is-split' : ''}${isActive ? ' is-active' : ''}`;

    const cardsRow = document.createElement('div');
    cardsRow.className = `cards-row${hand.cards.length >= 4 ? ' is-crowded' : ''}`;
    const prevLen = prevCounts[hIdx] ?? 0;

    hand.cards.forEach((card, cIdx) => {
      const animate = uiState.animateDeal && cIdx >= prevLen;
      cardsRow.appendChild(createCardElement(card, animate));
    });

    const metaRow = document.createElement('div');
    metaRow.className = 'hand-meta-row';

    const ev = evaluateHand(hand.cards);
    const settled = round.phase === 'round_over' || hand.stood;
    const totalEl = document.createElement('span');
    totalEl.className = 'total-badge';
    if (ev.isBlackjack && !hand.isSplitHand) {
      totalEl.classList.add('total-badge--bj');
    } else if (ev.isBust) {
      totalEl.classList.add('total-badge--bust');
    }
    totalEl.textContent = formatHandTotal(ev, {
      settled,
      isSplitHand: hand.isSplitHand,
    });
    metaRow.appendChild(totalEl);

    if (settings.trainingMode === 'full') {
      const betEl = document.createElement('span');
      betEl.className = 'bet-badge';
      betEl.textContent = formatMoney(hand.bet);
      metaRow.appendChild(betEl);
    }

    if (hand.outcome) {
      const outEl = document.createElement('span');
      outEl.className = `outcome-pill outcome-pill--${hand.outcome}`;
      let label = OUTCOME_LABELS[hand.outcome] || hand.outcome;
      if (hand.profit > 0) {
        label += ` +${formatMoney(hand.profit)}`;
      } else if (hand.profit < 0 && hand.outcome !== 'push') {
        label += ` ${formatMoney(hand.profit)}`;
      }
      outEl.textContent = label;
      metaRow.appendChild(outEl);
    }

    box.append(cardsRow, metaRow);
    refs.playerHandsContainer.appendChild(box);
  });
}

function renderDock(refs, state, uiState) {
  const { round, settings } = state;
  const phase = round.phase;

  refs.dockIdle.classList.toggle('hidden', phase !== 'idle');
  refs.dockPlay.classList.toggle('hidden', phase !== 'player_turn');
  refs.dockDealer.classList.toggle('hidden', phase !== 'dealer_turn');
  refs.dockNext.classList.toggle('hidden', phase !== 'round_over' && phase !== 'fast_feedback');
  refs.dockBetting.classList.toggle('hidden', phase !== 'betting');

  if (phase === 'player_turn') {
    const opts = getHandOptions(state);
    refs.btnHit.disabled = !opts.canHit;
    refs.btnStand.disabled = !opts.canStand;
    refs.btnDouble.disabled = !opts.canDouble;
    refs.btnSplit.disabled = !opts.canSplit;
    refs.btnSurrender.classList.toggle('hidden', !settings.allowSurrender);
    refs.btnSurrender.disabled = !opts.canSurrender;
  }

  const minNeeded = settings.bettingMode ? MAIN_BET_CONFIG.minBet : DEFAULT_FLAT_BET;
  const lowFunds =
    settings.trainingMode === 'full' &&
    (phase === 'idle' || phase === 'round_over' || phase === 'betting') &&
    state.bankroll < minNeeded;

  refs.dockReloadBar.classList.toggle('hidden', !lowFunds);
  if (lowFunds) {
    refs.dockReloadMsg.textContent = `Solde insuffisant (${minNeeded} € requis pour rejouer)`;
  }

  refs.btnStartDeal.disabled =
    !settings.bettingMode && settings.trainingMode === 'full' && state.bankroll < DEFAULT_FLAT_BET;

  if (phase === 'round_over' || phase === 'fast_feedback') {
    const showBettingNext = settings.bettingMode && phase === 'round_over';
    refs.dockNextSimple.classList.toggle('hidden', showBettingNext);
    refs.dockNextBetting.classList.toggle('hidden', !showBettingNext);
    refs.btnNextHand.disabled =
      !settings.bettingMode && settings.trainingMode === 'full' && state.bankroll < DEFAULT_FLAT_BET;
    refs.btnRebetDeal.disabled =
      settings.bettingMode && state.bankroll < MAIN_BET_CONFIG.minBet;
  }

  if (phase === 'betting') {
    if (uiState.betError) {
      refs.betError.textContent = uiState.betError;
      refs.betError.classList.remove('hidden');
    } else {
      refs.betError.classList.add('hidden');
    }
  }
}

export function renderStrategyChart(refs, tab, allowSurrender) {
  refs.chartRulesSubtitle.textContent = `8 jeux · S17 · ENHC · Double 2 cartes · DAS · Abandon ${allowSurrender ? 'actif' : 'inactif'}`;

  let rows = STRATEGY_CHART_DATA.hardRows;
  if (tab === 'soft') rows = STRATEGY_CHART_DATA.softRows;
  if (tab === 'pair') rows = STRATEGY_CHART_DATA.pairRows;

  const table = document.createElement('table');
  table.className = 'strategy-table';

  const thead = document.createElement('thead');
  const headRow = document.createElement('tr');
  const corner = document.createElement('th');
  corner.textContent = tab === 'pair' ? 'Paire' : 'Main';
  headRow.appendChild(corner);

  for (const col of STRATEGY_CHART_DATA.columns) {
    const th = document.createElement('th');
    th.textContent = col;
    headRow.appendChild(th);
  }
  thead.appendChild(headRow);
  table.appendChild(thead);

  const tbody = document.createElement('tbody');
  for (const row of rows) {
    const tr = document.createElement('tr');
    const th = document.createElement('th');
    th.textContent = row.label;
    tr.appendChild(th);

    for (const rawCode of row.codes) {
      const td = document.createElement('td');
      const displayCode = rawCode === 'Rh' && !allowSurrender ? 'H' : rawCode;
      td.className = `cell-${displayCode}`;
      td.textContent = displayCode;
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);

  refs.chartTableWrap.innerHTML = '';
  refs.chartTableWrap.appendChild(table);

  const legendItems = [
    { cls: 'cell-H', text: 'H = Tirer' },
    { cls: 'cell-S', text: 'S = Rester' },
    { cls: 'cell-D', text: 'D/Dh = Doubler (sinon Tirer)' },
    { cls: 'cell-Ds', text: 'Ds = Doubler (sinon Rester)' },
    { cls: 'cell-P', text: 'P = Séparer' },
  ];
  if (allowSurrender) {
    legendItems.push({ cls: 'cell-Rh', text: 'Rh = Abandonner (sinon Tirer)' });
  }

  refs.chartLegend.innerHTML = legendItems
    .map(
      (item) =>
        `<span class="legend-item"><span class="legend-swatch ${item.cls}"></span>${item.text}</span>`,
    )
    .join('');
}

export function renderSideBetsPreview(refs) {
  const html = Object.values(SIDE_BETS_CONFIG)
    .map((cfg) => {
      const lines = Object.values(cfg.payouts)
        .map(
          (p) =>
            `<div class="payout-line"><span>${p.label}${p.code ? ` (${p.code})` : ''}</span><strong>${p.multiplier}:1</strong></div>`,
        )
        .join('');
      return `<div><div class="payout-group-title">${cfg.name}</div>${lines}</div>`;
    })
    .join('');
  refs.sidebetsPayoutPreview.innerHTML = html;
}

export function renderStatsModal(refs, state) {
  const { stats, bankroll, shoe } = state;
  const acc = getAccuracyPercent(stats);
  const remaining = Math.max(0, shoe.totalCards - shoe.dealtCount);
  const profitCls =
    stats.netProfit > 0
      ? 'stat-card-value--pos'
      : stats.netProfit < 0
        ? 'stat-card-value--neg'
        : '';
  const profitStr =
    stats.netProfit > 0 ? `+${formatMoney(stats.netProfit)}` : formatMoney(stats.netProfit);

  const cards = [
    { label: 'Banque virtuelle', value: formatMoney(bankroll), cls: 'stat-card-value--gold' },
    { label: 'Bilan net', value: profitStr, cls: profitCls },
    { label: 'Mains jouées', value: String(stats.handsPlayed), cls: '' },
    { label: 'Temps cumulé', value: formatDuration(stats.elapsedSeconds), cls: '' },
    {
      label: 'Taux de réussite',
      value: acc === null ? '—' : `${acc}%`,
      cls: acc !== null && acc >= 85 ? 'stat-card-value--pos' : '',
    },
    {
      label: 'Décisions justes',
      value: `${stats.decisionsCorrect} / ${stats.decisionsTotal}`,
      cls: '',
    },
    { label: 'Série en cours', value: String(stats.currentStreak), cls: '' },
    { label: 'Meilleure série', value: String(stats.bestStreak), cls: 'stat-card-value--gold' },
    { label: 'Cartes restantes', value: `${remaining} / ${shoe.totalCards}`, cls: '' },
    {
      label: 'Carte de coupe',
      value: shoe.cutReached ? 'Atteinte' : `${shoe.cutCardAt - shoe.dealtCount} avant coupe`,
      cls: shoe.cutReached ? 'stat-card-value--gold' : '',
    },
  ];

  refs.statsGrid.innerHTML = cards
    .map(
      (c) =>
        `<div class="stat-card"><div class="stat-card-label">${c.label}</div><div class="stat-card-value ${c.cls}">${c.value}</div></div>`,
    )
    .join('');
}
