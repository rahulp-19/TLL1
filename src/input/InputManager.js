/**
 * InputManager
 *
 * Unified input abstraction for THE LAST LIGHT.
 * Merges PC keyboard/mouse (WASD/Arrows, Shift, Space, Q/E, F, drag/wheel)
 * seamlessly with mobile touch controls (virtual joystick, touch-drag camera,
 * and action buttons) without breaking either control scheme.
 */
export class InputManager {
  constructor(domElement) {
    this.domElement = domElement;

    this.move = { x: 0, y: 0 };
    this.lookDelta = { x: 0, y: 0 };
    this.cameraRotate = 0;
    this.zoomDelta = 0;

    this.actions = {
      attack: false,
      jump: false,
      dodge: false,
      block: false,
      special: false,
      interact: false,
      sprint: false,
    };

    this._keys = new Set();
    this._keyboardMove = { x: 0, y: 0 };
    this._touchMove = { x: 0, y: 0 };
    this._touchActions = {
      attack: false,
      jump: false,
      dodge: false,
      block: false,
      special: false,
      interact: false,
      sprint: false,
    };

    this._isDragging = false;
    this._lastPointerX = 0;
    this._lastPointerY = 0;

    this._onKeyDown = (e) => {
      if (e.target && e.target.tagName === 'SELECT') {
        e.target.blur();
      }
      this._keys.add(e.code);
      if (e.code === 'Space') {
        e.preventDefault();
      }
      this._syncState();
    };

    this._onKeyUp = (e) => {
      this._keys.delete(e.code);
      this._syncState();
    };

    this._onBlur = () => {
      this._keys.clear();
      this._isDragging = false;
      this._touchMove.x = 0;
      this._touchMove.y = 0;
      for (const key of Object.keys(this._touchActions)) {
        this._touchActions[key] = false;
      }
      this._syncState();
    };

    this._onPointerDown = (e) => {
      if (e.target !== this.domElement || e.pointerType === 'touch') return;
      this._isDragging = true;
      this._lastPointerX = e.clientX;
      this._lastPointerY = e.clientY;
    };

    this._onPointerMove = (e) => {
      if (!this._isDragging || e.pointerType === 'touch') return;
      const dx = e.clientX - this._lastPointerX;
      const dy = e.clientY - this._lastPointerY;
      this._lastPointerX = e.clientX;
      this._lastPointerY = e.clientY;
      this.lookDelta.x += dx;
      this.lookDelta.y += dy;
    };

    this._onPointerUp = () => {
      this._isDragging = false;
    };

    this._onWheel = (e) => {
      if (e.target !== this.domElement) return;
      e.preventDefault();
      this.zoomDelta += Math.sign(e.deltaY);
    };

    this._onTouchMove = (e) => {
      if (e.target === this.domElement) {
        e.preventDefault();
      }
    };

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
    this.domElement.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    this.domElement.addEventListener('wheel', this._onWheel, { passive: false });
    this.domElement.addEventListener('touchmove', this._onTouchMove, { passive: false });
  }

  setVirtualMove(x, y) {
    this._touchMove.x = x;
    this._touchMove.y = y;
    this._syncState();
  }

  setVirtualAction(actionName, pressed) {
    if (actionName in this._touchActions) {
      this._touchActions[actionName] = Boolean(pressed);
      this._syncState();
    }
  }

  addLookDelta(dx, dy) {
    this.lookDelta.x += dx;
    this.lookDelta.y += dy;
  }

  addZoomDelta(dz) {
    this.zoomDelta += dz;
  }

  _syncState() {
    const k = this._keys;

    const forward = k.has('KeyW') || k.has('ArrowUp') ? 1 : 0;
    const backward = k.has('KeyS') || k.has('ArrowDown') ? 1 : 0;
    const right = k.has('KeyD') || k.has('ArrowRight') ? 1 : 0;
    const left = k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0;

    let kx = right - left;
    let ky = forward - backward;
    const kLen = Math.hypot(kx, ky);
    if (kLen > 1) {
      kx /= kLen;
      ky /= kLen;
    }
    this._keyboardMove.x = kx;
    this._keyboardMove.y = ky;

    // Combine keyboard and virtual joystick smoothly
    let mx = kx + this._touchMove.x;
    let my = ky + this._touchMove.y;
    const mLen = Math.hypot(mx, my);
    if (mLen > 1) {
      mx /= mLen;
      my /= mLen;
    }
    this.move.x = mx;
    this.move.y = my;

    const rotLeft = k.has('KeyQ') ? 1 : 0;
    const rotRight = k.has('KeyE') ? 1 : 0;
    this.cameraRotate = rotRight - rotLeft;

    this.actions.sprint =
      k.has('ShiftLeft') || k.has('ShiftRight') || this._touchActions.sprint;
    this.actions.jump = k.has('Space') || this._touchActions.jump;
    this.actions.interact = k.has('KeyF') || this._touchActions.interact;
    this.actions.attack = k.has('KeyJ') || this._touchActions.attack;
    this.actions.dodge = k.has('KeyK') || this._touchActions.dodge;
    this.actions.block = k.has('KeyL') || this._touchActions.block;
    this.actions.special = k.has('KeyR') || this._touchActions.special;
  }

  endFrame() {
    this.lookDelta.x = 0;
    this.lookDelta.y = 0;
    this.zoomDelta = 0;
  }

  dispose() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onBlur);
    this.domElement.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    this.domElement.removeEventListener('wheel', this._onWheel);
    this.domElement.removeEventListener('touchmove', this._onTouchMove);
  }
}
