/**
 * Player on spherical asteroid with radial gravity.
 */
import * as THREE from 'three';
import { CONFIG } from './config.js';

export class Player {
  constructor(world) {
    this.world = world;
    this.mesh = null;
    this.camera = null;
    this.position = new THREE.Vector3(0, world.radius + 5, 0);
    this.velocity = new THREE.Vector3();
    this.onGround = false;
    this.oxygen = CONFIG.OXYGEN_MAX;
    this.maxOxygen = CONFIG.OXYGEN_MAX;
    this.selectedSlot = 0;
    this.inventory = [
      { type: 8, name: 'Built', color: 0x8888FF, count: 999 },
    ];
    this.cameraTheta = 0;
    this.cameraPhi = Math.PI / 3;
    this.cameraDistance = CONFIG.CAMERA_DISTANCE;
  }

  init(camera) {
    this.camera = camera;

    // Player visual - small sphere at feet
    const geometry = new THREE.SphereGeometry(0.5, 8, 8);
    const material = new THREE.MeshBasicMaterial({ color: 0x00ff88, transparent: true, opacity: 0.6 });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.position.copy(this.position);
  }

  getUp() {
    // Up is away from center
    return this.position.clone().normalize();
  }

  getRight() {
    const up = this.getUp();
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(this.getOrientation());
    return forward.clone().cross(up).normalize();
  }

  getForward() {
    const up = this.getUp();
    const right = this.getRight();
    return up.clone().cross(right).normalize();
  }

  getOrientation() {
    // Orientation from camera angles
    const q = new THREE.Quaternion();
    q.setFromEuler(new THREE.Euler(this.cameraPhi, this.cameraTheta, 0, 'YXZ'));
    return q;
  }

  update(dt, input, world) {
    const up = this.getUp();
    const forward = this.getForward();
    const right = this.getRight();

    // Movement input relative to camera
    let moveDir = new THREE.Vector3();
    if (input.isPressed('KeyW') || input.isPressed('ArrowUp')) moveDir.add(forward);
    if (input.isPressed('KeyS') || input.isPressed('ArrowDown')) moveDir.sub(forward);
    if (input.isPressed('KeyA') || input.isPressed('ArrowLeft')) moveDir.sub(right);
    if (input.isPressed('KeyD') || input.isPressed('ArrowRight')) moveDir.add(right);

    if (moveDir.lengthSq() > 0) {
      moveDir.normalize();
      // Project onto tangent plane (perpendicular to up)
      moveDir.sub(up.clone().multiplyScalar(moveDir.dot(up)));
      if (moveDir.lengthSq() > 0) {
        moveDir.normalize();
        const accel = CONFIG.PLAYER_SPEED * 20;
        this.velocity.add(moveDir.clone().multiplyScalar(accel * dt));
      }
    }

    // Jump
    if ((input.isPressed('Space') || input.isPressed('KeyW') && this.onGround) && this.onGround) {
      this.velocity.add(up.clone().multiplyScalar(CONFIG.PLAYER_JUMP));
      this.onGround = false;
    }

    // Radial gravity - always pull toward center
    const gravityForce = CONFIG.PLAYER_GRAVITY * world.getGravityMultiplier();
    this.velocity.sub(up.clone().multiplyScalar(gravityForce * dt));

    // Damping on tangent velocity
    const tangentVel = this.velocity.clone().sub(up.clone().multiplyScalar(this.velocity.dot(up)));
    tangentVel.multiplyScalar(0.9);
    const radialVel = up.clone().multiplyScalar(this.velocity.dot(up));
    this.velocity.copy(tangentVel.add(radialVel));

    // Integrate position
    this.position.add(this.velocity.clone().multiplyScalar(dt));

    // Clamp to surface (radial constraint)
    const dist = this.position.length();
    const surfaceDist = world.radius + 1.5; // Player height above surface
    if (dist > surfaceDist) {
      this.position.normalize().multiplyScalar(surfaceDist);
      this.velocity.sub(up.clone().multiplyScalar(this.velocity.dot(up)));
      this.onGround = true;
    } else if (dist < surfaceDist - 0.5) {
      // Falling toward surface
      this.onGround = false;
    } else {
      this.onGround = true;
    }

    // Update mesh position
    if (this.mesh) {
      this.mesh.position.copy(this.position);
    }

    // Oxygen drain
    this.oxygen = Math.max(0, this.oxygen - CONFIG.OXYGEN_DRAIN * dt);

    // Camera update
    this.updateCamera();
  }

  updateCamera() {
    if (!this.camera) return;

    const up = this.getUp();
    const radius = this.cameraDistance;
    const phi = this.cameraPhi;
    const theta = this.cameraTheta;

    // Spherical to cartesian for camera offset
    const offset = new THREE.Vector3(
      radius * Math.sin(phi) * Math.sin(theta),
      radius * Math.cos(phi),
      radius * Math.sin(phi) * Math.cos(theta)
    );

    // Rotate offset by player's up vector
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
    offset.applyQuaternion(quat);

    this.camera.position.copy(this.position).add(offset);
    this.camera.lookAt(this.position);
  }

  handleMouseDelta(dx, dy) {
    this.cameraTheta -= dx * 0.002;
    this.cameraPhi = Math.max(0.15, Math.min(Math.PI - 0.15, this.cameraPhi - dy * 0.002));
  }

  handleWheel(delta) {
    this.cameraDistance = Math.max(CONFIG.CAMERA_MIN_DIST, Math.min(CONFIG.CAMERA_MAX_DIST, this.cameraDistance + delta * 2));
  }

  getReach() {
    return CONFIG.PLAYER_REACH * this.world.getGravityMultiplier();
  }

  addOxygen(amount) {
    this.oxygen = Math.min(this.maxOxygen, this.oxygen + amount);
  }

  getOxygenPercent() {
    return this.oxygen / this.maxOxygen;
  }

  getDepth() {
    return this.world.getDepthAtPosition(this.position);
  }
}