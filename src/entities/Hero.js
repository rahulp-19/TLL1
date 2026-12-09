import * as THREE from 'three';

/**
 * Hero
 *
 * Realistic, full-bodied athletic warrior built from sculpted procedural
 * geometries (Lathe torso, full sleeves, muscular limbs, curved katana + scabbard)
 * and multi-panel articulated clothing (vertex-rippling cape, 4 hinged coat flaps,
 * and flowing sash ribbons) that react dynamically to air, wind, and movement.
 */
export class Hero {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'Hero';

    this._geometries = [];
    this._materials = [];

    this.pelvisGroup = new THREE.Group();
    this.spineGroup = new THREE.Group();
    this.neckGroup = new THREE.Group();
    this.headGroup = new THREE.Group();

    this.leftShoulder = new THREE.Group();
    this.leftElbow = new THREE.Group();
    this.rightShoulder = new THREE.Group();
    this.rightElbow = new THREE.Group();

    this.leftHip = new THREE.Group();
    this.leftKnee = new THREE.Group();
    this.rightHip = new THREE.Group();
    this.rightKnee = new THREE.Group();

    // Articulated cloth elements that ripple with wind and air
    this.cloakPivot = new THREE.Group();
    this.capeMesh = null;
    this._capeBasePositions = null;
    this.coatFlaps = []; // { group, baseX, baseZ, side }
    this.sashTails = []; // { group, phase }

    this.swordGroup = new THREE.Group();
    this.pendantMesh = null;
    this.pendantLight = null;
    this.hatRimLight = null;

    this._walkCycle = 0;
    this._moveBlend = 0;
    this._airBlend = 0;

