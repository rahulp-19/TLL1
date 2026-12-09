import * as THREE from 'three';
import { getBiomeAt, getHeightAt, getRoadFactor, getSurfaceColor } from './WorldRegions.js';

/**
 * WorldStreamer
 *
 * Streams 120m x 120m terrain chunks and biome-specific landmarks (branching trees,
 * jagged boulders, ruined watchtowers, village outposts, ice/void spires, and
 * waystone lanterns) dynamically in a 5x5 window around the Hero across the
 * 8,000m x 8,000m open world.
 */

export const CHUNK_SIZE = 120;
export const CHUNK_SEGMENTS = 36;
export const ACTIVE_RADIUS_CHUNKS = 2; // 5x5 = 600m x 600m active terrain

export class WorldStreamer {
  /**
   * @param {THREE.Group} structuresGroup - Pass 2 ASCII structures container
   * @param {number} chunkRadius - 1 (3x3 = 360x360m) or 2 (5x5 = 600x600m)
   */
  constructor(structuresGroup, chunkRadius = 1) {
    this.structuresGroup = structuresGroup;
    this.chunkRadius = chunkRadius;
    this.terrainGroup = new THREE.Group();
    this.terrainGroup.name = 'StreamedTerrainChunks';

    this.chunks = new Map(); // key "cx,cz" -> { cx, cz, terrainMesh, propGroup, colliders }
    this.activeColliders = [];
    this._occlusionMat = null;
    this._lastCenterKey = '';

    this._sharedGeos = [];
    this._sharedMats = {};
    this._initSharedAssets();
  }

  _trackGeo(geo) {
    this._sharedGeos.push(geo);
    return geo;
  }

  _hash(a, b, c = 0) {
    const x = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453123;
    return x - Math.floor(x);
  }

