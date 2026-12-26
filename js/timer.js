export function formatDuration(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds || 0));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export class SessionTimer {
  constructor({ initialSeconds = 0, onTick = () => {}, onPersist = () => {} } = {}) {
    this.elapsedMs = Math.max(0, initialSeconds) * 1000;
    this.onTick = onTick;
    this.onPersist = onPersist;
    this.intervalId = null;
    this.lastFrameMs = null;
    this.persistCounter = 0;

    this.handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        this.resume();
      } else {
        this.pauseAndPersist();
      }
    };

    this.handlePageHide = () => {
      this.pauseAndPersist();
    };
  }

  get elapsedSeconds() {
    return Math.floor(this.elapsedMs / 1000);
  }

  start() {
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    window.addEventListener('pagehide', this.handlePageHide);
    if (document.visibilityState === 'visible') {
      this.resume();
    }
    this.onTick(this.elapsedSeconds);
  }

  resume() {
    if (this.intervalId !== null) return;
    this.lastFrameMs = Date.now();
    this.intervalId = window.setInterval(() => {
      if (document.visibilityState !== 'visible') {
        this.pauseAndPersist();
        return;
      }
      const now = Date.now();
      const delta = Math.min(2000, Math.max(0, now - (this.lastFrameMs ?? now)));
      this.lastFrameMs = now;
      this.elapsedMs += delta;
      const secs = this.elapsedSeconds;
      this.onTick(secs);
      this.persistCounter += 1;
      if (this.persistCounter >= 5) {
        this.persistCounter = 0;
        this.onPersist(secs);
      }
    }, 1000);
  }

  pauseAndPersist() {
    if (this.intervalId !== null) {
      window.clearInterval(this.intervalId);
      this.intervalId = null;
    }
    this.lastFrameMs = null;
    this.onPersist(this.elapsedSeconds);
  }

  reset() {
    this.elapsedMs = 0;
    this.persistCounter = 0;
    this.lastFrameMs = document.visibilityState === 'visible' ? Date.now() : null;
    this.onTick(0);
    this.onPersist(0);
  }

  destroy() {
    this.pauseAndPersist();
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    window.removeEventListener('pagehide', this.handlePageHide);
  }
}
