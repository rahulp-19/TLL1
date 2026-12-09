/**
 * TitleIntroReveal
 *
 * Plays an animated cinematic reveal of "THE LAST LIGHT" logo with expanding
 * light flare, glowing letter spacing animation, and subtitle fade-in whenever
 * the player starts from the home menu before entering the opening scene or world.
 */
export class TitleIntroReveal {
  /**
   * @param {HTMLElement} uiRoot
   * @param {import('../audio/AudioManager.js').AudioManager} audioManager
   */
  constructor(uiRoot, audioManager) {
    this.uiRoot = uiRoot;
    this.audioManager = audioManager;
    this.active = false;
    this._timer = null;
    this._onComplete = null;

    this.container = document.createElement('div');
    this.container.className = 'title-reveal-overlay hidden';
    this.container.innerHTML = `
      <div class="title-reveal-backdrop"></div>
      <div class="title-reveal-content">
        <div class="title-reveal-flare"></div>
        <div class="title-reveal-crest">✦</div>
        <h1 class="title-reveal-logo">THE LAST LIGHT</h1>
        <div class="title-reveal-line"></div>
        <p class="title-reveal-sub">Find the mother. Discover the truth. Bring back the light.</p>
      </div>
    `;

    this._onSkip = () => {
      if (this.active) this.finish();
    };
    this.container.addEventListener('click', this._onSkip);
    this.uiRoot.appendChild(this.container);
  }

  play(onComplete) {
    if (this.active) return;
    this.active = true;
    this._onComplete = onComplete;

    // Reset CSS animation cleanly without synchronous forced reflow
    this.container.classList.remove('hidden', 'fade-out', 'playing');
    requestAnimationFrame(() => {
      if (this.active) this.container.classList.add('playing');
    });

    this.audioManager?.playTitleSwell();

    this._timer = setTimeout(() => {
      this.container.classList.add('fade-out');
      this._timer = setTimeout(() => {
        this.finish();
      }, 650);
    }, 3300);
  }

  finish() {
    if (!this.active) return;
    this.active = false;
    if (this._timer) {
      clearTimeout(this._timer);
      this._timer = null;
    }
    this.container.classList.remove('playing', 'fade-out');
    this.container.classList.add('hidden');
    const cb = this._onComplete;
    this._onComplete = null;
    cb?.();
  }

  dispose() {
    if (this._timer) clearTimeout(this._timer);
    this.container.removeEventListener('click', this._onSkip);
    this.container.remove();
  }
}
