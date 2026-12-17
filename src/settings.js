// Configurações (seção 41): disponíveis no menu e na pausa; cada grupo restaura seus padrões.
import { G } from './ctx.js';
import { store } from './util.js';

const KEY = 'oficina95.settings';

export const DEFAULTS = {
  video: { pixel: 3, light: false, shadows: true, reflections: true, particles: true, fps: 60, quality: 'alta' },
  audio: { master: 0.8, engine: 0.8, tools: 0.8, ambient: 0.6, music: 0.45, alerts: 0.9, captions: true },
  camera: { sens: 1, invertY: false, zoom: 1, instant: false, shake: 0.6, fov: 68 },
  workshop: { assist: 'guiada', rotate: 'arrasto', keepTool: true, fixProbe: true },
  driving: { gearbox: 'auto', steer: 1, cam: 'perseguicao', practiceTraffic: 1, touch: 'auto' },
  access: { text: 100, contrast: false, patterns: true, reduceMotion: false, noFlash: false, bigTargets: false },
  keys: { guide: 'g', focus: 'f', tools: 't', shop: 'l', camera: 'c', gearDown: 'q', gearUp: 'e' },
};

export const KEY_LABELS = { guide: 'Abrir o guia', focus: 'Centralizar a peça', tools: 'Ferramentas', shop: 'Loja', camera: 'Câmera na rodovia', gearDown: 'Reduzir marcha', gearUp: 'Subir marcha' };

const clone = (o) => JSON.parse(JSON.stringify(o));

export function loadSettings() {
  const s = clone(DEFAULTS);
  const saved = store(KEY);
  if (saved && typeof saved === 'object') {
    for (const g of Object.keys(s)) if (saved[g] && typeof saved[g] === 'object') Object.assign(s[g], saved[g]);
  }
  G.settings = s;
  return s;
}
export function saveSettings() { store(KEY, G.settings); }
export const hadSavedSettings = () => !!store(KEY);
// botões de toque na rodovia: automático (tela de toque), sempre ou nunca
export const touchControls = () => { const t = G.settings?.driving?.touch || 'auto'; return t === 'on' || (t === 'auto' && !!G.touch); };
export function resetGroup(group) { G.settings[group] = clone(DEFAULTS[group]); saveSettings(); applySettings(); }

export function applySettings() {
  const s = G.settings, root = document.documentElement, b = document.body;
  root.style.fontSize = (16 * s.access.text) / 100 + 'px';
  b.classList.toggle('hc', !!s.access.contrast);
  b.classList.toggle('patterns', !!s.access.patterns);
  b.classList.toggle('calm', !!s.access.reduceMotion);
  b.classList.toggle('noflash', !!s.access.noFlash);
  b.classList.toggle('big', !!s.access.bigTargets);
  if (G.audio) G.audio.applyVolumes(s.audio);
  if (G.renderer && G.renderer.applyVideo) G.renderer.applyVideo();
}

// tecla configurada para uma ação; tolera conflitos (verificados antes de salvar)
export const key = (action) => (G.settings?.keys?.[action] || DEFAULTS.keys[action]);
export function keyConflicts(keys) {
  const seen = {}, out = [];
  for (const [a, k] of Object.entries(keys)) { if (seen[k]) out.push([seen[k], a, k]); else seen[k] = a; }
  return out;
}