    this._buildWarriorHero();
  }

  _trackGeo(geo) {
    this._geometries.push(geo);
    return geo;
  }

  _trackMat(mat) {
    this._materials.push(mat);
    return mat;
  }

  _buildWarriorHero() {
    const coatBrightMat = this._trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd8dce4,
        roughness: 0.56,
        metalness: 0.08,
      })
    );
    const coatMidMat = this._trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xa4aab5,
        roughness: 0.68,
        side: THREE.DoubleSide,
      })
    );
    const capeMat = this._trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xbec4ce,
        roughness: 0.72,
        side: THREE.DoubleSide,
      })
    );
    const darkTrimMat = this._trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x262a31,
        roughness: 0.84,
        side: THREE.DoubleSide,
      })
    );
    const bootMat = this._trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xdce1ea,
        roughness: 0.45,
      })
    );
    const skinMat = this._trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x9fa6b0,
        roughness: 0.58,
      })
    );
    const hatMat = this._trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x8a919c,
        roughness: 0.52,
        side: THREE.DoubleSide,
      })
    );
    const hatRimGlowMat = this._trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xffffff,
        emissiveIntensity: 3.6,
        roughness: 0.08,
      })
    );
    const swordBladeMat = this._trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe8f7ff,
        emissive: 0x6ecbff,
        emissiveIntensity: 3.1,
        roughness: 0.12,
        metalness: 0.3,
        side: THREE.DoubleSide,
      })
    );
    const pendantMat = this._trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0x9be2ff,
        emissiveIntensity: 2.6,
        roughness: 0.1,
      })
    );

    // Pelvis at y = 0.98
    this.pelvisGroup.position.set(0, 0.98, 0);
    this.group.add(this.pelvisGroup);

    // Subtle ground contact shadow disc keeps Hero planted realistically on terrain
    const contactShadowMat = this._trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x030405,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      })
    );
    const contactShadow = new THREE.Mesh(
      this._trackGeo(new THREE.CircleGeometry(0.42, 16)),
      contactShadowMat
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.03;
    this.group.add(contactShadow);

    // Solid hips/pelvis volume
    const pelvisGeo = this._trackGeo(new THREE.SphereGeometry(0.22, 16, 12));
    const pelvisMesh = new THREE.Mesh(pelvisGeo, darkTrimMat);
    pelvisMesh.scale.set(1.18, 0.8, 0.85);
    this.pelvisGroup.add(pelvisMesh);

    // 4 Hinged flowing coat flaps around hips & thighs (react to legs, air, and speed)
    const flapConfigs = [
      { angle: 0, width: 0.34, height: 0.68, mat: coatMidMat, side: 'back', baseX: 0.12 },
      { angle: Math.PI * 0.48, width: 0.32, height: 0.72, mat: coatBrightMat, side: 'right', baseX: 0.08 },
      { angle: -Math.PI * 0.48, width: 0.32, height: 0.72, mat: coatBrightMat, side: 'left', baseX: 0.08 },
      { angle: Math.PI * 0.84, width: 0.24, height: 0.66, mat: coatMidMat, side: 'frontR', baseX: -0.08 },
      { angle: -Math.PI * 0.84, width: 0.24, height: 0.66, mat: coatMidMat, side: 'frontL', baseX: -0.08 },
    ];

    for (const cfg of flapConfigs) {
      const flapPivot = new THREE.Group();
      const radius = 0.23;
      flapPivot.position.set(Math.sin(cfg.angle) * radius, 0.02, Math.cos(cfg.angle) * radius);
      flapPivot.rotation.y = cfg.angle;

      const flapGeo = this._trackGeo(
        new THREE.PlaneGeometry(cfg.width, cfg.height, 2, 5)
      );
      flapGeo.translate(0, -cfg.height * 0.5, 0);
      // Slight natural flare outward at the bottom
      const pos = flapGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const yNorm = -pos.getY(i) / cfg.height;
        pos.setZ(i, yNorm * 0.14);
        pos.setX(i, pos.getX(i) * (1 + yNorm * 0.35));
      }
      flapGeo.computeVertexNormals();

      const flapMesh = new THREE.Mesh(flapGeo, cfg.mat);
      flapPivot.add(flapMesh);
      this.pelvisGroup.add(flapPivot);
      this.coatFlaps.push({ group: flapPivot, side: cfg.side, baseX: cfg.baseX });
    }

    // Flowing waist sash ribbons on the left hip
    for (let i = 0; i < 2; i++) {
      const ribbonPivot = new THREE.Group();
      ribbonPivot.position.set(-0.22, 0.03, 0.06 + i * 0.05);
      const ribbonGeo = this._trackGeo(new THREE.PlaneGeometry(0.08, 0.62, 1, 4));
      ribbonGeo.translate(0, -0.31, 0);
      const ribbonMesh = new THREE.Mesh(ribbonGeo, darkTrimMat);
      ribbonPivot.add(ribbonMesh);
      this.pelvisGroup.add(ribbonPivot);
      this.sashTails.push({ group: ribbonPivot, phase: i * 1.6 });
    }

    // Scabbard (Saya) tucked cleanly at left hip sash
    const scabbardGroup = new THREE.Group();
    scabbardGroup.position.set(-0.24, 0.05, -0.02);
    scabbardGroup.rotation.set(0.38, 0.12, -0.22);
    const sayaGeo = this._trackGeo(new THREE.CylinderGeometry(0.026, 0.022, 1.08, 8));
    const saya = new THREE.Mesh(sayaGeo, darkTrimMat);
    saya.position.set(0, -0.1, 0.25);
    saya.rotation.x = Math.PI / 2;
    scabbardGroup.add(saya);
    this.pelvisGroup.add(scabbardGroup);

    // Sculpted Athletic Upper Torso using LatheGeometry (broad chest, natural waist)
    this.spineGroup.position.set(0, 0.04, 0);
    this.pelvisGroup.add(this.spineGroup);

    const torsoPoints = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.21, 0.02),
      new THREE.Vector2(0.195, 0.16), // athletic waist
      new THREE.Vector2(0.235, 0.34), // ribcage
      new THREE.Vector2(0.265, 0.48), // broad upper chest
      new THREE.Vector2(0.19, 0.58),  // shoulder taper
      new THREE.Vector2(0.0, 0.6),
    ];
    const torsoGeo = this._trackGeo(new THREE.LatheGeometry(torsoPoints, 18));
    const torsoMesh = new THREE.Mesh(torsoGeo, coatBrightMat);
    torsoMesh.scale.set(1.16, 1.0, 0.78);
    torsoMesh.castShadow = true;
    this.spineGroup.add(torsoMesh);

    // Waist Obi / Sash Wrap
    const sash = new THREE.Mesh(
      this._trackGeo(new THREE.CylinderGeometry(0.215, 0.225, 0.14, 18)),
      darkTrimMat
    );
    sash.scale.set(1.16, 1, 0.82);
    sash.position.y = 0.06;
    this.spineGroup.add(sash);

    // Crossed warrior collar / V-lapels
    const lapelLeft = new THREE.Mesh(
      this._trackGeo(new THREE.BoxGeometry(0.065, 0.38, 0.05)),
      darkTrimMat
    );
    lapelLeft.position.set(-0.045, 0.39, -0.19);
    lapelLeft.rotation.z = -0.3;

    const lapelRight = new THREE.Mesh(
      this._trackGeo(new THREE.BoxGeometry(0.065, 0.38, 0.05)),
      darkTrimMat
    );
    lapelRight.position.set(0.045, 0.39, -0.19);
    lapelRight.rotation.z = 0.3;

    // Draped shoulder mantle / shawl
    const shoulderMantle = new THREE.Mesh(
      this._trackGeo(new THREE.CylinderGeometry(0.17, 0.35, 0.22, 16)),
      coatMidMat
    );
    shoulderMantle.scale.set(1.18, 1, 0.82);
    shoulderMantle.position.y = 0.51;

    // Multi-segment Subdivided Flowing Cape (vertices wave in real time with wind!)
    this.cloakPivot.position.set(0, 0.56, 0.15);
    const capeGeo = this._trackGeo(new THREE.PlaneGeometry(0.76, 1.18, 8, 12));
    capeGeo.translate(0, -0.59, 0);
    // Curve the cape horizontally around the shoulders & flare at bottom
    const capePos = capeGeo.attributes.position;
    for (let i = 0; i < capePos.count; i++) {
      const x = capePos.getX(i);
      const y = capePos.getY(i);
      const t = -y / 1.18; // 0 at shoulders -> 1 at bottom hem
      capePos.setX(i, x * (0.72 + t * 0.55));
      capePos.setZ(i, Math.cos((x / 0.45) * 0.8) * 0.08 - t * 0.08);
    }
    capeGeo.computeVertexNormals();
    this._capeBasePositions = new Float32Array(capePos.array);

    this.capeMesh = new THREE.Mesh(capeGeo, capeMat);
    this.cloakPivot.add(this.capeMesh);

    // Mother's glowing pendant
    this.pendantMesh = new THREE.Mesh(
      this._trackGeo(new THREE.OctahedronGeometry(0.048, 1)),
      pendantMat
    );
    this.pendantMesh.position.set(0, 0.43, -0.22);

    this.pendantLight = new THREE.PointLight(0xc2ecff, 2.2, 6.2, 1.5);
    this.pendantLight.position.set(0, 0.85, -0.35);

    this.spineGroup.add(
      lapelLeft,
      lapelRight,
      shoulderMantle,
      this.cloakPivot,
      this.pendantMesh,
      this.pendantLight
    );

    // Neck, sculpted realistic head, and wide luminous-rim conical hat
    this.neckGroup.position.set(0, 0.59, 0);
    this.spineGroup.add(this.neckGroup);

    const neck = new THREE.Mesh(
      this._trackGeo(new THREE.CylinderGeometry(0.068, 0.082, 0.13, 12)),
      skinMat
    );
    neck.position.y = 0.05;
    this.neckGroup.add(neck);

    this.headGroup.position.set(0, 0.14, -0.01);
    this.neckGroup.add(this.headGroup);

    const head = new THREE.Mesh(
      this._trackGeo(new THREE.SphereGeometry(0.132, 16, 14)),
      skinMat
    );
    head.scale.set(0.88, 1.08, 0.95);
    head.position.y = 0.09;

    const hatGroup = new THREE.Group();
    hatGroup.position.set(0, 0.2, 0);
    hatGroup.rotation.x = -0.05;

    const hatCone = new THREE.Mesh(
      this._trackGeo(new THREE.ConeGeometry(0.52, 0.2, 28)),
      hatMat
    );
    hatCone.position.y = 0.08;

    const hatCrown = new THREE.Mesh(
      this._trackGeo(new THREE.CylinderGeometry(0.13, 0.16, 0.12, 16)),
      hatMat
    );
    hatCrown.position.y = 0.13;

    const hatRim = new THREE.Mesh(
      this._trackGeo(new THREE.TorusGeometry(0.52, 0.026, 10, 36)),
      hatRimGlowMat
    );
    hatRim.rotation.x = Math.PI / 2;
    hatRim.position.y = -0.02;

    hatGroup.add(hatCone, hatCrown, hatRim);
    this.headGroup.add(head, hatGroup);

    // Full-bodied Arms with wide draped warrior sleeves + realistic curved katana
    this._buildArm(
      this.leftShoulder,
      this.leftElbow,
      -0.31,
      coatBrightMat,
      skinMat,
      darkTrimMat,
      null
    );
    this._buildArm(
      this.rightShoulder,
      this.rightElbow,
      0.31,
      coatBrightMat,
      skinMat,
      darkTrimMat,
      { bladeMat: swordBladeMat, hiltMat: darkTrimMat, guardMat: bootMat }
    );

    // Full-bodied Athletic Legs & Boots
    this._buildLeg(this.leftHip, this.leftKnee, -0.125, darkTrimMat, bootMat);
    this._buildLeg(this.rightHip, this.rightKnee, 0.125, darkTrimMat, bootMat);
  }

  _buildArm(shoulderGroup, elbowGroup, xOffset, sleeveMat, skinMat, bracerMat, swordMats) {
    shoulderGroup.position.set(xOffset, 0.5, 0);
    this.spineGroup.add(shoulderGroup);

    // Rounded deltoid shoulder cap
    const shoulderJoint = new THREE.Mesh(
      this._trackGeo(new THREE.SphereGeometry(0.105, 12, 10)),
      sleeveMat
    );
    shoulderJoint.scale.set(1.05, 0.95, 1.0);

    // Draped full warrior sleeve (tapered wider toward elbow, not a thin stick)
    const upperSleeve = new THREE.Mesh(
      this._trackGeo(new THREE.CylinderGeometry(0.088, 0.112, 0.29, 12)),
      sleeveMat
    );
    upperSleeve.position.y = -0.145;

    elbowGroup.position.set(0, -0.28, 0);
    shoulderGroup.add(shoulderJoint, upperSleeve, elbowGroup);

    // Wrapped forearm bracer
    const forearm = new THREE.Mesh(
      this._trackGeo(new THREE.CapsuleGeometry(0.068, 0.19, 8, 12)),
      bracerMat
    );
    forearm.position.y = -0.13;

    const hand = new THREE.Mesh(
      this._trackGeo(new THREE.SphereGeometry(0.056, 10, 10)),
      skinMat
    );
    hand.scale.set(0.85, 1.15, 0.72);
    hand.position.y = -0.27;

    elbowGroup.add(forearm, hand);

    if (swordMats) {
      this._buildRealisticKatana(elbowGroup, swordMats);
    }
  }

  _buildRealisticKatana(elbowGroup, swordMats) {
    this.swordGroup.position.set(0, -0.27, -0.02);
    this.swordGroup.rotation.set(-0.98, 0.08, -0.12);

    // Wrapped hilt (Tsuka) + pommel cap
    const hilt = new THREE.Mesh(
      this._trackGeo(new THREE.CylinderGeometry(0.024, 0.028, 0.3, 10)),
      swordMats.hiltMat
    );
    hilt.position.y = -0.05;

    // Ornate circular Tsuba (handguard)
    const tsuba = new THREE.Mesh(
      this._trackGeo(new THREE.CylinderGeometry(0.072, 0.072, 0.024, 16)),
      swordMats.guardMat
    );
    tsuba.position.y = 0.11;

    // Curved Katana Blade built with ExtrudeGeometry along a realistic sori curve
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0, 0);
    // Cutting edge (gentle curve forward, tapering sharply to kissaki point)
    bladeShape.quadraticCurveTo(0.025, 0.65, 0.11, 1.34);
    // Sharp angled kissaki tip
    bladeShape.lineTo(0.145, 1.42);
    // Spine (mune) curving gracefully back to guard
    bladeShape.quadraticCurveTo(0.065, 0.68, 0.052, 0);
    bladeShape.closePath();

    const bladeGeo = this._trackGeo(
      new THREE.ExtrudeGeometry(bladeShape, {
        depth: 0.024,
        bevelEnabled: true,
        bevelThickness: 0.008,
        bevelSize: 0.008,
        bevelSegments: 2,
        curveSegments: 14,
      })
    );
    // Center blade thickness & align forward along +Z/-Z edge
    bladeGeo.translate(-0.026, 0.12, -0.012);
    bladeGeo.rotateY(Math.PI / 2);

    const blade = new THREE.Mesh(bladeGeo, swordMats.bladeMat);

    this.swordGroup.add(hilt, tsuba, blade);
    elbowGroup.add(this.swordGroup);
  }

  _buildLeg(hipGroup, kneeGroup, xOffset, trouserMat, bootMat) {
    hipGroup.position.set(xOffset, -0.03, 0);
    this.pelvisGroup.add(hipGroup);

    // Muscular hakama-draped thigh
    const thigh = new THREE.Mesh(
      this._trackGeo(new THREE.CylinderGeometry(0.118, 0.095, 0.38, 12)),
      trouserMat
    );
    thigh.position.y = -0.21;

    const kneeCap = new THREE.Mesh(
      this._trackGeo(new THREE.SphereGeometry(0.092, 10, 8)),
      trouserMat
    );
    kneeCap.position.y = -0.41;

    kneeGroup.position.set(0, -0.42, 0);
    hipGroup.add(thigh, kneeCap, kneeGroup);

    // Sturdy greave / boot shaft
    const calf = new THREE.Mesh(
      this._trackGeo(new THREE.CylinderGeometry(0.086, 0.068, 0.36, 12)),
      bootMat
    );
    calf.position.y = -0.21;

    // Grounded boot foot
    const foot = new THREE.Mesh(
      this._trackGeo(new THREE.CapsuleGeometry(0.066, 0.16, 6, 10)),
      bootMat
    );
    foot.rotation.x = Math.PI / 2;
    foot.scale.set(1.05, 1.0, 0.78);
    foot.position.set(0, -0.46, -0.06);

    kneeGroup.add(calf, foot);
  }

  setPosition(x, y, z) {
    this.group.position.set(x, y, z);
  }

  getPosition() {
    return this.group.position;
  }

  /**
   * Deforms the cape's vertices in real time with traveling air waves so
   * the fabric visibly ripples and billows with wind and player speed.
   */
  _updateClothSimulation(elapsedSeconds, speedRatio, landingImpact, lHipX, rHipX) {
    if (this.capeMesh && this._capeBasePositions) {
      const pos = this.capeMesh.geometry.attributes.position;
      const base = this._capeBasePositions;

      const waveSpeed = 4.2 + speedRatio * 7.5;
      const waveAmp = 0.045 + speedRatio * 0.085;
      const billowLift = speedRatio * 0.28 + landingImpact * 0.12;

      for (let i = 0; i < pos.count; i++) {
        const bx = base[i * 3];
        const by = base[i * 3 + 1];
        const bz = base[i * 3 + 2];

        const t = Math.min(1, Math.max(0, -by / 1.18)); // 0 at shoulders, 1 at hem
        // Traveling sine ripple down the cape + subtle crosswind flutter
        const ripple =
          Math.sin(elapsedSeconds * waveSpeed - t * 5.2 + bx * 3.5) * waveAmp * t +
          Math.cos(elapsedSeconds * (waveSpeed * 0.65) - t * 3.1) * (waveAmp * 0.45) * t;

        pos.setZ(i, bz + ripple + t * t * billowLift);
        pos.setX(i, bx + Math.sin(elapsedSeconds * 2.8 - t * 3.0) * 0.025 * t);
      }

      pos.needsUpdate = true;
      this.capeMesh.geometry.computeVertexNormals();
    }

    // Hinged coat flaps respond to wind + leg strides + landing air burst
    const windGust = Math.sin(elapsedSeconds * 2.6) * 0.07 + Math.sin(elapsedSeconds * 4.3) * 0.035;
    for (let i = 0; i < this.coatFlaps.length; i++) {
      const f = this.coatFlaps[i];
      let legPush = 0;
      if (f.side === 'frontL') legPush = Math.max(0, lHipX) * 0.72;
      else if (f.side === 'frontR') legPush = Math.max(0, rHipX) * 0.72;
      else if (f.side === 'left') legPush = Math.abs(lHipX) * 0.28;
      else if (f.side === 'right') legPush = Math.abs(rHipX) * 0.28;
      else if (f.side === 'back') legPush = speedRatio * 0.38;

      const flutter = Math.sin(elapsedSeconds * (3.6 + speedRatio * 5.5) + i * 1.4) * (0.06 + speedRatio * 0.09);
      f.group.rotation.x =
        f.baseX + windGust + legPush + flutter + speedRatio * 0.22 + landingImpact * 0.26;
    }

    // Flowing waist sash tails flutter freely in the breeze
    for (let i = 0; i < this.sashTails.length; i++) {
      const tail = this.sashTails[i];
      const wave = Math.sin(elapsedSeconds * (4.0 + speedRatio * 6.0) + tail.phase);
      const secondary = Math.cos(elapsedSeconds * 2.7 + tail.phase * 1.5);
      tail.group.rotation.x = 0.22 + speedRatio * 0.65 + wave * (0.14 + speedRatio * 0.16);
      tail.group.rotation.z = -0.18 + secondary * (0.1 + speedRatio * 0.12);
    }
  }

  update(
    deltaSeconds,
    elapsedSeconds,
    motion = {
      speedRatio: 0,
      isGrounded: true,
      verticalVelocity: 0,
      turnLean: 0,
      landingImpact: 0,
    }
  ) {
    const {
      speedRatio = 0,
      isGrounded = true,
      verticalVelocity = 0,
      turnLean = 0,
      landingImpact = 0,
      poseOverride = null,
      poseAmount = 0,
    } = motion;

    if (this.pendantLight) {
      this.pendantLight.intensity = 1.4 + Math.sin(elapsedSeconds * 2.8) * 0.3;
    }

    const moveTarget = isGrounded ? THREE.MathUtils.clamp(speedRatio * 1.15, 0, 1) : 0;
    this._moveBlend = THREE.MathUtils.lerp(
      this._moveBlend,
      moveTarget,
      1 - Math.exp(-12 * deltaSeconds)
    );
    this._airBlend = THREE.MathUtils.lerp(
      this._airBlend,
      isGrounded ? 0 : 1,
      1 - Math.exp(-14 * deltaSeconds)
    );

    const cycleRate = 7.2 + speedRatio * 5.8;
    if (speedRatio > 0.03 && isGrounded) {
      this._walkCycle += deltaSeconds * cycleRate;
    }

    const s = Math.sin(this._walkCycle);
    const c = Math.cos(this._walkCycle);
    const breath = Math.sin(elapsedSeconds * 2.1);

    const idlePelvisY = 0.98 + breath * 0.012;
    const idleSpineX = 0.04 + breath * 0.015;
    const idleSpineY = 0.12;
    const idleLHipX = 0.14;
    const idleRHipX = -0.14;
    const idleLKneeX = -0.2;
    const idleRKneeX = -0.08;
    const idleLShoulderX = 0.08;
    const idleLElbowX = 0.25;
    const idleRShoulderX = 0.18;
    const idleRElbowX = 0.56;
    const idleCloakX = 0.08 + Math.sin(elapsedSeconds * 1.8) * 0.045;

    const strideAmp = 0.44 + speedRatio * 0.44;
    const walkPelvisY = 0.94 + Math.abs(c) * (0.045 + speedRatio * 0.035);
    const walkSpineX = 0.08 + speedRatio * 0.18;
    const walkSpineY = -s * (0.08 + speedRatio * 0.06);

    const walkLHipX = s * strideAmp;
    const walkRHipX = -s * strideAmp;
    const walkLKneeX = -Math.max(0, -c) * (0.68 + speedRatio * 0.42) - 0.08;
    const walkRKneeX = -Math.max(0, c) * (0.68 + speedRatio * 0.42) - 0.08;

    const walkLShoulderX = -s * strideAmp * 0.78;
    const walkLElbowX = 0.36 + Math.max(0, -s) * (0.35 + speedRatio * 0.25);

    const walkRShoulderX = -0.18 * speedRatio + s * strideAmp * 0.28;
    const walkRElbowX = 0.52 + speedRatio * 0.28;
    const walkCloakX = 0.26 + speedRatio * 0.44 + Math.sin(this._walkCycle * 2) * 0.07;

    const mb = this._moveBlend;
    let pelvisY = THREE.MathUtils.lerp(idlePelvisY, walkPelvisY, mb);
    let spineX = THREE.MathUtils.lerp(idleSpineX, walkSpineX, mb);
    let spineY = THREE.MathUtils.lerp(idleSpineY, walkSpineY, mb);
    let lHipX = THREE.MathUtils.lerp(idleLHipX, walkLHipX, mb);
    let rHipX = THREE.MathUtils.lerp(idleRHipX, walkRHipX, mb);
    let lKneeX = THREE.MathUtils.lerp(idleLKneeX, walkLKneeX, mb);
    let rKneeX = THREE.MathUtils.lerp(idleRKneeX, walkRKneeX, mb);
    let lShoulderX = THREE.MathUtils.lerp(idleLShoulderX, walkLShoulderX, mb);
    let lElbowX = THREE.MathUtils.lerp(idleLElbowX, walkLElbowX, mb);
    let rShoulderX = THREE.MathUtils.lerp(idleRShoulderX, walkRShoulderX, mb);
    let rElbowX = THREE.MathUtils.lerp(idleRElbowX, walkRElbowX, mb);
    let cloakX = THREE.MathUtils.lerp(idleCloakX, walkCloakX, mb);

    const ab = this._airBlend;
    if (ab > 0.005) {
      const jumpTilt = THREE.MathUtils.clamp(-verticalVelocity * 0.04, -0.25, 0.25);
      pelvisY = THREE.MathUtils.lerp(pelvisY, 0.98, ab);
      spineX = THREE.MathUtils.lerp(spineX, 0.14 + jumpTilt, ab);
      lHipX = THREE.MathUtils.lerp(lHipX, 0.48, ab);
      lKneeX = THREE.MathUtils.lerp(lKneeX, -0.72, ab);
      rHipX = THREE.MathUtils.lerp(rHipX, -0.22, ab);
      rKneeX = THREE.MathUtils.lerp(rKneeX, -0.35, ab);
      lShoulderX = THREE.MathUtils.lerp(lShoulderX, -0.62, ab);
      rShoulderX = THREE.MathUtils.lerp(rShoulderX, -0.28, ab);
      cloakX = THREE.MathUtils.lerp(cloakX, 0.62 + Math.max(0, -verticalVelocity * 0.03), ab);
    }

    if (landingImpact > 0.01) {
      pelvisY -= landingImpact * 0.14;
      spineX += landingImpact * 0.16;
      lKneeX -= landingImpact * 0.38;
      rKneeX -= landingImpact * 0.38;
      lHipX += landingImpact * 0.22;
      rHipX += landingImpact * 0.22;
    }

    // Cinematic pose overrides (reach for pendant, sword slash charge, kneel in rain)
    if (poseOverride === 'reach' && poseAmount > 0.01) {
      spineX = THREE.MathUtils.lerp(spineX, 0.12, poseAmount);
      lShoulderX = THREE.MathUtils.lerp(lShoulderX, -0.82, poseAmount);
      lElbowX = THREE.MathUtils.lerp(lElbowX, 0.35, poseAmount);
    } else if (poseOverride === 'slash' && poseAmount > 0.01) {
      spineX = THREE.MathUtils.lerp(spineX, 0.24, poseAmount);
      rShoulderX = THREE.MathUtils.lerp(rShoulderX, -1.45, poseAmount);
      rElbowX = THREE.MathUtils.lerp(rElbowX, 0.15, poseAmount);
    } else if (poseOverride === 'kneel' && poseAmount > 0.01) {
      pelvisY = THREE.MathUtils.lerp(pelvisY, 0.56, poseAmount);
      spineX = THREE.MathUtils.lerp(spineX, 0.32, poseAmount);
      lHipX = THREE.MathUtils.lerp(lHipX, 0.95, poseAmount);
      lKneeX = THREE.MathUtils.lerp(lKneeX, -1.7, poseAmount);
      rHipX = THREE.MathUtils.lerp(rHipX, -0.55, poseAmount);
      rKneeX = THREE.MathUtils.lerp(rKneeX, -1.4, poseAmount);
      lShoulderX = THREE.MathUtils.lerp(lShoulderX, -0.5, poseAmount);
    }

    this.pelvisGroup.position.y = pelvisY;
    this.pelvisGroup.rotation.z = s * 0.04 * mb + turnLean * 0.5;
    this.pelvisGroup.rotation.y = s * 0.06 * mb;

    this.spineGroup.rotation.x = spineX;
    this.spineGroup.rotation.y = spineY;
    this.spineGroup.rotation.z = turnLean * 0.8;

    this.neckGroup.rotation.x = -spineX * 0.45;
    this.neckGroup.rotation.y = -spineY * 0.6;
    this.neckGroup.rotation.z = -turnLean * 0.55;

    this.leftHip.rotation.x = lHipX;
    this.rightHip.rotation.x = rHipX;
    this.leftKnee.rotation.x = lKneeX;
    this.rightKnee.rotation.x = rKneeX;

    this.leftShoulder.rotation.x = lShoulderX;
    this.leftShoulder.rotation.z = -0.12 - breath * 0.015 * (1 - mb);
    this.leftElbow.rotation.x = lElbowX;

    this.rightShoulder.rotation.x = rShoulderX;
    this.rightShoulder.rotation.z = 0.18 + mb * 0.08;
    this.rightElbow.rotation.x = rElbowX;

    this.cloakPivot.rotation.x = cloakX + landingImpact * 0.18;
    this.cloakPivot.rotation.z = -turnLean * 0.7;

    this._updateClothSimulation(elapsedSeconds, speedRatio, landingImpact, lHipX, rHipX);
  }

  getGroup() {
    return this.group;
  }

  dispose() {
    for (const geo of this._geometries) {
      geo.dispose();
    }
    for (const mat of this._materials) {
      mat.dispose();
    }
  }
}
