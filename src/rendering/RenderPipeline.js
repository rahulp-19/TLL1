import { AsciiRenderer } from './AsciiRenderer.js';

/**
 * RenderPipeline
 *
 * Connects the semi-3D scene to the shader-free 2-pass Hybrid AsciiRenderer.
 */
export class RenderPipeline {
  /**
   * @param {HTMLCanvasElement} displayCanvas
   * @param {import('../core/Renderer.js').Renderer} renderer
   * @param {import('../core/PerformanceManager.js').PerformanceManager} performanceManager
   */
  constructor(displayCanvas, renderer, performanceManager) {
    this.renderer = renderer;
    this.performanceManager = performanceManager;
    this.asciiRenderer = new AsciiRenderer(
      displayCanvas,
      renderer,
      performanceManager
    );

    this._unsubscribe = this.performanceManager.onPresetChange(() => {
      this.resize(window.innerWidth, window.innerHeight);
    });
  }

  resize(width, height) {
    this.renderer.resize(width, height);
    this.asciiRenderer.resize(width, height);
  }

  setColorMode(mode) {
    this.asciiRenderer.setColorMode(mode);
  }

  setCharSet(charSetKey) {
    this.asciiRenderer.setCharSet(charSetKey);
  }

  render(scene, camera, worldRefs) {
    this.asciiRenderer.render(scene, camera, worldRefs);
  }

  getModeLabel() {
    return `Hybrid ASCII (${this.asciiRenderer.getGridInfo()})`;
  }

  dispose() {
    this._unsubscribe?.();
    this.asciiRenderer.dispose();
  }
}
