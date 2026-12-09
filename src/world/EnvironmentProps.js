import * as THREE from 'three';

/**
 * EnvironmentProps
 *
 * Procedurally builds a rich, atmospheric Greenwood Valley sanctuary:
 * - 4,200 slender curved moonlit grass stalks that bend and part around the Hero
 * - Weathered stone cottages, ruined low walls, and a broken ancient stone archway
 * - Towering fluted monolith pillar with glowing relic crystal
 * - 4 glowing stone lanterns lighting surrounding grass & stones
 * - Broken stone flagstone path, gnarled ancient trees, pines, boulders, & 42 light spores
 */
export class EnvironmentProps {
  /**
   * @param {import('./Terrain.js').Terrain} terrain
   */
  constructor(terrain) {
    this.terrain = terrain;
    this.group = new THREE.Group();
    this.group.name = 'EnvironmentProps';

    this.foliageGroup = new THREE.Group();
    this.structuresGroup = new THREE.Group();
    this.group.add(this.foliageGroup, this.structuresGroup);

    this.shrineOrb = null;
    this.shrineLight = null;
    this.lanternLights = [];
    this.cottageWindows = [];
    this.cottageHearthLights = [];
    this.streamMesh = null;
    this._streamBaseY = null;
    this.fernMesh = null;
    this.lightMotes = [];
    this.colliders = [];

    this.grassMesh = null;
    this._grassOrigMaterial = null;
    this._grassData = [];
    this._grassDummy = new THREE.Object3D();

    this._sharedGeometries = [];
    this._sharedMaterials = [];

    // Architectural landmarks & ruins
    this._createStoneCottage(-12.2, 1.4, 0.44);
    this._createStoneCottage(12.6, 2.4, -0.46);
    this._createTallMonolithPillar(7.2, -10.6);
    this._createAncientArchway(-1.5, -13.2, 0.12);
    this._createRuinedWall(-6.8, -7.2, 0.72, 3.6);
    this._createRuinedWall(9.8, -4.8, -0.55, 3.2);
    this._createRuinedWall(-4.2, 11.4, 0.18, 4.0);
    this._createWoodenSignpost(-5.6, -5.4);
    this._createFlagstonePath();

    // Stone lanterns lighting paths & ruins
    this._createStoneLantern(-4.4, -9.8);
    this._createStoneLantern(2.2, -9.6);
    this._createStoneLantern(-8.8, 0.6);
    this._createStoneLantern(9.2, 1.4);

    // Natural environment
    this._createWoodlandStream();
    this._populateTallGrass();
    this._populateFerns();
    this._populateTrees();
    this._populateGnarledTrees();
    this._populateRocks();
    this._createLightMotes();
  }

  _trackGeometry(geo) {
    this._sharedGeometries.push(geo);
    return geo;
  }

  _trackMaterial(mat) {
    this._sharedMaterials.push(mat);
    return mat;
  }

  _seededRandom(seed) {
    const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
    return x - Math.floor(x);
  }

