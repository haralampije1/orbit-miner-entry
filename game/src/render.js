/**
 * Three.js rendering for Orbit Miner.
 */
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { BlockColors } from './world.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(70, canvas.clientWidth / canvas.clientHeight, 0.1, 500);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    this.renderer.setSize(canvas.clientWidth, canvas.clientHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene.background = new THREE.Color(CONFIG.SKY_COLOR);
    this.scene.fog = new THREE.Fog(CONFIG.SKY_COLOR, 50, 200);

    this.setupLights();
    this.worldMesh = null;
    this.coreMeshes = [];
    this.playerMesh = null;

    // Handle resize
    window.addEventListener('resize', () => this.onResize());
  }

  setupLights() {
    // Sun light (directional)
    this.sunLight = new THREE.DirectionalLight(CONFIG.SUN_COLOR, CONFIG.SUN_INTENSITY);
    this.sunLight.position.set(100, 100, 50);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 200;
    this.sunLight.shadow.camera.left = -80;
    this.sunLight.shadow.camera.right = 80;
    this.sunLight.shadow.camera.top = 80;
    this.sunLight.shadow.camera.bottom = -80;
    this.sunLight.shadow.bias = -0.001;
    this.scene.add(this.sunLight);

    // Ambient light
    this.ambientLight = new THREE.AmbientLight(CONFIG.AMBIENT_COLOR, CONFIG.AMBIENT_INTENSITY);
    this.scene.add(this.ambientLight);

    // Point light at center for core glow
    this.coreLight = new THREE.PointLight(0xff8800, 0.5, 100);
    this.coreLight.position.set(0, 0, 0);
    this.scene.add(this.coreLight);
  }

  onResize() {
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  setWorld(world) {
    // Remove old world mesh
    if (this.worldMesh) {
      this.scene.remove(this.worldMesh);
      if (this.worldMesh.geometry) this.worldMesh.geometry.dispose();
      if (this.worldMesh.material) this.worldMesh.material.dispose();
    }

    this.worldMesh = world.mesh;
    if (this.worldMesh) {
      this.worldMesh.castShadow = true;
      this.worldMesh.receiveShadow = true;
      this.scene.add(this.worldMesh);
    }

    // Create core indicator meshes
    this.createCoreIndicators(world);
  }

  createCoreIndicators(world) {
    // Remove old core meshes
    this.coreMeshes.forEach(m => {
      this.scene.remove(m);
      if (m.geometry) m.geometry.dispose();
      if (m.material) m.material.dispose();
    });
    this.coreMeshes = [];

    // Add pulsing spheres at core positions
    world.corePositions.forEach((core, i) => {
      if (core.found) return; // Don't show collected cores

      const worldPos = world.localToWorld(core.x, core.y, core.z);
      const geometry = new THREE.SphereGeometry(1.5, 16, 16);
      const material = new THREE.MeshBasicMaterial({
        color: BlockColors[core.type] || 0xffffff,
        transparent: true,
        opacity: 0.8,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.copy(worldPos);
      mesh.userData = { coreIndex: i, baseScale: 1 };
      this.coreMeshes.push(mesh);
      this.scene.add(mesh);
    });
  }

  setPlayer(player) {
    this.playerMesh = player.mesh;
    if (this.playerMesh) {
      this.scene.add(this.playerMesh);
    }
  }

  updateCorePulse(time) {
    this.coreMeshes.forEach(mesh => {
      const pulse = Math.sin(time * CONFIG.CORE_PULSE_SPEED + mesh.userData.coreIndex) * 0.3 + 1;
      mesh.scale.setScalar(pulse * mesh.userData.baseScale);
      mesh.rotation.y += 0.01;
    });

    // Pulse core light
    this.coreLight.intensity = 0.5 + Math.sin(time * 2) * 0.3;
  }

  markCoreFound(index) {
    const mesh = this.coreMeshes[index];
    if (mesh) {
      // Fade out animation
      const material = mesh.material;
      material.transparent = true;
      const fadeInterval = setInterval(() => {
        material.opacity = Math.max(0, material.opacity - 0.1);
        mesh.scale.multiplyScalar(1.1);
        if (material.opacity <= 0) {
          clearInterval(fadeInterval);
          this.scene.remove(mesh);
          if (mesh.geometry) mesh.geometry.dispose();
          if (mesh.material) mesh.material.dispose();
          const idx = this.coreMeshes.indexOf(mesh);
          if (idx >= 0) this.coreMeshes.splice(idx, 1);
        }
      }, 50);
    }
  }

  updateSunPosition(playerPos) {
    // Sun orbits slowly
    const time = Date.now() * 0.0001;
    this.sunLight.position.set(
      Math.cos(time) * 100,
      100,
      Math.sin(time) * 50
    );
    this.sunLight.target.position.copy(playerPos);
  }

  draw() {
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    window.removeEventListener('resize', () => this.onResize());
    this.renderer.dispose();
    if (this.worldMesh) {
      this.worldMesh.geometry.dispose();
      this.worldMesh.material.dispose();
    }
    this.coreMeshes.forEach(m => {
      m.geometry.dispose();
      m.material.dispose();
    });
  }
}