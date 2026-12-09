import * as THREE from 'three';

/**
 * AsciiRenderer
 *
 * High-FPS Pure JavaScript + HTML5 2D Canvas hybrid renderer (ZERO custom GLSL shaders):
 * - Stacks the WebGL backdrop canvas directly behind #game-canvas so Pass 1 foliage/earth
 *   composites in GPU hardware with ZERO per-frame ctx.drawImage(webglCanvas) copy!
 * - Runs Pass 2 first into a compact matrix target and reads pixels via WebGL2
 *   double-buffered PBO async readback (zero GPU->CPU pipeline stall on mobile/laptop).
 * - Uses precomputed quantized palette strings, cached font metrics, flat mesh lists,
 *   and horizontal run-length batching for zero GC churn and 60 FPS smoothness.
 */

export const ASCII_CHAR_SETS = {
  matrix: ' .,:;+=*x#%@',
  classic: ' .:-=+*#%@',
  bold: ' .:+*#%@MW',
};

function buildRgbLut() {
  const lut = new Array(512);
  const steps = [0, 36, 72, 108, 144, 180, 218, 255];
  for (let r = 0; r < 8; r++) {
    for (let g = 0; g < 8; g++) {
      for (let b = 0; b < 8; b++) {
        lut[(r << 6) | (g << 3) | b] = `rgb(${steps[r]},${steps[g]},${steps[b]})`;
      }
    }
  }
  return lut;
}

function buildShadeLuts() {
  const mono = new Array(32);
  const amber = new Array(32);
  const emerald = new Array(32);
  for (let i = 0; i < 32; i++) {
    const v = Math.min(255, Math.round((i / 31) * 255));
    mono[i] = `rgb(${v},${v},${v})`;
    amber[i] = `rgb(${v},${Math.round(v * 0.74)},${Math.round(v * 0.25)})`;
    emerald[i] = `rgb(${Math.round(v * 0.32)},${v},${Math.round(v * 0.56)})`;
  }
  return { mono, amber, emerald };
}

const RGB_LUT = buildRgbLut();
const SHADE_LUTS = buildShadeLuts();

