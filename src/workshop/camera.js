// Câmera e estações de trabalho (seção 10): sempre gira em torno do carro, da ferramenta ou da peça em bancada.
// Um clique leva ao local em ~0,45 s. Durante operação de precisão o pivô fica preso ao alvo.
import * as THREE from 'three';
import { G } from '../ctx.js';
import { clamp, lerp, angDiff, easeInOut, DEG } from '../util.js';

const P = Math.PI;
// az: 0 = câmera à frente do carro (+x); -P/2 = lado esquerdo (z<0); P/2 = lado direito
export const STATIONS = {
  overview: { name: 'Vista geral', target: [0.1, 0.6, 0], az: -0.62, el: 17, dist: 6.6, azR: P, el0: 5, el1: 65, d0: 4.2, d1: 11 },
  door_L: { name: 'Lateral esquerda', target: [0.3, 0.72, -0.9], az: -P / 2 + 0.25, el: 8, dist: 3.2, azR: 65 * DEG, el0: -35, el1: 35, d0: 1.3, d1: 5, detail: true },
  door_R: { name: 'Lateral direita', target: [0.3, 0.72, 0.9], az: P / 2 - 0.25, el: 8, dist: 3.2, azR: 65 * DEG, el0: -35, el1: 35, d0: 1.3, d1: 5, detail: true },
  side_RL: { name: 'Lateral esquerda', target: [-0.9, 0.72, -0.9], az: -P / 2 - 0.2, el: 8, dist: 3.2, azR: 65 * DEG, el0: -35, el1: 35, d0: 1.3, d1: 5, detail: true },
  side_RR: { name: 'Lateral direita', target: [-0.9, 0.72, 0.9], az: P / 2 + 0.2, el: 8, dist: 3.2, azR: 65 * DEG, el0: -35, el1: 35, d0: 1.3, d1: 5, detail: true },
  engine: { name: 'Cofre do motor', target: [1.3, 0.72, -0.1], az: 0.15, el: 48, dist: 2.3, azR: 75 * DEG, el0: 0, el1: 85, d0: 1.0, d1: 4, detail: true },
  front: { name: 'Frente', target: [1.9, 0.6, 0], az: 0.35, el: 12, dist: 3.0, azR: 80 * DEG, el0: -5, el1: 60, d0: 1.2, d1: 5, detail: true },
  rear: { name: 'Traseira', target: [-1.9, 0.75, 0], az: P - 0.35, el: 14, dist: 3.2, azR: 80 * DEG, el0: -5, el1: 60, d0: 1.2, d1: 5, detail: true },
  wheel_FL: { name: 'Roda dianteira esquerda', target: [1.21, 0.32, -0.72], az: -P / 2 + 0.2, el: 10, dist: 2.0, azR: 60 * DEG, el0: 0, el1: 40, d0: 0.9, d1: 4, detail: true },
  wheel_FR: { name: 'Roda dianteira direita', target: [1.21, 0.32, 0.72], az: P / 2 - 0.2, el: 10, dist: 2.0, azR: 60 * DEG, el0: 0, el1: 40, d0: 0.9, d1: 4, detail: true },
  wheel_RL: { name: 'Roda traseira esquerda', target: [-1.3, 0.32, -0.72], az: -P / 2 - 0.2, el: 10, dist: 2.0, azR: 60 * DEG, el0: 0, el1: 40, d0: 0.9, d1: 4, detail: true },
  wheel_RR: { name: 'Roda traseira direita', target: [-1.3, 0.32, 0.72], az: P / 2 + 0.2, el: 10, dist: 2.0, azR: 60 * DEG, el0: 0, el1: 40, d0: 0.9, d1: 4, detail: true },
  lift: { name: 'Elevador', target: [-0.1, 0.35, 0], az: P / 2 - 0.62, el: 30, dist: 5.6, azR: P, el0: 5, el1: 75, d0: 3, d1: 9 },
  under: { name: 'Parte inferior', target: [0, 0.25, 0], az: -P / 2, el: -18, dist: 3.4, azR: P, el0: -35, el1: 10, d0: 2, d1: 6, detail: true },
  dash: { name: 'Posto do motorista', target: [1.2, 0.95, -0.36], az: P, el: 6, dist: 1.25, azR: 30 * DEG, el0: -10, el1: 25, d0: 1.0, d1: 1.6 },
  bench: { name: 'Bancada', target: [-3, 0.85, -7.4], az: P / 2 + 0.12, el: 20, dist: 4.6, azR: 60 * DEG, el0: 10, el1: 75, d0: 1.5, d1: 5, detail: true },
  tires: { name: 'Estação de pneus', target: [-2.7, 0.8, 7.9], az: -P / 2, el: 25, dist: 3.2, azR: 60 * DEG, el0: 5, el1: 70, d0: 1.5, d1: 5, detail: true },
  paint: { name: 'Cabine branca', target: [-8.2, 1.0, 6.1], az: 0.1, el: 22, dist: 4.4, azR: 50 * DEG, el0: 5, el1: 60, d0: 2, d1: 6 },
  elec: { name: 'Bancada de eletrônica', target: [-9.4, 1.15, -5.9], az: 0.05, el: 22, dist: 2.6, azR: 50 * DEG, el0: 5, el1: 70, d0: 1.2, d1: 4, detail: true },
  notebook: { name: 'Notebook e dinamômetro', target: [2.7, 0.8, 2.0], az: -1.2, el: 24, dist: 3.4, azR: 70 * DEG, el0: 5, el1: 70, d0: 1.5, d1: 6 },
  fluids: { name: 'Abastecimento', target: [7.4, 0.7, -8.0], az: P / 2 - 0.3, el: 20, dist: 3.4, azR: 60 * DEG, el0: 5, el1: 60, d0: 2, d1: 6 },
  menuTow: { name: 'Oficina', target: [2.6, 1.3, 1.6], az: -2.35, el: 11, dist: 8.6, azR: Math.PI, el0: 3, el1: 50, d0: 3, d1: 12 },
  gate: { name: 'Portão', target: [0.5, 0.8, 0], az: -0.62, el: 12, dist: 6.4, azR: P, el0: 3, el1: 50, d0: 3, d1: 10 },
  menu: { name: 'Oficina', target: [0.9, 0.95, 1.35], az: -0.62, el: 12, dist: 7.2, azR: P, el0: 5, el1: 50, d0: 5, d1: 12 },
};

