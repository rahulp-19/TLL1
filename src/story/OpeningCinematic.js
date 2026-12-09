import * as THREE from 'three';
import { OPENING_SCENES } from './StoryData.js';

/**
 * OpeningCinematic
 *
 * Smooth, richly animated 4-scene cinematic introduction:
 * 1. A Peaceful Life: smooth camera glide, chimney smoke, playing children,
 *    golden pollen motes, Mother & Hero reaching together with a glowing pendant orb.
 * 2. The Darkness Arrives: smooth storm lighting transition, rolling mist clouds,
 *    forked lightning, cottage fires/smoke, fleeing villagers & birds.
 * 3. The Void King: multi-ring Void Rift with swirling rock debris, vertex-waving
 *    Void King cape, energy tether beams capturing Mother, Hero's katana slash arc
 *    vs. expanding shockwave dome.
 * 4. The Promise: Hero kneeling in rain clutching glowing pendant, rising smoothly
 *    to his feet as a sweeping crane shot frames THE LAST LIGHT title card.
 */

function easeInOut(t) {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

export class OpeningCinematic {
  /**
   * @param {object} deps
   * @param {import('../core/SceneManager.js').SceneManager} deps.sceneManager
   * @param {import('../camera/CameraController.js').CameraController} deps.cameraController
   * @param {import('../entities/Hero.js').Hero} deps.hero
   * @param {import('../entities/PlayerController.js').PlayerController} deps.playerController
   * @param {import('../world/Terrain.js').Terrain} deps.terrain
   * @param {import('../world/EnvironmentProps.js').EnvironmentProps} deps.environmentProps
   * @param {import('../audio/AudioManager.js').AudioManager} deps.audioManager
   * @param {import('../audio/VoiceManager.js').VoiceManager} deps.voiceManager
   * @param {HTMLElement} deps.uiRoot
   */
  constructor(deps) {
    this.sceneManager = deps.sceneManager;
    this.cameraController = deps.cameraController;
    this.renderer = deps.renderer;
    this.hero = deps.hero;
    this.playerController = deps.playerController;
    this.terrain = deps.terrain;
    this.environmentProps = deps.environmentProps;
    this.audioManager = deps.audioManager;
    this.voiceManager = deps.voiceManager;
    this.uiRoot = deps.uiRoot;

    this.active = false;
    this.sceneIndex = 0;
    this.sceneElapsed = 0;
    this._onComplete = null;
    this._shockwavePlayed = false;
    this._titleSwellPlayed = false;
    this._giftChimePlayed = false;
    this._lastLineKey = '';
    this._thunderTriggered = new Set();

    this._geometries = [];
    this._materials = [];

    this.asciiActorsGroup = new THREE.Group();
    this.asciiActorsGroup.name = 'CinematicAsciiActors';

    this.fxParticlesGroup = new THREE.Group();
    this.fxParticlesGroup.name = 'CinematicFX';

    this.mother = null;
    this.pendantTransferOrb = null;
    this.voidKing = null;
    this._vkCapeBase = null;
    this.portalGroup = null;
    this.portalRings = [];
    this.voidChains = [];
    this.voidTethers = [];
    this.shockwaveSphere = null;
    this.slashArc = null;
    this.heroPendantHalo = null;

    this.villagers = [];
    this.playingChildren = [];
    this.voidScouts = [];
    this.birds = [];
    this.rainMesh = null;
    this.rainPositions = null;
    this.embers = [];
    this.goldenPollen = [];
    this.fireColumns = [];
    this.smokePuffs = [];
    this.chimneySmoke = [];
    this.stormClouds = [];
    this.lightningBolts = [];
    this.portalDebris = [];
    this._shakeStrength = 0;

    this._camPos = new THREE.Vector3();
    this._camLook = new THREE.Vector3();

    this._overlay = this._createOverlay();
    this._onKeyDown = (e) => {
      if (this.active && e.code === 'Escape') {
        this.skip();
      }
    };
    window.addEventListener('keydown', this._onKeyDown);
  }

  _trackGeo(geo) {
    this._geometries.push(geo);
    return geo;
  }

  _trackMat(mat) {
    this._materials.push(mat);
    return mat;
  }

  _createOverlay() {
    const el = document.createElement('div');
    el.className = 'cinematic-overlay hidden';
    el.innerHTML = `
      <div class="cinematic-fade-curtain" data-role="curtain"></div>
      <div class="cinematic-bar cinematic-bar-top">
        <div class="cinematic-top-left">
          <div class="cinematic-scene-tag" data-role="scene-tag"></div>
          <div class="cinematic-dots" data-role="dots">
            <span class="cdot"></span><span class="cdot"></span><span class="cdot"></span><span class="cdot"></span>
          </div>
        </div>
        <button class="cinematic-skip-btn" data-role="skip" type="button">Skip Intro (Esc) »</button>
      </div>
      <div class="cinematic-title-card hidden" data-role="title-card">
        <div class="cinematic-title-main">THE LAST LIGHT</div>
        <div class="cinematic-title-sub">Chapter 1 · The Lost Homeland</div>
      </div>
      <div class="cinematic-bar cinematic-bar-bottom">
        <div class="cinematic-dialogue">
          <div class="cinematic-speaker" data-role="speaker"></div>
          <div class="cinematic-text" data-role="text"></div>
        </div>
      </div>
    `;

    this._curtainEl = el.querySelector('[data-role="curtain"]');
    this._tagEl = el.querySelector('[data-role="scene-tag"]');
    this._dots = el.querySelectorAll('.cdot');
    this._titleCardEl = el.querySelector('[data-role="title-card"]');
    this._dialogueBox = el.querySelector('.cinematic-dialogue');
    this._speakerEl = el.querySelector('[data-role="speaker"]');
    this._textEl = el.querySelector('[data-role="text"]');

    el.querySelector('[data-role="skip"]').addEventListener('click', () => this.skip());
    this.uiRoot.appendChild(el);
    return el;
  }

  start(onComplete) {
    if (this.active) return;
    this.active = true;
    this.sceneIndex = 0;
    this.sceneElapsed = 0;
    this._shockwavePlayed = false;
    this._titleSwellPlayed = false;
    this._giftChimePlayed = false;
    this._lastLineKey = '';
    this._thunderTriggered.clear();
    this._onComplete = onComplete;
    this.voiceManager?.resetLineCache();

    this.playerController.setControlsEnabled(false);
    this.hero.setPosition(0.55, this.terrain.getHeightAt(0.55, 0.15), 0.15);
    this.hero.getGroup().rotation.y = 0.85;
    this._shakeStrength = 0;

    this._spawnCinematicActors();
    const structuresGroup = this.environmentProps.getStructuresGroup();
    structuresGroup.add(this.asciiActorsGroup);
    structuresGroup.userData._meshVersion = (structuresGroup.userData._meshVersion || 0) + 1;
    this.environmentProps.foliageGroup.add(this.fxParticlesGroup);

    // Snap camera immediately into Scene 1 opening framing so there is zero jump
    this._camPos.set(2.3, 2.75, 4.3);
    this._camLook.set(-0.55, 1.28, -0.5);
    this.cameraController.setCinematicOverride(this._camPos, this._camLook, 38);

    // Pre-compile all Scene 1-4 shaders upfront so lightning/portal/fire never hitch mid-scene
    this._prewarmShaders();

    this._lastCurtainOpacity = '';
    this._lastShowTitle = false;
    this._overlay.classList.remove('hidden');
    this._applySceneMood(0, true);
  }

  _prewarmShaders() {
    const webgl = this.renderer?.getInstance?.();
    const cam = this.cameraController.getCamera?.() || this.cameraController.camera;
    if (!webgl || !cam) return;

    const savedVis = [];
    const revealAll = (root) => {
      root.traverse((obj) => {
        savedVis.push(obj, obj.visible);
        obj.visible = true;
      });
    };
    revealAll(this.asciiActorsGroup);
    revealAll(this.fxParticlesGroup);
    webgl.compile(this.sceneManager.getScene(), cam);
    for (let i = 0; i < savedVis.length; i += 2) {
      savedVis[i].visible = savedVis[i + 1];
    }
  }

  skip() {
    if (!this.active) return;
    this._finish();
  }

  _finish() {
    this.active = false;
    this._overlay.classList.add('hidden');
    this._overlay.querySelector('[data-role="title-card"]').classList.add('hidden');

    this._cleanupCinematicActors();
    this.voiceManager?.stop();
    this.audioManager?.setMood('explore');
    this.audioManager?.setWeatherAmbience({
      rain: 0,
      wind: 0.08,
      brook: 0,
      fire: 0,
      voidHum: 0,
    });
    this.sceneManager.setLightingMood('default', true);
    this.environmentProps.setCottageLightsLit(true);
    this.cameraController.clearCinematicOverride();

    const startY = this.terrain.getHeightAt(0, 0);
    this.hero.setPosition(0, startY, 0);
    this.hero.getGroup().rotation.y = 0.72;
    this.playerController.resetState(0.72);
    this.playerController.setControlsEnabled(true);
    this.cameraController.snapTo(this.hero.getPosition());

    const cb = this._onComplete;
    this._onComplete = null;
    cb?.();
  }

  _spawnCinematicActors() {
    this._cleanupCinematicActors();

    // Single shared cinematic accent PointLight (repurposed per scene for Android GPU performance)
    this.accentLight = new THREE.PointLight(0xffe7b8, 1.8, 9.0, 1.5);
    this.accentLight.position.set(-1.55, 1.8, -1.0);
    this.fxParticlesGroup.add(this.accentLight);

    this._spawnMother();
    this._spawnVillagersAndChildren();
    this._spawnVoidKingAndPortal();
    this._spawnAtmosphereAndFX();
  }

  _spawnMother() {
    const robeMat = this._trackMat(
      new THREE.MeshStandardMaterial({ color: 0xe8e5dc, roughness: 0.6, side: THREE.DoubleSide })
    );
    const shawlMat = this._trackMat(
      new THREE.MeshStandardMaterial({ color: 0x9eb4c7, roughness: 0.68, side: THREE.DoubleSide })
    );
    const skinMat = this._trackMat(
      new THREE.MeshStandardMaterial({ color: 0xd0d4da, roughness: 0.55 })
    );
    const hairMat = this._trackMat(
      new THREE.MeshStandardMaterial({ color: 0x3b3f4a, roughness: 0.78 })
    );
    const pendantMat = this._trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xffe49e,
        emissiveIntensity: 3.5,
      })
    );

    const group = new THREE.Group();
    const x = -1.55;
    const z = -1.25;
    group.position.set(x, this.terrain.getHeightAt(x, z), z);
    group.rotation.y = 0.68;

    const dress = new THREE.Mesh(
      this._trackGeo(new THREE.CylinderGeometry(0.18, 0.44, 1.04, 16)),
      robeMat
    );
    dress.position.y = 0.52;

    const torsoPoints = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.19, 0.02),
      new THREE.Vector2(0.16, 0.16),
      new THREE.Vector2(0.2, 0.36),
      new THREE.Vector2(0.16, 0.48),
      new THREE.Vector2(0.0, 0.5),
    ];
    const torso = new THREE.Mesh(this._trackGeo(new THREE.LatheGeometry(torsoPoints, 14)), robeMat);
    torso.position.y = 0.96;

    const shawl = new THREE.Mesh(
      this._trackGeo(new THREE.CylinderGeometry(0.17, 0.29, 0.3, 14, 1, true)),
      shawlMat
    );
    shawl.position.y = 1.28;

    const head = new THREE.Mesh(this._trackGeo(new THREE.SphereGeometry(0.12, 14, 12)), skinMat);
    head.scale.set(0.88, 1.06, 0.94);
    head.position.y = 1.56;

    const hair = new THREE.Mesh(
      this._trackGeo(new THREE.SphereGeometry(0.128, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.65)),
      hairMat
    );
    hair.position.set(0, 1.58, -0.01);
    hair.rotation.x = -0.2;

    const hairFall = new THREE.Mesh(
      this._trackGeo(new THREE.CylinderGeometry(0.09, 0.14, 0.32, 10)),
      hairMat
    );
    hairFall.position.set(0, 1.42, -0.07);

    const leftArm = new THREE.Group();
    leftArm.position.set(-0.22, 1.38, 0);
    const armGeo = this._trackGeo(new THREE.CapsuleGeometry(0.052, 0.36, 6, 10));
    const lArmMesh = new THREE.Mesh(armGeo, robeMat);
    lArmMesh.position.y = -0.2;
    leftArm.add(lArmMesh);

    const rightArm = new THREE.Group();
    rightArm.position.set(0.22, 1.38, 0);
    const rArmMesh = new THREE.Mesh(armGeo, robeMat);
    rArmMesh.position.y = -0.2;
    const heldPendant = new THREE.Mesh(
      this._trackGeo(new THREE.OctahedronGeometry(0.068, 1)),
      pendantMat
    );
    heldPendant.position.set(0, -0.44, 0.05);
    rightArm.add(rArmMesh, heldPendant);

    group.add(dress, torso, shawl, head, hair, hairFall, leftArm, rightArm);
    this.asciiActorsGroup.add(group);
    this.mother = { group, leftArm, rightArm, heldPendant };

    // Floating Pendant Light Orb transferring between Mother and Hero in Scene 1
    this.pendantTransferOrb = new THREE.Mesh(
      this._trackGeo(new THREE.OctahedronGeometry(0.095, 1)),
      pendantMat
    );
    this.pendantTransferOrb.visible = false;
    this.fxParticlesGroup.add(this.pendantTransferOrb);
  }

  _spawnVillagersAndChildren() {
    const tunicMats = [
      this._trackMat(new THREE.MeshStandardMaterial({ color: 0xaab4be, roughness: 0.78 })),
      this._trackMat(new THREE.MeshStandardMaterial({ color: 0x7c8792, roughness: 0.82 })),
    ];
    const darkMat = this._trackMat(
      new THREE.MeshStandardMaterial({ color: 0x2c3038, roughness: 0.85 })
    );
    const skinMat = this._trackMat(
      new THREE.MeshStandardMaterial({ color: 0xbec5cc, roughness: 0.65 })
    );

    const torsoGeo = this._trackGeo(new THREE.CylinderGeometry(0.16, 0.19, 0.56, 10));
    const legGeo = this._trackGeo(new THREE.CapsuleGeometry(0.058, 0.44, 4, 8));
    const armGeo = this._trackGeo(new THREE.CapsuleGeometry(0.045, 0.34, 4, 8));
    const headGeo = this._trackGeo(new THREE.SphereGeometry(0.11, 10, 8));

    const buildPerson = (scale, matIdx) => {
      const vg = new THREE.Group();
      const torso = new THREE.Mesh(torsoGeo, tunicMats[matIdx % tunicMats.length]);
      torso.position.y = 0.94;
      const head = new THREE.Mesh(headGeo, skinMat);
      head.position.y = 1.36;

      const leftLeg = new THREE.Group();
      leftLeg.position.set(-0.08, 0.66, 0);
      const lLegMesh = new THREE.Mesh(legGeo, darkMat);
      lLegMesh.position.y = -0.28;
      leftLeg.add(lLegMesh);

      const rightLeg = new THREE.Group();
      rightLeg.position.set(0.08, 0.66, 0);
      const rLegMesh = new THREE.Mesh(legGeo, darkMat);
      rLegMesh.position.y = -0.28;
      rightLeg.add(rLegMesh);

      const leftArm = new THREE.Group();
      leftArm.position.set(-0.22, 1.15, 0);
      const lArmMesh = new THREE.Mesh(armGeo, tunicMats[matIdx % tunicMats.length]);
      lArmMesh.position.y = -0.18;
      leftArm.add(lArmMesh);

      const rightArm = new THREE.Group();
      rightArm.position.set(0.22, 1.15, 0);
      const rArmMesh = new THREE.Mesh(armGeo, tunicMats[matIdx % tunicMats.length]);
      rArmMesh.position.y = -0.18;
      rightArm.add(rArmMesh);

      vg.add(torso, head, leftLeg, rightLeg, leftArm, rightArm);
      vg.scale.setScalar(scale);
      return { group: vg, leftLeg, rightLeg, leftArm, rightArm };
    };

    const adultSpots = [
      { x: -6.4, z: 2.0 },
      { x: 6.2, z: 2.8 },
      { x: -3.8, z: 4.4 },
    ];
    for (let i = 0; i < adultSpots.length; i++) {
      const person = buildPerson(1.0, i);
      const s = adultSpots[i];
      person.group.position.set(s.x, this.terrain.getHeightAt(s.x, s.z), s.z);
      this.asciiActorsGroup.add(person.group);
      this.villagers.push({ ...person, baseX: s.x, baseZ: s.z, phase: i * 1.9 });
    }

    // 2 Children playing joyfully near the left cottage in Scene 1
    const childSpots = [
      { cx: -7.8, cz: 0.4, r: 1.4, phase: 0 },
      { cx: -7.8, cz: 0.4, r: 1.4, phase: Math.PI },
    ];
    for (let i = 0; i < childSpots.length; i++) {
      const child = buildPerson(0.68, i + 1);
      this.asciiActorsGroup.add(child.group);
      this.playingChildren.push({ ...child, ...childSpots[i] });
    }
  }

  _spawnVoidKingAndPortal() {
    const voidArmorMat = this._trackMat(
      new THREE.MeshStandardMaterial({ color: 0x3b3348, roughness: 0.38, metalness: 0.48 })
    );
    const voidCapeMat = this._trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x241d30,
        roughness: 0.78,
        side: THREE.DoubleSide,
      })
    );
    const voidGlowMat = this._trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffe0ff,
        emissive: 0xc95cff,
        emissiveIntensity: 3.6,
      })
    );

    const group = new THREE.Group();
    const lowerRobe = new THREE.Mesh(
      this._trackGeo(new THREE.CylinderGeometry(0.32, 0.72, 1.45, 14)),
      voidCapeMat
    );
    lowerRobe.position.y = 0.72;

    const chestPoints = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.29, 0.05),
      new THREE.Vector2(0.46, 0.55),
      new THREE.Vector2(0.52, 0.92),
      new THREE.Vector2(0.32, 1.1),
      new THREE.Vector2(0.0, 1.15),
    ];
    const chest = new THREE.Mesh(
      this._trackGeo(new THREE.LatheGeometry(chestPoints, 14)),
      voidArmorMat
    );
    chest.position.y = 1.35;

    const pauldronL = new THREE.Mesh(
      this._trackGeo(new THREE.ConeGeometry(0.3, 0.62, 6)),
      voidGlowMat
    );
    pauldronL.position.set(-0.58, 2.32, 0);
    pauldronL.rotation.z = 0.75;
    const pauldronR = pauldronL.clone();
    pauldronR.position.set(0.58, 2.32, 0);
    pauldronR.rotation.z = -0.75;

    const armGeo = this._trackGeo(new THREE.CapsuleGeometry(0.11, 0.68, 6, 10));
    const leftArm = new THREE.Group();
    leftArm.position.set(-0.56, 2.24, 0);
    const lArmMesh = new THREE.Mesh(armGeo, voidArmorMat);
    lArmMesh.position.y = -0.4;
    leftArm.add(lArmMesh);

    const rightArm = new THREE.Group();
    rightArm.position.set(0.56, 2.24, 0);
    const rArmMesh = new THREE.Mesh(armGeo, voidArmorMat);
    rArmMesh.position.y = -0.4;
    rightArm.add(rArmMesh);

    // Subdivided Vertex-Waving Void Cape
    const capeGeo = this._trackGeo(new THREE.PlaneGeometry(1.55, 2.2, 6, 10));
    capeGeo.translate(0, -1.1, 0);
    this._vkCapeBase = new Float32Array(capeGeo.attributes.position.array);
    const cape = new THREE.Mesh(capeGeo, voidCapeMat);
    cape.position.set(0, 2.35, -0.34);

    const helm = new THREE.Mesh(
      this._trackGeo(new THREE.OctahedronGeometry(0.26, 1)),
      voidArmorMat
    );
    helm.scale.set(0.9, 1.2, 0.95);
    helm.position.y = 2.74;

    const crown = new THREE.Mesh(
      this._trackGeo(new THREE.TorusGeometry(0.32, 0.045, 8, 18)),
      voidGlowMat
    );
    crown.rotation.x = Math.PI / 2;
    crown.position.y = 2.94;

    const chestCore = new THREE.Mesh(
      this._trackGeo(new THREE.OctahedronGeometry(0.15, 0)),
      voidGlowMat
    );
    chestCore.position.set(0, 2.02, 0.42);

    group.add(
      lowerRobe,
      chest,
      pauldronL,
      pauldronR,
      leftArm,
      rightArm,
      cape,
      helm,
      crown,
      chestCore
    );
    group.position.set(0.4, this.terrain.getHeightAt(0.4, -4.6), -4.6);
    group.visible = false;
    this.asciiActorsGroup.add(group);
    this.voidKing = { group, leftArm, rightArm, cape };

    // Multi-Ring Swirling Void Portal
    this.portalGroup = new THREE.Group();
    const ringSpecs = [
      { r: 2.15, tube: 0.1, mat: voidGlowMat },
      { r: 1.58, tube: 0.075, mat: voidArmorMat },
      { r: 1.05, tube: 0.055, mat: voidGlowMat },
    ];
    for (const spec of ringSpecs) {
      const ring = new THREE.Mesh(
        this._trackGeo(new THREE.TorusGeometry(spec.r, spec.tube, 10, 32)),
        spec.mat
      );
      this.portalGroup.add(ring);
      this.portalRings.push(ring);
    }
    this.portalGroup.position.set(0.4, 2.2, -5.4);
    this.portalGroup.visible = false;
    this.asciiActorsGroup.add(this.portalGroup);

    // 3 Interlocking Dark Tendril Rings around Mother
    for (let i = 0; i < 3; i++) {
      const chain = new THREE.Mesh(
        this._trackGeo(new THREE.TorusGeometry(0.48 + i * 0.1, 0.032, 8, 24)),
        voidGlowMat
      );
      chain.visible = false;
      this.asciiActorsGroup.add(chain);
      this.voidChains.push(chain);
    }

    // 2 Energy Tether Beams linking Void King's hands to Mother
    const tetherMat = this._trackMat(
      new THREE.LineBasicMaterial({ color: 0xdf8aff, transparent: true, opacity: 0.9 })
    );
    for (let i = 0; i < 2; i++) {
      const geo = this._trackGeo(new THREE.BufferGeometry());
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
      const line = new THREE.Line(geo, tetherMat);
      line.visible = false;
      this.fxParticlesGroup.add(line);
      this.voidTethers.push(line);
    }

    // Hero Cyan Katana Slash Arc & Expanding Void Shockwave Dome
    const slashMat = this._trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x9ee8ff,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
      })
    );
    this.slashArc = new THREE.Mesh(
      this._trackGeo(new THREE.RingGeometry(0.85, 1.35, 20, 1, -0.8, 2.1)),
      slashMat
    );
    this.slashArc.rotation.x = -Math.PI / 2.6;
    this.slashArc.visible = false;
    this.fxParticlesGroup.add(this.slashArc);

    const shockMat = this._trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xd48aff,
        transparent: true,
        opacity: 0.48,
        wireframe: true,
      })
    );
    this.shockwaveSphere = new THREE.Mesh(
      this._trackGeo(new THREE.IcosahedronGeometry(1.0, 2)),
      shockMat
    );
    this.shockwaveSphere.visible = false;
    this.fxParticlesGroup.add(this.shockwaveSphere);

    // Warm Golden-Cyan Pendant Halo Ring around Hero in Scene 4 rain
    const haloMat = this._trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffe8a6,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
      })
    );
    this.heroPendantHalo = new THREE.Mesh(
      this._trackGeo(new THREE.RingGeometry(0.32, 0.44, 24)),
      haloMat
    );
    this.heroPendantHalo.rotation.x = -Math.PI / 2;
    this.heroPendantHalo.visible = false;
    this.fxParticlesGroup.add(this.heroPendantHalo);
  }

  _spawnAtmosphereAndFX() {
    const voidArmorMat = this._trackMat(
      new THREE.MeshStandardMaterial({ color: 0x352e42, roughness: 0.45, metalness: 0.35 })
    );
    for (let i = 0; i < 4; i++) {
      const scoutGroup = new THREE.Group();
      const cloak = new THREE.Mesh(
        this._trackGeo(new THREE.CylinderGeometry(0.16, 0.42, 1.4, 8)),
        voidArmorMat
      );
      cloak.position.y = 0.7;
      const head = new THREE.Mesh(
        this._trackGeo(new THREE.OctahedronGeometry(0.16, 0)),
        voidArmorMat
      );
      head.position.y = 1.55;
      scoutGroup.add(cloak, head);
      scoutGroup.visible = false;
      this.asciiActorsGroup.add(scoutGroup);
      this.voidScouts.push({ group: scoutGroup, angle: -1.1 + i * 0.72 });
    }

    // Realistic Flapping Wing Birds (Pass 1)
    const birdMat = this._trackMat(
      new THREE.MeshBasicMaterial({ color: 0xdfe8ee, side: THREE.DoubleSide })
    );
    const wingGeo = this._trackGeo(new THREE.PlaneGeometry(0.32, 0.1));
    wingGeo.translate(0.16, 0, 0);

    for (let i = 0; i < 9; i++) {
      const birdGroup = new THREE.Group();
      const leftWing = new THREE.Mesh(wingGeo, birdMat);
      leftWing.rotation.y = Math.PI;
      const rightWing = new THREE.Mesh(wingGeo, birdMat);
      birdGroup.add(leftWing, rightWing);

      birdGroup.position.set((i - 4) * 1.5, 4.4 + (i % 3) * 0.65, -2.5 - (i % 3) * 2.2);
      this.fxParticlesGroup.add(birdGroup);
      this.birds.push({
        group: birdGroup,
        leftWing,
        rightWing,
        phase: i * 0.85,
        baseX: birdGroup.position.x,
        baseZ: birdGroup.position.z,
      });
    }

    // Golden Sunlit Pollen Motes (Scene 1)
    const pollenMat = this._trackMat(new THREE.MeshBasicMaterial({ color: 0xffe89e }));
    const pollenGeo = this._trackGeo(new THREE.OctahedronGeometry(0.04, 0));
    for (let i = 0; i < 28; i++) {
      const mesh = new THREE.Mesh(pollenGeo, pollenMat);
      mesh.position.set((Math.random() - 0.5) * 10, 0.4 + Math.random() * 3.0, (Math.random() - 0.5) * 9);
      this.fxParticlesGroup.add(mesh);
      this.goldenPollen.push({
        mesh,
        bx: mesh.position.x,
        by: mesh.position.y,
        bz: mesh.position.z,
        phase: Math.random() * Math.PI * 2,
      });
    }

    // Gentle Cottage Chimney Smoke in Scene 1
    const chimneyMat = this._trackMat(
      new THREE.MeshStandardMaterial({ color: 0x9aa4ae, roughness: 0.95 })
    );
    const chimneyGeo = this._trackGeo(new THREE.IcosahedronGeometry(0.28, 1));
    const chimneyOrigins = [
      [-11.2, 0.3],
      [11.6, 1.3],
    ];
    for (let i = 0; i < 8; i++) {
      const orig = chimneyOrigins[i % 2];
      const puff = new THREE.Mesh(chimneyGeo, chimneyMat);
      this.asciiActorsGroup.add(puff);
      this.chimneySmoke.push({ mesh: puff, ox: orig[0], oz: orig[1], offset: (i % 4) * 1.1 });
    }

    // Rolling Storm Mist Clouds (Scene 2 & 3)
    const mistMat = this._trackMat(
      new THREE.MeshBasicMaterial({ color: 0x1a222b, transparent: true, opacity: 0.38 })
    );
    const mistGeo = this._trackGeo(new THREE.SphereGeometry(2.6, 10, 8));
    for (let i = 0; i < 6; i++) {
      const cloud = new THREE.Mesh(mistGeo, mistMat);
      cloud.scale.set(1.8, 0.45, 1.4);
      cloud.visible = false;
      this.fxParticlesGroup.add(cloud);
      this.stormClouds.push({ mesh: cloud, bx: -14 + i * 5.2, bz: -8 + (i % 2) * 5.5 });
    }

    // Driving Rain Streaks (260 lines, Pass 1 — fast buffer upload on mobile)
    const rainCount = 260;
    const rainGeo = this._trackGeo(new THREE.BufferGeometry());
    this.rainPositions = new Float32Array(rainCount * 6);
    for (let i = 0; i < rainCount; i++) {
      const rx = (Math.random() - 0.5) * 24;
      const ry = Math.random() * 13;
      const rz = (Math.random() - 0.5) * 24;
      this.rainPositions[i * 6] = rx;
      this.rainPositions[i * 6 + 1] = ry;
      this.rainPositions[i * 6 + 2] = rz;
      this.rainPositions[i * 6 + 3] = rx - 0.09;
      this.rainPositions[i * 6 + 4] = ry - 0.52;
      this.rainPositions[i * 6 + 5] = rz + 0.06;
    }
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    const rainMat = this._trackMat(
      new THREE.LineBasicMaterial({ color: 0xb8d0de, transparent: true, opacity: 0.68 })
    );
    this.rainMesh = new THREE.LineSegments(rainGeo, rainMat);
    this.rainMesh.visible = false;
    this.fxParticlesGroup.add(this.rainMesh);

    // Cottage Fire Plumes & Smoke Puffs
    const firePositions = [
      [-10.6, 1.4],
      [-11.8, 0.2],
      [11.0, 2.2],
      [12.2, 1.0],
    ];
    const flameMat = this._trackMat(
      new THREE.MeshBasicMaterial({ color: 0xff9f48, transparent: true, opacity: 0.85 })
    );
    const flameCoreGeo = this._trackGeo(new THREE.ConeGeometry(0.45, 1.5, 6));
    for (let i = 0; i < firePositions.length; i++) {
      const [fx, fz] = firePositions[i];
      const fy = this.terrain.getHeightAt(fx, fz) + 1.8;
      const flame = new THREE.Mesh(flameCoreGeo, flameMat);
      flame.position.set(fx, fy, fz);
      flame.visible = false;
      this.fxParticlesGroup.add(flame);

      this.fireColumns.push({ mesh: flame, baseY: fy, phase: i * 1.7 });
    }

    const smokeMat = this._trackMat(
      new THREE.MeshStandardMaterial({ color: 0x4b5058, roughness: 0.95 })
    );
    const smokeGeo = this._trackGeo(new THREE.IcosahedronGeometry(0.55, 1));
    for (let i = 0; i < 12; i++) {
      const fp = firePositions[i % firePositions.length];
      const puff = new THREE.Mesh(smokeGeo, smokeMat);
      puff.position.set(fp[0], 2.5 + (i % 3) * 1.2, fp[1]);
      puff.visible = false;
      this.asciiActorsGroup.add(puff);
      this.smokePuffs.push({
        mesh: puff,
        originX: fp[0],
        originZ: fp[1],
        offset: (i % 3) * 1.4,
      });
    }

    const emberMat = this._trackMat(new THREE.MeshBasicMaterial({ color: 0xffc67d }));
    const emberGeo = this._trackGeo(new THREE.OctahedronGeometry(0.055, 0));
    for (let i = 0; i < 36; i++) {
      const mesh = new THREE.Mesh(emberGeo, emberMat);
      mesh.position.set((Math.random() - 0.5) * 16, Math.random() * 4, (Math.random() - 0.5) * 14);
      mesh.visible = false;
      this.fxParticlesGroup.add(mesh);
      this.embers.push({ mesh, speed: 1.4 + Math.random() * 1.8, drift: Math.random() * Math.PI * 2 });
    }

    // Jagged Forked Lightning Bolts
    const boltMat = this._trackMat(
      new THREE.LineBasicMaterial({ color: 0xe6f4ff, transparent: true, opacity: 0.95 })
    );
    for (let b = 0; b < 2; b++) {
      const pts = [];
      let bx = b === 0 ? -5.5 : 6.2;
      let by = 14.0;
      const bz = -15.5;
      pts.push(bx, by, bz);
      for (let seg = 1; seg <= 6; seg++) {
        bx += (Math.random() - 0.5) * 1.8;
        by -= 2.1;
        pts.push(bx, by, bz);
        if (seg < 6) pts.push(bx, by, bz);
      }
      const boltGeo = this._trackGeo(new THREE.BufferGeometry());
      boltGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
      const bolt = new THREE.LineSegments(boltGeo, boltMat);
      bolt.visible = false;
      this.fxParticlesGroup.add(bolt);
      this.lightningBolts.push({ mesh: bolt, timer: 0 });
    }

    // Floating Stone Debris pulled around the Void Portal
    const debrisMat = this._trackMat(
      new THREE.MeshStandardMaterial({ color: 0x707884, roughness: 0.88, flatShading: true })
    );
    const debrisGeo = this._trackGeo(new THREE.DodecahedronGeometry(0.16, 0));
    for (let i = 0; i < 14; i++) {
      const rock = new THREE.Mesh(debrisGeo, debrisMat);
      rock.visible = false;
      this.asciiActorsGroup.add(rock);
      this.portalDebris.push({
        mesh: rock,
        angle: (i / 14) * Math.PI * 2,
        radius: 1.6 + (i % 3) * 0.65,
        heightOffset: (i % 4) * 0.55 - 0.6,
        speed: 1.2 + (i % 3) * 0.5,
      });
    }
  }

  _cleanupCinematicActors() {
    this.asciiActorsGroup.clear();
    this.fxParticlesGroup.clear();
    const structuresGroup = this.environmentProps.getStructuresGroup();
    this.asciiActorsGroup.removeFromParent();
    structuresGroup.userData._meshVersion = (structuresGroup.userData._meshVersion || 0) + 1;
    this.fxParticlesGroup.removeFromParent();

    for (const g of this._geometries) g.dispose();
    for (const m of this._materials) m.dispose();
    this._geometries = [];
    this._materials = [];

    this.mother = null;
    this.pendantTransferOrb = null;
    this.voidKing = null;
    this._vkCapeBase = null;
    this.portalGroup = null;
    this.portalRings = [];
    this.voidChains = [];
    this.voidTethers = [];
    this.shockwaveSphere = null;
    this.slashArc = null;
    this.heroPendantHalo = null;
    this.villagers = [];
    this.playingChildren = [];
    this.voidScouts = [];
    this.birds = [];
    this.rainMesh = null;
    this.rainPositions = null;
    this.embers = [];
    this.goldenPollen = [];
    this.fireColumns = [];
    this.smokePuffs = [];
    this.chimneySmoke = [];
    this.stormClouds = [];
    this.lightningBolts = [];
    this.portalDebris = [];
    this.accentLight = null;
  }

  _applySceneMood(idx, immediate = false) {
    if (this._tagEl) this._tagEl.textContent = OPENING_SCENES[idx].label;
    this._dots?.forEach((dot, dIdx) => {
      dot.classList.toggle('active', dIdx === idx);
      dot.classList.toggle('done', dIdx < idx);
    });

    if (idx === 0) {
      if (this.accentLight) {
        this.accentLight.color.setHex(0xffe7b8);
        this.accentLight.intensity = 1.8;
        this.accentLight.position.set(-1.55, 1.8, -1.0);
      }
      this.sceneManager.setLightingMood('peaceful', immediate);
      this.environmentProps.setCottageLightsLit(true);
      this.audioManager?.setMood('peaceful');
      this.audioManager?.setWeatherAmbience({
        rain: 0,
        wind: 0.05,
        brook: 0.14,
        fire: 0,
        voidHum: 0,
      });
    } else if (idx === 1) {
      if (this.accentLight) {
        this.accentLight.color.setHex(0xff8c3a);
        this.accentLight.intensity = 2.6;
        this.accentLight.position.set(0, 2.2, -3.5);
      }
      this.sceneManager.setLightingMood('storm', false);
      this.environmentProps.setCottageLightsLit(false);
      this.audioManager?.setMood('storm');
      this.audioManager?.setWeatherAmbience({
        rain: 0.34,
        wind: 0.28,
        brook: 0,
        fire: 0.22,
        voidHum: 0.05,
      });
      this._triggerThunder('s2_start');
    } else if (idx === 2) {
      if (this.accentLight) {
        this.accentLight.color.setHex(0xd270ff);
        this.accentLight.intensity = 2.8;
        this.accentLight.position.set(0.4, 2.4, -3.8);
      }
      this.sceneManager.setLightingMood('storm', false);
      this.audioManager?.setMood('storm');
      this.audioManager?.setWeatherAmbience({
        rain: 0.3,
        wind: 0.26,
        brook: 0,
        fire: 0.16,
        voidHum: 0.22,
      });
      this._triggerThunder('s3_start');
    } else {
      if (this.accentLight) {
        this.accentLight.color.setHex(0xffe9a6);
        this.accentLight.intensity = 1.4;
        this.accentLight.position.set(0, 1.6, 0.4);
      }
      this.sceneManager.setLightingMood('default', false);
      this.audioManager?.setMood('explore');
      this.audioManager?.setWeatherAmbience({
        rain: 0.24,
        wind: 0.1,
        brook: 0,
        fire: 0.04,
        voidHum: 0,
      });
    }
  }

  _triggerThunder(key) {
    if (this._thunderTriggered.has(key)) return;
    this._thunderTriggered.add(key);
    this.sceneManager.triggerLightningFlash(5.2);
    this._shakeStrength = Math.max(this._shakeStrength, 0.14);
    for (const b of this.lightningBolts) {
      b.timer = 0.26;
    }
    this.audioManager?.playThunder();
  }

  update(deltaSeconds, elapsedSeconds) {
    if (!this.active) return;

    this.sceneElapsed += deltaSeconds;
    const currentScene = OPENING_SCENES[this.sceneIndex];

    if (this.sceneElapsed >= currentScene.duration) {
      this.sceneIndex += 1;
      this.sceneElapsed = 0;
      if (this.sceneIndex >= OPENING_SCENES.length) {
        this._finish();
        return;
      }
      this._applySceneMood(this.sceneIndex, false);
    }

    const scene = OPENING_SCENES[this.sceneIndex];
    const t = this.sceneElapsed;

    let activeLine = scene.lines[0];
    let activeLineIdx = 0;
    for (let i = 0; i < scene.lines.length; i++) {
      if (t >= scene.lines[i].at) {
        activeLine = scene.lines[i];
        activeLineIdx = i;
      }
    }

    const lineKey = `${scene.id}_${activeLineIdx}`;
    if (lineKey !== this._lastLineKey) {
      this._lastLineKey = lineKey;
      if (this._dialogueBox) {
        this._dialogueBox.classList.remove('dialogue-pulse');
        requestAnimationFrame(() => {
          this._dialogueBox?.classList.add('dialogue-pulse');
        });
      }
      if (this._speakerEl) {
        this._speakerEl.textContent = activeLine.speaker === 'Title' ? '' : activeLine.speaker;
      }
      if (this._textEl) {
        this._textEl.textContent = activeLine.text;
      }
      this.voiceManager?.speakOnce(lineKey, activeLine.speaker, activeLine.text);
    }

    const showTitle = this.sceneIndex === 3 && t >= 9.0;
    if (showTitle !== this._lastShowTitle) {
      this._lastShowTitle = showTitle;
      if (this._titleCardEl) {
        this._titleCardEl.classList.toggle('hidden', !showTitle);
      }
    }
    if (showTitle && !this._titleSwellPlayed) {
      this._titleSwellPlayed = true;
      this.audioManager?.playTitleSwell();
    }

    // Smooth black cinema dissolve curtain at scene starts & ends (only update DOM when alpha changes)
    if (this._curtainEl) {
      let fadeAlpha = 0;
      if (t < 0.65) fadeAlpha = 1 - easeInOut(t / 0.65);
      else if (t > scene.duration - 0.65) {
        fadeAlpha = easeInOut((t - (scene.duration - 0.65)) / 0.65);
      }
      const nextOp = fadeAlpha <= 0.004 ? '0' : fadeAlpha.toFixed(2);
      if (nextOp !== this._lastCurtainOpacity) {
        this._lastCurtainOpacity = nextOp;
        this._curtainEl.style.opacity = nextOp;
      }
    }

    for (const b of this.lightningBolts) {
      if (b.timer > 0) {
        b.timer = Math.max(0, b.timer - deltaSeconds);
        b.mesh.visible = b.timer > 0;
      } else {
        b.mesh.visible = false;
      }
    }
    if (this._shakeStrength > 0.001) {
      this._shakeStrength = Math.max(0, this._shakeStrength - deltaSeconds * 0.45);
    }

    this._updateChoreography(this.sceneIndex, t, deltaSeconds, elapsedSeconds);
  }

  _applyCinematicCamera(pos, lookAt, elapsed, fov = 40) {
    // Subtle handheld film breathing
    pos.x += Math.sin(elapsed * 0.7) * 0.03;
    pos.y += Math.cos(elapsed * 0.9) * 0.02;
    if (this._shakeStrength > 0.001) {
      pos.x += Math.sin(elapsed * 47) * this._shakeStrength;
      pos.y += Math.cos(elapsed * 53) * this._shakeStrength * 0.7;
    }
    this.cameraController.setCinematicOverride(pos, lookAt, fov);
  }

  _updateChoreography(idx, t, dt, elapsed) {
    const heroPos = this.hero.getPosition();

    // SCENE 1: Peaceful Greenwood Valley & Pendant Gift
    if (idx === 0) {
      for (const v of this.villagers) {
        const stride = Math.sin(elapsed * 3.8 + v.phase);
        v.group.position.x = v.baseX + Math.sin(elapsed * 0.7 + v.phase) * 1.1;
        v.group.rotation.y = Math.cos(elapsed * 0.7 + v.phase) > 0 ? Math.PI / 2 : -Math.PI / 2;
        v.leftLeg.rotation.x = stride * 0.45;
        v.rightLeg.rotation.x = -stride * 0.45;
        v.leftArm.rotation.x = -stride * 0.35;
        v.rightArm.rotation.x = stride * 0.35;
      }

      for (const ch of this.playingChildren) {
        const ang = elapsed * 1.8 + ch.phase;
        const px = ch.cx + Math.cos(ang) * ch.r;
        const pz = ch.cz + Math.sin(ang) * ch.r;
        ch.group.position.set(px, this.terrain.getHeightAt(px, pz), pz);
        ch.group.rotation.y = -ang;
        const runStride = Math.sin(elapsed * 9.5 + ch.phase);
        ch.leftLeg.rotation.x = runStride * 0.65;
        ch.rightLeg.rotation.x = -runStride * 0.65;
        ch.leftArm.rotation.x = -runStride * 0.55;
        ch.rightArm.rotation.x = runStride * 0.55;
      }

      for (const b of this.birds) {
        b.group.position.x = b.baseX + Math.sin(elapsed * 0.9 + b.phase) * 2.4;
        b.group.position.y = 4.5 + Math.sin(elapsed * 2.2 + b.phase) * 0.35;
        const flap = Math.sin(elapsed * 9.5 + b.phase) * 0.55;
        b.leftWing.rotation.z = -flap;
        b.rightWing.rotation.z = flap;
      }

      for (const p of this.goldenPollen) {
        p.mesh.visible = true;
        p.mesh.position.set(
          p.bx + Math.sin(elapsed * 0.8 + p.phase) * 0.45,
          p.by + Math.sin(elapsed * 1.2 + p.phase) * 0.3,
          p.bz + Math.cos(elapsed * 0.7 + p.phase) * 0.45
        );
      }

      for (let i = 0; i < this.chimneySmoke.length; i++) {
        const s = this.chimneySmoke[i];
        s.mesh.visible = true;
        const cyc = ((elapsed * 0.55 + s.offset) % 4.4) / 4.4;
        s.mesh.position.set(s.ox + cyc * 0.8, 4.9 + cyc * 3.5, s.oz - cyc * 0.4);
        s.mesh.scale.setScalar(0.5 + cyc * 1.1);
      }

      // Smooth Mother-Hero pendant transfer choreography (clean side-by-side separation)
      const stepBlend = easeInOut((t - 2.0) / 2.6);
      const giveBlend = easeInOut((t - 5.2) / 1.8);
      const heroReach = easeInOut((t - 7.0) / 1.4) * (1 - easeInOut((t - 13.0) / 1.8));

      if (this.mother) {
        const mx = THREE.MathUtils.lerp(-1.45, -0.82, stepBlend);
        const mz = THREE.MathUtils.lerp(-1.05, -0.45, stepBlend);
        this.mother.group.position.set(mx, this.terrain.getHeightAt(mx, mz), mz);
        this.mother.group.rotation.y = 1.05;
        this.mother.rightArm.rotation.x = THREE.MathUtils.lerp(-0.1, -1.08, giveBlend);
        this.mother.rightArm.rotation.z = THREE.MathUtils.lerp(0.1, -0.25, giveBlend);
        this.mother.leftArm.rotation.x = THREE.MathUtils.lerp(-0.08, -0.55, giveBlend);
        this.mother.leftArm.rotation.z = -0.1 - Math.sin(elapsed * 1.8) * 0.03;
      }

      if (this.pendantTransferOrb) {
        const orbActive = t > 5.8 && t < 13.5;
        this.pendantTransferOrb.visible = orbActive;
        if (orbActive) {
          const transfer = easeInOut((t - 8.2) / 3.0);
          const ox = THREE.MathUtils.lerp(-0.48, 0.35, transfer);
          const oy = THREE.MathUtils.lerp(1.38, 1.42, transfer) + Math.sin(transfer * Math.PI) * 0.25;
          const oz = THREE.MathUtils.lerp(-0.32, 0.02, transfer);
          this.pendantTransferOrb.position.set(ox, oy, oz);
          this.pendantTransferOrb.rotation.y = elapsed * 2.5;
          if (transfer > 0.2 && !this._giftChimePlayed) {
            this._giftChimePlayed = true;
            this.audioManager?.playDiscoveryChime();
          }
        }
      }

      this.hero.update(dt, elapsed, {
        speedRatio: 0,
        isGrounded: true,
        verticalVelocity: 0,
        poseOverride: heroReach > 0.02 ? 'reach' : null,
        poseAmount: heroReach,
      });

      // Multi-shot cinema framing: wide aerial village descent -> intimate pendant close-up
      if (t < 4.8) {
        const shotA = easeInOut(t / 4.8);
        this._camPos.set(
          THREE.MathUtils.lerp(5.2, 2.3, shotA),
          THREE.MathUtils.lerp(5.8, 2.8, shotA),
          THREE.MathUtils.lerp(7.8, 4.3, shotA)
        );
        this._camLook.set(
          THREE.MathUtils.lerp(-1.2, -0.5, shotA),
          THREE.MathUtils.lerp(1.8, 1.32, shotA),
          THREE.MathUtils.lerp(-0.8, -0.45, shotA)
        );
        this._applyCinematicCamera(this._camPos, this._camLook, elapsed, THREE.MathUtils.lerp(42, 38, shotA));
      } else {
        const shotB = easeInOut((t - 4.8) / (OPENING_SCENES[0].duration - 4.8));
        this._camPos.set(
          THREE.MathUtils.lerp(1.5, 1.05, shotB),
          THREE.MathUtils.lerp(2.2, 2.02, shotB),
          THREE.MathUtils.lerp(2.9, 2.45, shotB)
        );
        this._camLook.set(-0.35, 1.32, -0.35);
        this._applyCinematicCamera(this._camPos, this._camLook, elapsed, THREE.MathUtils.lerp(36, 33, shotB));
      }
      return;
    }

    // SCENE 2: Darkness Arrives, Rolling Mist, Lightning, Fire & Smoke, Villagers Flee
    if (idx === 1) {
      if (t > 6.2) this._triggerThunder('s2_mid');
      if (this.pendantTransferOrb) this.pendantTransferOrb.visible = false;
      for (const p of this.goldenPollen) p.mesh.visible = false;
      for (const s of this.chimneySmoke) s.mesh.visible = false;

      for (const cloud of this.stormClouds) {
        cloud.mesh.visible = true;
        cloud.mesh.position.set(
          cloud.bx + Math.sin(elapsed * 0.35) * 4.5,
          3.4 + Math.sin(elapsed * 0.6 + cloud.bx) * 0.35,
          cloud.bz + t * 0.35
        );
      }

      for (const v of this.villagers) {
        const runStride = Math.sin(elapsed * 12.0 + v.phase);
        const dir = v.baseX >= 0 ? 1 : -1;
        v.group.position.x += dir * dt * 3.2;
        v.group.position.z -= dt * 1.6;
        v.group.rotation.y = dir > 0 ? Math.PI * 0.65 : -Math.PI * 0.65;
        v.leftLeg.rotation.x = runStride * 0.72;
        v.rightLeg.rotation.x = -runStride * 0.72;
        v.leftArm.rotation.x = -runStride * 0.65;
        v.rightArm.rotation.x = runStride * 0.65;
      }

      for (const ch of this.playingChildren) {
        ch.group.position.x -= dt * 3.4;
        ch.group.position.z -= dt * 1.2;
        ch.group.rotation.y = -Math.PI * 0.6;
        const s = Math.sin(elapsed * 14);
        ch.leftLeg.rotation.x = s * 0.7;
        ch.rightLeg.rotation.x = -s * 0.7;
      }

      for (const b of this.birds) {
        b.group.position.y += dt * 3.8;
        b.group.position.z -= dt * 4.4;
        const flap = Math.sin(elapsed * 14.0 + b.phase) * 0.7;
        b.leftWing.rotation.z = -flap;
        b.rightWing.rotation.z = flap;
      }

      for (let i = 0; i < this.voidScouts.length; i++) {
        const s = this.voidScouts[i];
        s.group.visible = t > 1.8;
        const r = Math.max(4.6, 12.5 - t * 0.72);
        const sx = Math.sin(s.angle) * r;
        const sz = -Math.cos(s.angle) * r;
        s.group.position.set(sx, this.terrain.getHeightAt(sx, sz) + Math.sin(elapsed * 3 + i) * 0.08, sz);
      }

      this._updateRain(dt, true);
      this._updateEmbers(dt, elapsed, true);
      this._updateFiresAndSmoke(elapsed, true, true);
      this.hero.update(dt, elapsed, { speedRatio: 0, isGrounded: true, verticalVelocity: 0 });

      // Multi-shot storm framing: low skyward omen -> wide village chaos tracking
      if (t < 4.5) {
        const shotA = easeInOut(t / 4.5);
        this._camPos.set(
          THREE.MathUtils.lerp(1.6, 2.2, shotA),
          THREE.MathUtils.lerp(1.35, 2.1, shotA),
          THREE.MathUtils.lerp(3.1, 4.2, shotA)
        );
        this._camLook.set(0, THREE.MathUtils.lerp(3.4, 2.2, shotA), -6.5);
        this._applyCinematicCamera(this._camPos, this._camLook, elapsed, 43);
      } else {
        const shotB = easeInOut((t - 4.5) / (OPENING_SCENES[1].duration - 4.5));
        this._camPos.set(
          THREE.MathUtils.lerp(3.4, 4.6, shotB),
          THREE.MathUtils.lerp(4.2, 5.1, shotB),
          THREE.MathUtils.lerp(6.2, 7.2, shotB)
        );
        this._camLook.set(0, 1.45, -2.8);
        this._applyCinematicCamera(this._camPos, this._camLook, elapsed, 44);
      }
      return;
    }

    // SCENE 3: Void King Emerges, Captures Mother, Hero Katana Slash vs. Shockwave
    if (idx === 2) {
      if (t > 9.8) this._triggerThunder('s3_blast');

      for (const ch of this.playingChildren) ch.group.visible = false;
      this._updateRain(dt, true);
      this._updateEmbers(dt, elapsed, true);
      this._updateFiresAndSmoke(elapsed, true, true);

      if (this.portalGroup) {
        this.portalGroup.visible = t < 12.8;
        const pScale = t < 1.5 ? easeInOut(t / 1.5) : t > 11.4 ? Math.max(0.05, 1 - easeInOut((t - 11.4) / 1.4)) : 1;
        this.portalGroup.scale.setScalar(pScale);
        for (let r = 0; r < this.portalRings.length; r++) {
          this.portalRings[r].rotation.z = elapsed * (r % 2 === 0 ? 2.5 : -3.2);
          this.portalRings[r].rotation.x = Math.sin(elapsed * 1.4 + r) * 0.25;
        }
      }

      for (const d of this.portalDebris) {
        d.mesh.visible = t > 0.5 && t < 12.6;
        if (d.mesh.visible) {
          const a = d.angle + elapsed * d.speed;
          d.mesh.position.set(
            0.4 + Math.cos(a) * d.radius,
            2.1 + d.heightOffset + Math.sin(elapsed * 2 + a) * 0.35,
            -5.2 + Math.sin(a) * d.radius * 0.6
          );
          d.mesh.rotation.set(a, a * 0.7, 0);
        }
      }

      if (this.voidKing) {
        this.voidKing.group.visible = t > 0.6 && t < 12.2;
        const stepU = easeInOut((t - 0.6) / 2.8);
        const approachZ = THREE.MathUtils.lerp(-5.0, -2.55, stepU);
        this.voidKing.group.position.set(
          0.3,
          this.terrain.getHeightAt(0.3, approachZ) + Math.sin(elapsed * 2.2) * 0.07,
          approachZ
        );
        const castLift = easeInOut((t - 5.2) / 1.1);
        this.voidKing.rightArm.rotation.x = -1.35 * castLift;
        this.voidKing.rightArm.rotation.z = -0.25 * castLift;
        this.voidKing.leftArm.rotation.x = -0.6 * castLift;

        // Vertex-waving Void King Cape
        if (this._vkCapeBase && this.voidKing.cape) {
          const cPos = this.voidKing.cape.geometry.attributes.position;
          for (let i = 0; i < cPos.count; i++) {
            const by = this._vkCapeBase[i * 3 + 1];
            const bz = this._vkCapeBase[i * 3 + 2];
            const lenT = Math.min(1, Math.max(0, -by / 2.2));
            const wave = Math.sin(elapsed * 5.2 - lenT * 4.5) * 0.14 * lenT;
            cPos.setZ(i, bz - lenT * 0.35 + wave);
          }
          cPos.needsUpdate = true;
        }
      }

      if (this.mother) {
        this.mother.group.visible = t < 11.8;
        const recoil = easeInOut((t - 5.8) / 0.9);
        this.mother.leftArm.rotation.x = -0.85 * recoil;
        this.mother.rightArm.rotation.x = -0.95 * recoil;

        if (t > 7.4) {
          const pull = easeInOut((t - 7.4) / 3.9);
          this.mother.group.position.x = THREE.MathUtils.lerp(-0.88, 0.35, pull);
          this.mother.group.position.z = THREE.MathUtils.lerp(-0.72, -4.8, pull);
          this.mother.group.position.y =
            this.terrain.getHeightAt(this.mother.group.position.x, this.mother.group.position.z) +
            pull * 0.72;
        }

        const mx = this.mother.group.position.x;
        const my = this.mother.group.position.y;
        const mz = this.mother.group.position.z;
        for (let c = 0; c < this.voidChains.length; c++) {
          const chain = this.voidChains[c];
          chain.visible = t > 5.9 && t < 11.8;
          chain.position.set(mx, my + 0.9 + c * 0.15, mz);
          chain.rotation.set(Math.PI / 2 + Math.sin(elapsed * 2 + c) * 0.35, elapsed * (c + 1), c);
        }

        // Jagged Purple Energy Tether Beams from Void King's hands to Mother
        const showTethers = t > 5.9 && t < 11.6 && this.voidKing;
        for (let i = 0; i < this.voidTethers.length; i++) {
          const line = this.voidTethers[i];
          line.visible = showTethers;
          if (!showTethers) continue;
          const arr = line.geometry.attributes.position.array;
          const sx = this.voidKing.group.position.x + (i === 0 ? 0.55 : -0.55);
          const sy = this.voidKing.group.position.y + 2.3;
          const sz = this.voidKing.group.position.z + 0.45;
          const ex = this.mother.group.position.x;
          const ey = this.mother.group.position.y + 1.0;
          const ez = this.mother.group.position.z;
          for (let p = 0; p < 4; p++) {
            const u = p / 3;
            const jitter = p > 0 && p < 3 ? Math.sin(elapsed * 26 + p * 3 + i) * 0.18 : 0;
            arr[p * 3] = THREE.MathUtils.lerp(sx, ex, u) + jitter;
            arr[p * 3 + 1] = THREE.MathUtils.lerp(sy, ey, u) + Math.cos(elapsed * 22 + p) * 0.12;
            arr[p * 3 + 2] = THREE.MathUtils.lerp(sz, ez, u);
          }
          line.geometry.attributes.position.needsUpdate = true;
        }
      }

      // Hero charges with katana slash arc (t=9.2..11.2), then shockwave dome blasts him back
      if (this.slashArc) {
        this.slashArc.visible = t >= 10.4 && t <= 11.25;
        if (this.slashArc.visible) {
          this.slashArc.position.set(heroPos.x, heroPos.y + 1.15, heroPos.z - 0.65);
          this.slashArc.rotation.z = (t - 10.4) * 5.0;
        }
      }

      if (this.shockwaveSphere) {
        this.shockwaveSphere.visible = t >= 11.2 && t <= 12.8;
        if (this.shockwaveSphere.visible) {
          const su = (t - 11.2) / 1.6;
          this.shockwaveSphere.position.set(0.25, 1.35, -2.2);
          this.shockwaveSphere.scale.setScalar(0.3 + su * 8.2);
          this.shockwaveSphere.material.opacity = Math.max(0, 0.58 * (1 - su));
        }
      }

      if (t >= 9.2 && t < 11.2) {
        const dash = easeInOut((t - 9.2) / 2.0);
        const hx = THREE.MathUtils.lerp(0.55, 0.1, dash);
        const hz = THREE.MathUtils.lerp(0.15, -1.45, dash);
        this.hero.getGroup().rotation.y = 0.22;
        this.hero.setPosition(hx, this.terrain.getHeightAt(hx, hz), hz);
        const slashAmt = t > 10.2 ? easeInOut((t - 10.2) / 0.6) : 0;
        this.hero.update(dt, elapsed, {
          speedRatio: 0.92,
          isGrounded: true,
          verticalVelocity: 0,
          poseOverride: slashAmt > 0.02 ? 'slash' : null,
          poseAmount: slashAmt,
        });
      } else if (t >= 11.2 && t < 13.4) {
        if (!this._shockwavePlayed) {
          this._shockwavePlayed = true;
          this._shakeStrength = 0.34;
          this._triggerThunder('s3_blast');
          this.audioManager?.playVoidShockwave();
        }
        const kb = easeInOut((t - 11.2) / 2.2);
        const hz = THREE.MathUtils.lerp(-1.45, 2.2, kb);
        const arcY = Math.sin(kb * Math.PI) * 1.4;
        this.hero.setPosition(0.1, this.terrain.getHeightAt(0.1, hz) + arcY, hz);
        this.hero.update(dt, elapsed, {
          speedRatio: 0,
          isGrounded: false,
          verticalVelocity: (0.5 - kb) * 6,
          landingImpact: kb > 0.85 ? 0.9 : 0,
        });
      } else {
        this.hero.update(dt, elapsed, { speedRatio: 0, isGrounded: true, verticalVelocity: 0 });
      }

      // Multi-shot confrontation: low Void King entrance -> tether side shot -> Hero charge/blast
      if (t < 4.8) {
        const shotA = easeInOut(t / 4.8);
        this._camPos.set(
          THREE.MathUtils.lerp(2.1, 1.6, shotA),
          THREE.MathUtils.lerp(1.55, 2.1, shotA),
          THREE.MathUtils.lerp(1.6, 2.3, shotA)
        );
        this._camLook.set(0.3, 2.2, -3.5);
        this._applyCinematicCamera(this._camPos, this._camLook, elapsed, 36);
      } else if (t < 8.4) {
        const shotB = easeInOut((t - 4.8) / 3.6);
        this._camPos.set(
          THREE.MathUtils.lerp(4.6, 3.9, shotB),
          THREE.MathUtils.lerp(2.7, 3.1, shotB),
          THREE.MathUtils.lerp(-0.6, 1.5, shotB)
        );
        this._camLook.set(-0.2, 1.75, -2.2);
        this._applyCinematicCamera(this._camPos, this._camLook, elapsed, 38);
      } else {
        const shotC = easeInOut((t - 8.4) / (OPENING_SCENES[2].duration - 8.4));
        this._camPos.set(
          THREE.MathUtils.lerp(3.6, 2.9, shotC),
          THREE.MathUtils.lerp(3.2, 3.8, shotC),
          THREE.MathUtils.lerp(4.2, 5.3, shotC)
        );
        this._camLook.set(-0.1, 1.5, -1.6);
        this._applyCinematicCamera(this._camPos, this._camLook, elapsed, THREE.MathUtils.lerp(39, 43, shotC));
      }
      return;
    }

    // SCENE 4: Cold Rain, Hero Kneels Clutching Pendant, Rises Smoothly
    this._updateRain(dt, true);
    this._updateEmbers(dt, elapsed, false);
    this._updateFiresAndSmoke(elapsed, false, true);
    if (this.mother) this.mother.group.visible = false;
    if (this.voidKing) this.voidKing.group.visible = false;
    if (this.portalGroup) this.portalGroup.visible = false;
    if (this.slashArc) this.slashArc.visible = false;
    if (this.shockwaveSphere) this.shockwaveSphere.visible = false;
    for (const line of this.voidTethers) line.visible = false;
    for (const cloud of this.stormClouds) cloud.mesh.visible = false;
    for (const d of this.portalDebris) d.mesh.visible = false;
    for (const c of this.voidChains) c.visible = false;
    for (const s of this.voidScouts) s.group.visible = false;

    const kneelAmount = 1 - easeInOut((t - 2.6) / 3.2);
    this.hero.getGroup().rotation.y = 0.16;
    this.hero.update(dt, elapsed, {
      speedRatio: 0,
      isGrounded: true,
      verticalVelocity: 0,
      poseOverride: kneelAmount > 0.02 ? 'kneel' : null,
      poseAmount: kneelAmount,
    });

    if (this.heroPendantHalo) {
      this.heroPendantHalo.visible = true;
      this.heroPendantHalo.position.set(heroPos.x, heroPos.y + 0.06, heroPos.z);
      const pulse = 1.0 + Math.sin(elapsed * 3.0) * 0.18;
      this.heroPendantHalo.scale.setScalar(pulse);
    }

    // Multi-shot finale: intimate kneeling close-up -> sweeping crane reveal
    if (t < 5.0) {
      const shotA = easeInOut(t / 5.0);
      this._camPos.set(
        THREE.MathUtils.lerp(1.45, 1.15, shotA),
        THREE.MathUtils.lerp(1.35, 1.8, shotA),
        heroPos.z + THREE.MathUtils.lerp(2.35, 3.1, shotA)
      );
      this._camLook.set(heroPos.x, heroPos.y + 1.15, heroPos.z - 0.5);
      this._applyCinematicCamera(this._camPos, this._camLook, elapsed, THREE.MathUtils.lerp(34, 37, shotA));
    } else {
      const shotB = easeInOut((t - 5.0) / 5.5);
      this._camPos.set(
        THREE.MathUtils.lerp(1.15, 0.95, shotB),
        THREE.MathUtils.lerp(1.8, 5.1, shotB),
        heroPos.z + THREE.MathUtils.lerp(3.1, 7.3, shotB)
      );
      this._camLook.set(heroPos.x, heroPos.y + 1.32, heroPos.z - 2.8 * shotB);
      this._applyCinematicCamera(this._camPos, this._camLook, elapsed, THREE.MathUtils.lerp(37, 42, shotB));
    }
  }

  _updateRain(dt, visible) {
    if (!this.rainMesh || !this.rainPositions) return;
    this.rainMesh.visible = visible;
    if (!visible) return;

    const arr = this.rainPositions;
    const count = arr.length / 6;
    for (let i = 0; i < count; i++) {
      const idx = i * 6;
      arr[idx + 1] -= dt * 17;
      arr[idx + 4] -= dt * 17;
      if (arr[idx + 4] < 0) {
        const ny = 10 + Math.random() * 3;
        arr[idx + 1] = ny;
        arr[idx + 4] = ny - 0.52;
      }
    }
    this.rainMesh.geometry.attributes.position.needsUpdate = true;
  }

  _updateEmbers(dt, elapsed, visible) {
    for (let i = 0; i < this.embers.length; i++) {
      const e = this.embers[i];
      e.mesh.visible = visible;
      if (!visible) continue;
      e.mesh.position.y += dt * e.speed;
      e.mesh.position.x += Math.sin(elapsed * 2 + e.drift) * dt * 0.9;
      if (e.mesh.position.y > 6.5) e.mesh.position.y = 0.2;
    }
  }

  _updateFiresAndSmoke(elapsed, fireVisible, smokeVisible) {
    for (const f of this.fireColumns) {
      f.mesh.visible = fireVisible;
      if (fireVisible) {
        const flicker = 0.85 + Math.sin(elapsed * 18 + f.phase) * 0.28;
        f.mesh.scale.set(1, flicker, 1);
        f.mesh.position.y = f.baseY + (flicker - 1) * 0.4;
      }
    }

    for (let i = 0; i < this.smokePuffs.length; i++) {
      const p = this.smokePuffs[i];
      p.mesh.visible = smokeVisible;
      if (!smokeVisible) continue;
      const cycle = ((elapsed * 0.85 + p.offset) % 4.5) / 4.5;
      p.mesh.position.set(
        p.originX + Math.sin(elapsed + i) * 0.4,
        2.2 + cycle * 4.8,
        p.originZ + Math.cos(elapsed * 0.8 + i) * 0.35
      );
      const s = 0.6 + cycle * 1.4;
      p.mesh.scale.setScalar(s);
    }
  }

  dispose() {
    window.removeEventListener('keydown', this._onKeyDown);
    this._cleanupCinematicActors();
    this._overlay.remove();
  }
}
