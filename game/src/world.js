/**
 * Spherical voxel world using 3D array mapped to sphere.
 * Blocks exist where distance from center <= radius.
 */
import * as THREE from 'three';

const BLOCK_SIZE = 1;
const CHUNK_SIZE = 16;

export const BlockType = {
  AIR: 0,
  ROCK: 1,
  DIRT: 2,
  ORE_IRON: 3,
  ORE_GOLD: 4,
  CORE_RARE_1: 5,  // Red core
  CORE_RARE_2: 6,  // Blue core
  CORE_RARE_3: 7,  // Green core
  PLAYER_BUILT: 8
};

export const BlockColors = {
  [BlockType.ROCK]: 0x666666,
  [BlockType.DIRT]: 0x8B6914,
  [BlockType.ORE_IRON]: 0xAAAAAA,
  [BlockType.ORE_GOLD]: 0xFFD700,
  [BlockType.CORE_RARE_1]: 0xFF0000,
  [BlockType.CORE_RARE_2]: 0x0088FF,
  [BlockType.CORE_RARE_3]: 0x00FF44,
  [BlockType.PLAYER_BUILT]: 0x8888FF
};

export const BlockNames = {
  [BlockType.ROCK]: 'Rock',
  [BlockType.DIRT]: 'Dirt',
  [BlockType.ORE_IRON]: 'Iron Ore',
  [BlockType.ORE_GOLD]: 'Gold Ore',
  [BlockType.CORE_RARE_1]: 'Red Core',
  [BlockType.CORE_RARE_2]: 'Blue Core',
  [BlockType.CORE_RARE_3]: 'Green Core',
  [BlockType.PLAYER_BUILT]: 'Built Block'
};

const RARE_CORE_TYPES = [BlockType.CORE_RARE_1, BlockType.CORE_RARE_2, BlockType.CORE_RARE_3];

export class World {
  constructor(radius = 32, seed = 12345) {
    this.baseRadius = radius;
    this.radius = radius;
    this.minRadius = 8;
    this.seed = seed;
    this.rng = this.mulberry32(seed);
    this.size = radius * 2 + 1;
    this.center = radius;
    this.blocks = new Uint8Array(this.size * this.size * this.size);
    this.mesh = null;
    this.geometry = null;
    this.material = null;
    this.blocksMined = 0;
    this.blocksPerShrink = 50;
    this.coresFound = 0;
    this.corePositions = [];

    this.generate();
    this.buildMesh();
  }

