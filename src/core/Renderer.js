import * as THREE from 'three';

/**
 * Renderer
 *
 * Encapsulates an offscreen Three.js WebGLRenderer sized at full display
 * resolution for crisp 3D foliage/grass (Pass 1) and also renders the
 * compact offscreen target for the pure-JS ASCII Hero & Ruins pass (Pass 2).
 */
export class Renderer {
  /**
   * @param {import('./PerformanceManager.js').PerformanceManager} performanceManager
   */
  constructor(performanceManager) {
    this.performanceManager = performanceManager;

    this.offscreenCanvas = document.createElement('canvas');

    this.webgl = new THREE.WebGLRenderer({
      canvas: this.offscreenCanvas,
      antialias: false,
      powerPreference: 'high-performance',
      stencil: false,
      depth: true,
      preserveDrawingBuffer: false,
    });

    this.webgl.outputColorSpace = THREE.SRGBColorSpace;
    this.webgl.toneMapping = THREE.ACESFilmicToneMapping;
    this.webgl.toneMappingExposure = 1.18;
    // Manual shadow map updates so Pass 2 ASCII render never re-renders the shadow map
    this.webgl.shadowMap.autoUpdate = false;

    this.applyQualityPreset(this.performanceManager.getPreset());
    this.resize(window.innerWidth, window.innerHeight);

    this._unsubscribe = this.performanceManager.onPresetChange((nextPreset) => {
      this.applyQualityPreset(nextPreset);
      this.resize(window.innerWidth, window.innerHeight);
    });
  }

  applyQualityPreset(preset) {
    this.webgl.shadowMap.enabled = preset.shadowsEnabled;
    this.webgl.shadowMap.type = THREE.BasicShadowMap;
    if (preset.shadowsEnabled) {
      this.webgl.shadowMap.needsUpdate = true;
    }
  }

  resize(width, height) {
    const safeW = Math.max(1, width);
    const safeH = Math.max(1, height);
    const presetDpr = this.performanceManager.getEffectiveMaxDpr();
    const dpr = Math.min(window.devicePixelRatio || 1, presetDpr);
    this.webgl.setPixelRatio(dpr);
    this.webgl.setSize(safeW, safeH, false);
  }

  getInstance() {
    return this.webgl;
  }

  getCanvas() {
    return this.offscreenCanvas;
  }

  dispose() {
    this._unsubscribe?.();
    this.webgl.dispose();
  }
}
