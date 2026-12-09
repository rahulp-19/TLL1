import * as THREE from 'three';

/**
 * CameraController
 *
 * Manages the angled 3/4 overhead semi-3D RPG PerspectiveCamera.
 * Supports smooth follow, Q/E keyboard rotation, mouse-drag orbit,
 * scroll-wheel zoom, and ground clearance so it never clips under terrain.
 */
export class CameraController {
  constructor(aspect = window.innerWidth / Math.max(1, window.innerHeight)) {
    this.camera = new THREE.PerspectiveCamera(40, aspect, 0.5, 420);

    // Closer semi-3D overhead framing so the warrior hero, glowing hat rim,
    // sword, and tall swaying grass fill the view crisply
    this.yaw = 0.15;
    this.pitch = 0.64;
    this.distance = 7.4;
    this.minDistance = 5.0;
    this.maxDistance = 18.0;
    this.minPitch = 0.25;
    this.maxPitch = 1.22;

    this.targetOffset = new THREE.Vector3(0, 1.25, 0);

    this.currentPosition = new THREE.Vector3(0, 9, 12);
    this.currentLookAt = new THREE.Vector3(0, 1.25, 0);
    this._desiredPosition = new THREE.Vector3();
    this._desiredLookAt = new THREE.Vector3();

    this._cinematicActive = false;
    this._cinematicPos = new THREE.Vector3();
    this._cinematicLookAt = new THREE.Vector3();
    this._cinematicFov = 40;
    this._defaultFov = 40;
  }

  setCinematicOverride(position, lookAt, fov = 40) {
    this._cinematicActive = true;
    this._cinematicPos.copy(position);
    this._cinematicLookAt.copy(lookAt);
    this._cinematicFov = fov;
  }

  clearCinematicOverride() {
    this._cinematicActive = false;
    if (Math.abs(this.camera.fov - this._defaultFov) > 0.05) {
      this.camera.fov = this._defaultFov;
      this.camera.updateProjectionMatrix();
    }
  }

  snapTo(targetPosition) {
    this._computeDesiredTransforms(targetPosition);
    this.currentPosition.copy(this._desiredPosition);
    this.currentLookAt.copy(this._desiredLookAt);
    this.camera.position.copy(this.currentPosition);
    this.camera.lookAt(this.currentLookAt);
  }

  /**
   * @param {number} deltaSeconds
   * @param {THREE.Vector3} targetPosition
   * @param {import('../input/InputManager.js').InputManager} input
   * @param {import('../world/Terrain.js').Terrain} terrain
   */
  update(deltaSeconds, targetPosition, input, terrain) {
    if (this._cinematicActive) {
      const cinLerp = 1 - Math.exp(-5.2 * deltaSeconds);
      this.currentPosition.lerp(this._cinematicPos, cinLerp);
      this.currentLookAt.lerp(this._cinematicLookAt, cinLerp);
      if (Math.abs(this.camera.fov - this._cinematicFov) > 0.05) {
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, this._cinematicFov, cinLerp);
        this.camera.updateProjectionMatrix();
      }
      this.camera.position.copy(this.currentPosition);
      this.camera.lookAt(this.currentLookAt);
      return;
    }

    // Keyboard Q/E rotation
    if (input.cameraRotate !== 0) {
      this.yaw -= input.cameraRotate * 1.9 * deltaSeconds;
    }

    // Mouse-drag orbit
    if (input.lookDelta.x !== 0 || input.lookDelta.y !== 0) {
      this.yaw -= input.lookDelta.x * 0.0065;
      this.pitch = THREE.MathUtils.clamp(
        this.pitch + input.lookDelta.y * 0.0045,
        this.minPitch,
        this.maxPitch
      );
    }

    // Mouse-wheel zoom
    if (input.zoomDelta !== 0) {
      this.distance = THREE.MathUtils.clamp(
        this.distance + input.zoomDelta * 0.85,
        this.minDistance,
        this.maxDistance
      );
    }

    this._computeDesiredTransforms(targetPosition);

    // Prevent camera from dipping below the procedural terrain surface
    if (terrain) {
      const groundAtCam = terrain.getHeightAt(this._desiredPosition.x, this._desiredPosition.z);
      const minCamY = groundAtCam + 1.1;
      if (this._desiredPosition.y < minCamY) {
        this._desiredPosition.y = minCamY;
      }
    }

    const smoothFactor = 1 - Math.exp(-10 * deltaSeconds);
    this.currentPosition.lerp(this._desiredPosition, smoothFactor);
    this.currentLookAt.lerp(this._desiredLookAt, smoothFactor);

    this.camera.position.copy(this.currentPosition);
    this.camera.lookAt(this.currentLookAt);
  }

  _computeDesiredTransforms(targetPosition) {
    this._desiredLookAt.copy(targetPosition).add(this.targetOffset);

    const horizDist = Math.cos(this.pitch) * this.distance;
    const vertDist = Math.sin(this.pitch) * this.distance;

    this._desiredPosition.set(
      this._desiredLookAt.x + Math.sin(this.yaw) * horizDist,
      this._desiredLookAt.y + vertDist,
      this._desiredLookAt.z + Math.cos(this.yaw) * horizDist
    );
  }

  getYaw() {
    return this.yaw;
  }

  resize(width, height) {
    const aspect = Math.max(1, width) / Math.max(1, height);
    this.camera.aspect = aspect;
    this._defaultFov = aspect < 1.0 ? Math.min(58, Math.round(40 / Math.max(0.68, aspect))) : 40;
    if (!this._cinematicActive) {
      this.camera.fov = this._defaultFov;
    }
    this.camera.updateProjectionMatrix();
  }

  getCamera() {
    return this.camera;
  }
}
