/**
 * TouchControls
 *
 * Mobile-first multi-touch landscape & portrait HUD:
 * - Dynamic floating left virtual joystick anywhere in the bottom-left thumb zone
 *   (with smooth spring-back & outer-ring auto-sprint)
 * - Right-side touch-drag camera orbit + two-finger pinch-to-zoom
 * - Ergonomic multi-touch action buttons (ATK, JUMP, DODGE, BLK, LIGHT, USE)
 * - Context highlight on USE when near an interactable Letter or Monolith
 *
 * Visibility modes: 'auto' (shows on touch devices/first touch), 'on', 'off'.
 */
export class TouchControls {
  /**
   * @param {HTMLElement} uiRoot
   * @param {import('../input/InputManager.js').InputManager} inputManager
   */
  constructor(uiRoot, inputManager) {
    this.uiRoot = uiRoot;
    this.inputManager = inputManager;
    this.mode = 'auto';
    this.visible = false;
    this._onVisibilityListeners = new Set();

    this.container = document.createElement('div');
    this.container.className = 'touch-hud hidden touch-inactive';
    this.container.innerHTML = `
      <div class="touch-camera-pad" data-role="cam-pad"></div>
      <div class="touch-move-zone" data-role="move-zone">
        <div class="touch-joystick-base" data-role="joy-base">
          <div class="touch-joystick-knob" data-role="joy-knob"></div>
        </div>
      </div>
      <div class="touch-actions">
        <button class="touch-btn touch-btn-sm" data-action="interact" type="button">USE</button>
        <button class="touch-btn touch-btn-sm" data-action="special" type="button">LIGHT</button>
        <button class="touch-btn touch-btn-sm" data-action="block" type="button">BLK</button>
        <button class="touch-btn touch-btn-sm" data-action="dodge" type="button">DODGE</button>
        <button class="touch-btn touch-btn-md" data-action="jump" type="button">JUMP</button>
        <button class="touch-btn touch-btn-lg" data-action="attack" type="button">ATK</button>
      </div>
    `;

    this.moveZone = this.container.querySelector('[data-role="move-zone"]');
    this.joyBase = this.container.querySelector('[data-role="joy-base"]');
    this.joyKnob = this.container.querySelector('[data-role="joy-knob"]');
    this.camPad = this.container.querySelector('[data-role="cam-pad"]');
    this.buttons = Array.from(this.container.querySelectorAll('[data-action]'));
    this.interactBtn = this.container.querySelector('[data-action="interact"]');

    this._joyPointerId = null;
    this._joyOriginX = 0;
    this._joyOriginY = 0;
    this._joyRadius = 46;

    // Supports up to 2 pointers on camera pad for orbit + pinch zoom
    this._camPointers = new Map();
    this._prevPinchDist = null;
    this._btnPointers = new Map();

    this._bindEvents();
    this.uiRoot.appendChild(this.container);

    const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    this.setVisible(hasTouch);
  }

  onVisibilityChange(cb) {
    this._onVisibilityListeners.add(cb);
    return () => this._onVisibilityListeners.delete(cb);
  }

  _bindEvents() {
    this._onFirstTouch = () => {
      if (this.mode === 'auto' && !this.visible) {
        this.setVisible(true);
      }
    };
    window.addEventListener('touchstart', this._onFirstTouch, { passive: true, once: true });

    // Dynamic Left Thumb Zone Virtual Joystick
    this._onJoyDown = (e) => {
      if (this._joyPointerId !== null) return;
      e.preventDefault();
      this._joyPointerId = e.pointerId;
      this.moveZone.setPointerCapture(e.pointerId);

      const zoneRect = this.moveZone.getBoundingClientRect();
      const baseSize = this.joyBase.offsetWidth || 104;
      const half = baseSize * 0.5;
      this._joyRadius = Math.max(30, baseSize * 0.39);

      // Anchor floating joystick center cleanly at touch point within safe bounds
      const relX = Math.max(half, Math.min(zoneRect.width - half, e.clientX - zoneRect.left));
      const relY = Math.max(half, Math.min(zoneRect.height - half, e.clientY - zoneRect.top));
      this._joyOriginX = zoneRect.left + relX;
      this._joyOriginY = zoneRect.top + relY;

      this.joyBase.style.left = `${relX - half}px`;
      this.joyBase.style.bottom = `${zoneRect.height - relY - half}px`;
      this.joyBase.classList.add('active');
      this._updateJoystick(e.clientX, e.clientY);
    };

    this._onJoyMove = (e) => {
      if (e.pointerId !== this._joyPointerId) return;
      e.preventDefault();
      this._updateJoystick(e.clientX, e.clientY);
    };

    this._onJoyUp = (e) => {
      if (e.pointerId !== this._joyPointerId) return;
      this._joyPointerId = null;
      this.joyBase.classList.remove('active');
      this.joyBase.style.left = '';
      this.joyBase.style.bottom = '';
      this.joyKnob.style.transform = 'translate3d(0px, 0px, 0)';
      this.inputManager.setVirtualMove(0, 0);
      this.inputManager.setVirtualAction('sprint', false);
    };

    this.moveZone.addEventListener('pointerdown', this._onJoyDown);
    this.moveZone.addEventListener('pointermove', this._onJoyMove);
    this.moveZone.addEventListener('pointerup', this._onJoyUp);
    this.moveZone.addEventListener('pointercancel', this._onJoyUp);

    // Right Camera Drag Pad + Two-Finger Pinch Zoom
    this._onCamDown = (e) => {
      e.preventDefault();
      this.camPad.setPointerCapture(e.pointerId);
      this._camPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this._camPointers.size === 2) {
        this._prevPinchDist = this._computePinchDist();
      }
    };

