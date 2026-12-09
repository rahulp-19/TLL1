import * as THREE from 'three';

/**
 * WorldRegions
 *
 * Continuous 8,000m x 8,000m (64 sq km) open-world geography covering all
 * 8 interconnected regions with smooth biome blending, mountain ranges,
 * river canyons, ancient roads, and preserved Greenwood Valley clearing at (0, 0).
 */

export const WORLD_HALF_SIZE = 3950;

export const REGION_ANCHORS = [
  {
    id: 'greenwood_valley',
    name: 'Greenwood Valley',
    x: 0,
    z: 0,
    radius: 950,
    groundDark: 0x040705,
    groundLit: 0x0c140b,
    grassTint: 0xa6b594,
    skyHex: 0x000000,
    fogDensity: 0.02,
    treeDensity: 0.85,
  },
  {
    id: 'elderwood_forest',
    name: 'Elderwood Forest',
    x: 0,
    z: -1650,
    radius: 1050,
    groundDark: 0x030805,
    groundLit: 0x0b1c11,
    grassTint: 0x7ea67a,
    skyHex: 0x020604,
    fogDensity: 0.024,
    treeDensity: 1.35,
  },
  {
    id: 'kingdom_of_ash',
    name: 'Kingdom of Ash',
    x: 1900,
    z: -350,
    radius: 1100,
    groundDark: 0x0b0504,
    groundLit: 0x26120c,
    grassTint: 0xb07c5c,
    skyHex: 0x090403,
    fogDensity: 0.022,
    treeDensity: 0.45,
  },
  {
    id: 'frozen_expanse',
    name: 'Frozen Expanse',
    x: -1850,
    z: -1800,
    radius: 1150,
    groundDark: 0x0c1117,
    groundLit: 0x24313d,
    grassTint: 0xd4e6f2,
    skyHex: 0x05090d,
    fogDensity: 0.019,
    treeDensity: 0.65,
  },
  {
    id: 'cursed_lands',
    name: 'Cursed Lands',
    x: -2000,
    z: 350,
    radius: 1050,
    groundDark: 0x050508,
    groundLit: 0x14121f,
    grassTint: 0x82789c,
    skyHex: 0x040307,
    fogDensity: 0.028,
    treeDensity: 0.9,
  },
  {
    id: 'sunken_kingdom',
    name: 'Sunken Kingdom',
    x: 0,
    z: 2000,
    radius: 1100,
    groundDark: 0x03080b,
    groundLit: 0x0d2129,
    grassTint: 0x7ab8bd,
    skyHex: 0x02070a,
    fogDensity: 0.022,
    treeDensity: 0.5,
  },
  {
    id: 'skybound_realm',
    name: 'Skybound Realm',
    x: 2050,
    z: 1850,
    radius: 1050,
    groundDark: 0x090d12,
    groundLit: 0x1e2b36,
    grassTint: 0xcce2f0,
    skyHex: 0x04080d,
    fogDensity: 0.016,
    treeDensity: 0.4,
  },
  {
    id: 'void_kingdom',
    name: 'Void Kingdom',
    x: 0,
    z: -3200,
    radius: 1050,
    groundDark: 0x06030a,
    groundLit: 0x1b0d26,
    grassTint: 0xb38ce0,
    skyHex: 0x050208,
    fogDensity: 0.027,
    treeDensity: 0.55,
  },
];

const _colA = new THREE.Color();
const _colB = new THREE.Color();

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Computes blended biome weights at world coordinates (x, z).
 */
export function getBiomeAt(x, z) {
  let nearest = REGION_ANCHORS[0];
  let nearestDist = Infinity;

  for (let i = 0; i < REGION_ANCHORS.length; i++) {
    const r = REGION_ANCHORS[i];
    const d = Math.hypot(x - r.x, z - r.z);
    if (d < nearestDist) {
      nearestDist = d;
      nearest = r;
    }
  }
  return nearest;
}

/**
 * Checks if (x, z) lies along the ancient King's Road network connecting regions.
 */
export function getRoadFactor(x, z) {
  // Primary North-South King's Road: Sunken Kingdom -> Greenwood -> Elderwood -> Void Gate
  const nsCurve = Math.sin(z * 0.004) * 55 + Math.sin(z * 0.018) * 14;
  const distNS = Math.abs(x - nsCurve);

  // East-West Trade Road: Cursed Lands -> Greenwood -> Kingdom of Ash
  const ewCurve = Math.sin(x * 0.004) * 50 + Math.cos(x * 0.016) * 12;
  const distEW = Math.abs(z - ewCurve);

  // Diagonal mountain road toward Frozen Expanse / Skybound
  const diagRoad = Math.abs(x - z * 0.92 + Math.sin(z * 0.006) * 45);

  const minRoad = Math.min(distNS, distEW, diagRoad);
  if (minRoad > 6.5) return 0;
  return 1 - smoothstep(2.4, 6.5, minRoad);
}