export class OrbitCam {
  constructor() {
    this.cam = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.05, 120);
    this.target = new THREE.Vector3(); this.az = 0; this.el = 20 * DEG; this.dist = 7; this.st = STATIONS.overview;
    this.lockInput = false; this.tw = null; this.liftY = 0; this.auto = 0;
    this.go('overview', true);
  }
  go(name, instant = false, opts = {}) {
    const st = STATIONS[name] || name; this.st = st; this.stName = typeof name === 'string' ? name : 'custom';
    const to = { t: new THREE.Vector3(...(opts.target || st.target)), az: opts.az ?? st.az, el: (opts.el ?? st.el) * DEG, dist: opts.dist ?? st.dist };
    const quick = instant || G.settings?.camera?.instant || G.settings?.access?.reduceMotion;
    if (quick) { this.target.copy(to.t); this.az = to.az; this.el = to.el; this.dist = to.dist; this.tw = null; }
    else this.tw = { from: { t: this.target.clone(), az: this.az, el: this.el, dist: this.dist }, to, k: 0, dur: opts.dur || 0.45 };
    if (G.renderer) G.renderer.setDetail(!!st.detail);
  }
  orbit(dx, dy) {
    if (this.lockInput || this.tw) return;
    const s = G.settings.camera.sens * 0.006, inv = G.settings.camera.invertY ? -1 : 1;
    this.az += dx * s; this.el += dy * s * inv;
    this.clampAll();
  }
  zoom(d) { if (this.lockInput) return; this.dist *= Math.pow(1.0015, d * G.settings.camera.zoom); this.clampAll(); }
  clampAll() {
    const st = this.st;
    if (st.azR < P - 0.01) this.az = st.az + clamp(angDiff(st.az, this.az), -st.azR, st.azR);
    this.el = clamp(this.el, st.el0 * DEG, st.el1 * DEG);
    this.dist = clamp(this.dist, st.d0, st.d1);
  }
  update(dt) {
    if (this.tw) {
      const w = this.tw; w.k = Math.min(1, w.k + dt / w.dur); const e = easeInOut(w.k);
      this.target.lerpVectors(w.from.t, w.to.t, e);
      this.az = w.from.az + angDiff(w.from.az, w.to.az) * e;
      this.el = lerp(w.from.el, w.to.el, e); this.dist = lerp(w.from.dist, w.to.dist, e);
      if (w.k >= 1) this.tw = null;
    }
    if (this.auto) this.az += this.auto * dt;
    const t = this.target.clone(); t.y += this.st.lifts === false ? 0 : this.liftY * (this.st === STATIONS.under || this.stName?.startsWith('wheel') ? 1 : 0.5);
    const ce = Math.cos(this.el);
    const p = new THREE.Vector3(t.x + ce * Math.cos(this.az) * this.dist, t.y + Math.sin(this.el) * this.dist, t.z + ce * Math.sin(this.az) * this.dist);
    p.x = clamp(p.x, -9.7, 9.7); p.z = clamp(p.z, -8.7, 8.7); p.y = clamp(p.y, 0.08, 4.6);
    this.cam.position.copy(p); this.cam.lookAt(t);
  }
}
