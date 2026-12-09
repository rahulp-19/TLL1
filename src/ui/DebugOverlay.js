import { QUALITY_PRESETS, isMobileDevice } from '../core/PerformanceManager.js';

/**
 * DebugOverlay
 *
 * Diagnostic HUD showing FPS, ASCII grid size, quality/palette/glyph controls,
 * and PC keyboard/mouse control hints. Automatically collapses into a compact FPS
 * pill on mobile/compact screens and hides PC key hints when Touch HUD is active.
 */
export class DebugOverlay {
  /**
   * @param {HTMLElement} uiRoot
   * @param {import('../core/PerformanceManager.js').PerformanceManager} performanceManager
   * @param {import('../rendering/RenderPipeline.js').RenderPipeline} renderPipeline
   */
  constructor(uiRoot, performanceManager, renderPipeline) {
    this.uiRoot = uiRoot;
    this.performanceManager = performanceManager;
    this.renderPipeline = renderPipeline;

    const compactViewport =
      isMobileDevice() || window.innerWidth <= 960 || window.innerHeight <= 540;
    this._collapsed = compactViewport;

    this.container = document.createElement('div');
    this.container.className = 'phase1-hud';

    this.container.innerHTML = `
      <div class="hud-top-row">
        <div class="hud-telemetry ${this._collapsed ? 'collapsed' : ''}" data-role="telemetry">
          <button class="hud-pill-toggle" data-role="toggle-panel" type="button" aria-label="Toggle Graphics HUD">
            <span><strong data-role="fps-chip">60</strong> FPS</span>
            <span data-role="chevron">${this._collapsed ? '▾' : '▴'}</span>
          </button>
          <div class="hud-telemetry-body" data-role="telemetry-body">
            <div class="hud-stat"><span class="label">FPS</span> <span data-role="fps">60</span></div>
            <div class="hud-stat"><span class="label">Frame</span> <span data-role="frametime">16.7 ms</span></div>
            <div class="hud-stat"><span class="label">Grid</span> <span data-role="pipeline"></span></div>
            <div class="hud-controls">
              <label for="quality-select">Density</label>
              <select id="quality-select" data-role="quality"></select>
            </div>
            <div class="hud-controls">
              <label for="color-select">Palette</label>
              <select id="color-select" data-role="color">
                <option value="ash" selected>Ash &amp; Moss</option>
                <option value="monochrome">Black &amp; White</option>
                <option value="full">Full Color</option>
                <option value="amber">Amber Light</option>
                <option value="emerald">Emerald</option>
              </select>
            </div>
            <div class="hud-controls">
              <label for="glyph-select">Glyphs</label>
              <select id="glyph-select" data-role="glyph">
                <option value="matrix" selected>Matrix</option>
                <option value="classic">Classic</option>
                <option value="bold">Bold</option>
              </select>
            </div>
          </div>
        </div>
      </div>
      <div class="hud-controls-hint" data-role="pc-hints">
        <span><strong>WASD / Arrows</strong> Move</span>
        <span><strong>Shift</strong> Sprint</span>
        <span><strong>Space</strong> Jump</span>
        <span><strong>F</strong> Interact</span>
        <span><strong>Q / E / Drag</strong> Camera</span>
        <span><strong>J</strong> Journal</span>
      </div>
    `;

    this.telemetryEl = this.container.querySelector('[data-role="telemetry"]');
    this.toggleBtn = this.container.querySelector('[data-role="toggle-panel"]');
    this.chevronEl = this.container.querySelector('[data-role="chevron"]');
    this.fpsChipEl = this.container.querySelector('[data-role="fps-chip"]');
    this.fpsEl = this.container.querySelector('[data-role="fps"]');
    this.frameTimeEl = this.container.querySelector('[data-role="frametime"]');
    this.pipelineEl = this.container.querySelector('[data-role="pipeline"]');
    this.pcHintsEl = this.container.querySelector('[data-role="pc-hints"]');
    this.qualitySelect = this.container.querySelector('[data-role="quality"]');
    this.colorSelect = this.container.querySelector('[data-role="color"]');
    this.glyphSelect = this.container.querySelector('[data-role="glyph"]');

    for (const [key, preset] of Object.entries(QUALITY_PRESETS)) {
      const option = document.createElement('option');
      option.value = key;
      option.textContent = preset.label;
      if (key === this.performanceManager.getPresetKey()) {
        option.selected = true;
      }
      this.qualitySelect.appendChild(option);
    }

    this._onTogglePanel = () => {
      this._collapsed = !this._collapsed;
      this.telemetryEl.classList.toggle('collapsed', this._collapsed);
      this.chevronEl.textContent = this._collapsed ? '▾' : '▴';
    };
    this._onQualityChange = (event) => {
      this.performanceManager.setPreset(event.target.value);
    };
    this._onColorChange = (event) => {
      this.renderPipeline.setColorMode(event.target.value);
    };
    this._onGlyphChange = (event) => {
      this.renderPipeline.setCharSet(event.target.value);
    };

    this.toggleBtn.addEventListener('click', this._onTogglePanel);
    this.qualitySelect.addEventListener('change', this._onQualityChange);
    this.colorSelect.addEventListener('change', this._onColorChange);
    this.glyphSelect.addEventListener('change', this._onGlyphChange);

    this._lastFpsText = '';
    this._lastFrameMsText = '';
    this._lastModeText = '';

    this.uiRoot.appendChild(this.container);
    this.update();
  }

  setTouchActive(touchActive) {
    this.pcHintsEl?.classList.toggle('hidden', Boolean(touchActive));
  }

  syncControls(quality, palette, glyphs) {
    if (quality) this.qualitySelect.value = quality;
    if (palette) this.colorSelect.value = palette;
    if (glyphs) this.glyphSelect.value = glyphs;
  }

  update() {
    const fpsText = String(this.performanceManager.fps);
    if (fpsText !== this._lastFpsText) {
      this._lastFpsText = fpsText;
      this.fpsEl.textContent = fpsText;
      this.fpsChipEl.textContent = fpsText;
    }

    const frameMsText = `${this.performanceManager.frameTimeMs} ms`;
    if (frameMsText !== this._lastFrameMsText) {
      this._lastFrameMsText = frameMsText;
      this.frameTimeEl.textContent = frameMsText;
    }

    const modeText = this.renderPipeline.getModeLabel();
    if (modeText !== this._lastModeText) {
      this._lastModeText = modeText;
      this.pipelineEl.textContent = modeText;
    }
  }

  dispose() {
    this.toggleBtn.removeEventListener('click', this._onTogglePanel);
    this.qualitySelect.removeEventListener('change', this._onQualityChange);
    this.colorSelect.removeEventListener('change', this._onColorChange);
    this.glyphSelect.removeEventListener('change', this._onGlyphChange);
    this.container.remove();
  }
}