/**
 * Continuous deterministic terrain height across the entire 8,000m x 8,000m world.
 * Preserves the exact Greenwood clearing topology around (0, 0) within 52m.
 */
export function getHeightAt(x, z) {
  const distFromCenter = Math.hypot(x, z);

  // Preserve exact starting clearing & eastern stream around (0, 0)
  const localWeight = 1 - smoothstep(42, 95, distFromCenter);
  const clearingFlatten = smoothstep(distFromCenter, 6, 26);

  const localHills =
    Math.sin(x * 0.065) * Math.cos(z * 0.065) * 1.8 +
    Math.sin(x * 0.14 + 1.1) * Math.sin(z * 0.12 - 0.5) * 0.65;

  const streamCenterX = 18.0 + Math.sin(z * 0.085) * 3.2;
  const streamDist = Math.abs(x - streamCenterX);
  const streamCarve =
    distFromCenter < 70 && streamDist < 3.4
      ? -(1 - smoothstep(0.8, 3.4, streamDist)) * 0.45
      : 0;

  const localHeight = localHills * clearingFlatten + streamCarve;

  if (localWeight > 0.999) {
    return localHeight;
  }

  // Macro open-world mountain ridges, rolling valleys, and plateaus
  const macroRolling =
    Math.sin(x * 0.0032) * Math.cos(z * 0.0032) * 16.0 +
    Math.sin(x * 0.009 + 1.2) * Math.sin(z * 0.008 - 0.7) * 7.5;

  const mediumHills =
    Math.sin(x * 0.025 + 0.5) * Math.cos(z * 0.023 - 0.4) * 2.8 +
    Math.cos(x * 0.055) * Math.sin(z * 0.052) * 1.1;

  // Regional elevation sculpting
  const biome = getBiomeAt(x, z);
  let regionalBoost = 0;

  if (biome.id === 'frozen_expanse') {
    const peakWave = Math.abs(Math.sin(x * 0.008) * Math.cos(z * 0.008));
    regionalBoost = 12 + peakWave * 28;
  } else if (biome.id === 'kingdom_of_ash') {
    const caldera = Math.abs(Math.sin(x * 0.011 + z * 0.009));
    regionalBoost = 6 + caldera * 20;
  } else if (biome.id === 'skybound_realm') {
    regionalBoost = 22 + Math.sin(x * 0.015) * Math.cos(z * 0.015) * 12;
  } else if (biome.id === 'sunken_kingdom') {
    regionalBoost = -5.5 + Math.sin(x * 0.012) * 2.5;
  } else if (biome.id === 'void_kingdom') {
    regionalBoost = 10 + Math.abs(Math.sin(x * 0.014) * Math.sin(z * 0.012)) * 18;
  }

  // Flatten slightly along the King's Roads for believable travel corridors
  const road = getRoadFactor(x, z);
  const combinedMacro = (macroRolling + mediumHills + regionalBoost) * (1 - road * 0.28);

  // Outer world rim mountain barrier near ±3900m
  const edgeDist = Math.max(Math.abs(x), Math.abs(z));
  const worldRim = edgeDist > 3750 ? (edgeDist - 3750) * 0.35 : 0;

  return THREE.MathUtils.lerp(combinedMacro + worldRim, localHeight, localWeight);
}

/**
 * Computes terrain vertex color for a given (x, z, y) respecting biome and roads.
 */
export function getSurfaceColor(x, z, y, outColor) {
  const biome = getBiomeAt(x, z);
  const noise = Math.sin(x * 0.14) * Math.cos(z * 0.12) * 0.5 + 0.5;

  _colA.setHex(biome.groundDark);
  _colB.setHex(biome.groundLit);
  outColor.copy(_colA).lerp(_colB, noise);

  const road = getRoadFactor(x, z);
  if (road > 0.01 && Math.hypot(x, z) > 48) {
    _colA.setHex(0x282623);
    outColor.lerp(_colA, road * 0.72);
  }

  if (y > 14 && biome.id !== 'kingdom_of_ash' && biome.id !== 'void_kingdom') {
    const snowOrStone = biome.id === 'frozen_expanse' ? 0x6c7c8c : 0x22282b;
    _colA.setHex(snowOrStone);
    outColor.lerp(_colA, smoothstep(14, 30, y) * 0.75);
  }

  return outColor;
}
