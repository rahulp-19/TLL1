import { getBiomeAt, getHeightAt as getWorldHeightAt } from './WorldRegions.js';

/**
 * Terrain
 *
 * Continuous terrain height, biome lookup, and occlusion proxy backed by
 * WorldRegions (8,000m x 8,000m) and WorldStreamer chunk meshes.
 */
export class Terrain {
  constructor() {
    this.worldStreamer = null;
  }

  attachStreamer(worldStreamer) {
    this.worldStreamer = worldStreamer;
  }

  /**
   * Deterministic height query across the entire 8,000m x 8,000m world.
   * @param {number} x
   * @param {number} z
   * @returns {number}
   */
  getHeightAt(x, z) {
    return getWorldHeightAt(x, z);
  }

  getBiomeAt(x, z) {
    return getBiomeAt(x, z);
  }

  setOcclusionMaterial(blackMat) {
    this.worldStreamer?.setTerrainOcclusion(blackMat);
  }

  getMesh() {
    return this.worldStreamer ? this.worldStreamer.getTerrainGroup() : null;
  }

  dispose() {
    // Disposed via WorldStreamer
  }
}
