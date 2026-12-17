// Ponto de entrada: abertura com carregamento real, menu com a oficina ao fundo, partidas e laço de quadros.
import * as THREE from 'three';
import { G } from './ctx.js';
import { loadSettings, applySettings, key, hadSavedSettings } from './settings.js';
import { AudioEngine } from './audio.js';
import { initRenderer } from './gfx/renderer.js';
import { buildWorkshop } from './gfx/workshop.js';
import { applyCarVisual } from './gfx/astra.js';
import { Workshop } from './workshop/ws.js';
import { buildHUD, clearHUD, refresh, act } from './workshop/panel.js';
import { initMeter } from './workshop/meter.js';
import { initStations, syncBench } from './workshop/stations.js';
import { initPractice } from './workshop/practice.js';
import { initShop } from './screens/shop.js';
import { initGuide } from './screens/guide.js';
import { showMenu, openPause, openArchive, openSettings } from './screens/menu.js';
import { initTrip } from './highway/trip.js';
import { initPrep } from './prep/prep.js';
import { initTutorial } from './tutorial.js';
import { openWin, closeWin, closeTop, layerCount, toast, fade, caption, isLayer } from './screens/layers.js';
import { prexit } from './workshop/checks.js';
import { newGame, load, save, lastSlot, hasSlot } from './state.js';
import { setLoad } from './screens/boot.js';
import { $, nextFrame, wait, esc, clamp, easeInOut, lerp } from './util.js';

let lastThumb = 0;
const photoCam = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 80);
photoCam.position.set(5.4, 1.55, -3.9); photoCam.lookAt(0, 0.62, 0);
G.photoCam = photoCam;

async function boot() {
  G.touch = matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 0;
  loadSettings();
  if (G.touch && !hadSavedSettings()) { G.settings.video.shadows = false; }
  applySettings();
  document.body.classList.toggle('touch', G.touch);
  window.addEventListener('touchstart', () => { if (!G.touch) { G.touch = true; document.body.classList.add('touch'); G.hw?.syncTouch?.(); } }, { once: true, passive: true });
  setLoad(0.05, 'Preparando o renderizador…'); await nextFrame();
  const R = initRenderer($('#gl')); R.applyVideo();
  G.audio = new AudioEngine();
  setLoad(0.2, 'Montando a baia, as bancadas e a cabine branca…'); await nextFrame();
  const env = buildWorkshop(R.r);
  setLoad(0.55, 'Posicionando o Astra…'); await nextFrame();
  G.ws = new Workshop(env); G.ws.env = env;
  initMeter(); initStations(); initPractice(); initShop(); initGuide(); initTrip(); initPrep(); initTutorial();
  Object.assign(G.ui, { pause: openPause, preExit, goto: (p) => act('goto', p), startGame, quitToMenu, archive: openArchive, thumbNow, settings: openSettings });
  setLoad(0.8, 'Afinando os sons da oficina…'); await nextFrame();
  menuBackground();
  R.use(env.scene, G.ws.cam.cam);
  setLoad(1, 'Pronto.');
  const btn = $('#enter'); btn.disabled = false; btn.focus();
  btn.onclick = () => {
    G.audio.init(); G.audio.resume(); G.audio.play('click');
    $('#boot').classList.add('out'); setTimeout(() => $('#boot')?.remove(), 700);
    G.mode = 'menu'; showMenu(); G.audio.music('oficina');
  };
  bindKeys();
  let last = performance.now(), acc = 0;
  const loop = (t) => {
    requestAnimationFrame(loop);
    let dt = (t - last) / 1000; last = t;
    const cap = G.settings.video.light ? 30 : +G.settings.video.fps;
    acc += dt; if (acc < 1 / cap - 0.004) return; dt = Math.min(0.05, acc); acc = 0;
    G.time += dt;
    try {
      if (G.mode === 'highway' && G.hw) G.hw.update(dt);
      else { G.ws.update(dt); }
      for (const h of G.hooks) h(dt);
    } catch (e) { console.error(e); }
    R.frame();
  };
  requestAnimationFrame(loop);
  window.addEventListener('blur', () => { if (G.mode === 'highway') G.hw?.pause(true); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && G.mode === 'highway') G.hw?.pause(true); });
  window.__G = G;
  hot();
}

