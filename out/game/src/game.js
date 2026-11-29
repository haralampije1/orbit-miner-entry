/**
 * Main game state machine: title, play, won, lost.
 */
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { World, BlockType } from './world.js';
import { Player } from './player.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { initShots, checkShotReady } from './shots.js';

export const STATE_TITLE = 'title';
export const STATE_PLAY = 'play';
export const STATE_WON = 'won';
export const STATE_LOST = 'lost';

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.state = STATE_TITLE;
    this.seed = 12345;
    this.world = null;
    this.player = null;
    this.renderer = null;
    this.input = null;
    this.shots = null;
    this.shotCapture = null;

    // UI elements
    this.titleScreen = document.getElementById('title-screen');
    this.hud = document.getElementById('hud');
    this.winScreen = document.getElementById('win-screen');
    this.loseScreen = document.getElementById('lose-screen');
    this.crosshair = document.getElementById('crosshair');
    this.oxygenBar = document.getElementById('oxygen-bar');
    this.oxygenText = document.getElementById('oxygen-text');
    this.depthBar = document.getElementById('depth-bar');
    this.depthText = document.getElementById('depth-text');
    this.gravityBar = document.getElementById('gravity-bar');
    this.gravityText = document.getElementById('gravity-text');
    this.coresText = document.getElementById('cores-text');
    this.loseReason = document.getElementById('lose-reason');
    this.inventory = document.getElementById('inventory');
    this.messageEl = document.getElementById('message');
    this.startBtn = document.getElementById('start-btn');
    this.restartWinBtn = document.getElementById('restart-win-btn');
    this.restartLoseBtn = document.getElementById('restart-lose-btn');
    this.seedInput = document.getElementById('seed-input');

    this.bindUI();
  }

  bindUI() {
    this.startBtn.addEventListener('click', () => this.start());
    this.restartWinBtn.addEventListener('click', () => this.restart());
    this.restartLoseBtn.addEventListener('click', () => this.restart());
    this.seedInput.addEventListener('change', e => {
      this.seed = parseInt(e.target.value, 10) || 12345;
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', e => {
      if (e.code === 'Escape' && this.state === STATE_PLAY) {
        this.showMessage('Paused - Press ESC to resume', 2000);
      }
    });
  }

  async init() {
    // Initialize renderer
    this.renderer = new Renderer(this.canvas);
    this.input = new Input();

    // Initialize shots system
    this.shots = initShots(this);
    if (this.shots) {
      this.shotCapture = this.shots.capture;
    }

    // Create world and player
    this.world = new World(CONFIG.BASE_RADIUS, this.seed);
    this.player = new Player(this.world);
    this.player.init(this.renderer.camera);

    this.renderer.setWorld(this.world);
    this.renderer.setPlayer(this.player);

    // Build inventory UI
    this.buildInventoryUI();

    // Start render loop
    this.lastTime = performance.now();
    this.animate();
  }

  buildInventoryUI() {
    this.inventory.innerHTML = '';
    this.player.inventory.forEach((item, i) => {
      const slot = document.createElement('div');
      slot.className = 'inv-slot' + (i === this.player.selectedSlot ? ' active' : '');
      const preview = document.createElement('div');
      preview.className = 'block-preview';
      preview.style.background = `linear-gradient(135deg, #${item.color.toString(16).padStart(6, '0')} 0%, #${(item.color * 0.7).toString(16).padStart(6, '0')} 100%)`;
      slot.appendChild(preview);
      const label = document.createElement('span');
      label.textContent = item.name;
      slot.appendChild(label);
      this.inventory.appendChild(slot);
    });
  }

  start() {
    this.seed = parseInt(this.seedInput.value, 10) || 12345;
    this.state = STATE_PLAY;
    this.titleScreen.classList.add('hidden');
    this.hud.classList.remove('hidden');
    this.crosshair.style.display = 'block';
    this.canvas.requestPointerLock();
    this.lastTime = performance.now();
  }

  restart() {
    this.state = STATE_TITLE;
    this.titleScreen.classList.remove('hidden');
    this.hud.classList.add('hidden');
    this.winScreen.classList.add('hidden');
    this.loseScreen.classList.add('hidden');
    this.crosshair.style.display = 'none';
    this.messageEl.classList.add('hidden');

    // Recreate world
    this.world = new World(CONFIG.BASE_RADIUS, this.seed);
    this.player = new Player(this.world);
    this.player.init(this.renderer.camera);
    this.renderer.setWorld(this.world);
    this.renderer.setPlayer(this.player);
    this.buildInventoryUI();
  }

  setState(newState, reason = '') {
    this.state = newState;
    if (newState === STATE_WON) {
      this.hud.classList.add('hidden');
      this.winScreen.classList.remove('hidden');
      this.crosshair.style.display = 'none';
      this.canvas.exitPointerLock();
    } else if (newState === STATE_LOST) {
      this.hud.classList.add('hidden');
      this.loseReason.textContent = reason;
      this.loseScreen.classList.remove('hidden');
      this.crosshair.style.display = 'none';
      this.canvas.exitPointerLock();
    }
  }

  showMessage(text, duration = 3000) {
    this.messageEl.textContent = text;
    this.messageEl.classList.remove('hidden');
    setTimeout(() => this.messageEl.classList.add('hidden'), duration);
  }

  animate() {
    const now = performance.now();
    const dt = Math.min((now - this.lastTime) / 1000, 0.1);
    this.lastTime = now;

    if (this.state === STATE_PLAY) {
      this.update(dt);
    }

    // Update core pulse
    this.renderer.updateCorePulse(now * 0.001);
    this.renderer.updateSunPosition(this.player?.position || new THREE.Vector3());

    this.renderer.draw();

    // Check for screenshot
    if (this.shots && checkShotReady(this.shots, this)) {
      if (!this.shots.ready) {
        this.shots.ready = true;
        window.__shotReady = true;
      }
    }

    requestAnimationFrame(() => this.animate());
  }

  update(dt) {
    // Update player
    this.player.update(dt, this.input, this.world);

    // Handle mining
    if (this.input.isMouseDown()) {
      this.mine();
    }

    // Handle placing
    if (this.input.isRightMouseDown()) {
      this.place();
    }

    // Handle wheel for camera zoom
    const wheel = this.input.getWheel();
    if (wheel !== 0) {
      this.player.handleWheel(wheel);
    }

    // Handle mouse look
    if (this.input.pointerLocked) {
      const { dx, dy } = this.input.getMouseDelta();
      if (dx !== 0 || dy !== 0) {
        this.player.handleMouseDelta(dx, dy);
      }
    }

    // Update HUD
    this.updateHUD();

    // Check win/lose
    if (this.player.oxygen <= 0) {
      this.setState(STATE_LOST, 'Oxygen depleted.');
    } else if (this.world.isCollapsed()) {
      this.setState(STATE_LOST, 'Asteroid collapsed!');
    } else if (this.world.getCoreCount() >= CONFIG.CORES_TO_WIN) {
      this.setState(STATE_WON);
    }
  }

  getRaycastDirection() {
    if (!this.player.camera) return new THREE.Vector3(0, 0, -1);
    const direction = new THREE.Vector3();
    this.player.camera.getWorldDirection(direction);
    return direction;
  }

  mine() {
    if (!this.player.camera) return;

    const origin = this.player.camera.position.clone();
    const direction = this.getRaycastDirection();

    const result = this.world.raycast(origin, direction, this.player.getReach());
    if (result.hit) {
      const mineResult = this.world.mine(result.voxel);
      if (mineResult) {
        this.world.rebuildMesh();
        this.renderer.setWorld(this.world);

        if (mineResult.coreFound) {
          this.showMessage(`Found ${this.world.blockName(mineResult.type)}!`, 3000);
          this.renderer.markCoreFound(this.world.corePositions.findIndex(c => c.type === mineResult.type));
        }
        if (mineResult.shrank) {
          this.showMessage('Asteroid shrinking! Gravity increasing!', 4000);
        }
      }
    }
  }

  place() {
    if (!this.player.camera) return;

    const origin = this.player.camera.position.clone();
    const direction = this.getRaycastDirection();

    const result = this.world.raycast(origin, direction, this.player.getReach());
    if (result.hit && result.prevVoxel) {
      const placed = this.world.place(result.prevVoxel);
      if (placed) {
        this.world.rebuildMesh();
        this.renderer.setWorld(this.world);
        this.showMessage('Block placed', 1000);
      }
    }
  }

  updateHUD() {
    const oxyPercent = this.player.getOxygenPercent();
    this.oxygenBar.style.width = `${oxyPercent * 100}%`;
    this.oxygenBar.style.background = oxyPercent > 0.3
      ? `linear-gradient(90deg, #${CONFIG.OXYGEN_COLOR_LOW.toString(16).padStart(6, '0')}, #${CONFIG.OXYGEN_COLOR_HIGH.toString(16).padStart(6, '0')})`
      : `#${CONFIG.OXYGEN_COLOR_LOW.toString(16).padStart(6, '0')}`;
    this.oxygenText.textContent = `${Math.round(oxyPercent * 100)}%`;

    const depth = this.player.getDepth();
    const depthPercent = Math.min(1, depth / this.world.radius);
    this.depthBar.style.width = `${depthPercent * 100}%`;
    this.depthText.textContent = `${Math.round(depth)}m`;

    const gravityMult = this.world.getGravityMultiplier();
    const gravityPercent = Math.min(1, (gravityMult - 1) / 3); // Up to 4x
    this.gravityBar.style.width = `${gravityPercent * 100}%`;
    this.gravityText.textContent = `${gravityMult.toFixed(1)}x`;

    this.coresText.textContent = `${this.world.getCoreCount()} / ${CONFIG.CORES_TO_WIN}`;

    // Update inventory active slot
    const slots = this.inventory.querySelectorAll('.inv-slot');
    slots.forEach((slot, i) => {
      slot.classList.toggle('active', i === this.player.selectedSlot);
    });
  }

  setSeed(seed) {
    this.seed = seed;
    if (this.world) {
      this.world.setSeed(seed);
      this.renderer.setWorld(this.world);
    }
  }
}