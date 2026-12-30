import * as THREE from 'three';
import { clamp } from './util.js';
import { AGUA_Y } from './mundo.js';

export class Jugador {
  constructor(camera, dom, collision, terreno, bridge) {
    this.camera = camera;
    this.dom = dom;
    this.collision = collision;
    this.terreno = terreno;
    this.bridge = bridge;
    this.radio = 0.38;
    this.eye = 1.7;
    this.pos = new THREE.Vector3(153, this.groundHeightAt(153, 430) + this.eye, 430);
    this.vel = new THREE.Vector3();
    this.yaw = Math.PI;
    this.pitch = 0.06;
    this.keys = new Set();
    this.touchMove = new THREE.Vector2();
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
        this.pitch = clamp(this.pitch - e.movementY * 0.0022, -1.35, 1.35);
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

  groundHeightAt(x, z) {
    if (this.bridge && this.bridge.isOn(x, z, 0.04)) return this.bridge.deckYAt(z) + 0.08;
    return this.terreno.height(x, z);
  }

  teleport(x, z, yaw = this.yaw, pitch = 0) {
    this.pos.set(x, this.groundHeightAt(x, z) + this.eye, z);
    this.yaw = yaw;
    this.pitch = pitch;
    this.vel.set(0, 0, 0);
    this.actualizarCamara(0);
  }

  bloqueado(x, z) {
    if (x < -742 || x > 742 || z < -742 || z > 742) return true;
    if (!(this.bridge && this.bridge.isOn(x, z, 0.02)) && this.terreno.height(x, z) < AGUA_Y + 0.35) return true;
    return this.collision.blocked(x, z, this.radio);
  }

  update(dt) {
    if (!this.enabled) return;
    dt = Math.min(dt, 0.05);
    const forward = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) - (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0) - this.touchMove.y;
    const side = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) + this.touchMove.x;
    const run = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const speed = run ? 7.2 : 4.2;
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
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
    const stepX = this.vel.x * dt;
    const stepZ = this.vel.z * dt;
    if (!this.bloqueado(this.pos.x + stepX, this.pos.z)) this.pos.x += stepX;
    else this.vel.x = 0;
    if (!this.bloqueado(this.pos.x, this.pos.z + stepZ)) this.pos.z += stepZ;
    else this.vel.z = 0;
    this.actualizarCamara(dt);
  }

  actualizarCamara(dt) {
    const ground = this.groundHeightAt(this.pos.x, this.pos.z) + this.eye;
    const k = dt > 0 ? Math.min(1, dt * 14) : 1;
    this.pos.y += (ground - this.pos.y) * k;
    this.camera.position.copy(this.pos);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
    this.camera.rotation.z = 0;
  }
}
