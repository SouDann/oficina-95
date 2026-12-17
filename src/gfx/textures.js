// Texturas em pixels geradas em canvas (seção 39: a textura em pixels dá personalidade à pintura, metal, borracha e sinais de uso).
import * as THREE from 'three';
import { rng } from '../util.js';

const cache = {};

export function canvasTex(w, h, draw, { repeat = null, color = true } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false; draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  t.userData.canvas = c; t.userData.g = g;
  return t;
}

export function speckle(g, w, h, base, amt, seed, size = 1) {
  const r = rng(seed);
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += size) for (let x = 0; x < w; x += size) {
    const v = (r() - 0.5) * amt;
    g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`;
    g.fillRect(x, y, size, size);
  }
}

export function tex(name) {
  if (cache[name]) return cache[name];
  let t;
  switch (name) {
    case 'floor': t = canvasTex(64, 64, (g, w, h) => {
      speckle(g, w, h, '#585d62', 0.12, 11);
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 0, w, 1); g.fillRect(0, 0, 1, h); // juntas
      const r = rng(5); for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(30,26,20,0.12)'; g.fillRect(r() * 60, r() * 60, 6 + r() * 8, 3 + r() * 6); }
    }, { repeat: [8, 7] }); break;
    case 'bay': t = canvasTex(64, 64, (g, w, h) => {
      speckle(g, w, h, '#666b70', 0.1, 12);
      g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(0, 0, w, 1); g.fillRect(0, 0, 1, h);
      const r = rng(9); for (let i = 0; i < 3; i++) { g.fillStyle = 'rgba(20,18,16,0.18)'; g.fillRect(8 + r() * 40, 0, 4, h); } // marcas de pneu
    }, { repeat: [3, 4] }); break;
    case 'wall': t = canvasTex(32, 64, (g, w, h) => {
      speckle(g, w, h, '#a7acb0', 0.07, 21);
      g.fillStyle = '#c0283a'; g.fillRect(0, 34, w, 7); // faixa vermelha
      g.fillStyle = '#3c4046'; g.fillRect(0, 41, w, 23);
      speckle(g, 0, 0, '#000', 0, 1);
      g.fillStyle = 'rgba(0,0,0,0.15)'; g.fillRect(0, 0, 1, 34); g.fillRect(16, 0, 1, 34);
    }, { repeat: [10, 1] }); break;
    case 'wood': t = canvasTex(32, 16, (g, w, h) => {
      speckle(g, w, h, '#9a6a3c', 0.14, 31);
      g.fillStyle = 'rgba(70,40,15,0.35)'; for (let y = 2; y < h; y += 4) g.fillRect(0, y, w, 1);
    }, { repeat: [3, 1] }); break;
    case 'metal': t = canvasTex(16, 16, (g, w, h) => speckle(g, w, h, '#9aa3ab', 0.12, 41)); break;
    case 'darkmetal': t = canvasTex(16, 16, (g, w, h) => speckle(g, w, h, '#2a2f35', 0.18, 42)); break;
    case 'drawers': t = canvasTex(16, 32, (g, w, h) => {
      speckle(g, w, h, '#1c1f24', 0.15, 51);
      for (let y = 0; y < h; y += 8) { g.fillStyle = '#0c0e10'; g.fillRect(0, y, w, 1); g.fillStyle = '#8a9096'; g.fillRect(5, y + 3, 6, 1); g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(0, y + 1, 1, 6); }
    }); break;
    case 'pegboard': t = canvasTex(32, 16, (g, w, h) => {
      speckle(g, w, h, '#4a5058', 0.1, 61);
      g.fillStyle = '#2a2e33'; for (let y = 1; y < h; y += 3) for (let x = 1; x < w; x += 3) g.fillRect(x, y, 1, 1);
      g.fillStyle = '#c9ced4'; g.fillRect(3, 3, 2, 9); g.fillRect(8, 4, 2, 7); g.fillRect(13, 2, 1, 10); g.fillRect(17, 5, 5, 2); g.fillRect(25, 3, 2, 8); // ferramentas
      g.fillStyle = '#d03040'; g.fillRect(20, 9, 6, 2); g.fillRect(28, 6, 2, 6);
    }); break;
    case 'tire': t = canvasTex(32, 8, (g, w, h) => {
      speckle(g, w, h, '#1b1c1e', 0.1, 71);
      g.fillStyle = '#0b0b0c'; for (let x = 0; x < w; x += 4) { g.fillRect(x, 1, 1, 6); g.fillRect(x + 2, 0, 1, 3); }
    }, { repeat: [4, 1] }); break;
    case 'sidewall': t = canvasTex(32, 32, (g, w, h) => {
      g.fillStyle = '#161718'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#26282b'; g.beginPath(); g.arc(16, 16, 14, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#161718'; g.beginPath(); g.arc(16, 16, 11, 0, Math.PI * 2); g.fill();
    }); break;
    case 'rim': t = canvasTex(32, 32, (g, w, h) => {
      g.fillStyle = '#9aa0a6'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#d7dbde'; g.beginPath(); g.arc(16, 16, 15, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#3a3e43'; for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.fillRect(16 + Math.cos(a) * 10 - 1.5, 16 + Math.sin(a) * 10 - 1.5, 3, 3); }
      g.fillStyle = '#b7bcc1'; g.beginPath(); g.arc(16, 16, 6, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#5c6167'; for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.78; g.fillRect(16 + Math.cos(a) * 3.5 - 1, 16 + Math.sin(a) * 3.5 - 1, 2, 2); }
    }); break;
    case 'grille': t = canvasTex(32, 8, (g, w, h) => {
      g.fillStyle = '#121416'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#3a3f45'; for (let y = 1; y < h; y += 2) g.fillRect(1, y, w - 2, 1);
    }); break;
    case 'headlight': t = canvasTex(24, 8, (g, w, h) => {
      g.fillStyle = '#cfd8dc'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#ffffff'; g.fillRect(2, 2, 8, 4); g.fillStyle = '#e8eef0'; g.fillRect(13, 2, 9, 4);
      g.fillStyle = 'rgba(120,140,150,0.5)'; for (let x = 0; x < w; x += 3) g.fillRect(x, 0, 1, h);
      g.fillStyle = '#f2a33a'; g.fillRect(w - 2, 1, 2, 6);
    }); break;
    case 'taillight': t = canvasTex(8, 16, (g, w, h) => {
      g.fillStyle = '#a3101d'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#e0303e'; g.fillRect(1, 1, 6, 6); g.fillStyle = '#e8a030'; g.fillRect(1, 8, 6, 3); g.fillStyle = '#e8e8e8'; g.fillRect(1, 12, 6, 3);
    }); break;
    case 'plate': t = canvasTex(64, 16, (g, w, h) => {
      g.fillStyle = '#c9ccce'; g.fillRect(0, 0, w, h); g.fillStyle = '#222'; g.fillRect(0, 0, w, 1); g.fillRect(0, h - 1, w, 1);
      g.font = 'bold 11px monospace'; g.textBaseline = 'middle'; g.fillText('OFC-1995', 5, 9);
    }); break;
    case 'asphalt': t = canvasTex(64, 64, (g, w, h) => {
      speckle(g, w, h, '#3b3e42', 0.16, 81);
      g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(20, 0, 10, h);
    }, { repeat: [1, 1] }); break;
    case 'grass': t = canvasTex(32, 32, (g, w, h) => { speckle(g, w, h, '#4f6e33', 0.22, 91); }, { repeat: [1, 1] }); break;
    case 'rock': t = canvasTex(32, 32, (g, w, h) => { speckle(g, w, h, '#7b746a', 0.25, 92, 2); g.fillStyle = 'rgba(0,0,0,0.25)'; for (let y = 4; y < h; y += 9) g.fillRect(0, y, w, 1); }, { repeat: [1, 1] }); break;
    case 'concrete': t = canvasTex(32, 32, (g, w, h) => { speckle(g, w, h, '#9da1a3', 0.12, 93); g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(0, 15, w, 1); }); break;
    case 'gate': t = canvasTex(16, 32, (g, w, h) => {
      speckle(g, w, h, '#8f959b', 0.08, 94);
      g.fillStyle = 'rgba(0,0,0,0.3)'; for (let y = 0; y < h; y += 2) g.fillRect(0, y, w, 1);
    }, { repeat: [6, 3] }); break;
    case 'window': t = canvasTex(16, 16, (g, w, h) => {
      g.fillStyle = '#cfe8f2'; g.fillRect(0, 0, w, h); g.fillStyle = '#e8f6fb'; g.fillRect(2, 2, 5, 5); g.fillRect(9, 9, 5, 5);
      g.fillStyle = '#4b555e'; g.fillRect(0, 7, w, 2); g.fillRect(7, 0, 2, h);
    }, { repeat: [3, 1] }); break;
    case 'booth': t = canvasTex(16, 16, (g, w, h) => { speckle(g, w, h, '#e8ecee', 0.05, 95); g.fillStyle = '#c8ced2'; g.fillRect(0, 15, w, 1); }); break;
    case 'grate': t = canvasTex(8, 8, (g, w, h) => { g.fillStyle = '#2b2f33'; g.fillRect(0, 0, w, h); g.fillStyle = '#6a7076'; for (let i = 0; i < 8; i += 2) { g.fillRect(i, 0, 1, h); g.fillRect(0, i, w, 1); } }, { repeat: [6, 3] }); break;
    case 'engine': t = canvasTex(16, 16, (g, w, h) => { speckle(g, w, h, '#4a4f55', 0.2, 96); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(0, 5, w, 1); g.fillRect(0, 11, w, 1); }); break;
    case 'battery': t = canvasTex(16, 16, (g, w, h) => { speckle(g, w, h, '#22262a', 0.12, 97); g.fillStyle = '#c9a227'; g.fillRect(2, 6, 12, 3); g.fillStyle = '#e9edf0'; g.fillRect(3, 7, 5, 1); }); break;
    case 'seat': t = canvasTex(8, 8, (g, w, h) => { speckle(g, w, h, '#3a3d44', 0.18, 98); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 3, w, 1); }); break;
    case 'sky': t = canvasTex(4, 64, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#4f86c6'); gr.addColorStop(0.55, '#a9cbe6'); gr.addColorStop(1, '#e8eef0');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }); t.magFilter = THREE.LinearFilter; break;
    default: throw new Error('textura desconhecida ' + name);
  }
  cache[name] = t;
  return t;
}

// Textura de pintura própria de cada painel: permite desenhar riscos, amassados e desbotamento.
export function paintTex(seed, base = '#6d1527') {
  const t = canvasTex(48, 24, (g, w, h) => paintFill(g, w, h, base, seed));
  t.userData.seed = seed; t.userData.base = base;
  return t;
}
export function paintFill(g, w, h, base, seed, fade = 0) {
  speckle(g, w, h, base, 0.1, seed);
  if (fade > 0) { g.fillStyle = `rgba(205,190,192,${fade * 0.55})`; g.fillRect(0, 0, w, h); speckle(g, 0, 0, '#000', 0, 1); const r = rng(seed + 7); for (let i = 0; i < 40 * fade; i++) { g.fillStyle = 'rgba(255,240,240,0.18)'; g.fillRect(r() * w, r() * h, 2, 1); } }
}
// redesenha o painel a partir da lista de marcas
export function paintRedraw(t, marks, fade = 0) {
  const { g, canvas } = t.userData, w = canvas.width, h = canvas.height;
  paintFill(g, w, h, t.userData.base, t.userData.seed, fade);
  for (const m of marks || []) {
    const r = rng(m.seed || 1);
    if (m.type === 'scratch') {
      g.fillStyle = 'rgba(235,225,228,0.85)';
      const n = Math.ceil(2 + m.size * 6);
      for (let i = 0; i < n; i++) { const x0 = (m.u * w) + (r() - 0.5) * 10 * m.size, y0 = (1 - m.v) * h + (r() - 0.5) * 5 * m.size, len = 4 + r() * 12 * m.size; for (let k = 0; k < len; k++) g.fillRect(Math.round(x0 + k), Math.round(y0 + k * (r() * 0.3 - 0.15)), 1, 1); }
    } else if (m.type === 'dent') {
      const cx = m.u * w, cy = (1 - m.v) * h, rad = 2 + m.size * 6;
      for (let y = -rad; y <= rad; y++) for (let x = -rad; x <= rad; x++) {
        const d = Math.hypot(x, y) / rad; if (d > 1) continue;
        g.fillStyle = d < 0.6 ? `rgba(0,0,0,${0.35 * (1 - d)})` : `rgba(255,255,255,${0.18 * (1 - Math.abs(d - 0.8) * 4)})`;
        g.fillRect(Math.round(cx + x), Math.round(cy + y), 1, 1);
      }
    } else if (m.type === 'crease') {
      g.fillStyle = 'rgba(0,0,0,0.4)'; const y = (1 - m.v) * h;
      for (let x = 0; x < w * 0.7; x++) g.fillRect(Math.round(m.u * w * 0.3 + x), Math.round(y + Math.sin(x * 0.5) * 0.6), 1, 1);
      g.fillStyle = 'rgba(255,255,255,0.25)'; for (let x = 0; x < w * 0.7; x++) g.fillRect(Math.round(m.u * w * 0.3 + x), Math.round(y - 1), 1, 1);
    }
  }
  t.needsUpdate = true;
}
