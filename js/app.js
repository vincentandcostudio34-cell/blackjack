import {
  addChipToBet,
  applyRebet,
  clearAllBets,
  clearBetSpot,
  createInitialState,
  dealRound,
  isRoundInProgress,
  performPlayerAction,
  playDealerStep,
  prepareBettingPhase,
  reloadBankroll,
  resetSession,
  updateSettings,
} from './game.js';
import { clearState, loadState, saveState } from './storage.js';
import { SessionTimer, formatDuration } from './timer.js';
import {
  getDomRefs,
  renderApp,
  renderSideBetsPreview,
  renderStatsModal,
  renderStrategyChart,
} from './ui.js';

const DEALER_STEP_MS = 320;
const FAST_AUTO_ADVANCE_MS = 1150;
const INSTALL_DISMISSED_KEY = 'bj_install_dismissed_v1';

const refs = getDomRefs();
let state = loadState(createInitialState);
let deferredInstallPrompt = null;

function isStandaloneMode() {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

function getPlatform() {
  const ua = navigator.userAgent || '';
  const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  return { isIOS, isAndroid };
}

function isInstallDismissed() {
  try {
    return globalThis.localStorage?.getItem(INSTALL_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

function setInstallDismissed() {
  try {
    globalThis.localStorage?.setItem(INSTALL_DISMISSED_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

function renderInstallModal() {
  const body = document.getElementById('install-steps-body');
  const nativeBtn = document.getElementById('btn-install-native');
  if (!body || !nativeBtn) return;

  const { isIOS, isAndroid } = getPlatform();
  nativeBtn.classList.toggle('hidden', !deferredInstallPrompt);

  const iosBlock = `
    <div>
      <p class="install-group-title">Sur iPhone (Safari)</p>
      <ol class="install-steps">
        <li class="install-step"><span class="install-step-num">1</span><span>Appuyez sur l'icône <strong>Partager</strong> (carré avec flèche vers le haut).</span></li>
        <li class="install-step"><span class="install-step-num">2</span><span>Sélectionnez <strong>Sur l'écran d'accueil</strong>.</span></li>
        <li class="install-step"><span class="install-step-num">3</span><span>Appuyez sur <strong>Ajouter</strong> pour lancer en plein écran.</span></li>
      </ol>
    </div>
  `;

  const androidBlock = `
    <div>
      <p class="install-group-title">Sur Android (Chrome)</p>
      <ol class="install-steps">
        <li class="install-step"><span class="install-step-num">1</span><span>Appuyez sur le menu <strong>⋮</strong> en haut à droite.</span></li>
        <li class="install-step"><span class="install-step-num">2</span><span>Choisissez <strong>Installer l'application</strong> ou <strong>Ajouter à l'écran d'accueil</strong>.</span></li>
      </ol>
    </div>
  `;

  const whatsappTip = `
    <div class="install-tip">
      💡 <strong>Lien ouvert depuis WhatsApp ?</strong> Ouvrez d'abord la page dans <strong>Safari</strong> (iPhone) ou <strong>Chrome</strong> (Android) pour pouvoir l'installer.
    </div>
  `;

  if (isIOS) {
    body.innerHTML = iosBlock + whatsappTip;
  } else if (isAndroid) {
    body.innerHTML = androidBlock + whatsappTip;
  } else {
    body.innerHTML = iosBlock + androidBlock + whatsappTip;
  }
}

const uiState = {
  selectedSpot: 'main',
  betError: '',
  chartTab: 'hard',
  animateDeal: false,
  prevDealerCardCount: state.round.dealerCards.length,
  prevPlayerCardCounts: state.round.playerHands.map((h) => h.cards.length),
};

let dealerTimerId = null;
let fastAdvanceTimerId = null;

function cancelAsyncTimers() {
  if (dealerTimerId !== null) {
    window.clearTimeout(dealerTimerId);
    dealerTimerId = null;
  }
  if (fastAdvanceTimerId !== null) {
    window.clearTimeout(fastAdvanceTimerId);
    fastAdvanceTimerId = null;
  }
}

function capturePrevCounts() {
  uiState.prevDealerCardCount = state.round.dealerCards.length;
  uiState.prevPlayerCardCounts = state.round.playerHands.map((h) => h.cards.length);
}

function commit({ animate = false } = {}) {
  uiState.animateDeal = animate;
  renderApp(refs, state, uiState);
  capturePrevCounts();
  saveState(state);
}

function runDealerSequence() {
  cancelAsyncTimers();
  if (state.round.phase !== 'dealer_turn') return;

  const step = () => {
    const res = playDealerStep(state);
    commit({ animate: res.drew });
    if (!res.done && state.round.phase === 'dealer_turn') {
      dealerTimerId = window.setTimeout(step, DEALER_STEP_MS);
    } else {
      dealerTimerId = null;
    }
  };

  dealerTimerId = window.setTimeout(step, 260);
}

function handleStartDeal() {
  cancelAsyncTimers();
  uiState.betError = '';
  const prevCountsReset = () => {
    uiState.prevDealerCardCount = 0;
    uiState.prevPlayerCardCounts = [];
  };
  prevCountsReset();

  const res = dealRound(state);
  if (!res.ok) {
    uiState.betError = res.reason;
    commit({ animate: false });
    return;
  }
  commit({ animate: true });
  if (state.round.phase === 'dealer_turn') {
    runDealerSequence();
  }
}

function handlePlayerAction(action) {
  cancelAsyncTimers();
  const res = performPlayerAction(state, action);
  if (!res.ok) return;

  commit({ animate: !res.fastMode });

  if (res.fastMode && res.feedback?.isCorrect) {
    fastAdvanceTimerId = window.setTimeout(() => {
      fastAdvanceTimerId = null;
      if (state.round.phase === 'fast_feedback' && !isAnyModalOpen()) {
        handleStartDeal();
      }
    }, FAST_AUTO_ADVANCE_MS);
  } else if (state.round.phase === 'dealer_turn') {
    runDealerSequence();
  }
}

function handleNextHand() {
  cancelAsyncTimers();
  handleStartDeal();
}

function handleRebetAndDeal() {
  cancelAsyncTimers();
  uiState.betError = '';
  const rebetRes = applyRebet(state);
  if (!rebetRes.ok) {
    prepareBettingPhase(state);
    uiState.betError = rebetRes.reason;
    commit({ animate: false });
    return;
  }
  handleStartDeal();
}

function handleChangeBet() {
  cancelAsyncTimers();
  uiState.betError = '';
  prepareBettingPhase(state);
  commit({ animate: false });
}

function isAnyModalOpen() {
  return Boolean(document.querySelector('.modal:not(.hidden)'));
}

function openModal(id) {
  cancelFastAdvanceOnly();
  const modal = document.getElementById(id);
  if (!modal) return;
  if (id === 'modal-chart') {
    renderStrategyChart(refs, uiState.chartTab, state.settings.allowSurrender);
  } else if (id === 'modal-stats') {
    renderStatsModal(refs, state);
  } else if (id === 'modal-settings') {
    renderSideBetsPreview(refs);
    const installBtn = document.getElementById('btn-open-install');
    if (installBtn) installBtn.classList.toggle('hidden', isStandaloneMode());
  } else if (id === 'modal-install') {
    renderInstallModal();
  }
  modal.classList.remove('hidden');
}

function cancelFastAdvanceOnly() {
  if (fastAdvanceTimerId !== null) {
    window.clearTimeout(fastAdvanceTimerId);
    fastAdvanceTimerId = null;
  }
}

function closeModal(id) {
  const modal = document.getElementById(id);
  if (modal) modal.classList.add('hidden');
}

// Chronomètre actif uniquement au premier plan
const timer = new SessionTimer({
  initialSeconds: state.stats.elapsedSeconds,
  onTick: (secs) => {
    state.stats.elapsedSeconds = secs;
    refs.statTime.textContent = formatDuration(secs);
  },
  onPersist: (secs) => {
    state.stats.elapsedSeconds = secs;
    saveState(state);
  },
});

function wireEvents() {
  // Header modals
  document.getElementById('btn-open-chart').addEventListener('click', () => openModal('modal-chart'));
  document.getElementById('btn-open-settings').addEventListener('click', () => openModal('modal-settings'));
  document.getElementById('btn-open-stats').addEventListener('click', () => openModal('modal-stats'));
  document.getElementById('mini-stats-bar').addEventListener('click', () => openModal('modal-stats'));
  refs.bankrollBtn.addEventListener('click', () => {
    if (state.bankroll < 5) {
      openModal('modal-settings');
    } else {
      openModal('modal-stats');
    }
  });

  // Close buttons & backdrops
  document.querySelectorAll('[data-close-modal]').forEach((el) => {
    el.addEventListener('click', () => closeModal(el.getAttribute('data-close-modal')));
  });

  // Chart tabs
  document.querySelectorAll('[data-chart-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      uiState.chartTab = btn.getAttribute('data-chart-tab');
      document.querySelectorAll('[data-chart-tab]').forEach((b) => {
        b.classList.toggle('is-active', b === btn);
      });
      renderStrategyChart(refs, uiState.chartTab, state.settings.allowSurrender);
    });
  });

  // Gameplay buttons
  document.getElementById('btn-start-deal').addEventListener('click', handleStartDeal);
  refs.btnHit.addEventListener('click', () => handlePlayerAction('hit'));
  refs.btnStand.addEventListener('click', () => handlePlayerAction('stand'));
  refs.btnDouble.addEventListener('click', () => handlePlayerAction('double'));
  refs.btnSplit.addEventListener('click', () => handlePlayerAction('split'));
  refs.btnSurrender.addEventListener('click', () => handlePlayerAction('surrender'));
  document.getElementById('btn-next-hand').addEventListener('click', handleNextHand);
  document.getElementById('btn-rebet-deal').addEventListener('click', handleRebetAndDeal);
  document.getElementById('btn-change-bet').addEventListener('click', handleChangeBet);

  // Betting spots selection & individual clear
  document.querySelectorAll('[data-spot]').forEach((spotBtn) => {
    spotBtn.addEventListener('click', (event) => {
      const clearTarget = event.target.closest('[data-clear]');
      if (clearTarget) {
        event.stopPropagation();
        clearBetSpot(state, clearTarget.getAttribute('data-clear'));
        uiState.betError = '';
        commit({ animate: false });
        return;
      }
      uiState.selectedSpot = spotBtn.getAttribute('data-spot');
      uiState.betError = '';
      commit({ animate: false });
    });
  });

  // Chip buttons
  document.querySelectorAll('[data-chip]').forEach((chipBtn) => {
    chipBtn.addEventListener('click', () => {
      const value = Number(chipBtn.getAttribute('data-chip'));
      const res = addChipToBet(state, uiState.selectedSpot, value);
      uiState.betError = res.ok ? '' : res.reason;
      commit({ animate: false });
    });
  });

  document.getElementById('btn-clear-bets').addEventListener('click', () => {
    clearAllBets(state);
    uiState.betError = '';
    commit({ animate: false });
  });

  document.getElementById('btn-rebet').addEventListener('click', () => {
    const res = applyRebet(state);
    uiState.betError = res.ok ? '' : res.reason;
    commit({ animate: false });
  });

  document.getElementById('btn-deal-bet').addEventListener('click', handleStartDeal);

  const handleReload = () => {
    reloadBankroll(state);
    uiState.betError = '';
    commit({ animate: false });
  };
  refs.btnReloadInline.addEventListener('click', handleReload);
  document.getElementById('btn-reload-settings').addEventListener('click', handleReload);

  // Settings controls
  document.querySelectorAll('[data-training-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (isRoundInProgress(state)) return;
      cancelAsyncTimers();
      const mode = btn.getAttribute('data-training-mode');
      updateSettings(state, { trainingMode: mode });
      commit({ animate: false });
    });
  });

  refs.toggleSurrender.addEventListener('change', () => {
    updateSettings(state, { allowSurrender: refs.toggleSurrender.checked });
    commit({ animate: false });
  });

  refs.toggleBetting.addEventListener('change', () => {
    if (isRoundInProgress(state)) {
      refs.toggleBetting.checked = state.settings.bettingMode;
      return;
    }
    cancelAsyncTimers();
    updateSettings(state, { bettingMode: refs.toggleBetting.checked });
    uiState.selectedSpot = 'main';
    uiState.betError = '';
    commit({ animate: false });
  });

  // Installation PWA
  const openInstallBtn = document.getElementById('btn-open-install');
  if (openInstallBtn) {
    openInstallBtn.addEventListener('click', () => {
      closeModal('modal-settings');
      openModal('modal-install');
    });
  }

  const dismissInstallBtn = document.getElementById('btn-dismiss-install-forever');
  if (dismissInstallBtn) {
    dismissInstallBtn.addEventListener('click', () => {
      setInstallDismissed();
      closeModal('modal-install');
    });
  }

  const nativeInstallBtn = document.getElementById('btn-install-native');
  if (nativeInstallBtn) {
    nativeInstallBtn.addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      try {
        const choice = await deferredInstallPrompt.userChoice;
        if (choice?.outcome === 'accepted') {
          setInstallDismissed();
        }
      } catch {
        // ignore
      }
      deferredInstallPrompt = null;
      closeModal('modal-install');
    });
  }

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    const modal = document.getElementById('modal-install');
    if (modal && !modal.classList.contains('hidden')) {
      renderInstallModal();
    }
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    setInstallDismissed();
    closeModal('modal-install');
    const installBtn = document.getElementById('btn-open-install');
    if (installBtn) installBtn.classList.add('hidden');
  });

  // Reset confirmation
  document.getElementById('btn-open-reset').addEventListener('click', () => {
    closeModal('modal-settings');
    openModal('modal-reset');
  });

  document.getElementById('btn-confirm-reset').addEventListener('click', () => {
    cancelAsyncTimers();
    clearState();
    resetSession(state);
    timer.reset();
    uiState.selectedSpot = 'main';
    uiState.betError = '';
    uiState.prevDealerCardCount = 0;
    uiState.prevPlayerCardCounts = [];
    closeModal('modal-reset');
    commit({ animate: false });
  });

  // Raccourcis clavier (pratique sur ordinateur)
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      document.querySelectorAll('.modal:not(.hidden)').forEach((m) => m.classList.add('hidden'));
      return;
    }
    if (isAnyModalOpen()) return;
    const key = event.key.toLowerCase();
    if (state.round.phase === 'player_turn') {
      if (key === 'h') handlePlayerAction('hit');
      else if (key === 's') handlePlayerAction('stand');
      else if (key === 'd') handlePlayerAction('double');
      else if (key === 'p') handlePlayerAction('split');
      else if (key === 'r' && state.settings.allowSurrender) handlePlayerAction('surrender');
    } else if (key === ' ' || key === 'enter') {
      event.preventDefault();
      if (state.round.phase === 'idle') handleStartDeal();
      else if (state.round.phase === 'fast_feedback') handleNextHand();
      else if (state.round.phase === 'round_over') {
        if (state.settings.bettingMode) handleRebetAndDeal();
        else handleNextHand();
      } else if (state.round.phase === 'betting') {
        handleStartDeal();
      }
    }
  });
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Silencieux en local/file:// ou navigateur sans SW
    });
  });
}

function boot() {
  renderSideBetsPreview(refs);
  wireEvents();

  // Si l'app a été fermée pendant le tour du croupier, reprendre proprement
  renderApp(refs, state, uiState);
  capturePrevCounts();
  if (state.round.phase === 'dealer_turn') {
    runDealerSequence();
  }

  timer.start();
  registerServiceWorker();

  // Propose le guide d'installation une fois lors de la première visite hors mode PWA
  if (!isStandaloneMode() && !isInstallDismissed()) {
    window.setTimeout(() => {
      if (!isStandaloneMode() && !isInstallDismissed() && !isAnyModalOpen()) {
        openModal('modal-install');
      }
    }, 1200);
  }
}

boot();