  _createStoneCottage(x, z, rotY) {
    const y = this.terrain.getHeightAt(x, z);
    const wallMat = this._trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x626a73, roughness: 0.88, flatShading: true })
    );
    const timberMat = this._trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x3b3530, roughness: 0.92, flatShading: true })
    );
    const roofMat = this._trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x9aa6b2, roughness: 0.76, flatShading: true })
    );
    const trimMat = this._trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0xd9e1e8, roughness: 0.65, flatShading: true })
    );
    const doorMat = this._trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x181a1e, roughness: 0.95 })
    );
    const windowMat = this._trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xffdf9e,
        emissive: 0xffb347,
        emissiveIntensity: 0.9,
        roughness: 0.3,
      })
    );
    this.cottageWindows.push(windowMat);

    const cottage = new THREE.Group();
    cottage.position.set(x, y, z);
    cottage.rotation.y = rotY;

    // Stone foundation plinth
    const plinth = new THREE.Mesh(
      this._trackGeometry(new THREE.BoxGeometry(4.15, 0.38, 4.75)),
      wallMat
    );
    plinth.position.y = 0.19;

    // Main stone walls
    const walls = new THREE.Mesh(
      this._trackGeometry(new THREE.BoxGeometry(3.8, 2.35, 4.4)),
      wallMat
    );
    walls.position.y = 1.45;
    walls.castShadow = true;

    // Timber corner posts & horizontal beams
    const postGeo = this._trackGeometry(new THREE.BoxGeometry(0.18, 2.45, 0.18));
    for (const px of [-1.88, 1.88]) {
      for (const pz of [-2.18, 2.18]) {
        const post = new THREE.Mesh(postGeo, timberMat);
        post.position.set(px, 1.45, pz);
        cottage.add(post);
      }
    }

    // Realistic Gable Pitched Roof (ExtrudeGeometry triangle extruded along cottage length)
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-2.25, 0);
    gableShape.lineTo(0, 1.85);
    gableShape.lineTo(2.25, 0);
    gableShape.closePath();

    const roofGeo = this._trackGeometry(
      new THREE.ExtrudeGeometry(gableShape, {
        depth: 4.95,
        bevelEnabled: false,
      })
    );
    roofGeo.translate(0, 2.58, -2.475);
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.castShadow = true;

    // Roof ridge beam & eaves trim
    const ridgeBeam = new THREE.Mesh(
      this._trackGeometry(new THREE.BoxGeometry(0.18, 0.18, 5.15)),
      trimMat
    );
    ridgeBeam.position.set(0, 4.46, 0);

    const eaves = new THREE.Mesh(
      this._trackGeometry(new THREE.BoxGeometry(4.35, 0.14, 4.95)),
      timberMat
    );
    eaves.position.y = 2.58;

    // Stone Chimney stack
    const chimney = new THREE.Mesh(
      this._trackGeometry(new THREE.BoxGeometry(0.65, 2.4, 0.65)),
      wallMat
    );
    chimney.position.set(x < 0 ? -1.1 : 1.1, 3.85, -1.2);

    // Door & stone porch step facing clearing
    const doorSign = x < 0 ? 1 : -1;
    const door = new THREE.Mesh(
      this._trackGeometry(new THREE.BoxGeometry(0.88, 1.65, 0.18)),
      doorMat
    );
    door.position.set(doorSign * 1.9, 1.12, 0);
    door.rotation.y = Math.PI / 2;

    const step = new THREE.Mesh(
      this._trackGeometry(new THREE.BoxGeometry(0.65, 0.24, 1.3)),
      trimMat
    );
    step.position.set(doorSign * 2.25, 0.12, 0);

    // Glowing cottage windows on front & sides
    const winGeo = this._trackGeometry(new THREE.BoxGeometry(0.12, 0.62, 0.56));
    for (const wz of [-1.2, 1.2]) {
      const win = new THREE.Mesh(winGeo, windowMat);
      win.position.set(doorSign * 1.92, 1.55, wz);
      cottage.add(win);
    }

    cottage.add(plinth, walls, roof, ridgeBeam, eaves, chimney, door, step);
    this.structuresGroup.add(cottage);

    const cos = Math.cos(rotY);
    const sin = Math.sin(rotY);
    for (const localZ of [-1.2, 0, 1.2]) {
      this.colliders.push({
        x: x + sin * localZ,
        z: z + cos * localZ,
        radius: 2.1,
      });
    }
  }

  _createTallMonolithPillar(x, z) {
    const y = this.terrain.getHeightAt(x, z);
    const stoneDarkMat = this._trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x6b737b, roughness: 0.85, flatShading: true })
    );
    const stoneLightMat = this._trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0xc2ccd4, roughness: 0.72, flatShading: true })
    );
    const runeMat = this._trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xa6e8ff,
        emissive: 0x5cc8ff,
        emissiveIntensity: 2.0,
        roughness: 0.2,
      })
    );

    const pillarGroup = new THREE.Group();
    pillarGroup.position.set(x, y, z);

    const base1 = new THREE.Mesh(
      this._trackGeometry(new THREE.BoxGeometry(2.8, 0.55, 2.8)),
      stoneDarkMat
    );
    base1.position.y = 0.27;

    const base2 = new THREE.Mesh(
      this._trackGeometry(new THREE.BoxGeometry(2.1, 0.5, 2.1)),
      stoneLightMat
    );
    base2.position.y = 0.78;

    const shaft = new THREE.Mesh(
      this._trackGeometry(new THREE.BoxGeometry(1.45, 6.2, 1.45)),
      stoneDarkMat
    );
    shaft.position.y = 4.1;

    for (const rx of [-0.52, 0, 0.52]) {
      const rib = new THREE.Mesh(
        this._trackGeometry(new THREE.BoxGeometry(0.18, 5.8, 1.56)),
        stoneLightMat
      );
      rib.position.set(rx, 4.1, 0);
      pillarGroup.add(rib);
    }

    const capital = new THREE.Mesh(
      this._trackGeometry(new THREE.BoxGeometry(3.2, 0.75, 1.8)),
      stoneLightMat
    );
    capital.position.y = 7.45;
    capital.rotation.y = 0.15;

    this.shrineOrb = new THREE.Mesh(
      this._trackGeometry(new THREE.OctahedronGeometry(0.28, 0)),
      runeMat
    );
    this.shrineOrb.position.set(0, 8.2, 0);

    this.shrineLight = new THREE.PointLight(0x9ee0ff, 2.0, 14, 1.6);
    this.shrineLight.position.set(0, 4.0, 1.2);

    pillarGroup.add(base1, base2, shaft, capital, this.shrineOrb, this.shrineLight);
    this.structuresGroup.add(pillarGroup);

    this.colliders.push({ x, z, radius: 1.65 });
  }

  _createAncientArchway(x, z, rotY) {
    const y = this.terrain.getHeightAt(x, z);
    const stoneMat = this._trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x767f88, roughness: 0.86, flatShading: true })
    );
    const capMat = this._trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0xcbd4dc, roughness: 0.72, flatShading: true })
    );

    const arch = new THREE.Group();
    arch.position.set(x, y, z);
    arch.rotation.y = rotY;

    const pillarL = new THREE.Mesh(
      this._trackGeometry(new THREE.CylinderGeometry(0.38, 0.48, 4.4, 8)),
      stoneMat
    );
    pillarL.position.set(-2.0, 2.2, 0);

    const pillarR = new THREE.Mesh(
      this._trackGeometry(new THREE.CylinderGeometry(0.38, 0.48, 4.4, 8)),
      stoneMat
    );
    pillarR.position.set(2.0, 2.2, 0);

    const lintelLower = new THREE.Mesh(
      this._trackGeometry(new THREE.BoxGeometry(5.2, 0.36, 0.75)),
      stoneMat
    );
    lintelLower.position.set(0, 4.0, 0);

    const lintelTop = new THREE.Mesh(
      this._trackGeometry(new THREE.BoxGeometry(6.0, 0.42, 0.92)),
      capMat
    );
    lintelTop.position.set(0, 4.6, 0);
    lintelTop.rotation.z = -0.03;

    arch.add(pillarL, pillarR, lintelLower, lintelTop);
    this.structuresGroup.add(arch);

    const cos = Math.cos(rotY);
    const sin = Math.sin(rotY);
    this.colliders.push({ x: x - cos * 2.0, z: z + sin * 2.0, radius: 0.62 });
    this.colliders.push({ x: x + cos * 2.0, z: z - sin * 2.0, radius: 0.62 });
  }

  _createRuinedWall(x, z, rotY, length) {
    const y = this.terrain.getHeightAt(x, z);
    const wallMat = this._trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x626a72, roughness: 0.9, flatShading: true })
    );
    const trimMat = this._trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0xaab4be, roughness: 0.78, flatShading: true })
    );

    const wallGroup = new THREE.Group();
    wallGroup.position.set(x, y, z);
    wallGroup.rotation.y = rotY;

    const segments = 3;
    const segW = length / segments;
    for (let i = 0; i < segments; i++) {
      const h = 0.75 + this._seededRandom(x * 13 + i * 7) * 0.85;
      const offsetX = (i - (segments - 1) / 2) * segW;
      const block = new THREE.Mesh(
        this._trackGeometry(new THREE.BoxGeometry(segW * 0.96, h, 0.55)),
        i === 1 ? trimMat : wallMat
      );
      block.position.set(offsetX, h * 0.5, 0);
      wallGroup.add(block);

      const cos = Math.cos(rotY);
      const sin = Math.sin(rotY);
      this.colliders.push({
        x: x + cos * offsetX,
        z: z - sin * offsetX,
        radius: Math.max(0.45, segW * 0.42),
      });
    }

    this.structuresGroup.add(wallGroup);
  }

  _createStoneLantern(x, z) {
    const y = this.terrain.getHeightAt(x, z);
    const stoneMat = this._trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x89929b, roughness: 0.82, flatShading: true })
    );
    const flameMat = this._trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xe6f8ff,
        emissive: 0x88dcff,
        emissiveIntensity: 3.0,
        roughness: 0.15,
      })
    );

    const lantern = new THREE.Group();
    lantern.position.set(x, y, z);

    const base = new THREE.Mesh(
      this._trackGeometry(new THREE.CylinderGeometry(0.28, 0.38, 0.25, 6)),
      stoneMat
    );
    base.position.y = 0.12;

    const post = new THREE.Mesh(
      this._trackGeometry(new THREE.CylinderGeometry(0.14, 0.18, 1.05, 6)),
      stoneMat
    );
    post.position.y = 0.76;

    const chamber = new THREE.Mesh(
      this._trackGeometry(new THREE.OctahedronGeometry(0.16, 0)),
      flameMat
    );
    chamber.position.y = 1.42;

    const roof = new THREE.Mesh(
      this._trackGeometry(new THREE.ConeGeometry(0.42, 0.34, 6)),
      stoneMat
    );
    roof.position.y = 1.72;

    lantern.add(base, post, chamber, roof);
    this.structuresGroup.add(lantern);
    this.colliders.push({ x, z, radius: 0.4 });
  }

  _createFlagstonePath() {
    const slabMat = this._trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x5c646b, roughness: 0.9, flatShading: true })
    );
    const slabGeo = this._trackGeometry(new THREE.CylinderGeometry(0.55, 0.62, 0.08, 6));

    // Winding stepping-stone path from center clearing up to the northern archway
    for (let i = 0; i < 16; i++) {
      const t = i / 15;
      const z = 4.5 - t * 17.5;
      const x = Math.sin(t * Math.PI * 1.4) * 1.6 - t * 1.3;
      const y = this.terrain.getHeightAt(x, z);

      const slab = new THREE.Mesh(slabGeo, slabMat);
      const sx = 0.8 + this._seededRandom(i * 19 + 3) * 0.55;
      const sz = 0.75 + this._seededRandom(i * 23 + 5) * 0.5;
      slab.position.set(x, y + 0.02, z);
      slab.scale.set(sx, 1, sz);
      slab.rotation.y = this._seededRandom(i * 29 + 7) * Math.PI;
      this.structuresGroup.add(slab);
    }
  }

  _createCurvedGrassGeometry() {
    const geo = new THREE.BufferGeometry();

    const positions = new Float32Array([
      -0.026, 0.0, 0.0,
       0.026, 0.0, 0.0,
      -0.02,  0.45, 0.04,
       0.02,  0.45, 0.04,
      -0.013, 0.92, 0.13,
       0.013, 0.92, 0.13,
      -0.018, 1.16, 0.22,
       0.018, 1.16, 0.22,
       0.0,   1.25, 0.25,
    ]);

    const indices = [
      0, 1, 2, 1, 3, 2,
      2, 3, 4, 3, 5, 4,
      4, 5, 6, 5, 7, 6,
      6, 7, 8,
    ];

    const colors = new Float32Array([
      0.04, 0.06, 0.04,  0.04, 0.06, 0.04,
      0.22, 0.29, 0.19,  0.22, 0.29, 0.19,
      0.52, 0.62, 0.44,  0.52, 0.62, 0.44,
      0.92, 0.96, 0.84,  0.92, 0.96, 0.84,
      1.0,  1.0,  0.94,
    ]);

    geo.setIndex(indices);
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return this._trackGeometry(geo);
  }

  _populateTallGrass() {
    const bladeCount = 2600;
    const bladeGeo = this._createCurvedGrassGeometry();

    const bladeMat = this._trackMaterial(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.72,
        side: THREE.DoubleSide,
      })
    );
    this._grassOrigMaterial = bladeMat;

    this.grassMesh = new THREE.InstancedMesh(bladeGeo, bladeMat, bladeCount);
    this.grassMesh.frustumCulled = false;
    this.grassMesh.receiveShadow = true;

    const tintDark = new THREE.Color(0x6b7a5e);
    const tintMid = new THREE.Color(0xa6b594);
    const tintBright = new THREE.Color(0xdfe8cf);
    const tempColor = new THREE.Color();

    let placed = 0;
    let seed = 1;

    while (placed < bladeCount && seed < 24000) {
      seed++;
      const angle = this._seededRandom(seed * 3.1) * Math.PI * 2;
      const radius = 0.45 + Math.pow(this._seededRandom(seed * 5.7), 0.74) * 26;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;

      // Skip streambed so grass grows naturally along the water's banks
      const streamX = 18.0 + Math.sin(z * 0.085) * 3.2;
      if (Math.abs(x - streamX) < 2.2) continue;

      let blocked = false;
      for (const c of this.colliders) {
        if (Math.hypot(x - c.x, z - c.z) < c.radius + 0.35) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;

      const y = this.terrain.getHeightAt(x, z);
      const scaleH = 0.68 + this._seededRandom(seed * 7.3) * 0.88;
      const scaleW = 0.82 + this._seededRandom(seed * 9.1) * 0.48;
      const rotY = this._seededRandom(seed * 11.3) * Math.PI * 2;
      const baseTiltX = (this._seededRandom(seed * 13.7) - 0.5) * 0.48;
      const baseTiltZ = (this._seededRandom(seed * 15.9) - 0.5) * 0.48;

      this._grassData.push({
        x,
        y: y - 0.05,
        z,
        scaleW,
        scaleH,
        cosY: Math.cos(rotY),
        sinY: Math.sin(rotY),
        baseTiltX,
        baseTiltZ,
        phase: x * 0.3 + z * 0.22,
      });

      const shade = this._seededRandom(seed * 17.1);
      if (shade < 0.5) {
        tempColor.copy(tintDark).lerp(tintMid, shade / 0.5);
      } else {
        tempColor.copy(tintMid).lerp(tintBright, (shade - 0.5) / 0.5);
      }
      this.grassMesh.setColorAt(placed, tempColor);
      placed++;
    }

    this._maxGrassCount = placed;
    this.grassMesh.count = placed;
    if (this.grassMesh.instanceColor) {
      this.grassMesh.instanceColor.needsUpdate = true;
    }

    this._updateGrassSway(0, null);
    this.foliageGroup.add(this.grassMesh);
  }

  setDensityScale(scale = 1.0) {
    if (!this.grassMesh || !this._maxGrassCount) return;
    const clamped = Math.max(0.25, Math.min(1.0, scale));
    this.grassMesh.count = Math.max(100, Math.floor(this._maxGrassCount * clamped));
  }

  _createWoodlandStream() {
    const segsZ = 48;
    const segsX = 6;
    const geo = new THREE.PlaneGeometry(3.8, 72, segsX, segsZ);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const lz = pos.getZ(i);
      const wx = 18.0 + Math.sin(lz * 0.085) * 3.2 + lx;
      const wy = this.terrain.getHeightAt(wx, lz) + 0.14;
      pos.setXYZ(i, wx, wy, lz);
    }
    geo.computeVertexNormals();
    this._streamBaseY = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      this._streamBaseY[i] = pos.getY(i);
    }

    const streamMat = this._trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x3b6375,
        emissive: 0x102833,
        emissiveIntensity: 0.45,
        roughness: 0.18,
        metalness: 0.45,
        transparent: true,
        opacity: 0.82,
      })
    );
    this._streamOrigMaterial = streamMat;

    this.streamMesh = new THREE.Mesh(this._trackGeometry(geo), streamMat);
    this.foliageGroup.add(this.streamMesh);
  }

  _populateFerns() {
    const fernCount = 120;
    const frondGeo = this._trackGeometry(new THREE.ConeGeometry(0.32, 0.55, 4));
    frondGeo.rotateX(Math.PI * 0.36);
    frondGeo.translate(0, 0.14, 0.18);

    const fernMat = this._trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x4b5f3d,
        roughness: 0.85,
        flatShading: true,
      })
    );
    this._fernOrigMaterial = fernMat;

    this.fernMesh = new THREE.InstancedMesh(frondGeo, fernMat, fernCount);
    const dummy = new THREE.Object3D();
    let placed = 0;
    let seed = 400;

    while (placed < fernCount && seed < 3000) {
      seed++;
      const angle = this._seededRandom(seed * 2.3) * Math.PI * 2;
      const radius = 3.5 + this._seededRandom(seed * 4.1) * 21;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const streamX = 18.0 + Math.sin(z * 0.085) * 3.2;
      if (Math.abs(x - streamX) < 2.2) continue;

      const y = this.terrain.getHeightAt(x, z);
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, this._seededRandom(seed * 6.7) * Math.PI * 2, 0);
      const s = 0.75 + this._seededRandom(seed * 8.1) * 0.85;
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      this.fernMesh.setMatrixAt(placed, dummy.matrix);
      placed++;
    }
    this.fernMesh.count = placed;
    this.fernMesh.instanceMatrix.needsUpdate = true;
    this.foliageGroup.add(this.fernMesh);
  }

  setCottageLightsLit(lit) {
    for (const mat of this.cottageWindows) {
      mat.emissiveIntensity = lit ? 1.15 : 0.08;
      mat.color.setHex(lit ? 0xffdf9e : 0x1e2226);
    }
    for (const l of this.cottageHearthLights) {
      l.intensity = lit ? 1.3 : 0.0;
    }
  }

  _updateGrassSway(elapsedSeconds, heroPos) {
    if (!this.grassMesh) return;
    const dummy = this._grassDummy;
    const count = this.grassMesh.count;
    const hasHero = Boolean(heroPos);
    const hx = hasHero ? heroPos.x : 0;
    const hz = hasHero ? heroPos.z : 0;
    const halfSpan = 26;
    const fullSpan = 52;
    let colorsDirty = false;
    const biomeTint = this._tmpBiomeColor || (this._tmpBiomeColor = new THREE.Color());

    const matArr = this.grassMesh.instanceMatrix.array;

    for (let i = 0; i < count; i++) {
      const g = this._grassData[i];

      if (hasHero) {
        let wrapped = false;
        const rawDx = g.x - hx;
        const rawDz = g.z - hz;
        if (rawDx > halfSpan || rawDx < -halfSpan) {
          g.x -= Math.round(rawDx / fullSpan) * fullSpan;
          wrapped = true;
        }
        if (rawDz > halfSpan || rawDz < -halfSpan) {
          g.z -= Math.round(rawDz / fullSpan) * fullSpan;
          wrapped = true;
        }
        if (wrapped) {
          g.y = this.terrain.getHeightAt(g.x, g.z) - 0.05;
          g.phase = g.x * 0.3 + g.z * 0.22;
          const biome = this.terrain.getBiomeAt(g.x, g.z);
          biomeTint.setHex(biome.grassTint);
          const shade = 0.72 + ((i * 37) % 100) * 0.0045;
          biomeTint.multiplyScalar(shade);
          this.grassMesh.setColorAt(i, biomeTint);
          colorsDirty = true;
        }
      }

      const gust =
        Math.sin(elapsedSeconds * 1.9 + g.phase) * 0.2 +
        Math.sin(elapsedSeconds * 0.85 + g.x * 0.14) * 0.12;

      let tiltX = g.baseTiltX + gust;
      let tiltZ = g.baseTiltZ + gust * 0.6;

      if (hasHero) {
        const dx = g.x - hx;
        const dz = g.z - hz;
        const distSq = dx * dx + dz * dz;
        if (distSq < 1.96 && distSq > 0.0001) {
          const dist = Math.sqrt(distSq);
          const push = (1 - dist / 1.4) * 0.78;
          tiltX += (dz / dist) * push;
          tiltZ -= (dx / dist) * push;
        }
      }

      // Fast direct 4x4 matrix write (column-major): Ry * small tilt shear + scale (zero Math.sin/cos)
      const cosY = g.cosY;
      const sinY = g.sinY;
      const sw = g.scaleW;
      const sh = g.scaleH;
      const mOff = i * 16;

      matArr[mOff] = cosY * sw;
      matArr[mOff + 1] = 0;
      matArr[mOff + 2] = -sinY * sw;
      matArr[mOff + 3] = 0;

      matArr[mOff + 4] = tiltZ * sh;
      matArr[mOff + 5] = sh;
      matArr[mOff + 6] = tiltX * sh;
      matArr[mOff + 7] = 0;

      matArr[mOff + 8] = sinY * sw;
      matArr[mOff + 9] = 0;
      matArr[mOff + 10] = cosY * sw;
      matArr[mOff + 11] = 0;

      matArr[mOff + 12] = g.x;
      matArr[mOff + 13] = g.y;
      matArr[mOff + 14] = g.z;
      matArr[mOff + 15] = 1;
    }

    this.grassMesh.instanceMatrix.needsUpdate = true;
    if (colorsDirty && this.grassMesh.instanceColor) {
      this.grassMesh.instanceColor.needsUpdate = true;
    }
  }

  _createOrganicCanopyGeometry(seed, flattenY = 0.58) {
    const geo = new THREE.IcosahedronGeometry(1.0, 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const lump =
        1.0 +
        Math.sin(x * 3.4 + seed) * 0.24 +
        Math.cos(y * 4.1 - seed * 1.3) * 0.18 +
        Math.sin(z * 3.7 + seed * 0.7) * 0.24;
      pos.setXYZ(i, x * lump, y * lump * flattenY, z * lump);
    }
    geo.computeVertexNormals();
    return this._trackGeometry(geo);
  }

  _createNaturalBoulderGeometry(seed) {
    const geo = new THREE.DodecahedronGeometry(1.0, 1);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const crag =
        1.0 +
        Math.sin(x * 2.9 + seed) * 0.22 +
        Math.cos(z * 3.1 - seed) * 0.22 +
        (y < 0 ? -0.15 : Math.sin(y * 4.0 + seed) * 0.14);
      pos.setXYZ(i, x * crag, y * crag, z * crag);
    }
    geo.computeVertexNormals();
    return this._trackGeometry(geo);
  }

  _populateTrees() {
    const barkMat = this._trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x524b46, roughness: 0.94, flatShading: true })
    );
    const foliageDarkMat = this._trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x3b4938, roughness: 0.88, flatShading: true })
    );
    const foliageMidMat = this._trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x56684f, roughness: 0.86, flatShading: true })
    );
    const foliageSilverMat = this._trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x7a8a74, roughness: 0.84, flatShading: true })
    );

    const rootGeo = this._trackGeometry(new THREE.CylinderGeometry(0.1, 0.22, 0.9, 6));
    const lowerTrunkGeo = this._trackGeometry(new THREE.CylinderGeometry(0.22, 0.34, 2.4, 7));
    const upperTrunkGeo = this._trackGeometry(new THREE.CylinderGeometry(0.11, 0.22, 2.5, 7));
    const limbGeo = this._trackGeometry(new THREE.CylinderGeometry(0.05, 0.12, 1.8, 6));

    // Shared organic bumpy foliage bough clusters (zero cones)
    const boughGeos = [
      this._createOrganicCanopyGeometry(1.7, 0.48),
      this._createOrganicCanopyGeometry(4.3, 0.56),
      this._createOrganicCanopyGeometry(8.9, 0.65),
    ];

    const treeCount = 28;
    for (let i = 0; i < treeCount; i++) {
      const angle = (i / treeCount) * Math.PI * 2 + this._seededRandom(i + 1) * 0.35;
      const radius = 15.0 + this._seededRandom(i + 101) * 24;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;

      if (Math.abs(x) < 4.2 && z < -8) {
        continue;
      }

      const y = this.terrain.getHeightAt(x, z);
      const scale = 0.88 + this._seededRandom(i + 201) * 0.62;
      const isBroadleaf = this._seededRandom(i + 251) > 0.48;
      const foliageMat =
        this._seededRandom(i + 301) > 0.6
          ? foliageSilverMat
          : this._seededRandom(i + 311) > 0.35
            ? foliageMidMat
            : foliageDarkMat;

      const tree = new THREE.Group();
      tree.position.set(x, y - 0.12, z);
      tree.scale.setScalar(scale);
      tree.rotation.y = this._seededRandom(i + 401) * Math.PI * 2;

      // Flared roots gripping the earth
      for (let r = 0; r < 3; r++) {
        const ra = (r / 3) * Math.PI * 2 + 0.4;
        const root = new THREE.Mesh(rootGeo, barkMat);
        root.position.set(Math.cos(ra) * 0.24, 0.32, Math.sin(ra) * 0.24);
        root.rotation.z = -Math.cos(ra) * 0.55;
        root.rotation.x = Math.sin(ra) * 0.55;
        tree.add(root);
      }

      // Slightly curved natural trunk
      const lean = (this._seededRandom(i + 411) - 0.5) * 0.14;
      const lowerTrunk = new THREE.Mesh(lowerTrunkGeo, barkMat);
      lowerTrunk.position.y = 1.2;
      lowerTrunk.rotation.z = lean;
      tree.add(lowerTrunk);

      const upperTrunk = new THREE.Mesh(upperTrunkGeo, barkMat);
      upperTrunk.position.set(-lean * 1.4, 3.4, 0);
      upperTrunk.rotation.z = -lean * 0.6;
      tree.add(upperTrunk);

      // Branching limbs + asymmetrical organic foliage clouds
      const branchCount = isBroadleaf ? 5 : 7;
      for (let b = 0; b < branchCount; b++) {
        const bAngle = b * 2.39996 + this._seededRandom(i * 17 + b) * 0.6; // golden angle spiral
        const t = b / Math.max(1, branchCount - 1);
        const branchY = isBroadleaf ? 2.4 + t * 1.9 : 2.1 + t * 2.8;
        const reach = isBroadleaf ? 1.15 - t * 0.3 : 1.35 - t * 0.72;

        const limb = new THREE.Mesh(limbGeo, barkMat);
        const dirX = Math.cos(bAngle);
        const dirZ = Math.sin(bAngle);
        limb.position.set(dirX * reach * 0.45, branchY + 0.22, dirZ * reach * 0.45);
        limb.rotation.z = -dirX * (isBroadleaf ? 0.85 : 1.05);
        limb.rotation.x = dirZ * (isBroadleaf ? 0.85 : 1.05);
        limb.scale.set(1, reach * 0.72, 1);
        tree.add(limb);

        const bough = new THREE.Mesh(boughGeos[(i + b) % boughGeos.length], foliageMat);
        const boughScale = isBroadleaf
          ? 0.95 + this._seededRandom(i * 31 + b) * 0.55
          : (1.15 - t * 0.52) * (0.82 + this._seededRandom(i * 31 + b) * 0.35);
        bough.position.set(dirX * reach * 0.92, branchY + 0.62, dirZ * reach * 0.92);
        bough.scale.set(boughScale * 1.15, boughScale, boughScale * 1.05);
        bough.rotation.y = bAngle;
        tree.add(bough);
      }

      // Crown canopy bough
      const crown = new THREE.Mesh(boughGeos[i % boughGeos.length], foliageMat);
      crown.position.set(-lean * 1.8, isBroadleaf ? 4.85 : 5.25, 0);
      crown.scale.set(isBroadleaf ? 1.35 : 0.85, 0.95, isBroadleaf ? 1.25 : 0.85);
      tree.add(crown);

      this.structuresGroup.add(tree);
      this.colliders.push({ x, z, radius: 0.45 * scale });
    }
  }

  _populateGnarledTrees() {
    const barkMat = this._trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x626970, roughness: 0.92, flatShading: true })
    );
    const twigCanopyMat = this._trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x455046, roughness: 0.9, flatShading: true })
    );
    const trunkGeo = this._trackGeometry(new THREE.CylinderGeometry(0.16, 0.38, 3.1, 7));
    const branchGeo = this._trackGeometry(new THREE.CylinderGeometry(0.055, 0.14, 1.9, 6));
    const twigGeo = this._trackGeometry(new THREE.CylinderGeometry(0.025, 0.055, 1.1, 5));
    const sparseLeafGeo = this._createOrganicCanopyGeometry(12.3, 0.45);

    const positions = [
      [-10.5, -9.2],
      [13.4, -8.5],
      [-14.2, 9.6],
      [11.8, 11.4],
      [-2.2, 16.5],
      [6.4, 15.8],
      [-17.2, -2.5],
      [17.5, -1.8],
    ];

    for (let i = 0; i < positions.length; i++) {
      const [x, z] = positions[i];
      const y = this.terrain.getHeightAt(x, z);
      const scale = 0.95 + this._seededRandom(i + 911) * 0.45;

      const tree = new THREE.Group();
      tree.position.set(x, y - 0.1, z);
      tree.scale.setScalar(scale);
      tree.rotation.y = this._seededRandom(i + 933) * Math.PI * 2;

      const trunk = new THREE.Mesh(trunkGeo, barkMat);
      trunk.position.y = 1.5;
      trunk.rotation.z = 0.08;

      const b1 = new THREE.Mesh(branchGeo, barkMat);
      b1.position.set(0.58, 2.9, 0.1);
      b1.rotation.z = -0.72;

      const t1 = new THREE.Mesh(twigGeo, barkMat);
      t1.position.set(1.25, 3.65, 0.25);
      t1.rotation.z = -0.35;

      const b2 = new THREE.Mesh(branchGeo, barkMat);
      b2.position.set(-0.54, 2.7, -0.2);
      b2.rotation.z = 0.76;
      b2.rotation.x = -0.3;

      const t2 = new THREE.Mesh(twigGeo, barkMat);
      t2.position.set(-1.15, 3.45, -0.4);
      t2.rotation.z = 0.42;

      const b3 = new THREE.Mesh(branchGeo, barkMat);
      b3.position.set(0.1, 3.15, 0.48);
      b3.rotation.x = 0.65;

      const canopy1 = new THREE.Mesh(sparseLeafGeo, twigCanopyMat);
      canopy1.position.set(1.25, 3.9, 0.2);
      canopy1.scale.set(0.95, 0.65, 0.85);

      const canopy2 = new THREE.Mesh(sparseLeafGeo, twigCanopyMat);
      canopy2.position.set(-1.05, 3.65, -0.35);
      canopy2.scale.set(0.85, 0.6, 0.8);

      tree.add(trunk, b1, t1, b2, t2, b3, canopy1, canopy2);
      this.structuresGroup.add(tree);
      this.colliders.push({ x, z, radius: 0.48 * scale });
    }
  }

  _populateRocks() {
    const rockGeos = [
      this._createNaturalBoulderGeometry(2.1),
      this._createNaturalBoulderGeometry(5.7),
      this._createNaturalBoulderGeometry(9.4),
    ];
    const rockMat = this._trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x767f87, roughness: 0.88, flatShading: true })
    );
    const mossRockMat = this._trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x556256, roughness: 0.9, flatShading: true })
    );

    const rockCount = 22;
    for (let i = 0; i < rockCount; i++) {
      const angle = this._seededRandom(i + 501) * Math.PI * 2;
      const radius = 9.0 + this._seededRandom(i + 601) * 20;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const y = this.terrain.getHeightAt(x, z);

      const rock = new THREE.Mesh(
        rockGeos[i % rockGeos.length],
        this._seededRandom(i + 701) > 0.5 ? rockMat : mossRockMat
      );

      const sx = 0.6 + this._seededRandom(i + 801) * 1.1;
      const sy = 0.42 + this._seededRandom(i + 901) * 0.65;
      const sz = 0.6 + this._seededRandom(i + 1001) * 1.05;

      rock.position.set(x, y + sy * 0.3, z);
      rock.scale.set(sx, sy, sz);
      rock.rotation.set(
        this._seededRandom(i + 1101) * 0.4,
        this._seededRandom(i + 1201) * Math.PI * 2,
        this._seededRandom(i + 1301) * 0.4
      );
      this.structuresGroup.add(rock);
      this.colliders.push({ x, z, radius: Math.max(sx, sz) * 0.78 });
    }
  }

  _createWoodenSignpost(x, z) {
    const y = this.terrain.getHeightAt(x, z);
    const woodMat = this._trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x7a6a58, roughness: 0.9, flatShading: true })
    );

    const postGroup = new THREE.Group();
    postGroup.position.set(x, y, z);
    postGroup.rotation.y = 0.42;

    const post = new THREE.Mesh(
      this._trackGeometry(new THREE.CylinderGeometry(0.1, 0.12, 1.7, 6)),
      woodMat
    );
    post.position.y = 0.85;

    const board = new THREE.Mesh(
      this._trackGeometry(new THREE.BoxGeometry(1.1, 0.36, 0.1)),
      woodMat
    );
    board.position.set(0.2, 1.42, 0);
    board.rotation.z = -0.05;

    postGroup.add(post, board);
    this.structuresGroup.add(postGroup);
    this.colliders.push({ x, z, radius: 0.35 });
  }

  _createLightMotes() {
    const moteGeo = this._trackGeometry(new THREE.OctahedronGeometry(0.052, 0));
    const moteMat = this._trackMaterial(
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );

    for (let i = 0; i < 42; i++) {
      const angle = this._seededRandom(i + 1501) * Math.PI * 2;
      const radius = 1.0 + this._seededRandom(i + 1601) * 16.0;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const baseY = this.terrain.getHeightAt(x, z) + 0.3 + this._seededRandom(i + 1701) * 1.6;

      const mesh = new THREE.Mesh(moteGeo, moteMat);
      mesh.position.set(x, baseY, z);
      this.foliageGroup.add(mesh);

      this.lightMotes.push({
        mesh,
        baseX: x,
        baseY,
        baseZ: z,
        speed: 0.55 + this._seededRandom(i + 1801) * 0.9,
        phase: this._seededRandom(i + 1901) * Math.PI * 2,
      });
    }
  }

  setFoliageOcclusion(blackMat) {
    if (this.grassMesh) {
      this.grassMesh.material = blackMat || this._grassOrigMaterial;
    }
    if (this.streamMesh) {
      this.streamMesh.material = blackMat || this._streamOrigMaterial;
    }
    if (this.fernMesh) {
      this.fernMesh.material = blackMat || this._fernOrigMaterial;
    }
    for (const mote of this.lightMotes) {
      mote.mesh.visible = !blackMat;
    }
  }

  getStructuresGroup() {
    return this.structuresGroup;
  }

  update(elapsedSeconds, heroPosition = null) {
    this._updateGrassSway(elapsedSeconds, heroPosition);

    const nearStream = !heroPosition || (Math.abs(heroPosition.x - 18) < 42 && Math.abs(heroPosition.z) < 55);
    if (nearStream && this.streamMesh && this._streamBaseY) {
      const pos = this.streamMesh.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const wave = Math.sin(elapsedSeconds * 2.6 + pos.getZ(i) * 0.65 + pos.getX(i) * 0.8) * 0.035;
        pos.setY(i, this._streamBaseY[i] + wave);
      }
      pos.needsUpdate = true;
    }

    if (this.shrineOrb) {
      this.shrineOrb.rotation.y = elapsedSeconds * 1.1;
      this.shrineOrb.position.y = 8.2 + Math.sin(elapsedSeconds * 2.1) * 0.14;
    }
    if (this.shrineLight) {
      this.shrineLight.intensity = 1.9 + Math.sin(elapsedSeconds * 2.6) * 0.3;
    }

    for (let i = 0; i < this.lanternLights.length; i++) {
      const l = this.lanternLights[i];
      l.light.intensity = 1.35 + Math.sin(elapsedSeconds * 4.2 + l.phase) * 0.25;
    }

    for (const mote of this.lightMotes) {
      if (heroPosition) {
        const dx = mote.baseX - heroPosition.x;
        const dz = mote.baseZ - heroPosition.z;
        if (Math.abs(dx) > 18) {
          mote.baseX -= Math.round(dx / 36) * 36;
          mote.baseY = this.terrain.getHeightAt(mote.baseX, mote.baseZ) + 1.0;
        }
        if (Math.abs(dz) > 18) {
          mote.baseZ -= Math.round(dz / 36) * 36;
          mote.baseY = this.terrain.getHeightAt(mote.baseX, mote.baseZ) + 1.0;
        }
      }
      const t = elapsedSeconds * mote.speed + mote.phase;
      mote.mesh.position.set(
        mote.baseX + Math.sin(t) * 0.5,
        mote.baseY + Math.sin(t * 1.4) * 0.35,
        mote.baseZ + Math.cos(t * 0.9) * 0.5
      );
    }
  }

  getGroup() {
    return this.group;
  }

  getColliders() {
    return this.colliders;
  }

  dispose() {
    for (const geo of this._sharedGeometries) {
      geo.dispose();
    }
    for (const mat of this._sharedMaterials) {
      mat.dispose();
    }
  }
}
