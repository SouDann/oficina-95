// Rodovia sem linha de chegada (seção 34): pista de três faixas construída à frente,
// com retas, curvas abertas, viadutos e trechos de serra. Coordenadas: s ao longo da pista, d lateral (+ = direita).
import * as THREE from 'three';
import { tex } from '../gfx/textures.js';
import { rng } from '../util.js';

export const LANE = 3.6;
export const LANES = [3.6, 0, -3.6]; // 0 = faixa da direita (lenta), 2 = esquerda (ultrapassagem)
export const EDGE_R = 7.9, EDGE_L = -6.4, RAIL_R = 8.1, RAIL_L = -6.6;
const DS = 5; // amostragem
const CHUNK = 100;

export class Road {
  constructor(scene, seed) {
    this.scene = scene; this.seed = seed; this.r = rng(seed);
    this.samples = []; // {s,x,y,z,h,k,g,type}
    this.pieces = []; this.genLen = 0; this.chunks = new Map();
    this.mat = {
      asphalt: new THREE.MeshStandardMaterial({ map: tex('asphalt').clone(), roughness: 0.95, flatShading: true }),
      line: new THREE.MeshBasicMaterial({ color: 0xe8e8e0 }),
      yellow: new THREE.MeshBasicMaterial({ color: 0xe9c43a }),
      rail: new THREE.MeshStandardMaterial({ color: 0xb8c0c6, metalness: 0.6, roughness: 0.4, flatShading: true }),
      post: new THREE.MeshStandardMaterial({ color: 0x6b7278, flatShading: true }),
      grass: new THREE.MeshStandardMaterial({ map: tex('grass').clone(), roughness: 1, flatShading: true }),
      rock: new THREE.MeshStandardMaterial({ map: tex('rock').clone(), roughness: 1, flatShading: true }),
      concrete: new THREE.MeshStandardMaterial({ map: tex('concrete').clone(), roughness: 0.9, flatShading: true }),
      tree: new THREE.MeshStandardMaterial({ color: 0x2f5a2a, flatShading: true }),
      trunk: new THREE.MeshStandardMaterial({ color: 0x5a3e26, flatShading: true }),
      sign: new THREE.MeshStandardMaterial({ color: 0x1f7a3a, flatShading: true }),
      signTxt: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    };
    this.mat.asphalt.map.wrapS = this.mat.asphalt.map.wrapT = THREE.RepeatWrapping;
    for (const k of ['grass', 'rock', 'concrete']) { this.mat[k].map.wrapS = this.mat[k].map.wrapT = THREE.RepeatWrapping; }
    this.group = new THREE.Group(); scene.add(this.group);
    // trecho inicial: alça curta para acelerar antes de entrar no trânsito
    this.pieces.push({ len: 320, k: 0, g: 0, type: 'normal', ramp: true });
    this.samples.push({ s: 0, x: 0, y: 0, z: 0, h: 0, k: 0, g: 0, type: 'normal' });
    this.extend(1600);
  }
  nextPiece() {
    const r = this.r, roll = r();
    if (roll < 0.32) return { len: r.range(160, 520), k: 0, g: r.range(-0.012, 0.012), type: 'normal' };
    if (roll < 0.66) { const R = r.range(480, 1400) * (r() < 0.5 ? -1 : 1); return { len: r.range(140, 380), k: 1 / R, g: r.range(-0.01, 0.01), type: 'normal' }; }
    if (roll < 0.8) return { len: r.range(200, 340), k: r() < 0.5 ? 0 : 1 / r.range(900, 1600) * (r() < 0.5 ? -1 : 1), g: 0, type: 'viaduto' };
    // serra: curvas mais fechadas e rampa
    const R = r.range(340, 700) * (r() < 0.5 ? -1 : 1);
    return { len: r.range(240, 480), k: 1 / R, g: r.range(-0.035, 0.035), type: 'serra' };
  }
  extend(toS) {
    let last = this.samples[this.samples.length - 1];
    while (last.s < toS) {
      let piece = this.pieces.find((p) => !p.done) || null;
      if (!piece) { piece = this.nextPiece(); this.pieces.push(piece); }
      piece.done = true;
      const start = last.s, n = Math.ceil(piece.len / DS);
      const k0 = last.k, g0 = last.g;
      for (let i = 1; i <= n; i++) {
        const t = Math.min(1, (i * DS) / 45); // transição suave de curvatura
        const k = k0 + (piece.k - k0) * t, g = g0 + (piece.g - g0) * Math.min(1, (i * DS) / 80);
        const h = last.h + k * DS;
        const s = { s: start + i * DS, h, k, g, type: piece.type, x: last.x + Math.cos(h) * DS, z: last.z + Math.sin(h) * DS, y: last.y + g * DS };
        this.samples.push(s); last = s;
      }
    }
    this.genLen = last.s;
  }
  at(s) {
    const i = Math.max(0, Math.min(this.samples.length - 2, Math.floor(s / DS)));
    const a = this.samples[i], b = this.samples[i + 1], t = Math.max(0, Math.min(1, (s - a.s) / DS));
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t, h: a.h + (b.h - a.h) * t, k: a.k, g: a.g, type: a.type };
  }
  // posição no mundo de (s, d) e altura
  world(s, d, out = new THREE.Vector3()) { const p = this.at(s); return out.set(p.x - Math.sin(p.h) * d, p.y, p.z + Math.cos(p.h) * d); }
  update(sPlayer) {
    if (sPlayer + 1300 > this.genLen) this.extend(sPlayer + 2000);
    const k0 = Math.floor((sPlayer - 150) / CHUNK), k1 = Math.floor((sPlayer + 900) / CHUNK);
    for (let k = k0; k <= k1; k++) if (k >= 0 && !this.chunks.has(k)) this.chunks.set(k, this.buildChunk(k));
    for (const [k, g] of this.chunks) if (k < k0 - 1 || k > k1 + 1) { this.group.remove(g); g.traverse((o) => o.geometry?.dispose()); this.chunks.delete(k); }
  }
  buildChunk(k) {
    const g = new THREE.Group(); const s0 = k * CHUNK, s1 = s0 + CHUNK;
    const strip = (d0, d1, y0, y1, mat, uScale = 0.08, vScale = 0.08, fn) => {
      const pos = [], uv = [], idx = []; let n = 0;
      for (let s = s0; s <= s1 + 0.01; s += DS) {
        const p = this.at(s), sh = Math.sin(p.h), ch = Math.cos(p.h);
        const dy0 = fn ? fn(s, d0, p) : y0, dy1 = fn ? fn(s, d1, p) : y1;
        pos.push(p.x - sh * d0, p.y + dy0, p.z + ch * d0, p.x - sh * d1, p.y + dy1, p.z + ch * d1);
        uv.push(d0 * uScale, s * vScale, d1 * uScale, s * vScale);
        if (n) { const a = (n - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
        n++;
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; g.add(m); return m;
    };
    strip(EDGE_L, EDGE_R, 0, 0, this.mat.asphalt, 0.06, 0.05);
    // faixas: bordas contínuas, divisórias tracejadas
    for (const d of [-5.4, 5.4]) strip(d - 0.08, d + 0.08, 0.02, 0.02, d < 0 ? this.mat.yellow : this.mat.line);
    for (const d of [-1.8, 1.8]) {
      for (let s = s0; s < s1; s += 12) {
        const pos = [], idx = [];
        for (const ss of [s, s + 4]) { const p = this.at(ss), sh = Math.sin(p.h), ch = Math.cos(p.h); pos.push(p.x - sh * (d - 0.07), p.y + 0.02, p.z + ch * (d - 0.07), p.x - sh * (d + 0.07), p.y + 0.02, p.z + ch * (d + 0.07)); }
        idx.push(0, 1, 2, 1, 3, 2);
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
        g.add(new THREE.Mesh(geo, this.mat.line));
      }
    }
    // defensas
    for (const d of [RAIL_L, RAIL_R]) { strip(d, d, 0.45, 0.8, this.mat.rail, 0, 0, (s, dd, p) => (dd === d ? 0 : 0)); const r = strip(d, d + (d > 0 ? 0.01 : -0.01), 0.45, 0.8, this.mat.rail, 0.1, 0.1, (s, dd) => (dd === d ? 0.45 : 0.8)); r.material = this.mat.rail; }
    for (let s = s0; s < s1; s += 8) for (const d of [RAIL_L, RAIL_R]) { const p = this.world(s, d); const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.8, 0.12), this.mat.post); post.position.set(p.x, p.y + 0.4, p.z); g.add(post); }
    const type = this.at(s0 + 50).type, r = rng(this.seed + k * 977);
    if (type === 'viaduto') {
      for (let s = s0 + 20; s < s1; s += 45) { const p = this.world(s, 0.8); const pil = new THREE.Mesh(new THREE.BoxGeometry(3, 18, 3), this.mat.concrete); pil.position.set(p.x, p.y - 9.3, p.z); g.add(pil); }
      strip(EDGE_L - 0.5, EDGE_R + 0.5, -0.5, -0.5, this.mat.concrete);
      strip(-80, 80, -18, -18, this.mat.grass, 0.05, 0.05);
    } else {
      const serra = type === 'serra', side = r() < 0.5 ? 1 : -1;
      const hgt = (s, d) => { const off = d > 0 ? d - RAIL_R : RAIL_L - d; const sgn = d > 0 ? 1 : -1; if (serra) return sgn === side ? Math.min(14, off * 0.9) : -Math.min(22, off * 0.7); return Math.sin(s * 0.013 + d * 0.05) * 1.2 * Math.min(1, off / 20) - 0.15; };
      strip(RAIL_R, 70, 0, 0, serra && side > 0 ? this.mat.rock : this.mat.grass, 0.05, 0.05, (s, d) => hgt(s, d));
      strip(-70, RAIL_L, 0, 0, serra && side < 0 ? this.mat.rock : this.mat.grass, 0.05, 0.05, (s, d) => hgt(s, d));
      const nTrees = serra ? 3 : 6;
      for (let i = 0; i < nTrees; i++) {
        const s = s0 + r() * CHUNK, d = (r() < 0.5 ? 1 : -1) * r.range(14, 50); const p = this.world(s, d); const y = p.y + hgt(s, d);
        const tr = new THREE.Mesh(new THREE.ConeGeometry(r.range(1.4, 2.4), r.range(4, 7), 6), this.mat.tree); tr.position.set(p.x, y + 3.6, p.z); g.add(tr);
        const tk = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 1.6, 5), this.mat.trunk); tk.position.set(p.x, y + 0.8, p.z); g.add(tk);
      }
    }
    if (k % 10 === 9) { // marco quilométrico na lateral direita
      const p = this.world(s1 - 10, 9.6);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.6, 0.1), this.mat.post); post.position.set(p.x, p.y + 0.8, p.z); g.add(post);
      const pl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.6, 0.9), this.mat.sign); pl.position.set(p.x, p.y + 1.7, p.z); pl.rotation.y = -this.at(s1 - 10).h; g.add(pl);
    }
    this.group.add(g);
    return g;
  }
  dispose() { this.scene.remove(this.group); this.group.traverse((o) => o.geometry?.dispose()); }
}
