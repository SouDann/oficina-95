// Renderizador único: cenário em resolução reduzida com pixels definidos (seção 39);
// interface e números ficam na resolução da tela (HTML por cima do canvas).
import * as THREE from 'three';
import { G } from '../ctx.js';

export function initRenderer(canvas) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.BasicShadowMap;
  r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.95;
  const R = {
    r, scene: null, camera: null, detail: false, queue: [], last: 0, acc: 0,
    pixel() {
      const v = G.settings.video; let p = v.pixel + (v.light ? 1 : 0);
      if (R.detail) p = Math.max(1, p - 1);
      return p;
    },
    applyVideo() {
      const v = G.settings.video;
      r.setPixelRatio(1 / R.pixel());
      r.setSize(window.innerWidth, window.innerHeight);
      r.shadowMap.enabled = v.shadows && !v.light;
      if (R.camera) { R.camera.aspect = window.innerWidth / window.innerHeight; R.camera.updateProjectionMatrix(); }
      if (G.ws?.env) G.ws.env.scene.environmentIntensity = v.reflections && !v.light ? 0.35 : 0.12;
    },
    setDetail(on) { if (R.detail !== on) { R.detail = on; R.applyVideo(); } },
    use(scene, camera) { R.scene = scene; R.camera = camera; camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); },
    // foto: renderiza e recorta o centro do quadro num canvas pequeno (JPEG)
    snapshot(scene, camera, w = 400, h = 225, q = 0.72) {
      return new Promise((res) => R.queue.push({ scene, camera, w, h, q, res }));
    },
    frame() {
      for (const s of R.queue.splice(0)) {
        const asp = camera0(s.camera);
        r.render(s.scene, s.camera);
        const c = document.createElement('canvas'); c.width = s.w; c.height = s.h;
        const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
        const cw = r.domElement.width, ch = r.domElement.height, ta = s.w / s.h;
        let sw = cw, sh = cw / ta; if (sh > ch) { sh = ch; sw = ch * ta; }
        try { g.drawImage(r.domElement, (cw - sw) / 2, (ch - sh) / 2, sw, sh, 0, 0, s.w, s.h); s.res(c.toDataURL('image/jpeg', s.q)); } catch (e) { s.res(null); }
        s.camera.aspect = asp; s.camera.updateProjectionMatrix();
      }
      if (R.scene && R.camera) r.render(R.scene, R.camera);
    },
  };
  const camera0 = (cam) => { const a = cam.aspect; cam.aspect = window.innerWidth / window.innerHeight; cam.updateProjectionMatrix(); return a; };
  window.addEventListener('resize', () => R.applyVideo());
  G.renderer = R;
  return R;
}