    this._onCamMove = (e) => {
      const entry = this._camPointers.get(e.pointerId);
      if (!entry) return;
      e.preventDefault();
      const dx = e.clientX - entry.x;
      const dy = e.clientY - entry.y;
      entry.x = e.clientX;
      entry.y = e.clientY;

      if (this._camPointers.size === 1) {
        this.inputManager.addLookDelta(dx * 1.15, dy * 1.15);
      } else if (this._camPointers.size === 2) {
        const dist = this._computePinchDist();
        if (this._prevPinchDist !== null) {
          const delta = this._prevPinchDist - dist;
          if (Math.abs(delta) > 1.5) {
            this.inputManager.addZoomDelta(delta * 0.035);
          }
        }
        this._prevPinchDist = dist;
      }
    };

    this._onCamUp = (e) => {
      this._camPointers.delete(e.pointerId);
      if (this._camPointers.size < 2) {
        this._prevPinchDist = null;
      }
    };

    this.camPad.addEventListener('pointerdown', this._onCamDown);
    this.camPad.addEventListener('pointermove', this._onCamMove);
    this.camPad.addEventListener('pointerup', this._onCamUp);
    this.camPad.addEventListener('pointercancel', this._onCamUp);

    // Multi-touch Action Buttons
    for (const btn of this.buttons) {
      const action = btn.dataset.action;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this._btnPointers.set(e.pointerId, { btn, action });
        btn.classList.add('active');
        btn.setPointerCapture(e.pointerId);
        this.inputManager.setVirtualAction(action, true);
      });

      const release = (e) => {
        const entry = this._btnPointers.get(e.pointerId);
        if (!entry) return;
        this._btnPointers.delete(e.pointerId);
        entry.btn.classList.remove('active');
        this.inputManager.setVirtualAction(entry.action, false);
      };
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
    }
  }

  _computePinchDist() {
    const pts = Array.from(this._camPointers.values());
    if (pts.length < 2) return 0;
    return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  }

  _updateJoystick(clientX, clientY) {
    const maxRadius = this._joyRadius;
    let dx = clientX - this._joyOriginX;
    let dy = clientY - this._joyOriginY;
    const dist = Math.hypot(dx, dy);

    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }

    this.joyKnob.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;

    const normX = dx / maxRadius;
    const normY = -dy / maxRadius;
    const mag = Math.hypot(normX, normY);

    this.inputManager.setVirtualMove(normX, normY);
    this.inputManager.setVirtualAction('sprint', mag > 0.85);
  }

  setInteractHighlight(highlighted) {
    this.interactBtn?.classList.toggle('prompt-ready', Boolean(highlighted));
  }

  setMode(mode) {
    this.mode = mode;
    if (mode === 'on') this.setVisible(true);
    else if (mode === 'off') this.setVisible(false);
    else {
      const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
      this.setVisible(hasTouch);
    }
  }

  setVisible(visible) {
    const next = Boolean(visible);
    if (this.visible === next && this.container.classList.contains('hidden') === !next) {
      return;
    }
    this.visible = next;
    this.container.classList.toggle('hidden', !this.visible);
    for (const cb of this._onVisibilityListeners) {
      cb(this.visible);
    }
  }

  setGameplayActive(active) {
    this.container.classList.toggle('touch-inactive', !active);
    this.container.style.opacity = active ? '1' : '0';
  }

  dispose() {
    window.removeEventListener('touchstart', this._onFirstTouch);
    this.moveZone.removeEventListener('pointerdown', this._onJoyDown);
    this.moveZone.removeEventListener('pointermove', this._onJoyMove);
    this.moveZone.removeEventListener('pointerup', this._onJoyUp);
    this.moveZone.removeEventListener('pointercancel', this._onJoyUp);
    this.camPad.removeEventListener('pointerdown', this._onCamDown);
    this.camPad.removeEventListener('pointermove', this._onCamMove);
    this.camPad.removeEventListener('pointerup', this._onCamUp);
    this.camPad.removeEventListener('pointercancel', this._onCamUp);
    this.container.remove();
  }
}
