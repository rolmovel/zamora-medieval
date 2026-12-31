import * as THREE from 'three';
import { clamp, lerp } from './util.js?v=acuarela5';
import { AGUA_Y } from './mundo.js?v=acuarela5';
import { ZONA_CATEDRAL } from './terreno.js?v=acuarela5';

const SPAWN = { x: -348.75, z: 251.8, yaw: -0.44, pitch: 0.02 };

export class Jugador {
  constructor(camera, dom, collision, terreno, bridge, personaje) {
    this.camera = camera;
    this.dom = dom;
    this.collision = collision;
    this.terreno = terreno;
    this.bridge = bridge;
    this.personaje = personaje;
    this.radio = 0.38;
    this.eye = 1.7;
    this.pos = new THREE.Vector3(SPAWN.x, this.groundHeightAt(SPAWN.x, SPAWN.z) + this.eye, SPAWN.z);
    this.vel = new THREE.Vector3();
    this.yaw = SPAWN.yaw;
    this.pitch = SPAWN.pitch;
    this.keys = new Set();
    this.touchMove = new THREE.Vector2();
    this.touchUp = false;
    this.touchDown = false;
    this.flying = false;
    this.landing = null;
    this.onFlightChange = null;
    this.enabled = true;
    this.cameraDistance = 4.7;
    this.cameraPosition = new THREE.Vector3();
    this.cameraTarget = new THREE.Vector3();
    this.cameraInicializada = false;

    window.addEventListener('keydown', (e) => {
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyC', 'ControlLeft', 'ControlRight'].includes(e.code)) e.preventDefault();
      if (e.code === 'KeyF') {
        e.preventDefault();
        if (!e.repeat) this.toggleFlight();
      }
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.touchMove.set(0, 0);
      this.touchUp = false;
      this.touchDown = false;
    });

    dom.addEventListener('click', () => {
      if (document.pointerLockElement !== dom && !this.esTactil()) dom.requestPointerLock();
    });
    window.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === dom) {
        this.yaw -= e.movementX * 0.0022;
        this.pitch = clamp(this.pitch - e.movementY * 0.0022, -1.12, 1.2);
      }
    });
    this.configurarTactil();
    this.actualizarCamara(0);
  }

  esTactil() { return 'ontouchstart' in window || navigator.maxTouchPoints > 0; }

  setVerticalTouch(direction, active) {
    if (direction === 'up') this.touchUp = active;
    if (direction === 'down') this.touchDown = active;
  }

  configurarTactil() {
    let moveId = null, lookId = null;
    let moveStart = null, lookLast = null;
    const enControl = (e) => e.target && e.target.closest && e.target.closest('button');
    const onStart = (e) => {
      if (enControl(e)) return;
      for (const t of e.changedTouches) {
        if (t.clientX < window.innerWidth * 0.48 && moveId === null) {
          moveId = t.identifier; moveStart = [t.clientX, t.clientY];
        } else if (lookId === null) {
          lookId = t.identifier; lookLast = [t.clientX, t.clientY];
        }
      }
    };
    const onMove = (e) => {
      if (enControl(e)) return;
      let usado = false;
      for (const t of e.changedTouches) {
        if (t.identifier === moveId) {
          this.touchMove.set(clamp((t.clientX - moveStart[0]) / 55, -1, 1), clamp((t.clientY - moveStart[1]) / 55, -1, 1));
          usado = true;
        } else if (t.identifier === lookId) {
          this.yaw -= (t.clientX - lookLast[0]) * 0.006;
          this.pitch = clamp(this.pitch - (t.clientY - lookLast[1]) * 0.006, -1.12, 1.2);
          lookLast = [t.clientX, t.clientY];
          usado = true;
        }
      }
      if (usado) e.preventDefault();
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
    this.flying = false;
    this.landing = null;
    this.pos.set(x, this.groundHeightAt(x, z) + this.eye, z);
    this.yaw = yaw;
    this.pitch = pitch;
    this.vel.set(0, 0, 0);
    this.cameraInicializada = false;
    this.actualizarCamara(0);
    this.emitirVuelo();
  }

  emitirVuelo() {
    if (this.onFlightChange) this.onFlightChange(this.flying, !!this.landing);
  }

  toggleFlight(force) {
    const activar = force === undefined ? !(this.flying || this.landing) : !!force;
    if (activar) {
      if (this.flying) return;
      this.flying = true;
      this.landing = null;
      this.vel.multiplyScalar(0.35);
    } else {
      if (!this.flying || this.landing) return;
      const [x, z] = this.findSafeLanding(this.pos.x, this.pos.z);
      this.landing = { x, z };
      this.flying = false;
      this.vel.set(0, 0, 0);
    }
    this.emitirVuelo();
  }

  limites() {
    return {
      minX: ZONA_CATEDRAL.minX + 2,
      maxX: ZONA_CATEDRAL.maxX - 2,
      minZ: ZONA_CATEDRAL.minZ + 2,
      maxZ: ZONA_CATEDRAL.maxZ - 2
    };
  }

  findSafeLanding(x, z) {
    if (!this.bloqueado(x, z)) return [x, z];
    for (let r = 2; r <= 48; r += 2) {
      const samples = Math.max(12, Math.ceil(r * 1.5));
      for (let i = 0; i < samples; i++) {
        const a = i / samples * Math.PI * 2;
        const px = x + Math.cos(a) * r;
        const pz = z + Math.sin(a) * r;
        if (!this.bloqueado(px, pz)) return [px, pz];
      }
    }
    return [SPAWN.x, SPAWN.z];
  }

  bloqueado(x, z) {
    const l = this.limites();
    if (x < l.minX || x > l.maxX || z < l.minZ || z > l.maxZ) return true;
    if (!(this.bridge && this.bridge.isOn(x, z, 0.02)) && this.terreno.height(x, z) < AGUA_Y + 0.35) return true;
    return this.collision.blocked(x, z, this.radio);
  }

  inputWalking() {
    const forward = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) - (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0) - this.touchMove.y;
    const side = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) + this.touchMove.x;
    return { forward, side, run: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') };
  }

  update(dt) {
    if (!this.enabled) return;
    dt = Math.min(dt, 0.05);
    if (this.landing) this.updateLanding(dt);
    else if (this.flying) this.updateFlight(dt);
    else this.updateWalking(dt);
    this.actualizarCamara(dt);
    if (this.personaje) this.personaje.update(dt, this.pos, this.yaw, this.vel, this.flying, !!this.landing);
  }

  updateWalking(dt) {
    const { forward, side, run } = this.inputWalking();
    const speed = run ? 6.5 : 3.85;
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
    this.vel.y = 0;
    const stepX = this.vel.x * dt;
    const stepZ = this.vel.z * dt;
    if (!this.bloqueado(this.pos.x + stepX, this.pos.z)) this.pos.x += stepX;
    else this.vel.x = 0;
    if (!this.bloqueado(this.pos.x, this.pos.z + stepZ)) this.pos.z += stepZ;
    else this.vel.z = 0;
  }

  updateFlight(dt) {
    const { forward, side, run } = this.inputWalking();
    const lift = (this.keys.has('Space') || this.touchUp ? 1 : 0) - (this.keys.has('KeyC') || this.keys.has('ControlLeft') || this.keys.has('ControlRight') || this.touchDown ? 1 : 0);
    const speed = run ? 17 : 9.5;
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const fx = -sy * cp, fy = sp, fz = -cy * cp;
    const rx = cy, rz = -sy;
    let mx = fx * forward + rx * side;
    let my = fy * forward + lift;
    let mz = fz * forward + rz * side;
    const len = Math.hypot(mx, my, mz);
    if (len > 1) { mx /= len; my /= len; mz /= len; }
    const accel = len > 0.02 ? 4.8 : 3.4;
    const k = Math.min(1, accel * dt);
    this.vel.x += (mx * speed - this.vel.x) * k;
    this.vel.y += (my * speed - this.vel.y) * k;
    this.vel.z += (mz * speed - this.vel.z) * k;
    this.pos.addScaledVector(this.vel, dt);

    const antesX = this.pos.x, antesZ = this.pos.z;
    const l = this.limites();
    this.pos.x = clamp(this.pos.x, l.minX, l.maxX);
    this.pos.z = clamp(this.pos.z, l.minZ, l.maxZ);
    if (this.pos.x !== antesX) this.vel.x = 0;
    if (this.pos.z !== antesZ) this.vel.z = 0;
    const ground = this.groundHeightAt(this.pos.x, this.pos.z);
    const minY = ground + 0.45;
    const maxY = ground + 105;
    if (this.pos.y < minY) {
      this.pos.y = minY;
      if (this.vel.y < 0) this.vel.y = 0;
    }
    if (this.pos.y > maxY) {
      this.pos.y = maxY;
      if (this.vel.y > 0) this.vel.y = 0;
    }
  }

  updateLanding(dt) {
    const targetY = this.groundHeightAt(this.landing.x, this.landing.z) + this.eye;
    const dx = this.landing.x - this.pos.x;
    const dz = this.landing.z - this.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.001) {
      const step = Math.min(dist, 8 * dt);
      this.pos.x += dx / dist * step;
      this.pos.z += dz / dist * step;
    }
    const dy = targetY - this.pos.y;
    this.pos.y += clamp(dy, -13 * dt, 13 * dt);
    if (dist < 0.12 && Math.abs(targetY - this.pos.y) < 0.18) {
      this.pos.x = this.landing.x;
      this.pos.z = this.landing.z;
      this.pos.y = targetY;
      this.landing = null;
      this.vel.set(0, 0, 0);
      this.emitirVuelo();
    }
  }

  direccionVista() {
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    return new THREE.Vector3(-Math.sin(this.yaw) * cp, sp, -Math.cos(this.yaw) * cp).normalize();
  }

  puntoCamaraLibre(target, deseado) {
    const pasos = 16;
    let mejorT = 0.22;
    for (let i = pasos; i >= 3; i--) {
      const t = i / pasos;
      const x = lerp(target.x, deseado.x, t);
      const y = lerp(target.y, deseado.y, t);
      const z = lerp(target.z, deseado.z, t);
      const suelo = this.terreno.height(x, z) + 0.28;
      if (y < suelo) continue;
      if (!this.collision.blocked(x, z, 0.24)) {
        mejorT = t;
        break;
      }
    }
    const x = lerp(target.x, deseado.x, mejorT);
    const z = lerp(target.z, deseado.z, mejorT);
    return new THREE.Vector3(
      x,
      Math.max(lerp(target.y, deseado.y, mejorT), this.terreno.height(x, z) + 0.28),
      z
    );
  }

  actualizarCamara(dt) {
    if (!this.flying && !this.landing) {
      const ground = this.groundHeightAt(this.pos.x, this.pos.z) + this.eye;
      const k = dt > 0 ? Math.min(1, dt * 14) : 1;
      this.pos.y += (ground - this.pos.y) * k;
    }

    const target = new THREE.Vector3(this.pos.x, this.pos.y - 0.12, this.pos.z);
    const forward = this.direccionVista();
    const distancia = this.flying || this.landing ? 6.2 : this.cameraDistance;
    const deseado = target.clone().addScaledVector(forward, -distancia);
    deseado.y += 0.42;
    const libre = this.puntoCamaraLibre(target, deseado);

    if (!this.cameraInicializada || dt === 0) {
      this.cameraPosition.copy(libre);
      this.cameraTarget.copy(target);
      this.cameraInicializada = true;
    } else {
      const k = Math.min(1, dt * (this.flying ? 7 : 10));
      this.cameraPosition.lerp(libre, k);
      this.cameraTarget.lerp(target, Math.min(1, dt * 14));
    }
    this.camera.position.copy(this.cameraPosition);
    this.camera.lookAt(this.cameraTarget);
  }
}
