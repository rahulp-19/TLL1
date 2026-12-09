/**
 * PerformanceManager
 *
 * Manages graphics quality presets (Low, Medium, High, Ultra) controlling
 * ASCII matrix density, WebGL DPR cap, chunk horizon, shadow quality, and FPS.
 */

export const QUALITY_PRESETS = {
  low: {
    label: 'Low (Max Mobile FPS)',
    shadowsEnabled: false,
    shadowMapSize: 512,
    shadowInterval: 3,
    asciiCellHeight: 9,
    maxDpr: 0.75,
    chunkRadius: 1,
    grassScale: 0.48,
  },
  medium: {
    label: 'Medium (Smooth 60 FPS)',
    shadowsEnabled: true,
    shadowMapSize: 512,
    shadowInterval: 2,
    asciiCellHeight: 7,
    maxDpr: 0.9,
    chunkRadius: 1,
    grassScale: 0.7,
  },
  high: {
    label: 'High (Ultra-Fine)',
    shadowsEnabled: true,
    shadowMapSize: 1024,
    shadowInterval: 1,
    asciiCellHeight: 6,
    maxDpr: 1.1,
    chunkRadius: 2,
    grassScale: 0.88,
  },
  ultra: {
    label: 'Ultra (Micro Matrix)',
    shadowsEnabled: true,
    shadowMapSize: 1024,
    shadowInterval: 1,
    asciiCellHeight: 5,
    maxDpr: 1.35,
    chunkRadius: 2,
    grassScale: 1.0,
  },
};

export function isMobileDevice() {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches;
  const smallTouch =
    ('ontouchstart' in window || navigator.maxTouchPoints > 0) &&
    Math.min(window.innerWidth, window.innerHeight) <= 820;
  return Boolean(coarse || smallTouch || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent));
}

export function detectRecommendedPreset() {
  if (!isMobileDevice()) return 'medium';
  const cores = navigator.hardwareConcurrency || 4;
  const mem = navigator.deviceMemory || 4;
  return cores <= 4 || mem <= 4 ? 'low' : 'medium';
}

export class PerformanceManager {
  constructor(initialPreset = 'medium') {
    this.presetKey = QUALITY_PRESETS[initialPreset] ? initialPreset : 'medium';
    this.listeners = new Set();

    this.fps = 60;
    this.frameTimeMs = 16.67;
    this.adaptiveDprScale = 1.0;
    this._frameCount = 0;
    this._accumulatedTime = 0;
    this._lowFpsStreak = 0;
    this._highFpsStreak = 0;
  }

  getPreset() {
    return QUALITY_PRESETS[this.presetKey];
  }

  getPresetKey() {
    return this.presetKey;
  }

  getEffectiveMaxDpr() {
    return (QUALITY_PRESETS[this.presetKey].maxDpr || 1.0) * this.adaptiveDprScale;
  }

  setPreset(presetKey) {
    if (!QUALITY_PRESETS[presetKey] || presetKey === this.presetKey) {
      return;
    }
    this.presetKey = presetKey;
    this.adaptiveDprScale = 1.0;
    this._lowFpsStreak = 0;
    this._highFpsStreak = 0;
    const preset = this.getPreset();
    for (const listener of this.listeners) {
      listener(preset, presetKey);
    }
  }

  onPresetChange(callback) {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }

  update(deltaSeconds) {
    this._frameCount += 1;
    this._accumulatedTime += deltaSeconds;

    if (this._accumulatedTime >= 0.5) {
      this.fps = Math.round(this._frameCount / this._accumulatedTime);
      this.frameTimeMs = Number(((this._accumulatedTime / this._frameCount) * 1000).toFixed(1));
      this._frameCount = 0;
      this._accumulatedTime = 0;

      // Gentle adaptive resolution hysteresis for mobile devices (avoids per-frame resize churn)
      if (this.fps < 42 && this.adaptiveDprScale > 0.72) {
        this._lowFpsStreak += 1;
        this._highFpsStreak = 0;
        if (this._lowFpsStreak >= 4) {
          this._lowFpsStreak = 0;
          this.adaptiveDprScale = Math.max(0.72, Number((this.adaptiveDprScale - 0.14).toFixed(2)));
          for (const listener of this.listeners) {
            listener(this.getPreset(), this.presetKey);
          }
        }
      } else if (this.fps >= 56 && this.adaptiveDprScale < 1.0) {
        this._highFpsStreak += 1;
        this._lowFpsStreak = 0;
        if (this._highFpsStreak >= 8) {
          this._highFpsStreak = 0;
          this.adaptiveDprScale = Math.min(1.0, Number((this.adaptiveDprScale + 0.14).toFixed(2)));
          for (const listener of this.listeners) {
            listener(this.getPreset(), this.presetKey);
          }
        }
      } else {
        this._lowFpsStreak = 0;
        this._highFpsStreak = 0;
      }
    }
  }
}