// menu: a própria oficina como fundo; na primeira visita o Astra está na prancha
function menuBackground() {
  const ws = G.ws, env = ws.env, last = lastSlot();
  const st = last != null && hasSlot(last) ? load(last) : null;
  if (st) { G.state = st; env.tow.visible = false; env.car.root.position.set(0, 0, 0); }
  else { G.state = newGame(); placeOnTow(0); }
  ws.cam.auto = 0.03;
  ws.cam.go(st ? 'menu' : 'menuTow', true);
}
function placeOnTow(k) {
  const env = G.ws.env;
  env.tow.visible = true; env.tow.position.set(5.2, 0, 0); env.tow.rotation.y = 0;
  env.car.root.position.set(5.2 - 2.6, 0.97, 0); env.car.root.rotation.set(0, 0, 0);
}

// ---------- iniciar partida
export async function startGame(slot, opts) {
  const ws = G.ws;
  await fade(true);
  closeWin('slots');
  if (opts) { G.state = newGame(opts); G.slot = slot; G.state.assist = opts.assist || 'guiada'; G.settings.workshop.assist = G.state.assist; }
  else { const st = load(slot); if (!st) { await fade(false); toast('Não foi possível ler esta partida.', 'bad'); return; } G.state = st; G.slot = slot; }
  G.ui.thumb = null;
  ws.cam.auto = 0; ws.sel = null; ws.mode = null; ws.tool = null;
  ws.env.car.root.position.set(0, 0, 0); ws.env.tow.visible = false;
  save('abrir');
  if (G.state.trip?.active) { await fade(false); G.ui.resumeTrip?.(); return; }
  G.mode = 'workshop';
  buildHUD();
  syncBench();
  if (opts) await arrival(); else { ws.cam.go('overview', true); await fade(false); }
  refresh();
  G.ui.tutGame?.(opts);
  if (G.state.report && !G.state.report.seen) G.ui.report?.(true);
}
async function arrival() {
  const ws = G.ws, env = ws.env, car = env.car, tow = env.tow;
  G.mode = 'cutscene'; clearHUD();
  const skipBtn = document.createElement('button'); skipBtn.className = 'btn'; skipBtn.textContent = 'Pular cena'; skipBtn.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:40';
  let skip = false; skipBtn.onclick = () => { skip = true; }; document.body.appendChild(skipBtn);
  const gate = env.gate; gate.position.y = 1.8;
  tow.visible = true; tow.position.set(15, 0, 0); car.root.position.set(15 - 2.6, 0.97, 0);
  ws.cam.go('gate', true, { target: [5, 1.2, 0], az: -0.5, el: 10, dist: 9 });
  await fade(false);
  G.audio.play('gate');
  const T = async (dur, fn) => { const t0 = performance.now(); while (!skip) { const k = Math.min(1, (performance.now() - t0) / 1000 / dur); fn(easeInOut(k)); if (k >= 1) break; await nextFrame(); } };
  await T(1.4, (k) => { gate.position.y = lerp(1.8, 5.2, k); });
  G.audio.play('winch');
  await T(1.8, (k) => { tow.position.x = lerp(15, 6.6, k); car.root.position.x = tow.position.x - 2.6; for (const w of tow.userData.wheels) w.rotation.y += 0.05; });
  ws.cam.go('gate', false, { target: [2.5, 0.8, 0], az: -0.7, el: 14, dist: 7.5, dur: 1.2 });
  G.audio.play('platform');
  await T(0.8, (k) => { tow.userData.bed.rotation.z = k * 0.14; car.root.position.y = 0.97 + k * 0.05; car.root.rotation.z = k * 0.14; });
  await T(1.6, (k) => { car.root.position.x = lerp(4.0, 0, k); car.root.position.y = lerp(1.02, 0, Math.min(1, k * 1.6)); car.root.rotation.z = lerp(0.14, 0, Math.min(1, k * 1.8)); });
  caption('A porta não travou');
  G.audio.play('doorBounce');
  await T(0.6, (k) => { tow.userData.bed.rotation.z = (1 - k) * 0.14; });
  await T(1.2, (k) => { tow.position.x = lerp(6.6, 16, k); gate.position.y = lerp(5.2, 1.8, Math.max(0, k * 1.4 - 0.4)); });
  tow.visible = false; gate.position.y = 1.8; car.root.position.set(0, 0, 0); car.root.rotation.set(0, 0, 0);
  skipBtn.remove();
  G.mode = 'workshop';
  ws.cam.go('overview', skip);
  buildHUD();
  G.state.flags.arrived = true;
  G.state.photos.first = await G.renderer.snapshot(ws.env.scene, photoCam, 400, 225);
  save('chegada');
}

