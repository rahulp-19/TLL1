import { QUALITY_PRESETS } from '../core/PerformanceManager.js';

/**
 * MainMenu
 *
 * Dark-fantasy ASCII-styled Title & Main Menu overlay presented over
 * the live Greenwood Valley world. Supports New Game (Opening Cinematic),
 * Continue (from IndexedDB SaveSystem), Quick Explore, and Settings.
 */
export class MainMenu {
  /**
   * @param {object} deps
   * @param {HTMLElement} deps.uiRoot
   * @param {import('../core/PerformanceManager.js').PerformanceManager} deps.performanceManager
   * @param {import('../rendering/RenderPipeline.js').RenderPipeline} deps.renderPipeline
   * @param {import('./TouchControls.js').TouchControls} deps.touchControls
   */
  constructor(deps) {
    this.uiRoot = deps.uiRoot;
    this.performanceManager = deps.performanceManager;
    this.renderPipeline = deps.renderPipeline;
    this.touchControls = deps.touchControls;

    this.callbacks = {};
    this.isOpen = false;

    this.container = document.createElement('div');
    this.container.className = 'main-menu-overlay hidden';
    this.container.innerHTML = `
      <div class="menu-panel">
        <div class="menu-crest">✦</div>
        <h1 class="menu-logo">THE LAST LIGHT</h1>
        <p class="menu-tagline">Find the mother. Discover the truth. Defeat the darkness. Bring back the light.</p>

        <div class="menu-buttons">
          <button class="menu-btn menu-btn-primary" data-action="new-game" type="button">New Game (Story Intro)</button>
          <button class="menu-btn" data-action="continue" type="button" disabled>Continue</button>
          <button class="menu-btn" data-action="explore" type="button">Free Explore (Chapter 1)</button>
          <button class="menu-btn" data-action="toggle-settings" type="button">Settings</button>
        </div>

        <div class="menu-save-status" data-role="save-status">Checking saved progress...</div>

        <div class="menu-settings hidden" data-role="settings-panel">
          <div class="setting-row">
            <label for="menu-quality">ASCII Density</label>
            <select id="menu-quality" data-role="quality"></select>
          </div>
          <div class="setting-row">
            <label for="menu-palette">Palette</label>
            <select id="menu-palette" data-role="palette">
              <option value="ash">Ash &amp; Moss</option>
              <option value="monochrome">Black &amp; White</option>
              <option value="full">Full Color</option>
              <option value="amber">Amber Light</option>
              <option value="emerald">Emerald</option>
            </select>
          </div>
          <div class="setting-row">
            <label for="menu-touch">Mobile Touch HUD</label>
            <select id="menu-touch" data-role="touch">
              <option value="auto">Auto (Touch Devices)</option>
              <option value="on">Always On</option>
              <option value="off">Off</option>
            </select>
          </div>
          <div class="setting-row">
            <label for="menu-audio">Music &amp; Voice</label>
            <select id="menu-audio" data-role="audio">
              <option value="on" selected>Enabled</option>
              <option value="muted">Muted</option>
            </select>
          </div>
        </div>
      </div>
    `;

    this.continueBtn = this.container.querySelector('[data-action="continue"]');
    this.saveStatusEl = this.container.querySelector('[data-role="save-status"]');
    this.settingsPanel = this.container.querySelector('[data-role="settings-panel"]');
    this.qualitySelect = this.container.querySelector('[data-role="quality"]');
    this.paletteSelect = this.container.querySelector('[data-role="palette"]');
    this.touchSelect = this.container.querySelector('[data-role="touch"]');
    this.audioSelect = this.container.querySelector('[data-role="audio"]');

    for (const [key, preset] of Object.entries(QUALITY_PRESETS)) {
      const opt = document.createElement('option');
      opt.value = key;
      opt.textContent = preset.label;
      if (key === this.performanceManager.getPresetKey()) opt.selected = true;
      this.qualitySelect.appendChild(opt);
    }

    this.container.querySelector('[data-action="new-game"]').addEventListener('click', () => {
      this.callbacks.onNewGame?.();
    });
    this.continueBtn.addEventListener('click', () => {
      this.callbacks.onContinue?.();
    });
    this.container.querySelector('[data-action="explore"]').addEventListener('click', () => {
      this.callbacks.onExplore?.();
    });
    this.container.querySelector('[data-action="toggle-settings"]').addEventListener('click', () => {
      this.settingsPanel.classList.toggle('hidden');
    });

    this.qualitySelect.addEventListener('change', (e) => {
      this.performanceManager.setPreset(e.target.value);
      this.callbacks.onSettingsChanged?.();
    });
    this.paletteSelect.addEventListener('change', (e) => {
      this.renderPipeline.setColorMode(e.target.value);
      this.callbacks.onSettingsChanged?.();
    });
    this.touchSelect.addEventListener('change', (e) => {
      this.touchControls.setMode(e.target.value);
      this.callbacks.onSettingsChanged?.();
    });
    this.audioSelect.addEventListener('change', (e) => {
      this.callbacks.onAudioToggle?.(e.target.value === 'muted');
      this.callbacks.onSettingsChanged?.();
    });

    this.uiRoot.appendChild(this.container);
  }

  setCallbacks(callbacks) {
    this.callbacks = callbacks;
  }

  setSaveInfo(saveData) {
    if (saveData && saveData.introCompleted) {
      this.continueBtn.disabled = false;
      this.saveStatusEl.textContent = `Saved: Chapter ${saveData.chapterNumber} · ${saveData.regionId.replace(/_/g, ' ')}`;
    } else {
      this.continueBtn.disabled = true;
      this.saveStatusEl.textContent = 'No previous journey saved yet.';
    }
  }

  syncSettings(settings) {
    if (!settings) return;
    if (settings.quality) this.qualitySelect.value = settings.quality;
    if (settings.palette) this.paletteSelect.value = settings.palette;
    if (settings.touchHud) this.touchSelect.value = settings.touchHud;
    if (typeof settings.muted === 'boolean') {
      this.audioSelect.value = settings.muted ? 'muted' : 'on';
    }
  }

  open() {
    this.isOpen = true;
    this.container.classList.remove('hidden');
  }

  close() {
    this.isOpen = false;
    this.container.classList.add('hidden');
  }

  dispose() {
    this.container.remove();
  }
}
