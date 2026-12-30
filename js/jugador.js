import * as THREE from 'three';
import { groundHeightAt, terrainHeight, onBridge, clamp, distancePointSegment2 } from './util.js';

export class Jugador {
  constructor(camera, dom, colliders) {
    this.camera = camera;
    this.dom = dom;
    this.colliders = colliders;
    this.radio = 0.38;
    this.eye = 1.62;
    this.pos = new THREE.Vector3(0, groundHeightAt(0, 79) + this.eye, 79);
    this.vel = new THREE.Vector3();
    this.yaw = 0; // yaw 0 mira hacia z negativo: puente, puerta y catedral.
    this.pitch = 0;
    this.keys = new Set();
    this.touchMove = new THREE.Vector2();
    this.touchLook = new THREE.Vector2();
    this.enabled = true;

    window.addEventListener('keydown', (e) => {
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));

    dom.addEventListener('click', () => {
      if (document.pointerLockElement !== dom && !this.esTactil()) dom.requestPointerLock();
    });
    window.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === dom) {
        this.yaw -= e.movementX * 0.0022;
        this.pitch -= e.movementY * 0.0022;
        this.pitch = clamp(this.pitch, -1.35, 1.35);
      }
    });

    this.configurarTactil();
    this.actualizarCamara(0);
  }

  esTactil() { return 'ontouchstart' in window || navigator.maxTouchPoints > 0; }

  configurarTactil() {
    let moveId = null, lookId = null;
    let moveStart = null, lookLast = null;
    const onStart = (e) => {
      for (const t of e.changedTouches) {
        if (t.clientX < window.innerWidth * 0.48 && moveId === null) {
          moveId = t.identifier; moveStart = [t.clientX, t.clientY];
        } else if (lookId === null) {
          lookId = t.identifier; lookLast = [t.clientX, t.clientY];
        }
      }
    };
    const onMove = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === moveId) {
          this.touchMove.set(clamp((t.clientX - moveStart[0]) / 55, -1, 1), clamp((t.clientY - moveStart[1]) / 55, -1, 1));
        } else if (t.identifier === lookId) {
          this.yaw -= (t.clientX - lookLast[0]) * 0.006;
          this.pitch = clamp(this.pitch - (t.clientY - lookLast[1]) * 0.006, -1.35, 1.35);
          lookLast = [t.clientX, t.clientY];
        }
      }
      e.preventDefault();
    };
    const onEnd = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === moveId) { moveId = null; this.touchMove.set(0, 0); }
        if (t.identifier === lookId) lookId = null;
      }
    };
    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onEnd, { passive: true });
    window.addEventListener('touchcancel', onEnd, { passive: true });
  }

  teleport(x, z, yaw = this.yaw, pitch = 0, lift = 0) {
    this.captureLift = lift;
    this.pos.set(x, groundHeightAt(x, z) + this.eye + lift, z);
    this.yaw = yaw;
    this.pitch = pitch;
    this.vel.set(0, 0, 0);
    this.actualizarCamara(0);
  }

  bloqueado(x, z) {
    if (x < -118 || x > 118 || z < -101 || z > 91) return true;

    // El Duero profundo bloquea el paso fuera del tablero del puente.
    if (!onBridge(x, z, 0.1) && z > 29 && z < 65 && terrainHeight(x, z) < 0.72) return true;

    for (const c of this.colliders) {
      if (c.type === 'box') {
        const nx = clamp(x, c.minX, c.maxX);
        const nz = clamp(z, c.minZ, c.maxZ);
        const dx = x - nx, dz = z - nz;
        if (dx * dx + dz * dz < this.radio * this.radio) return true;
      } else if (c.type === 'circle') {
        const dx = x - c.x, dz = z - c.z;
        const rr = c.r + this.radio;
        if (dx * dx + dz * dz < rr * rr) return true;
      } else if (c.type === 'segment') {
        if (distancePointSegment2(x, z, c.x1, c.z1, c.x2, c.z2) < c.r + this.radio) return true;
      }
    }
    return false;
  }

  update(dt) {
    if (!this.enabled) return;
    dt = Math.min(dt, 0.05);
    const forward = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) - (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0) - this.touchMove.y;
    const side = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) + this.touchMove.x;
    const run = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const speed = run ? 7.2 : 4.2;

    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    // La cámara mira hacia -Z local; yaw=pi encara el puente desde el sur.
    const fx = -sy, fz = -cy;
    const rx = cy, rz = -sy;
    let mx = fx * forward + rx * side;
    let mz = fz * forward + rz * side;
    const len = Math.hypot(mx, mz);
    if (len > 1) { mx /= len; mz /= len; }

    const targetX = mx * speed;
    const targetZ = mz * speed;
    const accel = len > 0.02 ? 12 : 9;
    this.vel.x += (targetX - this.vel.x) * Math.min(1, accel * dt);
    this.vel.z += (targetZ - this.vel.z) * Math.min(1, accel * dt);

    // Resolución por ejes: cápsula circular en planta contra cajas, cilindros y segmentos.
    const stepX = this.vel.x * dt;
    const stepZ = this.vel.z * dt;
    if (!this.bloqueado(this.pos.x + stepX, this.pos.z)) this.pos.x += stepX;
    else this.vel.x = 0;
    if (!this.bloqueado(this.pos.x, this.pos.z + stepZ)) this.pos.z += stepZ;
    else this.vel.z = 0;

    this.actualizarCamara(dt);
  }

  actualizarCamara(dt) {
    const ground = groundHeightAt(this.pos.x, this.pos.z) + this.eye + (this.captureLift || 0);
    // Suaviza pequeñas variaciones de terreno, sin sensación de vuelo.
    const k = dt > 0 ? Math.min(1, dt * 14) : 1;
    this.pos.y += (ground - this.pos.y) * k;
    this.camera.position.copy(this.pos);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
    this.camera.rotation.z = 0;
  }
}