export class AsciiRenderer {
  /**
   * @param {HTMLCanvasElement} displayCanvas
   * @param {import('../core/Renderer.js').Renderer} renderer
   * @param {import('../core/PerformanceManager.js').PerformanceManager} performanceManager
   */
  constructor(displayCanvas, renderer, performanceManager) {
    this.displayCanvas = displayCanvas;
    this.renderer = renderer;
    this.webglRenderer = renderer.getInstance();
    this.webglCanvas = renderer.getCanvas();
    this.performanceManager = performanceManager;

    this._usesCompositorLayer = Boolean(displayCanvas.parentElement);
    if (this._usesCompositorLayer) {
      this.webglCanvas.className = 'webgl-backdrop-canvas';
      if (this.webglCanvas.parentElement !== displayCanvas.parentElement) {
        displayCanvas.parentElement.insertBefore(this.webglCanvas, displayCanvas);
      }
      this.ctx = displayCanvas.getContext('2d', { alpha: true });
    } else {
      this.ctx = displayCanvas.getContext('2d', { alpha: false });
    }

    this.charSet = ASCII_CHAR_SETS.matrix;
    this.colorMode = 'ash';
    this.cellHeight = performanceManager.getPreset().asciiCellHeight;
    this.cellWidth = Math.max(3, Math.round(this.cellHeight * 0.65));

    this.cols = 160;
    this.rows = 90;
    this.dpr = 1;
    this._frameIdx = 0;

    this.renderTarget = null;
    this.pixelBuffer = null;
    this._lumGrid = null;

    // WebGL2 double-buffered async PBO state (eliminates readPixels stall)
    const gl = this.webglRenderer.getContext();
    this._isWebGL2 =
      typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
    this._pbos = [null, null];
    this._pboSyncs = [null, null];
    this._pboWriteIdx = 0;
    this._hasPboFrame = false;

    // Cached font metrics (recomputed only on resize, never per-frame)
    this._fontString = '';
    this._measuredAdvance = 6;
    this._scaleX = 1;

    // Reusable buffers for emissive glow runs (zero per-frame heap object allocations)
    this._glowCount = 0;
    this._glowX = new Float32Array(2048);
    this._glowY = new Float32Array(2048);
    this._glowText = new Array(2048);
    this._glowStyle = new Array(2048);

    // Cached flat mesh lists per root Group to avoid recursive .traverse() 4x per frame
    this._meshCache = new WeakMap();

    this.blackDepthMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      fog: false,
      side: THREE.DoubleSide,
    });

    this._gammaLut = new Uint8Array(256);
    this._charLut = new Array(256);
    this._buildGammaLut();
    this._rebuildCharLut();

    this.resize(window.innerWidth, window.innerHeight);
  }

  _buildGammaLut() {
    for (let i = 0; i < 256; i++) {
      const linear = i / 255;
      const srgb = Math.pow(linear, 1 / 2.2);
      this._gammaLut[i] = Math.min(255, Math.round(srgb * 255 * 1.15));
    }
  }

  _rebuildCharLut() {
    const chars = this.charSet;
    const maxIdx = chars.length - 1;
    for (let i = 0; i < 256; i++) {
      if (i < 14) {
        this._charLut[i] = ' ';
        continue;
      }
      const norm = Math.pow((i - 14) / 241, 0.82);
      const idx = Math.min(maxIdx, 1 + Math.floor(norm * (maxIdx - 0.01)));
      this._charLut[i] = chars[idx];
    }
  }

  setCharSet(key) {
    if (ASCII_CHAR_SETS[key]) {
      this.charSet = ASCII_CHAR_SETS[key];
      this._rebuildCharLut();
    }
  }

  setColorMode(mode) {
    this.colorMode = mode;
  }

  _disposePbos() {
    if (!this._isWebGL2) return;
    const gl = this.webglRenderer.getContext();
    for (let i = 0; i < 2; i++) {
      if (this._pboSyncs[i]) {
        gl.deleteSync(this._pboSyncs[i]);
        this._pboSyncs[i] = null;
      }
      if (this._pbos[i]) {
        gl.deleteBuffer(this._pbos[i]);
        this._pbos[i] = null;
      }
    }
    this._hasPboFrame = false;
    this._pboWriteIdx = 0;
  }

  _initPbos(byteLength) {
    this._disposePbos();
    if (!this._isWebGL2) return;
    const gl = this.webglRenderer.getContext();
    for (let i = 0; i < 2; i++) {
      const pbo = gl.createBuffer();
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo);
      gl.bufferData(gl.PIXEL_PACK_BUFFER, byteLength, gl.STREAM_READ);
      this._pbos[i] = pbo;
    }
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  }

  resize(viewportWidth, viewportHeight) {
    const safeW = Math.max(1, viewportWidth);
    const safeH = Math.max(1, viewportHeight);

    const preset = this.performanceManager.getPreset();
    this.cellHeight = preset.asciiCellHeight;
    this.cellWidth = Math.max(3, Math.round(this.cellHeight * 0.65));

    this.dpr = Math.min(window.devicePixelRatio || 1, this.performanceManager.getEffectiveMaxDpr());
    this.displayCanvas.width = Math.floor(safeW * this.dpr);
    this.displayCanvas.height = Math.floor(safeH * this.dpr);

    this.cols = Math.max(48, Math.floor(safeW / this.cellWidth));
    this.rows = Math.max(28, Math.floor(safeH / this.cellHeight));

    if (this.renderTarget) {
      this.renderTarget.dispose();
    }

    this.renderTarget = new THREE.WebGLRenderTarget(this.cols, this.rows, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.NearestFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      depthBuffer: true,
      stencilBuffer: false,
    });

    const byteLength = this.cols * this.rows * 4;
    this.pixelBuffer = new Uint8Array(byteLength);
    this._lumGrid = new Uint8Array(this.cols * this.rows);
    this._initPbos(byteLength);

    // Cache Canvas2D font & horizontal stretch ratio once per resize
    if (this.ctx) {
      const fontSize = Math.max(5, Math.round(this.cellHeight * 1.15));
      this._fontString = `700 ${fontSize}px "Cascadia Mono", "Consolas", "Courier New", monospace`;
      this.ctx.font = this._fontString;
      this._measuredAdvance = this.ctx.measureText('M').width || this.cellWidth;
      this._scaleX = this.cellWidth / this._measuredAdvance;
    }
  }

  _collectGroupMeshes(group) {
    const list = [];
    const stack = [group];
    while (stack.length > 0) {
      const node = stack.pop();
      if (node.isMesh) {
        if (!node.userData._origMat) {
          node.userData._origMat = node.material;
        }
        list.push(node);
      }
      const children = node.children;
      for (let i = children.length - 1; i >= 0; i--) {
        stack.push(children[i]);
      }
    }
    return list;
  }

  _getGroupMeshes(group) {
    const version = group.userData._meshVersion || 0;
    const childLen = group.children.length;
    let cached = this._meshCache.get(group);
    if (!cached || cached.childLen !== childLen || cached.version !== version) {
      cached = {
        childLen,
        version,
        list: this._collectGroupMeshes(group),
      };
      this._meshCache.set(group, cached);
    }
    return cached.list;
  }

  _setGroupBlackOcclusion(group, enabled) {
    if (!group) return;
    const list = this._getGroupMeshes(group);
    const blackMat = this.blackDepthMat;
    for (let i = 0, len = list.length; i < len; i++) {
      const mesh = list[i];
      mesh.material = enabled ? blackMat : mesh.userData._origMat;
    }
  }

  _readPass2PixelsNonBlocking() {
    if (!this._isWebGL2 || !this._pbos[0]) {
      this.webglRenderer.readRenderTargetPixels(
        this.renderTarget,
        0,
        0,
        this.cols,
        this.rows,
        this.pixelBuffer
      );
      return;
    }

    const gl = this.webglRenderer.getContext();
    const writeIdx = this._pboWriteIdx;
    const readIdx = 1 - writeIdx;

    // 1. Pull completed previous frame's PBO if GPU has finished (non-blocking timeout=0)
    const readSync = this._pboSyncs[readIdx];
    if (readSync) {
      const status = gl.clientWaitSync(readSync, 0, 0);
      if (status === gl.ALREADY_SIGNALED || status === gl.CONDITION_SATISFIED) {
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this._pbos[readIdx]);
        gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, this.pixelBuffer);
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
        gl.deleteSync(readSync);
        this._pboSyncs[readIdx] = null;
        this._hasPboFrame = true;
      }
    }

    // 2. Enqueue async GPU->PBO readPixels for current frame (zero pipeline block)
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this._pbos[writeIdx]);
    gl.readPixels(0, 0, this.cols, this.rows, gl.RGBA, gl.UNSIGNED_BYTE, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);

    if (this._pboSyncs[writeIdx]) {
      gl.deleteSync(this._pboSyncs[writeIdx]);
    }
    this._pboSyncs[writeIdx] = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    this._pboWriteIdx = readIdx;

    // Only on Frame 0 before first PBO finishes, do a synchronous read so screen isn't blank
    if (!this._hasPboFrame) {
      this.webglRenderer.readRenderTargetPixels(
        this.renderTarget,
        0,
        0,
        this.cols,
        this.rows,
        this.pixelBuffer
      );
    }
  }

  /**
   * @param {THREE.Scene} scene
   * @param {THREE.Camera} camera
   * @param {{ terrain: any, environmentProps: any, hero: any }} worldRefs
   */
  render(scene, camera, worldRefs) {
    if (!this.renderTarget || !this.pixelBuffer || !this._lumGrid || !this.ctx) return;

    this._frameIdx += 1;
    const { terrain, environmentProps, hero } = worldRefs;
    const heroGroup = hero?.getGroup();
    const structuresGroup = environmentProps?.getStructuresGroup();
    const preset = this.performanceManager.getPreset();

    // ------------------------------------------------------------------
    // PASS 2 FIRST: Compact ASCII matrix pass for Hero & Stone Architecture
    // Shadows do NOT update during Pass 2 -> saves 50% shadow-map GPU cost.
    // ------------------------------------------------------------------
    this._setGroupBlackOcclusion(heroGroup, false);
    this._setGroupBlackOcclusion(structuresGroup, false);
    terrain?.setOcclusionMaterial(this.blackDepthMat);
    environmentProps?.setFoliageOcclusion(this.blackDepthMat);

    this.webglRenderer.setRenderTarget(this.renderTarget);
    this.webglRenderer.render(scene, camera);
    this._readPass2PixelsNonBlocking();
    this.webglRenderer.setRenderTarget(null);

    terrain?.setOcclusionMaterial(null);
    environmentProps?.setFoliageOcclusion(null);

    // ------------------------------------------------------------------
    // PASS 1 SECOND: Full-res foliage, grass, stream, particles onto WebGL canvas
    // Submitted asynchronously while CPU draws the ASCII glyphs over #game-canvas!
    // ------------------------------------------------------------------
    this._setGroupBlackOcclusion(heroGroup, true);
    this._setGroupBlackOcclusion(structuresGroup, true);

    if (preset.shadowsEnabled && this._frameIdx % (preset.shadowInterval || 1) === 0) {
      this.webglRenderer.shadowMap.needsUpdate = true;
    }

    this.webglRenderer.render(scene, camera);

    this._setGroupBlackOcclusion(heroGroup, false);
    this._setGroupBlackOcclusion(structuresGroup, false);

    // ------------------------------------------------------------------
    // COMPOSITE & DRAW ASCII GLYPHS ON TRANSPARENT #game-canvas
    // ------------------------------------------------------------------
    const ctx = this.ctx;
    const cssWidth = this.displayCanvas.width / this.dpr;
    const cssHeight = this.displayCanvas.height / this.dpr;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (this._usesCompositorLayer) {
      ctx.clearRect(0, 0, cssWidth, cssHeight);
    } else {
      ctx.drawImage(this.webglCanvas, 0, 0, cssWidth, cssHeight);
    }

    const cols = this.cols;
    const rows = this.rows;
    const pixels = this.pixelBuffer;
    const gammaLut = this._gammaLut;
    const lumGrid = this._lumGrid;

    for (let row = 0; row < rows; row++) {
      const srcRow = rows - 1 - row;
      const srcRowOffset = srcRow * cols * 4;
      const dstRowOffset = row * cols;

      for (let col = 0; col < cols; col++) {
        const idx = srcRowOffset + col * 4;
        const r = gammaLut[pixels[idx]];
        const g = gammaLut[pixels[idx + 1]];
        const b = gammaLut[pixels[idx + 2]];
        lumGrid[dstRowOffset + col] = (0.299 * r + 0.587 * g + 0.114 * b) | 0;
      }
    }

    ctx.font = this._fontString;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.scale(this._scaleX, 1);

    const measuredAdvance = this._measuredAdvance;
    const charLut = this._charLut;
    const cellH = this.cellHeight;
    const mode = this.colorMode;
    const isAsh = mode === 'ash';
    const isColor = isAsh || mode === 'full';
    const shadeLut =
      mode === 'monochrome'
        ? SHADE_LUTS.mono
        : mode === 'amber'
          ? SHADE_LUTS.amber
          : SHADE_LUTS.emerald;

    let glowCount = 0;
    const maxGlow = this._glowText.length;
    let lastStyle = '';

    for (let row = 0; row < rows; row++) {
      const srcRow = rows - 1 - row;
      const srcRowOffset = srcRow * cols * 4;
      const lumRowOffset = row * cols;
      const upLumOffset = row > 0 ? (row - 1) * cols : lumRowOffset;
      const drawY = row * cellH;

      let runStyle = '';
      let runStartCol = 0;
      let runText = '';

      let gRunStyle = '';
      let gRunStartCol = 0;
      let gRunText = '';

      for (let col = 0; col < cols; col++) {
        const lum = lumGrid[lumRowOffset + col];
        if (lum < 14) {
          if (runText.length > 0) {
            if (runStyle !== lastStyle) {
              ctx.fillStyle = runStyle;
              lastStyle = runStyle;
            }
            ctx.fillText(runText, runStartCol * measuredAdvance, drawY);
            runText = '';
            runStyle = '';
          }
          if (gRunText.length > 0 && glowCount < maxGlow) {
            this._glowX[glowCount] = gRunStartCol * measuredAdvance + 1.1;
            this._glowY[glowCount] = drawY;
            this._glowText[glowCount] = gRunText;
            this._glowStyle[glowCount] = gRunStyle;
            glowCount++;
            gRunText = '';
            gRunStyle = '';
          }
          continue;
        }

        const leftLum = col > 0 ? lumGrid[lumRowOffset + col - 1] : lum;
        const upLum = lumGrid[upLumOffset + col];
        const edge = Math.abs(lum - leftLum) + Math.abs(lum - upLum);
        const edgeBoost = edge > 20 ? Math.min(100, ((edge - 20) * 0.8) | 0) : 0;
        const effectiveLum = Math.min(255, lum + edgeBoost);

        const ch = charLut[effectiveLum];
        if (ch === ' ') continue;

        let style;
        if (isColor) {
          const idx = srcRowOffset + col * 4;
          const r = gammaLut[pixels[idx]];
          const g = gammaLut[pixels[idx + 1]];
          const b = gammaLut[pixels[idx + 2]];
          const mixR = isAsh ? r * 0.65 + lum * 0.35 : r;
          const mixG = isAsh ? g * 0.65 + lum * 0.35 : g;
          const mixB = isAsh ? b * 0.72 + lum * 0.28 : b;
          const r3 = Math.min(7, ((mixR + edgeBoost * 0.85 + 22) | 0) >> 5);
          const g3 = Math.min(7, ((mixG + edgeBoost * 0.85 + 24) | 0) >> 5);
          const b3 = Math.min(7, ((mixB + edgeBoost * 0.9 + 26) | 0) >> 5);
          style = RGB_LUT[(r3 << 6) | (g3 << 3) | b3];
        } else {
          const idx5 = Math.min(31, (effectiveLum + 24) >> 3);
          style = shadeLut[idx5];
        }

        if (effectiveLum >= 232) {
          if (style === gRunStyle && gRunText.length > 0 && gRunStartCol + gRunText.length === col) {
            gRunText += ch;
          } else {
            if (gRunText.length > 0 && glowCount < maxGlow) {
              this._glowX[glowCount] = gRunStartCol * measuredAdvance + 1.1;
              this._glowY[glowCount] = drawY;
              this._glowText[glowCount] = gRunText;
              this._glowStyle[glowCount] = gRunStyle;
              glowCount++;
            }
            gRunStyle = style;
            gRunStartCol = col;
            gRunText = ch;
          }
        }

        if (style === runStyle) {
          runText += ch;
        } else {
          if (runText.length > 0) {
            if (runStyle !== lastStyle) {
              ctx.fillStyle = runStyle;
              lastStyle = runStyle;
            }
            ctx.fillText(runText, runStartCol * measuredAdvance, drawY);
          }
          runStyle = style;
          runStartCol = col;
          runText = ch;
        }
      }

      if (runText.length > 0) {
        if (runStyle !== lastStyle) {
          ctx.fillStyle = runStyle;
          lastStyle = runStyle;
        }
        ctx.fillText(runText, runStartCol * measuredAdvance, drawY);
      }
      if (gRunText.length > 0 && glowCount < maxGlow) {
        this._glowX[glowCount] = gRunStartCol * measuredAdvance + 1.1;
        this._glowY[glowCount] = drawY;
        this._glowText[glowCount] = gRunText;
        this._glowStyle[glowCount] = gRunStyle;
        glowCount++;
      }
    }

    // Batched horizontal additive bloom pass for glowing katana & pendant edges
    if (glowCount > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.28;
      for (let i = 0; i < glowCount; i++) {
        const gStyle = this._glowStyle[i];
        if (gStyle !== lastStyle) {
          ctx.fillStyle = gStyle;
          lastStyle = gStyle;
        }
        ctx.fillText(this._glowText[i], this._glowX[i], this._glowY[i]);
      }
      ctx.globalAlpha = 1.0;
      ctx.globalCompositeOperation = 'source-over';
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  getGridInfo() {
    return `${this.cols}×${this.rows}`;
  }

  dispose() {
    this._disposePbos();
    this.blackDepthMat.dispose();
    if (this.renderTarget) {
      this.renderTarget.dispose();
      this.renderTarget = null;
    }
    if (this._usesCompositorLayer && this.webglCanvas.parentElement) {
      this.webglCanvas.remove();
    }
  }
}