  _createOrganicCanopy(seed, flattenY = 0.56) {
    const geo = new THREE.IcosahedronGeometry(1.0, 1);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const lump =
        1.0 +
        Math.sin(x * 3.3 + seed) * 0.24 +
        Math.cos(y * 3.9 - seed) * 0.18 +
        Math.sin(z * 3.5 + seed * 0.7) * 0.24;
      pos.setXYZ(i, x * lump, y * lump * flattenY, z * lump);
    }
    geo.computeVertexNormals();
    return this._trackGeo(geo);
  }

  _createBoulder(seed) {
    const geo = new THREE.DodecahedronGeometry(1.0, 1);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const crag =
        1.0 +
        Math.sin(x * 2.8 + seed) * 0.22 +
        Math.cos(z * 3.2 - seed) * 0.22 +
        (y < 0 ? -0.15 : Math.sin(y * 3.8 + seed) * 0.14);
      pos.setXYZ(i, x * crag, y * crag, z * crag);
    }
    geo.computeVertexNormals();
    return this._trackGeo(geo);
  }

  _initSharedAssets() {
    this._terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.95,
      metalness: 0.02,
      flatShading: true,
    });

    this._geos = {
      trunk: this._trackGeo(new THREE.CylinderGeometry(0.18, 0.34, 3.2, 6)),
      limb: this._trackGeo(new THREE.CylinderGeometry(0.05, 0.12, 1.8, 5)),
      canopies: [
        this._createOrganicCanopy(1.3, 0.5),
        this._createOrganicCanopy(5.1, 0.62),
      ],
      boulders: [this._createBoulder(2.7), this._createBoulder(7.4)],
      towerBase: this._trackGeo(new THREE.CylinderGeometry(1.6, 2.0, 5.2, 8)),
      towerTop: this._trackGeo(new THREE.BoxGeometry(3.8, 0.75, 3.8)),
      hutWall: this._trackGeo(new THREE.BoxGeometry(3.4, 2.2, 3.8)),
      hutRoof: this._trackGeo(new THREE.CylinderGeometry(0.15, 2.9, 1.75, 4)),
      spire: this._trackGeo(new THREE.OctahedronGeometry(1.0, 0)),
      column: this._trackGeo(new THREE.CylinderGeometry(0.45, 0.55, 5.5, 8)),
      lanternPost: this._trackGeo(new THREE.CylinderGeometry(0.14, 0.2, 1.4, 6)),
      lanternOrb: this._trackGeo(new THREE.OctahedronGeometry(0.22, 0)),
    };

    this._sharedMats = {
      bark: new THREE.MeshStandardMaterial({ color: 0x4d4640, roughness: 0.93, flatShading: true }),
      stone: new THREE.MeshStandardMaterial({ color: 0x737c84, roughness: 0.88, flatShading: true }),
      stoneLight: new THREE.MeshStandardMaterial({ color: 0xbac4ce, roughness: 0.75, flatShading: true }),
      snow: new THREE.MeshStandardMaterial({ color: 0xdce6f0, roughness: 0.78, flatShading: true }),
      ash: new THREE.MeshStandardMaterial({ color: 0x3b2a26, roughness: 0.9, flatShading: true }),
      voidStone: new THREE.MeshStandardMaterial({ color: 0x382c4a, roughness: 0.6, flatShading: true }),
      voidGlow: new THREE.MeshStandardMaterial({
        color: 0xe6b8ff,
        emissive: 0xb05cff,
        emissiveIntensity: 2.2,
      }),
      emberGlow: new THREE.MeshStandardMaterial({
        color: 0xffcfa0,
        emissive: 0xff6b2b,
        emissiveIntensity: 2.4,
      }),
      lightGlow: new THREE.MeshStandardMaterial({
        color: 0xe8f9ff,
        emissive: 0x7ad6ff,
        emissiveIntensity: 2.4,
      }),
      foliageGreen: new THREE.MeshStandardMaterial({ color: 0x465840, roughness: 0.88, flatShading: true }),
      foliageElder: new THREE.MeshStandardMaterial({ color: 0x354d39, roughness: 0.88, flatShading: true }),
      foliageSnow: new THREE.MeshStandardMaterial({ color: 0x99aebf, roughness: 0.82, flatShading: true }),
      foliageCursed: new THREE.MeshStandardMaterial({ color: 0x3e3a4a, roughness: 0.9, flatShading: true }),
    };
  }

  setChunkRadius(radius) {
    const clamped = Math.max(1, Math.min(2, radius));
    if (clamped !== this.chunkRadius) {
      this.chunkRadius = clamped;
      this._lastCenterKey = '';
    }
  }

  /**
   * Ensures chunks around (worldX, worldZ) are loaded and distant chunks unloaded.
   * Budgets at most 2 new chunks per frame after initial bootstrap to avoid hitches.
   */
  update(worldX, worldZ, immediate = false) {
    const cx = Math.round(worldX / CHUNK_SIZE);
    const cz = Math.round(worldZ / CHUNK_SIZE);
    const centerKey = `${cx},${cz}`;
    const r = this.chunkRadius;

    // 1. Unload chunks outside active window
    if (centerKey !== this._lastCenterKey) {
      this._lastCenterKey = centerKey;
      for (const [key, chunk] of this.chunks.entries()) {
        if (Math.abs(chunk.cx - cx) > r || Math.abs(chunk.cz - cz) > r) {
          this._unloadChunk(key, chunk);
        }
      }
    }

    // 2. Load missing chunks spiral-outward (closest first)
    const missing = [];
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        const tx = cx + dx;
        const tz = cz + dz;
        const key = `${tx},${tz}`;
        if (!this.chunks.has(key)) {
          missing.push({ tx, tz, key, distSq: dx * dx + dz * dz });
        }
      }
    }

    if (missing.length > 0) {
      missing.sort((a, b) => a.distSq - b.distSq);
      const budget = immediate ? missing.length : 2;
      for (let i = 0; i < Math.min(budget, missing.length); i++) {
        this._buildChunk(missing[i].tx, missing[i].tz, missing[i].key);
      }
      this._rebuildActiveColliders();
    }
  }

  _buildChunk(cx, cz, key) {
    const centerX = cx * CHUNK_SIZE;
    const centerZ = cz * CHUNK_SIZE;
    const isCenterChunk = cx === 0 && cz === 0;
    const segs = isCenterChunk ? 64 : CHUNK_SEGMENTS;

    const geo = new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const tmpCol = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const wx = centerX + pos.getX(i);
      const wz = centerZ + pos.getZ(i);
      const wy = getHeightAt(wx, wz);
      pos.setY(i, wy);

      getSurfaceColor(wx, wz, wy, tmpCol);
      colors[i * 3] = tmpCol.r;
      colors[i * 3 + 1] = tmpCol.g;
      colors[i * 3 + 2] = tmpCol.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const terrainMesh = new THREE.Mesh(geo, this._occlusionMat || this._terrainMat);
    terrainMesh.position.set(centerX, 0, centerZ);
    terrainMesh.receiveShadow = true;
    this.terrainGroup.add(terrainMesh);

    const propGroup = new THREE.Group();
    const colliders = [];

    // Populate regional landmarks, trees, and boulders outside the preserved (0,0) clearing
    this._populateChunkProps(cx, cz, centerX, centerZ, propGroup, colliders);
    this.structuresGroup.add(propGroup);
    this.structuresGroup.userData._meshVersion = (this.structuresGroup.userData._meshVersion || 0) + 1;

    this.chunks.set(key, { cx, cz, terrainMesh, propGroup, colliders });
  }

  _populateChunkProps(cx, cz, centerX, centerZ, propGroup, colliders) {
    const biome = getBiomeAt(centerX, centerZ);

    // 1. Landmark / Settlement feature in ~35% of outer chunks
    if (!(cx === 0 && cz === 0)) {
      const lmRand = this._hash(cx, cz, 91);
      if (lmRand > 0.62) {
        const lx = centerX + (this._hash(cx, cz, 12) - 0.5) * 55;
        const lz = centerZ + (this._hash(cx, cz, 34) - 0.5) * 55;
        if (Math.hypot(lx, lz) > 58 && getRoadFactor(lx, lz) < 0.25) {
          this._spawnRegionalLandmark(biome, lx, lz, lmRand, propGroup, colliders);
        }
      }
    }

    // 2. Regional Non-Cone Branching Trees
    const treeCount = Math.round(7 * biome.treeDensity);
    let foliageMat = this._sharedMats.foliageGreen;
    if (biome.id === 'elderwood_forest') foliageMat = this._sharedMats.foliageElder;
    else if (biome.id === 'frozen_expanse') foliageMat = this._sharedMats.foliageSnow;
    else if (biome.id === 'cursed_lands' || biome.id === 'void_kingdom') {
      foliageMat = this._sharedMats.foliageCursed;
    }

    for (let i = 0; i < treeCount; i++) {
      const wx = centerX + (this._hash(cx, cz, i * 7 + 1) - 0.5) * (CHUNK_SIZE - 10);
      const wz = centerZ + (this._hash(cx, cz, i * 7 + 2) - 0.5) * (CHUNK_SIZE - 10);

      // Preserve the central Greenwood Sanctuary & existing EnvironmentProps
      if (Math.hypot(wx, wz) < 52) continue;
      if (getRoadFactor(wx, wz) > 0.2) continue;

      const wy = getHeightAt(wx, wz);
      const scale =
        (biome.id === 'elderwood_forest' ? 1.45 : 0.95) +
        this._hash(cx, cz, i * 7 + 3) * 0.65;

      const tree = new THREE.Group();
      tree.position.set(wx, wy - 0.12, wz);
      tree.scale.setScalar(scale);
      tree.rotation.y = this._hash(cx, cz, i * 7 + 4) * Math.PI * 2;

      const trunk = new THREE.Mesh(
        this._geos.trunk,
        biome.id === 'void_kingdom' ? this._sharedMats.voidStone : this._sharedMats.bark
      );
      trunk.position.y = 1.6;
      tree.add(trunk);

      const branchCount = 4;
      for (let b = 0; b < branchCount; b++) {
        const ang = b * 1.57 + this._hash(cx, cz, i * 11 + b) * 0.7;
        const dx = Math.cos(ang);
        const dz = Math.sin(ang);
        const limb = new THREE.Mesh(this._geos.limb, trunk.material);
        limb.position.set(dx * 0.65, 2.75 + b * 0.25, dz * 0.65);
        limb.rotation.z = -dx * 0.9;
        limb.rotation.x = dz * 0.9;
        tree.add(limb);

        if (biome.id !== 'kingdom_of_ash' || b % 2 === 0) {
          const bough = new THREE.Mesh(
            this._geos.canopies[(i + b) % this._geos.canopies.length],
            foliageMat
          );
          bough.position.set(dx * 1.15, 3.45 + b * 0.28, dz * 1.15);
          bough.scale.setScalar(0.95 + this._hash(cx, cz, i * 13 + b) * 0.5);
          tree.add(bough);
        }
      }

      if (biome.id !== 'kingdom_of_ash') {
        const crown = new THREE.Mesh(this._geos.canopies[0], foliageMat);
        crown.position.y = 4.35;
        crown.scale.set(1.2, 0.9, 1.15);
        tree.add(crown);
      }

      propGroup.add(tree);
      colliders.push({ x: wx, z: wz, radius: 0.45 * scale });
    }

    // 3. Regional Boulders
    const rockCount = 5;
    const rockMat =
      biome.id === 'frozen_expanse'
        ? this._sharedMats.snow
        : biome.id === 'void_kingdom'
          ? this._sharedMats.voidStone
          : biome.id === 'kingdom_of_ash'
            ? this._sharedMats.ash
            : this._sharedMats.stone;

    for (let i = 0; i < rockCount; i++) {
      const wx = centerX + (this._hash(cx, cz, i * 19 + 5) - 0.5) * (CHUNK_SIZE - 10);
      const wz = centerZ + (this._hash(cx, cz, i * 19 + 6) - 0.5) * (CHUNK_SIZE - 10);
      if (Math.hypot(wx, wz) < 52 || getRoadFactor(wx, wz) > 0.25) continue;

      const wy = getHeightAt(wx, wz);
      const sx = 0.75 + this._hash(cx, cz, i * 19 + 7) * 1.6;
      const sy = 0.55 + this._hash(cx, cz, i * 19 + 8) * 1.1;
      const sz = 0.75 + this._hash(cx, cz, i * 19 + 9) * 1.5;

      const rock = new THREE.Mesh(this._geos.boulders[i % 2], rockMat);
      rock.position.set(wx, wy + sy * 0.3, wz);
      rock.scale.set(sx, sy, sz);
      rock.rotation.y = this._hash(cx, cz, i * 19 + 10) * Math.PI * 2;
      propGroup.add(rock);
      colliders.push({ x: wx, z: wz, radius: Math.max(sx, sz) * 0.78 });
    }
  }

  _spawnRegionalLandmark(biome, x, z, rand, propGroup, colliders) {
    const y = getHeightAt(x, z);
    const group = new THREE.Group();
    group.position.set(x, y, z);

    if (biome.id === 'void_kingdom' || biome.id === 'cursed_lands') {
      // Towering Void/Cursed Obelisk Spire
      const spire = new THREE.Mesh(this._geos.spire, this._sharedMats.voidStone);
      spire.scale.set(1.4, 4.8, 1.4);
      spire.position.y = 4.2;
      const orb = new THREE.Mesh(this._geos.lanternOrb, this._sharedMats.voidGlow);
      orb.position.y = 9.4;
      group.add(spire, orb);
      colliders.push({ x, z, radius: 1.7 });
    } else if (biome.id === 'kingdom_of_ash' || biome.id === 'frozen_expanse') {
      // Ruined Watchtower with Ember/Ice Beacon
      const tower = new THREE.Mesh(
        this._geos.towerBase,
        biome.id === 'frozen_expanse' ? this._sharedMats.snow : this._sharedMats.ash
      );
      tower.position.y = 2.6;
      const top = new THREE.Mesh(this._geos.towerTop, this._sharedMats.stoneLight);
      top.position.y = 5.3;
      const beacon = new THREE.Mesh(
        this._geos.lanternOrb,
        biome.id === 'kingdom_of_ash' ? this._sharedMats.emberGlow : this._sharedMats.lightGlow
      );
      beacon.position.y = 6.1;
      group.add(tower, top, beacon);
      colliders.push({ x, z, radius: 2.1 });
    } else if (biome.id === 'sunken_kingdom' || biome.id === 'skybound_realm') {
      // Ruined Ancient Temple Colonade
      for (const ox of [-2.2, 2.2]) {
        const col = new THREE.Mesh(this._geos.column, this._sharedMats.stoneLight);
        col.position.set(ox, 2.75, 0);
        group.add(col);
        colliders.push({ x: x + ox, z, radius: 0.7 });
      }
      const lintel = new THREE.Mesh(this._geos.towerTop, this._sharedMats.stone);
      lintel.scale.set(1.5, 0.85, 0.45);
      lintel.position.y = 5.6;
      group.add(lintel);
    } else if (rand > 0.8) {
      // Outpost Cottage in Greenwood / Elderwood
      const walls = new THREE.Mesh(this._geos.hutWall, this._sharedMats.stone);
      walls.position.y = 1.1;
      const roof = new THREE.Mesh(this._geos.hutRoof, this._sharedMats.stoneLight);
      roof.position.y = 3.05;
      roof.rotation.y = Math.PI / 4;
      group.add(walls, roof);
      colliders.push({ x, z, radius: 2.2 });
    } else {
      // Waystone Shrine Lantern
      const post = new THREE.Mesh(this._geos.lanternPost, this._sharedMats.stone);
      post.position.y = 0.7;
      const orb = new THREE.Mesh(this._geos.lanternOrb, this._sharedMats.lightGlow);
      orb.position.y = 1.65;
      group.add(post, orb);
      colliders.push({ x, z, radius: 0.45 });
    }

    propGroup.add(group);
  }

  _unloadChunk(key, chunk) {
    this.terrainGroup.remove(chunk.terrainMesh);
    chunk.terrainMesh.geometry.dispose();
    this.structuresGroup.remove(chunk.propGroup);
    this.structuresGroup.userData._meshVersion = (this.structuresGroup.userData._meshVersion || 0) + 1;
    this.chunks.delete(key);
    this._rebuildActiveColliders();
  }

  _rebuildActiveColliders() {
    const merged = [];
    for (const chunk of this.chunks.values()) {
      for (let i = 0; i < chunk.colliders.length; i++) {
        merged.push(chunk.colliders[i]);
      }
    }
    this.activeColliders = merged;
  }

  setTerrainOcclusion(blackMat) {
    this._occlusionMat = blackMat || null;
    const targetMat = blackMat || this._terrainMat;
    for (const chunk of this.chunks.values()) {
      chunk.terrainMesh.material = targetMat;
    }
  }

  getTerrainGroup() {
    return this.terrainGroup;
  }

  getActiveColliders() {
    return this.activeColliders;
  }

  dispose() {
    for (const key of Array.from(this.chunks.keys())) {
      this._unloadChunk(key, this.chunks.get(key));
    }
    for (const geo of this._sharedGeos) geo.dispose();
    for (const mat of Object.values(this._sharedMats)) mat.dispose();
    this._terrainMat.dispose();
  }
}
