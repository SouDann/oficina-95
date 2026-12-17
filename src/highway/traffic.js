// Trânsito no mesmo sentido (seção 34): veículos leves e caminhões com ritmos diferentes, troca de faixa
// sinalizada antes do deslocamento, dificuldade por distância e nunca surgindo dentro do espaço de reação do jogador.
import * as THREE from 'three';
import { LANES } from './road.js';
import { rng, clamp } from '../util.js';

const COLORS = [0xd8dde2, 0x1d1f22, 0x2b4f8a, 0x9aa3ab, 0x7a1d1d, 0xe2c14a, 0x2f6b3e, 0xc8c8c8, 0x5a6470, 0xf2f2f2, 0x8a4b2a];
function mkVehicle(kind, color) {
  const g = new THREE.Group();
  const m = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 0.55, metalness: 0.2, ...o });
  const B = (w, h, d, mat, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); b.position.set(x, y, z); b.castShadow = true; g.add(b); return b; };
  const lights = { brake: [], blinkL: [], blinkR: [] };
  const brakeM = new THREE.MeshStandardMaterial({ color: 0x8a1010, emissive: 0xff2020, emissiveIntensity: 0 });
  const ambM = () => new THREE.MeshStandardMaterial({ color: 0x8a6010, emissive: 0xffa000, emissiveIntensity: 0 });
  let len, wid;
  if (kind === 'truck') {
    len = 10.5; wid = 2.5;
    B(2.3, 2.5, 2.4, m(color), 4.0, 1.75, 0); B(0.3, 0.9, 2.2, m(0x1b2a33, { metalness: 0.5 }), 5.1, 2.3, 0);
    B(8.0, 2.9, 2.5, m(0xd9dde0), -1.2, 2.05, 0); B(10.4, 0.3, 2.2, m(0x222222), -0.2, 0.62, 0);
    for (const x of [4.0, -3.3, -4.6]) for (const z of [-1.1, 1.1]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.35, 10), m(0x151515)); w.rotation.x = Math.PI / 2; w.position.set(x, 0.52, z); g.add(w); }
    for (const z of [-1.0, 1.0]) { const b = B(0.06, 0.22, 0.3, brakeM, -5.22, 0.9, z); lights.brake.push(b); }
    for (const [x, z, s] of [[-5.22, -1.15, 'L'], [-5.22, 1.15, 'R'], [5.2, -1.1, 'L'], [5.2, 1.1, 'R']]) { const b = B(0.06, 0.16, 0.16, ambM(), x, 1.1, z); lights['blink' + s].push(b); }
  } else {
    len = 4.2; wid = 1.72;
    const body = m(color);
    B(4.2, 0.62, 1.72, body, 0, 0.6, 0); B(2.2, 0.52, 1.5, body, -0.25, 1.17, 0);
    B(0.05, 0.44, 1.4, m(0x16222a, { metalness: 0.6, roughness: 0.1 }), 0.86, 1.17, 0); B(0.05, 0.44, 1.4, m(0x16222a, { metalness: 0.6, roughness: 0.1 }), -1.36, 1.17, 0);
    for (const x of [1.35, -1.35]) for (const z of [-0.78, 0.78]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.2, 10), m(0x151515)); w.rotation.x = Math.PI / 2; w.position.set(x, 0.31, z); g.add(w); }
    for (const z of [-0.62, 0.62]) { const b = B(0.05, 0.14, 0.32, brakeM, -2.11, 0.75, z); lights.brake.push(b); }
    for (const [x, z, s] of [[-2.11, -0.8, 'L'], [-2.11, 0.8, 'R'], [2.11, -0.8, 'L'], [2.11, 0.8, 'R']]) { const b = B(0.05, 0.1, 0.1, ambM(), x, 0.72, z); lights['blink' + s].push(b); }
    B(0.05, 0.12, 0.4, m(0xfff8e0, { emissive: 0xfff4d0, emissiveIntensity: 0.3 }), 2.11, 0.72, -0.5); B(0.05, 0.12, 0.4, m(0xfff8e0, { emissive: 0xfff4d0, emissiveIntensity: 0.3 }), 2.11, 0.72, 0.5);
  }
  g.userData = { lights, len, wid, brakeM };
  return g;
}

