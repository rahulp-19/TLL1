import * as THREE from 'three';

/**
 * SceneManager
 *
 * Pure black backdrop & fog paired with crisp moonlit directional and rim
 * lights so grass tips, the warrior hero, and distant ruins pop sharply.
 */
export class SceneManager {
  /**
   * @param {import('./PerformanceManager.js').PerformanceManager} performanceManager
   */
  constructor(performanceManager) {
    this.performanceManager = performanceManager;
    this.scene = new THREE.Scene();

    this.backdropColor = new THREE.Color(0x000000);
    this.fogColor = new THREE.Color(0x000000);

    this.scene.background = this.backdropColor.clone();
    this.scene.fog = new THREE.FogExp2(this.fogColor.getHex(), 0.025);

    this.sunLight = null;
    this.hemiLight = null;
    this.rimLight = null;
    this._baseSunIntensity = 2.25;
    this._lightningFlash = 0;

    this._targetMood = {
      hemiSky: new THREE.Color(0x88a4b8),
      hemiGround: new THREE.Color(0x060807),
      hemiIntensity: 0.55,
      sunColor: new THREE.Color(0xeef5fc),
      sunIntensity: 2.25,
      rimColor: new THREE.Color(0xb2d2eb),
      rimIntensity: 1.05,
      fogDensity: 0.025,
    };

    this._createLighting();

    this._unsubscribe = this.performanceManager.onPresetChange((preset) => {
      this._updateShadowQuality(preset);
    });
  }

  _createLighting() {
    this.hemiLight = new THREE.HemisphereLight(0x88a4b8, 0x060807, 0.55);
    this.hemiLight.position.set(0, 40, 0);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xeef5fc, 2.25);
    this.sunLight.position.set(18, 28, 16);
    this.sunLight.castShadow = this.performanceManager.getPreset().shadowsEnabled;

    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 90;
    const d = 28;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;

    this.rimLight = new THREE.DirectionalLight(0xb2d2eb, 1.05);
    this.rimLight.position.set(-20, 18, -16);
    this.scene.add(this.rimLight);

    this._updateShadowQuality(this.performanceManager.getPreset());
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);
  }

  _updateShadowQuality(preset) {
    if (!this.sunLight) return;
    this.sunLight.castShadow = preset.shadowsEnabled;
    if (
      this.sunLight.shadow.mapSize.width !== preset.shadowMapSize ||
      this.sunLight.shadow.mapSize.height !== preset.shadowMapSize
    ) {
      this.sunLight.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
    }
  }

  /**
   * Sets target lighting mood ('peaceful' | 'storm' | 'default').
   * Smoothly interpolates inside update(deltaSeconds) unless immediate=true.
   * @param {'peaceful' | 'storm' | 'default'} mood
   * @param {boolean} immediate
   */
  setLightingMood(mood, immediate = false) {
    if (!this.sunLight || !this.hemiLight || !this.rimLight) return;

    const t = this._targetMood;
    if (mood === 'peaceful') {
      t.hemiSky.setHex(0xfff0c8);
      t.hemiGround.setHex(0x4a5e38);
      t.hemiIntensity = 1.95;
      t.sunColor.setHex(0xffe3a3);
      t.sunIntensity = 3.45;
      t.rimColor.setHex(0xfff2cc);
      t.rimIntensity = 1.15;
      t.fogDensity = 0.009;
    } else if (mood === 'storm') {
      t.hemiSky.setHex(0x4b5c72);
      t.hemiGround.setHex(0x040507);
      t.hemiIntensity = 0.42;
      t.sunColor.setHex(0x9fb8d8);
      t.sunIntensity = 1.45;
      t.rimColor.setHex(0xc48cff);
      t.rimIntensity = 1.3;
      t.fogDensity = 0.035;
    } else {
      t.hemiSky.setHex(0x88a4b8);
      t.hemiGround.setHex(0x060807);
      t.hemiIntensity = 0.55;
      t.sunColor.setHex(0xeef5fc);
      t.sunIntensity = 2.25;
      t.rimColor.setHex(0xb2d2eb);
      t.rimIntensity = 1.05;
      t.fogDensity = 0.024;
    }

    if (immediate) {
      this.hemiLight.color.copy(t.hemiSky);
      this.hemiLight.groundColor.copy(t.hemiGround);
      this.hemiLight.intensity = t.hemiIntensity;
      this.sunLight.color.copy(t.sunColor);
      this._baseSunIntensity = t.sunIntensity;
      this.sunLight.intensity = t.sunIntensity;
      this.rimLight.color.copy(t.rimColor);
      this.rimLight.intensity = t.rimIntensity;
      this.scene.fog.density = t.fogDensity;
    }
  }

  triggerLightningFlash(strength = 4.5) {
    this._lightningFlash = Math.max(this._lightningFlash, strength);
  }

  update(deltaSeconds, heroPosition = null) {
    if (!this.sunLight) return;

    const blend = 1 - Math.exp(-1.4 * deltaSeconds);
    const t = this._targetMood;
    this.hemiLight.color.lerp(t.hemiSky, blend);
    this.hemiLight.groundColor.lerp(t.hemiGround, blend);
    this.hemiLight.intensity = THREE.MathUtils.lerp(this.hemiLight.intensity, t.hemiIntensity, blend);
    this.sunLight.color.lerp(t.sunColor, blend);
    this._baseSunIntensity = THREE.MathUtils.lerp(this._baseSunIntensity, t.sunIntensity, blend);
    this.rimLight.color.lerp(t.rimColor, blend);
    this.rimLight.intensity = THREE.MathUtils.lerp(this.rimLight.intensity, t.rimIntensity, blend);
    this.scene.fog.density = THREE.MathUtils.lerp(this.scene.fog.density, t.fogDensity, blend);

    if (heroPosition) {
      this.sunLight.position.set(heroPosition.x + 18, heroPosition.y + 28, heroPosition.z + 16);
      this.sunLight.target.position.copy(heroPosition);
      this.sunLight.target.updateMatrixWorld();
    }
    if (this._lightningFlash > 0.01) {
      this._lightningFlash = Math.max(0, this._lightningFlash - deltaSeconds * 16.0);
      this.sunLight.intensity = this._baseSunIntensity + this._lightningFlash;
    } else {
      this.sunLight.intensity = this._baseSunIntensity;
    }
  }

  getScene() {
    return this.scene;
  }

  dispose() {
    this._unsubscribe?.();
  }
}
