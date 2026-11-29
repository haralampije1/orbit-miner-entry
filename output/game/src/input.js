/**
 * Input handling: keyboard, mouse, pointer lock.
 */
export class Input {
  constructor() {
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, dx: 0, dy: 0, down: false, rightDown: false };
    this.pointerLocked = false;
    this.onPointerLockChange = this.onPointerLockChange.bind(this);
    this.bind();
  }

  bind() {
    window.addEventListener('keydown', e => this.keys.add(e.code));
    window.addEventListener('keyup', e => this.keys.delete(e.code));

    const canvas = document.getElementById('canvas');
    canvas.addEventListener('mousedown', e => {
      if (e.button === 0) this.mouse.down = true;
      if (e.button === 2) this.mouse.rightDown = true;
      if (!this.pointerLocked) canvas.requestPointerLock();
    });
    canvas.addEventListener('mouseup', e => {
      if (e.button === 0) this.mouse.down = false;
      if (e.button === 2) this.mouse.rightDown = false;
    });
    canvas.addEventListener('mousemove', e => {
      if (this.pointerLocked) {
        this.mouse.dx += e.movementX;
        this.mouse.dy += e.movementY;
      }
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
    });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('wheel', e => {
      this.mouse.wheel = e.deltaY > 0 ? 1 : -1;
      setTimeout(() => this.mouse.wheel = 0, 0);
    }, { passive: true });

    document.addEventListener('pointerlockchange', this.onPointerLockChange);
  }

  onPointerLockChange() {
    this.pointerLocked = document.pointerLockElement === document.getElementById('canvas');
    document.getElementById('crosshair').style.display = this.pointerLocked ? 'block' : 'none';
  }

  isPressed(code) { return this.keys.has(code); }
  isMouseDown() { return this.mouse.down; }
  isRightMouseDown() { return this.mouse.rightDown; }
  getMouseDelta() { const dx = this.mouse.dx; const dy = this.mouse.dy; this.mouse.dx = 0; this.mouse.dy = 0; return { dx, dy }; }
  getWheel() { const w = this.mouse.wheel; this.mouse.wheel = 0; return w; }
  getMousePos() { return { x: this.mouse.x, y: this.mouse.y }; }
  dispose() { document.removeEventListener('pointerlockchange', this.onPointerLockChange); }
}