export class Traffic {
  constructor(scene, road, seed, density = 1) {
    this.scene = scene; this.road = road; this.r = rng(seed); this.list = []; this.nextAhead = 380; this.id = 1; this.density = density;
    this.clusterGap = 0;
  }
  difficulty(km) { return km < 1 ? 'espaçado' : km < 5 ? 'variado' : 'grupos'; }
  spawn(s, lane, v, kind) {
    const color = this.r.pick(COLORS);
    const mesh = mkVehicle(kind, color); this.scene.add(mesh);
    const veh = { id: this.id++, s, d: LANES[lane], lane, tl: lane, v, vDes: v, kind, mesh, len: mesh.userData.len, wid: mesh.userData.wid, state: 'keep', t: 0, blink: 0, d0: LANES[lane], brake: 0, color, passed: false };
    this.list.push(veh); return veh;
  }
  // espaço de reação do jogador: nada nasce dentro dele
  reaction(vp) { return Math.max(380, vp * 3 + (vp * vp) / 12 + 120); }
  laneFree(s, lane, back, front, except, player) {
    const d = LANES[lane];
    for (const o of this.list) if (o !== except && Math.abs(o.d - d) < 2.6 && o.s > s - back && o.s < s + front) return false;
    if (player && Math.abs(player.d - d) < 2.6 && player.s > s - back && player.s < s + front) return false;
    return true;
  }
  fill(player) {
    const sp = player.s, km = player.km, r = this.r;
    const diff = this.difficulty(km);
    const spacing = (diff === 'espaçado' ? 170 : diff === 'variado' ? 115 : 95) / this.density;
    const minAhead = sp + this.reaction(player.v);
    if (this.nextAhead < minAhead) this.nextAhead = minAhead;
    let guard = 0;
    while (this.nextAhead < sp + 1100 && this.list.length < 22 && guard++ < 8) {
      const s = this.nextAhead;
      if (diff === 'grupos' && r() < 0.45) {
        // agrupamento com rota de fuga: sempre uma faixa livre
        const free = r.int(0, 2), lanes = [0, 1, 2].filter((l) => l !== free);
        for (const l of lanes) if (r() < 0.85) this.spawn(s + r.range(-12, 12), l, (l === 0 ? r.range(62, 80) : r.range(78, 98)) / 3.6, l === 0 && r() < 0.5 ? 'truck' : 'car');
        this.nextAhead += r.range(260, 420) / this.density;
        continue;
      }
      let lane = r() < 0.5 ? 0 : r() < 0.7 ? 1 : 2;
      if (sp < 400 && lane === 0 && s < 420) lane = 1; // alça: primeiro trecho com faixa livre
      const kind = lane === 0 && r() < 0.42 ? 'truck' : 'car';
      const v = kind === 'truck' ? r.range(60, 80) : diff === 'espaçado' ? r.range(82, 100) : r.range(64, 118);
      if (this.laneFree(s, lane, 40, 40)) this.spawn(s, lane, v / 3.6, kind);
      this.nextAhead += spacing * r.range(0.6, 1.4);
    }
    // carros mais rápidos vindos de trás, fora da faixa do jogador
    if (km > 0.6 && r() < 0.004 * this.density && this.list.length < 22) {
      const lanes = [1, 2].filter((l) => Math.abs(LANES[l] - player.d) > 2.6);
      const l = lanes.length ? r.pick(lanes) : null; const v = r.range(115, 135) / 3.6;
      if (l != null && v > player.v + 3 && this.laneFree(sp - 220, l, 60, 80)) this.spawn(sp - 220, l, v, 'car');
    }
  }
  leaderOf(o, player) {
    let best = null, gap = 1e9;
    for (const x of this.list) { if (x === o || Math.abs(x.d - o.d) > 2.4) continue; const g = x.s - o.s - (x.len + o.len) / 2; if (x.s > o.s && g < gap) { gap = g; best = x; } }
    if (player && Math.abs(player.d - o.d) < 2.4 && player.s > o.s) { const g = player.s - o.s - (4.0 + o.len) / 2; if (g < gap) { gap = g; best = player; } }
    return { lead: best, gap };
  }
  update(dt, player) {
    this.fill(player);
    for (const o of this.list) {
      const { lead, gap } = this.leaderOf(o, player);
      const aMax = o.kind === 'truck' ? 0.9 : 1.6, b = 3.2, T = 1.4, s0 = 6;
      const dv = lead ? o.v - lead.v : 0;
      const sStar = s0 + o.v * T + (o.v * dv) / (2 * Math.sqrt(aMax * b));
      let a = aMax * (1 - Math.pow(o.v / Math.max(1, o.vDes), 4) - (lead ? Math.pow(Math.max(0, sStar) / Math.max(0.5, gap), 2) : 0));
      a = clamp(a, -8, aMax);
      o.brake = a < -0.6 ? 1 : 0;
      o.v = Math.max(0, o.v + a * dt); o.s += o.v * dt;
      // troca de faixa: sinaliza 1,5 s antes e desloca em 2,4 s
      o.t += dt;
      if (o.state === 'keep' && o.t > 2) {
        if (lead && gap < 70 && lead.v < o.vDes - 2.5 && o.lane < 2 && this.laneFree(o.s, o.lane + 1, 25 + Math.max(0, 8 * 3), 45, o, player)) { o.state = 'signal'; o.tl = o.lane + 1; o.t = 0; }
        else if (o.lane > 0 && this.laneFree(o.s, o.lane - 1, 30, 70, o, player) && (!lead || gap > 80)) { o.state = 'signal'; o.tl = o.lane - 1; o.t = 0; }
      } else if (o.state === 'signal' && o.t > 1.5) {
        if (this.laneFree(o.s, o.tl, 18, 30, o, player)) { o.state = 'move'; o.t = 0; o.d0 = o.d; } else { o.state = 'keep'; o.t = 0; o.tl = o.lane; }
      } else if (o.state === 'move') {
        const k = Math.min(1, o.t / 2.4); o.d = o.d0 + (LANES[o.tl] - o.d0) * (k * k * (3 - 2 * k));
        if (k >= 1) { o.lane = o.tl; o.state = 'keep'; o.t = 0; }
      }
      // ultrapassagem pelo jogador
      if (!o.passed && player.s - o.s > (o.len + 4) / 2 + 1 && o.s > player.s - 60) { o.passed = true; player.onPass?.(o); }
      // malha
      const p = this.road.at(o.s), w = this.road.world(o.s, o.d);
      o.mesh.position.set(w.x, w.y, w.z); o.mesh.rotation.y = -p.h;
      const bl = o.state === 'signal' || o.state === 'move' ? (Math.floor(performance.now() / 333) % 2) : 0;
      const L = o.mesh.userData.lights; const dir = o.tl > o.lane ? 'L' : 'R';
      for (const x of L.blinkL) x.material.emissiveIntensity = bl && dir === 'L' ? 2 : 0;
      for (const x of L.blinkR) x.material.emissiveIntensity = bl && dir === 'R' ? 2 : 0;
      o.mesh.userData.brakeM.emissiveIntensity = o.brake ? 2 : 0.15;
    }
    for (const o of this.list.slice()) if (o.s < player.s - 320 || o.s > player.s + 1600) this.remove(o);
  }
  remove(o) { this.scene.remove(o.mesh); o.mesh.traverse((c) => c.geometry?.dispose()); this.list.splice(this.list.indexOf(o), 1); }
  serialize() { return this.list.map((o) => ({ s: o.s, lane: o.lane, d: o.d, v: o.v, vDes: o.vDes, kind: o.kind })); }
  restore(arr) { for (const x of arr || []) { const o = this.spawn(x.s, x.lane, x.v, x.kind); o.d = x.d; o.vDes = x.vDes; } }
  dispose() { for (const o of this.list.slice()) this.remove(o); }
}
