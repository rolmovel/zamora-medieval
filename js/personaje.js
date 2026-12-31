import * as THREE from 'three';
import { clamp, lerp } from './util.js?v=acuarela5';

function tint(mat, color) {
  const m = mat.clone();
  m.color = new THREE.Color(color);
  m.roughness = 1;
  m.metalness = 0;
  return m;
}

export class Personaje {
  constructor(mats) {
    this.group = new THREE.Group();
    this.group.name = 'personaje_acuarela_medieval';
    this.phase = 0;
    this.visualYaw = 0;
    this.speed2d = 0;

    const tela = tint(mats.entramado, 0xa86449);
    const telaOscura = tint(mats.madera, 0x714634);
    const capa = tint(mats.entramado, 0x965842);
    const piel = tint(mats.yeso, 0xc79b72);
    const botas = tint(mats.madera, 0x53382c);
    capa.side = THREE.DoubleSide;

    const sombra = new THREE.Mesh(new THREE.CircleGeometry(0.42, 24), new THREE.MeshBasicMaterial({ color: 0x3b2b1e, transparent: true, opacity: 0.18, depthWrite: false }));
    sombra.rotation.x = -Math.PI / 2;
    sombra.position.y = 0.018;
    this.group.add(sombra);

    this.cuerpo = new THREE.Group();
    this.group.add(this.cuerpo);

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.39, 0.82, 9, 1), tela);
    torso.position.y = 1.03;
    torso.scale.z = 0.78;
    this.cuerpo.add(torso);

    const cinto = new THREE.Mesh(new THREE.TorusGeometry(0.265, 0.026, 6, 18), telaOscura);
    cinto.position.y = 1.13;
    cinto.rotation.x = Math.PI / 2;
    cinto.scale.z = 0.8;
    this.cuerpo.add(cinto);

    const cabeza = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 9), piel);
    cabeza.position.y = 1.62;
    cabeza.scale.set(0.9, 1.05, 0.86);
    this.cuerpo.add(cabeza);

    const capucha = new THREE.Mesh(new THREE.ConeGeometry(0.205, 0.34, 10), capa);
    capucha.position.set(0, 1.73, 0.025);
    capucha.rotation.x = -0.12;
    this.cuerpo.add(capucha);

    const nariz = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.075, 6), piel);
    nariz.position.set(0, 1.61, -0.16);
    nariz.rotation.x = -Math.PI / 2;
    this.cuerpo.add(nariz);

    this.capa = new THREE.Group();
    this.capa.position.set(0, 1.36, 0.16);
    const capeGeo = new THREE.BufferGeometry();
    capeGeo.setAttribute('position', new THREE.Float32BufferAttribute([
      -0.24, 0, 0, 0.24, 0, 0, 0, -0.22, 0.03,
      0.24, 0, 0, 0.31, -0.69, 0.14, 0, -0.22, 0.03,
      0.31, -0.69, 0.14, 0, -0.9, 0.2, 0, -0.22, 0.03,
      0, -0.9, 0.2, -0.31, -0.69, 0.14, 0, -0.22, 0.03,
      -0.31, -0.69, 0.14, -0.24, 0, 0, 0, -0.22, 0.03
    ], 3));
    capeGeo.setAttribute('uv', new THREE.Float32BufferAttribute([
      0, 1, 1, 1, 0.5, 0.78,
      1, 1, 1, 0.22, 0.5, 0.78,
      1, 0.22, 0.5, 0, 0.5, 0.78,
      0.5, 0, 0, 0.22, 0.5, 0.78,
      0, 0.22, 0, 1, 0.5, 0.78
    ], 2));
    capeGeo.computeVertexNormals();
    const capaMesh = new THREE.Mesh(capeGeo, capa);
    capaMesh.castShadow = true;
    this.capa.add(capaMesh);
    this.cuerpo.add(this.capa);

    const piernaGeo = new THREE.CylinderGeometry(0.07, 0.085, 0.7, 7);
    piernaGeo.translate(0, -0.35, 0);
    const brazoGeo = new THREE.CylinderGeometry(0.045, 0.06, 0.58, 7);
    brazoGeo.translate(0, -0.29, 0);
    const botaGeo = new THREE.BoxGeometry(0.13, 0.09, 0.23);
    botaGeo.translate(0, -0.71, -0.035);

    this.piernas = [];
    for (const side of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.14, 0.79, 0);
      const pierna = new THREE.Mesh(piernaGeo, telaOscura);
      const bota = new THREE.Mesh(botaGeo, botas);
      pivot.add(pierna, bota);
      this.cuerpo.add(pivot);
      this.piernas.push(pivot);
    }

    this.brazos = [];
    for (const side of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.3, 1.34, 0);
      pivot.rotation.z = side * 0.12;
      const brazo = new THREE.Mesh(brazoGeo, tela);
      const mano = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), piel);
      mano.position.y = -0.58;
      pivot.add(brazo, mano);
      this.cuerpo.add(pivot);
      this.brazos.push(pivot);
    }

    const baston = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.92, 7), tint(mats.madera, 0x5b3a25));
    baston.position.set(0.34, 0.74, -0.06);
    baston.rotation.z = 0.08;
    this.cuerpo.add(baston);
    this.baston = baston;

    for (const obj of this.group.children) obj.traverse?.((n) => { if (n.isMesh) { n.castShadow = true; n.receiveShadow = true; } });
    this.group.traverse((n) => { if (n.isMesh && n !== sombra) { n.castShadow = true; n.receiveShadow = true; } });
  }

  update(dt, pos, yaw, vel, flying, landing) {
    this.group.position.set(pos.x, pos.y - 1.7, pos.z);
    const speed = Math.hypot(vel.x, vel.z);
    this.speed2d = lerp(this.speed2d, speed, Math.min(1, dt * 9));
    let targetYaw = this.visualYaw;
    if ((flying || speed > 0.18) && Math.hypot(vel.x, vel.z) > 0.08) targetYaw = Math.atan2(-vel.x, -vel.z);
    else targetYaw = yaw;
    let d = targetYaw - this.visualYaw;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    this.visualYaw += d * Math.min(1, dt * 10);
    this.group.rotation.y = this.visualYaw;

    const intensity = clamp(this.speed2d / 4.5, 0, 1.35);
    if (flying || landing) {
      this.phase += dt * 2.2;
      const tuck = landing ? 0.22 : 0.46;
      this.piernas[0].rotation.x = tuck + Math.sin(this.phase) * 0.035;
      this.piernas[1].rotation.x = tuck * 0.8 - Math.sin(this.phase) * 0.035;
      this.brazos[0].rotation.x = -0.55;
      this.brazos[1].rotation.x = -0.55;
      this.brazos[0].rotation.z = -0.34;
      this.brazos[1].rotation.z = 0.34;
      this.cuerpo.rotation.x = flying ? -0.16 : 0.02;
      this.capa.rotation.x = 0.5 + Math.sin(this.phase * 1.7) * 0.08;
      this.cuerpo.position.y = Math.sin(this.phase * 1.4) * 0.035;
    } else {
      this.phase += dt * (2.1 + this.speed2d * 2.45);
      const swing = Math.sin(this.phase) * 0.54 * intensity;
      this.piernas[0].rotation.x = swing;
      this.piernas[1].rotation.x = -swing;
      this.brazos[0].rotation.x = -swing * 0.72;
      this.brazos[1].rotation.x = swing * 0.72;
      this.brazos[0].rotation.z = -0.12 - intensity * 0.05;
      this.brazos[1].rotation.z = 0.12 + intensity * 0.05;
      this.cuerpo.rotation.x = 0.035 * intensity;
      this.cuerpo.position.y = Math.abs(Math.sin(this.phase)) * 0.045 * intensity;
      this.capa.rotation.x = 0.1 + intensity * 0.18 + Math.sin(this.phase * 0.7) * 0.035;
    }
    this.baston.visible = !flying;
  }
}
