import * as THREE from 'three';
import { WORLD_HALF_SIZE } from '../world/WorldRegions.js';

/**
 * PlayerController
 *
 * Drives smooth, physically grounded third-person movement:
 * - Acceleration & deceleration inertia (no robotic instant start/stop)
 * - Reduced air control during jumps & landing impact absorption
 * - Smooth character turning with corner-banking lean calculation
 * - Terrain slope/height grounding and circular obstacle sliding
 */
export class PlayerController {
  /**
   * @param {import('./Hero.js').Hero} hero
   * @param {import('../world/Terrain.js').Terrain} terrain
   * @param {Array<{ x: number, z: number, radius: number }>} colliders
   */
  constructor(hero, terrain, colliders = [], worldStreamer = null) {
    this.hero = hero;
    this.terrain = terrain;
    this.colliders = colliders;
    this.worldStreamer = worldStreamer;

    this.walkSpeed = 5.2;
    this.sprintSpeed = 10.5;
    this.groundAccel = 28.0;
    this.groundDecel = 20.0;
    this.airAccel = 9.0;

    this.jumpSpeed = 7.8;
    this.gravity = -21.5;
    this.heroRadius = 0.42;
    this.worldBoundaryLimit = WORLD_HALF_SIZE;

    this.facingYaw = 0.72;
    this.hero.getGroup().rotation.y = this.facingYaw;

    this.velocity = new THREE.Vector2(0, 0);
    this.verticalVelocity = 0;
    this.isGrounded = true;
    this._jumpHeldLastFrame = false;

    this._landingImpact = 0;
    this._turnLean = 0;
    this.controlsEnabled = true;

    this._stepDistance = 0;
    this._audioCallbacks = null;
  }

  setAudioCallbacks(callbacks) {
    this._audioCallbacks = callbacks;
  }

  setControlsEnabled(enabled) {
    this.controlsEnabled = Boolean(enabled);
    if (!this.controlsEnabled) {
      this.velocity.set(0, 0);
    }
  }

  resetState(yaw = 0.72) {
    this.facingYaw = yaw;
    this.hero.getGroup().rotation.y = yaw;
    this.velocity.set(0, 0);
    this.verticalVelocity = 0;
    this.isGrounded = true;
    this._landingImpact = 0;
    this._turnLean = 0;
  }

  /**
   * @param {number} deltaSeconds
   * @param {number} elapsedSeconds
   * @param {import('../input/InputManager.js').InputManager} input
   * @param {number} cameraYaw
   */
  update(deltaSeconds, elapsedSeconds, input, cameraYaw) {
    if (!this.controlsEnabled) {
      return;
    }

    const pos = this.hero.getPosition();

    // Camera-relative horizontal basis vectors on XZ plane
    const forwardX = -Math.sin(cameraYaw);
    const forwardZ = -Math.cos(cameraYaw);
    const rightX = Math.cos(cameraYaw);
    const rightZ = -Math.sin(cameraYaw);

    const rawX = rightX * input.move.x + forwardX * input.move.y;
    const rawZ = rightZ * input.move.x + forwardZ * input.move.y;
    const rawMag = Math.hypot(rawX, rawZ);

    let desiredVx = 0;
    let desiredVz = 0;
    let targetYaw = this.facingYaw;

    if (rawMag > 0.01) {
      const dirX = rawX / rawMag;
      const dirZ = rawZ / rawMag;
      const inputStrength = Math.min(1, Math.hypot(input.move.x, input.move.y));
      const targetSpeed = (input.actions.sprint ? this.sprintSpeed : this.walkSpeed) * inputStrength;

      desiredVx = dirX * targetSpeed;
      desiredVz = dirZ * targetSpeed;
      targetYaw = Math.atan2(-dirX, -dirZ);
    }

    // Smooth acceleration / deceleration toward desired velocity
    const rate = !this.isGrounded
      ? this.airAccel
      : rawMag > 0.01
        ? this.groundAccel
        : this.groundDecel;

    const blend = 1 - Math.exp(-rate * deltaSeconds);
    this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, desiredVx, blend);
    this.velocity.y = THREE.MathUtils.lerp(this.velocity.y, desiredVz, blend);

    // Snap near-zero residual velocity cleanly to zero
    const currentSpeed = Math.hypot(this.velocity.x, this.velocity.y);
    if (rawMag <= 0.01 && currentSpeed < 0.06) {
      this.velocity.set(0, 0);
    }