  mulberry32(a) {
    return function() {
      let t = a += 0x6D2B79F5;
      t = Math.imul(t ^ t >>> 15, t | 1);
      t ^= t + Math.imul(t ^ t >>> 7, t | 61);
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  idx(x, y, z) {
    return (x * this.size + y) * this.size + z;
  }

  inBounds(x, y, z) {
    return x >= 0 && x < this.size && y >= 0 && y < this.size && z >= 0 && z < this.size;
  }

  get(x, y, z) {
    if (!this.inBounds(x, y, z)) return BlockType.AIR;
    return this.blocks[this.idx(x, y, z)];
  }

  set(x, y, z, type) {
    if (!this.inBounds(x, y, z)) return false;
    const i = this.idx(x, y, z);
    const old = this.blocks[i];
    if (old === type) return false;
    this.blocks[i] = type;
    return true;
  }

  worldToLocal(wx, wy, wz) {
    const x = Math.round(wx + this.center);
    const y = Math.round(wy + this.center);
    const z = Math.round(wz + this.center);
    return { x, y, z };
  }

  localToWorld(x, y, z) {
    return new THREE.Vector3(x - this.center, y - this.center, z - this.center);
  }

  isInsideAsteroid(x, y, z) {
    const dx = x - this.center;
    const dy = y - this.center;
    const dz = z - this.center;
    return dx*dx + dy*dy + dz*dz <= this.radius * this.radius;
  }

  generate() {
    // Clear
    this.blocks.fill(BlockType.AIR);

    // Generate asteroid with noise-based layers
    for (let x = 0; x < this.size; x++) {
      for (let y = 0; y < this.size; y++) {
        for (let z = 0; z < this.size; z++) {
          const dx = x - this.center;
          const dy = y - this.center;
          const dz = z - this.center;
          const distSq = dx*dx + dy*dy + dz*dz;
          const dist = Math.sqrt(distSq);

          if (dist > this.radius) continue;

          // Noise for variation
          const noise = this.noise3D(x * 0.1, y * 0.1, z * 0.1);
          const effectiveRadius = this.radius + noise * 3;

          if (dist > effectiveRadius) continue;

          // Determine block type by depth
          const depthRatio = 1 - dist / this.radius; // 0 at surface, 1 at center

          let type;
          if (depthRatio > 0.85) {
            // Core region - place rare cores at specific spots
            if (this.corePositions.length < 3 && this.rng() < 0.001) {
              type = RARE_CORE_TYPES[this.corePositions.length];
              this.corePositions.push({ x, y, z, type });
            } else {
              type = BlockType.ROCK;
            }
          } else if (depthRatio > 0.5) {
            // Deep - rock with ores
            const oreRoll = this.rng();
            if (oreRoll < 0.03) type = BlockType.ORE_GOLD;
            else if (oreRoll < 0.1) type = BlockType.ORE_IRON;
            else type = BlockType.ROCK;
          } else if (depthRatio > 0.2) {
            // Mid - rock and dirt
            type = this.rng() < 0.3 ? BlockType.DIRT : BlockType.ROCK;
          } else {
            // Surface - mostly dirt/rock mix
            type = this.rng() < 0.5 ? BlockType.DIRT : BlockType.ROCK;
          }

          this.blocks[this.idx(x, y, z)] = type;
        }
      }
    }

    // Ensure 3 rare cores exist at deep positions
    this.ensureCores();
  }

  ensureCores() {
    const placed = new Set();
    this.corePositions.forEach(p => placed.add(`${p.x},${p.y},${p.z}`));

    while (this.corePositions.length < 3) {
      // Pick random deep position
      const angle1 = this.rng() * Math.PI * 2;
      const angle2 = this.rng() * Math.PI;
      const r = this.radius * (0.7 + this.rng() * 0.15);
      const x = Math.round(this.center + r * Math.sin(angle2) * Math.cos(angle1));
      const y = Math.round(this.center + r * Math.sin(angle2) * Math.sin(angle1));
      const z = Math.round(this.center + r * Math.cos(angle2));

      const key = `${x},${y},${z}`;
      if (this.inBounds(x, y, z) && this.get(x, y, z) !== BlockType.AIR && !placed.has(key)) {
        const type = RARE_CORE_TYPES[this.corePositions.length];
        this.set(x, y, z, type);
        this.corePositions.push({ x, y, z, type });
        placed.add(key);
      }
    }
  }

  noise3D(x, y, z) {
    // Simple 3D value noise
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;
    const Z = Math.floor(z) & 255;
    x -= Math.floor(x);
    y -= Math.floor(y);
    z -= Math.floor(z);
    const u = this.fade(x);
    const v = this.fade(y);
    const w = this.fade(z);
    const A = this.perm[X] + Y;
    const AA = this.perm[A] + Z;
    const AB = this.perm[A + 1] + Z;
    const B = this.perm[X + 1] + Y;
    const BA = this.perm[B] + Z;
    const BB = this.perm[B + 1] + Z;
    return this.lerp(w, this.lerp(v, this.lerp(u, this.grad(this.perm[AA], x, y, z), this.grad(this.perm[BA], x-1, y, z)), this.lerp(u, this.grad(this.perm[AB], x, y-1, z), this.grad(this.perm[BB], x-1, y-1, z))), this.lerp(v, this.lerp(u, this.grad(this.perm[AA+1], x, y, z-1), this.grad(this.perm[BA+1], x-1, y, z-1)), this.lerp(u, this.grad(this.perm[AB+1], x, y-1, z-1), this.grad(this.perm[BB+1], x-1, y-1, z-1))));
  }

  fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
  lerp(t, a, b) { return a + t * (b - a); }
  grad(hash, x, y, z) {
    const h = hash & 15;
    const u = h < 8 ? x : y;
    const v = h < 4 ? y : h === 12 || h === 14 ? x : z;
    return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
  }

  get perm() {
    if (!this._perm) {
      const p = new Array(512);
      const perm = new Array(256).fill(0).map((_, i) => i);
      for (let i = 255; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        [perm[i], perm[j]] = [perm[j], perm[i]];
      }
      for (let i = 0; i < 512; i++) p[i] = perm[i & 255];
      this._perm = p;
    }
    return this._perm;
  }

  buildMesh() {
    if (this.geometry) this.geometry.dispose();
    if (this.material) this.material.dispose();

    const positions = [];
    const colors = [];
    const indices = [];
    let vertexIndex = 0;

    const faceDirs = [
      { dir: [1,0,0], verts: [[0,0,0],[0,1,0],[0,1,1],[0,0,1]] },
      { dir: [-1,0,0], verts: [[1,0,0],[1,0,1],[1,1,1],[1,1,0]] },
      { dir: [0,1,0], verts: [[0,0,0],[1,0,0],[1,0,1],[0,0,1]] },
      { dir: [0,-1,0], verts: [[0,1,0],[0,1,1],[1,1,1],[1,1,0]] },
      { dir: [0,0,1], verts: [[0,0,0],[1,0,0],[1,1,0],[0,1,0]] },
      { dir: [0,0,-1], verts: [[0,0,1],[0,1,1],[1,1,1],[1,0,1]] }
    ];

    for (let x = 0; x < this.size; x++) {
      for (let y = 0; y < this.size; y++) {
        for (let z = 0; z < this.size; z++) {
          const type = this.blocks[this.idx(x, y, z)];
          if (type === BlockType.AIR) continue;

          const wx = x - this.center;
          const wy = y - this.center;
          const wz = z - this.center;

          for (const face of faceDirs) {
            const nx = x + face.dir[0];
            const ny = y + face.dir[1];
            const nz = z + face.dir[2];
            const neighbor = this.inBounds(nx, ny, nz) ? this.blocks[this.idx(nx, ny, nz)] : BlockType.AIR;
            if (neighbor !== BlockType.AIR) continue;

            const color = new THREE.Color(BlockColors[type] || 0xffffff);
            for (const v of face.verts) {
              positions.push(wx + v[0], wy + v[1], wz + v[2]);
              colors.push(color.r, color.g, color.b);
            }
            indices.push(vertexIndex, vertexIndex + 1, vertexIndex + 2, vertexIndex, vertexIndex + 2, vertexIndex + 3);
            vertexIndex += 4;
          }
        }
      }
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    this.geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    this.geometry.setIndex(indices);
    this.geometry.computeVertexNormals();

    this.material = new THREE.MeshLambertMaterial({
      vertexColors: true,
      transparent: false
    });

    if (this.mesh) {
      this.mesh.geometry = this.geometry;
      this.mesh.material = this.material;
    } else {
      this.mesh = new THREE.Mesh(this.geometry, this.material);
    }
  }

  rebuildMesh() {
    this.buildMesh();
  }

  raycast(origin, direction, maxDist = 10) {
    // Voxel traversal algorithm (3D DDA)
    const invDir = new THREE.Vector3(
      direction.x !== 0 ? 1 / direction.x : Infinity,
      direction.y !== 0 ? 1 / direction.y : Infinity,
      direction.z !== 0 ? 1 / direction.z : Infinity
    );

    let x = Math.floor(origin.x + this.center);
    let y = Math.floor(origin.y + this.center);
    let z = Math.floor(origin.z + this.center);

    const targetX = Math.floor((origin.x + direction.x * maxDist) + this.center);
    const targetY = Math.floor((origin.y + direction.y * maxDist) + this.center);
    const targetZ = Math.floor((origin.z + direction.z * maxDist) + this.center);

    const stepX = direction.x > 0 ? 1 : direction.x < 0 ? -1 : 0;
    const stepY = direction.y > 0 ? 1 : direction.y < 0 ? -1 : 0;
    const stepZ = direction.z > 0 ? 1 : direction.z < 0 ? -1 : 0;

    const tDeltaX = stepX !== 0 ? Math.abs(invDir.x) : Infinity;
    const tDeltaY = stepY !== 0 ? Math.abs(invDir.y) : Infinity;
    const tDeltaZ = stepZ !== 0 ? Math.abs(invDir.z) : Infinity;

    let tMaxX = stepX !== 0 ? ((stepX > 0 ? (x + 1 - this.center) : (x - this.center)) - origin.x) * invDir.x : Infinity;
    let tMaxY = stepY !== 0 ? ((stepY > 0 ? (y + 1 - this.center) : (y - this.center)) - origin.y) * invDir.y : Infinity;
    let tMaxZ = stepZ !== 0 ? ((stepZ > 0 ? (z + 1 - this.center) : (z - this.center)) - origin.z) * invDir.z : Infinity;

    let prevX = x, prevY = y, prevZ = z;
    let hitType = BlockType.AIR;

    while (this.inBounds(x, y, z)) {
      const type = this.blocks[this.idx(x, y, z)];
      if (type !== BlockType.AIR) {
        hitType = type;
        break;
      }
      prevX = x; prevY = y; prevZ = z;

      if (tMaxX < tMaxY) {
        if (tMaxX < tMaxZ) { if (tMaxX > maxDist) break; x += stepX; tMaxX += tDeltaX; }
        else { if (tMaxZ > maxDist) break; z += stepZ; tMaxZ += tDeltaZ; }
      } else {
        if (tMaxY < tMaxZ) { if (tMaxY > maxDist) break; y += stepY; tMaxY += tDeltaY; }
        else { if (tMaxZ > maxDist) break; z += stepZ; tMaxZ += tDeltaZ; }
      }
    }

    const hitPos = new THREE.Vector3(x - this.center, y - this.center, z - this.center);
    const prevPos = new THREE.Vector3(prevX - this.center, prevY - this.center, prevZ - this.center);

    return { hit: hitType !== BlockType.AIR, position: hitPos, normal: hitPos.clone().sub(prevPos).normalize(), type: hitType, voxel: { x, y, z }, prevVoxel: { x: prevX, y: prevY, z: prevZ } };
  }

  mine(voxel) {
    const type = this.get(voxel.x, voxel.y, voxel.z);
    if (type === BlockType.AIR) return null;

    this.set(voxel.x, voxel.y, voxel.z, BlockType.AIR);
    this.blocksMined++;

    // Check for rare core
    let coreFound = false;
    if (RARE_CORE_TYPES.includes(type)) {
      this.coresFound++;
      coreFound = true;
    }

    // Check shrink
    let shrank = false;
    if (this.blocksMined >= this.blocksPerShrink) {
      shrank = this.shrink();
    }

    return { type, coreFound, shrank };
  }

  place(voxel, type = BlockType.PLAYER_BUILT) {
    if (!this.inBounds(voxel.x, voxel.y, voxel.z)) return false;
    if (this.get(voxel.x, voxel.y, voxel.z) !== BlockType.AIR) return false;
    this.set(voxel.x, voxel.y, voxel.z, type);
    return true;
  }

  shrink() {
    if (this.radius <= this.minRadius) return false;

    this.radius--;
    this.blocksMined = 0;

    // Remove blocks outside new radius
    let removed = 0;
    for (let x = 0; x < this.size; x++) {
      for (let y = 0; y < this.size; y++) {
        for (let z = 0; z < this.size; z++) {
          if (!this.isInsideAsteroid(x, y, z)) {
            if (this.blocks[this.idx(x, y, z)] !== BlockType.AIR) {
              this.blocks[this.idx(x, y, z)] = BlockType.AIR;
              removed++;
            }
          }
        }
      }
    }

    this.rebuildMesh();
    return true;
  }

  getGravityMultiplier() {
    return this.baseRadius / this.radius;
  }

  getDepthAtPosition(worldPos) {
    const dist = worldPos.length();
    return Math.max(0, this.radius - dist);
  }

  isCollapsed() {
    return this.radius <= this.minRadius;
  }

  getCoreCount() {
    return this.coresFound;
  }

  setSeed(seed) {
    this.seed = seed;
    this.rng = this.mulberry32(seed);
    this._perm = null;
    this.generate();
    this.buildMesh();
  }
}