async function thumbNow() {
  if (!G.state || G.slot == null || G.mode !== 'workshop') return;
  G.ui.thumb = await G.renderer.snapshot(G.ws.env.scene, photoCam, 192, 108, 0.6);
}
setInterval(() => { if (G.mode === 'workshop' && Date.now() - lastThumb > 45000) { lastThumb = Date.now(); thumbNow().then(() => save('miniatura')); } }, 5000);

export async function quitToMenu() {
  save('sair');
  await fade(true);
  G.ws.engineStop(); G.audio.road(false); G.audio.engine(false);
  if (G.mode === 'highway') G.hw?.dispose?.();
  G.mode = 'menu'; clearHUD();
  for (let i = 0; i < 20 && closeTop(); i++);
  G.renderer.use(G.ws.env.scene, G.ws.cam.cam);
  menuBackground();
  showMenu(); G.audio.music('oficina');
  await fade(false);
}

// ---------- pré-saída: Ir à rodovia fica visível desde o início
export function preExit() {
  const p = prexit();
  openWin({
    id: 'prexit', title: p.ok ? 'Saída aprovada' : `Pré-saída: ${p.total} pendência(s)`, crumb: 'Motor, rodagem, travas, luzes e reservas', cls: 'mid',
    body: () => `${p.groups.map((g) => `<div class="card" style="margin-bottom:8px"><div class="row"><b style="flex:1">${esc(g.name)}</b><span class="chip ${g.items.length ? 'bad' : 'ok'}">${g.items.length ? g.items.length + ' pendente(s)' : 'aprovado'}</span></div>${g.items.map((it) => `<div class="link" data-act="go" data-arg="${esc(it.path)}"><span class="n" style="background:${it.sev === 'block' ? 'var(--red)' : 'var(--amber)'}">!</span><span class="nm">${esc(it.label)}</span><span class="st">Levar até a peça</span></div>`).join('')}</div>`).join('')}
      <p class="dim" style="font-size:.8rem">Esta liberação vale para o desafio virtual. Limiares de jogo não são limites de segurança do veículo real.</p>`,
    foot: () => p.ok ? '<button class="btn" data-act="close">Continuar restaurando</button><button class="btn primary" data-act="depart">Partir para a rodovia</button>' : '<button class="btn primary" data-act="close">Voltar ao trabalho</button>',
    onAct: (a, e) => {
      if (a === 'go') { closeWin('prexit'); act('goto', e.dataset.arg); }
      if (a === 'depart') { closeWin('prexit'); if (G.ui.depart) G.ui.depart(); else toast('Rodovia em preparação.', ''); }
    },
  });
}

// ---------- teclado (seção 41)
function bindKeys() {
  window.addEventListener('keydown', (e) => {
    const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) && document.activeElement.type !== 'checkbox' && document.activeElement.type !== 'range';
    if (e.key === 'Escape') {
      if (closeTop()) { e.preventDefault(); return; }
      if (G.mode === 'workshop') { if (!G.ws.back()) openPause(); e.preventDefault(); }
      else if (G.mode === 'highway') { G.hw?.pause(); e.preventDefault(); }
      return;
    }
    if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (G.mode !== 'workshop' || layerCount() > 0 && !isLayer('meter') && !isLayer('align')) return;
    const k = e.key.toLowerCase();
    if (k === key('guide')) { act('guide'); e.preventDefault(); }
    else if (k === key('tools')) { act('tools'); e.preventDefault(); }
    else if (k === key('shop')) { act('shop'); e.preventDefault(); }
    else if (k === key('focus')) { if (G.ws.sel) G.ws.select(G.ws.sel.path); e.preventDefault(); }
  });
}

// preserva a partida numa troca de versão do artefato
function hot() {
  const h = window.claude?.hot; if (!h) return;
  try { h.snapshot(() => ({ slot: G.slot, mode: G.mode })); } catch (e) { /* opcional */ }
}

boot().catch((e) => { console.error(e); const t = $('#loadtxt'); if (t) t.textContent = 'Falha ao carregar: ' + e.message; const b = $('#enter'); if (b) { b.disabled = false; b.textContent = 'Tentar de novo'; b.onclick = () => location.reload(); } });