    // Apply horizontal displacement
    const prevX = pos.x;
    const prevZ = pos.z;
    pos.x += this.velocity.x * deltaSeconds;
    pos.z += this.velocity.y * deltaSeconds;

    if (this.isGrounded && currentSpeed > 0.8) {
      this._stepDistance += Math.hypot(pos.x - prevX, pos.z - prevZ);
      const strideLength = input.actions.sprint ? 1.55 : 1.25;
      if (this._stepDistance >= strideLength) {
        this._stepDistance = 0;
        this._audioCallbacks?.onFootstep?.(input.actions.sprint);
      }
    } else {
      this._stepDistance = 0;
    }

    // Smooth facing rotation + compute corner-banking lean
    let yawDiff = 0;
    if (rawMag > 0.01) {
      yawDiff = targetYaw - this.facingYaw;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      const turnRate = 1 - Math.exp(-11 * deltaSeconds);
      this.facingYaw += yawDiff * turnRate;
      this.hero.getGroup().rotation.y = this.facingYaw;
    }

    const speedRatio = THREE.MathUtils.clamp(currentSpeed / this.sprintSpeed, 0, 1);
    const targetLean = THREE.MathUtils.clamp(yawDiff * speedRatio * 0.32, -0.26, 0.26);
    this._turnLean = THREE.MathUtils.lerp(
      this._turnLean,
      targetLean,
      1 - Math.exp(-10 * deltaSeconds)
    );

    // Obstacle & boundary collision (damps velocity along collision normal)
    this._resolveCollisions(pos);

    // Jump & gravity
    const jumpPressed = input.actions.jump && !this._jumpHeldLastFrame;
    this._jumpHeldLastFrame = input.actions.jump;

    if (jumpPressed && this.isGrounded) {
      this.verticalVelocity = this.jumpSpeed;
      this.isGrounded = false;
      this._audioCallbacks?.onJump?.();
    }

    const wasAirborne = !this.isGrounded;
    this.verticalVelocity += this.gravity * deltaSeconds;
    pos.y += this.verticalVelocity * deltaSeconds;

    const groundY = this.terrain.getHeightAt(pos.x, pos.z);
    if (pos.y <= groundY) {
      if (wasAirborne && this.verticalVelocity < -3.2) {
        this._landingImpact = THREE.MathUtils.clamp(
          Math.abs(this.verticalVelocity) / 14.0,
          0.25,
          1.0
        );
        this._audioCallbacks?.onLand?.();
      }
      pos.y = groundY;
      this.verticalVelocity = 0;
      this.isGrounded = true;
    } else if (pos.y - groundY > 0.08) {
      this.isGrounded = false;
    }

    // Decay landing absorption smoothly
    if (this._landingImpact > 0.001) {
      this._landingImpact = Math.max(0, this._landingImpact - deltaSeconds * 4.5);
    } else {
      this._landingImpact = 0;
    }

    this.hero.update(deltaSeconds, elapsedSeconds, {
      speedRatio,
      isGrounded: this.isGrounded,
      verticalVelocity: this.verticalVelocity,
      turnLean: this._turnLean,
      landingImpact: this._landingImpact,
    });
  }

  _resolveColliderList(pos, list) {
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      const dx = pos.x - c.x;
      const dz = pos.z - c.z;
      const minDist = this.heroRadius + c.radius;
      const distSq = dx * dx + dz * dz;

      if (distSq < minDist * minDist) {
        const dist = Math.sqrt(distSq) || 0.0001;
        const nx = dx / dist;
        const nz = dz / dist;
        const push = minDist - dist;
        pos.x += nx * push;
        pos.z += nz * push;

        const vn = this.velocity.x * nx + this.velocity.y * nz;
        if (vn < 0) {
          this.velocity.x -= vn * nx;
          this.velocity.y -= vn * nz;
        }
      }
    }
  }

  _resolveCollisions(pos) {
    this._resolveColliderList(pos, this.colliders);
    if (this.worldStreamer) {
      this._resolveColliderList(pos, this.worldStreamer.getActiveColliders());
    }

    // Clamp to 8,000m x 8,000m world bounds
    pos.x = THREE.MathUtils.clamp(pos.x, -this.worldBoundaryLimit, this.worldBoundaryLimit);
    pos.z = THREE.MathUtils.clamp(pos.z, -this.worldBoundaryLimit, this.worldBoundaryLimit);
  }
}
