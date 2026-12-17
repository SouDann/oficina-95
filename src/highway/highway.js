// Rodovia (seções 34–37): direção, tráfego, desgaste sem batida, onde a batida acertou, continuar/voltar/guincho.
// Física em passo fixo: a 30 ou 60 quadros por segundo a mesma viagem produz o mesmo consumo (seção 35).
import * as THREE from 'three';
import { G } from '../ctx.js';
import { Road, LANES, RAIL_L, RAIL_R } from './road.js';
import { Traffic } from './traffic.js';
import { applyImpact, applyScrape, detach, regionText } from './damage.js';
import { buildAstra, applyCarVisual, animateWheels, DIM } from '../gfx/astra.js';
import { buildTowTruck } from '../gfx/workshop.js';
import { tex } from '../gfx/textures.js';
import { instOf, save } from '../state.js';
import { SLOTS } from '../data/parts.js';
import { key, touchControls } from '../settings.js';
import { openWin, closeWin, confirmDlg, toast, fade, caption, closeTop, layerCount } from '../screens/layers.js';
import { clamp, lerp, damp, fmt, esc, rng, wait, easeInOut } from '../util.js';

export const STEP = 1 / 120;
const GEARS = [3.55, 1.96, 1.3, 0.89, 0.71], FINAL = 3.72, WR = 0.29, MASS = 1120;
const TQ = [[800, 112], [1500, 142], [2800, 170], [4000, 165], [5200, 150], [6000, 128], [6500, 96]];
export function engineTorque(rpm, boost = 1) {
  let t = TQ[TQ.length - 1][1];
  for (let i = 0; i < TQ.length - 1; i++) if (rpm >= TQ[i][0] && rpm <= TQ[i + 1][0]) { const k = (rpm - TQ[i][0]) / (TQ[i + 1][0] - TQ[i][0]); t = TQ[i][1] + (TQ[i + 1][1] - TQ[i][1]) * k; break; }
  if (rpm < 800) t = 112;
  return t * (rpm > 2400 ? boost : 1 + (boost - 1) * Math.max(0, (rpm - 1600) / 800));
}
export const configName = () => { const p = G.state?.prep; return p?.turbo?.approved ? 'Turbo de resposta rápida' : p?.turbo?.installed ? 'Turbo (sem aprovação)' : '2.0 MPFI original'; };

export class Highway {
  constructor() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9cc3e4);
    this.scene.fog = new THREE.Fog(0xb9d3e6, 120, 620);
    this.scene.add(new THREE.HemisphereLight(0xdfeeff, 0x5a6a4a, 1.25));
    const sun = new THREE.DirectionalLight(0xfff1d6, 2.3); sun.position.set(60, 120, 40); this.scene.add(sun); this.sun = sun;
    sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 300 });
    this.scene.add(sun.target);
    this.cam = new THREE.PerspectiveCamera(G.settings.camera.fov, window.innerWidth / window.innerHeight, 0.1, 900);
    // montanhas distantes
    const mt = new THREE.Group(); const r = rng(7);
    const mMat = new THREE.MeshStandardMaterial({ color: 0x6f8a9a, flatShading: true, fog: false });
    for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2; const h = r.range(40, 120); const m = new THREE.Mesh(new THREE.ConeGeometry(r.range(70, 140), h, 5), mMat); m.position.set(Math.cos(a) * 700, h / 2 - 30, Math.sin(a) * 700); mt.add(m); }
    this.scene.add(mt); this.mountains = mt;
    this.car = buildAstra(); this.scene.add(this.car.root);
    this.car.root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    this.keys = {}; this.flying = []; this.running = false;
    this.onKey = (e) => this.key(e, true); this.offKey = (e) => this.key(e, false);
  }
  key(e, down) {
    if (G.mode !== 'highway') return;
    const k = e.key.toLowerCase(); const map = { arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down', arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right' };
    if (map[k] && layerCount() === 0) { this.keys[map[k]] = down; e.preventDefault(); }
    if (down && layerCount() === 0 && !this.cutscene) {
      if (k === key('gearDown')) this.shift(-1);
      if (k === key('gearUp')) this.shift(1);
      if (k === key('camera')) { this.camMode = this.camMode === 'painel' ? 'perseguicao' : 'painel'; }
    }
  }
  shift(d) { const P = this.P; if (G.settings.driving.gearbox !== 'manual') { toast('Câmbio assistido. Troque para manual em Configurações › Condução.', 'am', 2500); return; } P.gear = clamp(P.gear + d, 1, 5); G.audio.play('tick'); }

  // ---------- início
  start(resume) {
    const st = G.state;
    G.mode = 'highway'; this.running = true; this.paused = false; this.cutscene = false; this.ended = false;
    const seed = resume?.seed ?? ((Date.now() & 0xffffff) | 1);
    this.road = new Road(this.scene, seed);
    this.traffic = new Traffic(this.scene, this.road, seed + 1, 1);
    const P = this.P = { s: resume?.s ?? 2, d: resume?.d ?? LANES[0] + 1.6, psi: resume?.psi ?? 0, v: resume?.v ?? 0, gear: resume?.gear ?? 1, rpm: 900, throttle: 0, brake: 0, steer: 0, delta: 0, km: 0, load: 0, braking: false, brakeMax: 0, skid: 0, skidT: 0 };
    P.onPass = (o) => this.onPass(o);
    this.trip = resume || { active: true, seed, startKm: st.car.odometer, dist: 0, events: [], hits: 0, startT: Date.now(), ledgerAt: st.ledger.length, start: snapshotWear(st), config: configName(), hintShown: false };
    this.trip.active = true; this.trip.seed = seed;
    P.km = this.trip.dist;
    if (resume?.traffic) this.traffic.restore(resume.traffic);
    st.trip = this.trip; st.location = 'viagem';
    this.camMode = G.settings.driving.cam === 'painel' ? 'painel' : 'perseguicao';
    this.cam.fov = G.settings.camera.fov; this.cam.updateProjectionMatrix();
    G.renderer.use(this.scene, this.cam); G.renderer.setDetail(false);
    this.syncCarVisual();
    this.buildHUD();
    window.addEventListener('keydown', this.onKey); window.addEventListener('keyup', this.offKey);
    G.audio.engine(true); G.audio.road(true); G.audio.music('rodovia'); G.audio.duck(0.7);
    this.lastSave = 0; this.acc = 0; this.hitCd = new Map(); this.scrapeLen = 0; this.scraping = false;
    this.warnState = {};
    this.update(0);
    if (resume) this.countdown(); else caption('Alça de acesso: acelere antes de entrar no trânsito');
  }
  syncCarVisual() {
    const vis = G.ws.visState();
    applyCarVisual(this.car, vis);
    for (const s of ['door_FL', 'door_FR', 'door_RL', 'door_RR']) {
      const di = instOf(s), inner = this.car.anchors[s + '_inner']; if (!inner) continue;
      inner.traverse((o) => { if (o.name === 'trimPanel') o.visible = !!di?.children.trim; if (o.name === 'glass') o.visible = !!di?.children.regulator; if (o.name === 'handle') o.visible = !!di?.children.handle; });
    }
  }

  // ---------- quadro
  update(dt) {
    if (!this.running) return;
    if (!this.paused && !this.cutscene && !this.counting) {
      this.acc += Math.min(dt, 0.1);
      while (this.acc >= STEP) { this.step(STEP); this.acc -= STEP; if (this.ended) break; }
    }
    this.render(dt);
  }
  input(h) {
    const P = this.P, K = this.keys, st = G.state;
    const tUp = K.up ? 1 : 0;
    P.throttle = damp(P.throttle, tUp, K.up ? 7 : 10, h);
    P.brake = damp(P.brake, K.down ? 1 : 0, 9, h);
    const want = (K.right ? 1 : 0) - (K.left ? 1 : 0);
    const rate = want ? 2.6 : 4.2;
    P.steer += clamp(want - P.steer, -rate * h, rate * h);
    if (this.cut) { P.throttle = 0; }
  }
  step(h) {
    const P = this.P, st = G.state, car = st.car, f = car.fluids;
    this.input(h);
    // motor e câmbio
    const turbo = st.prep?.turbo?.installed ? (st.prep.turbo.approved ? 1.32 : st.prep.turbo.leak ? 1.05 : 1.18) : 1;
    const wheelRpm = (P.v / WR) * 60 / (2 * Math.PI);
    let rpm = wheelRpm * GEARS[P.gear - 1] * FINAL;
    rpm = Math.max(rpm, 850 + P.throttle * (P.gear === 1 && P.v < 6 ? 2200 : 0));
    if (G.settings.driving.gearbox !== 'manual') {
      if (rpm > 5700 && P.gear < 5) P.gear++;
      else if (P.gear < 5 && P.throttle < 0.4 && rpm > 3200 && P.v > 12) P.gear++;
      else if (P.gear > 1 && rpm < 1700) P.gear--;
      else if (P.gear > 1 && P.throttle > 0.9 && rpm < 2600 && P.v > 8) P.gear--;
    }
    rpm = Math.max(850, wheelRpm * GEARS[P.gear - 1] * FINAL);
    if (P.gear === 1 && P.v < 6) rpm = Math.max(rpm, 850 + P.throttle * 2400);
    P.rpm = Math.min(6600, rpm);
    const fuelOk = f.fuel > 0, hot = f.temp >= 100, oilOk = f.oilLevel > 8;
    this.cut = !fuelOk || hot || !oilOk || this.immobile;
    let Fe = 0;
    if (!this.cut && P.rpm < 6500) Fe = (engineTorque(P.rpm, turbo) * P.throttle * GEARS[P.gear - 1] * FINAL * 0.9) / WR;
    const grade = this.road.at(P.s).g;
    const Fd = 0.5 * 1.2 * 0.66 * P.v * P.v, Fr = MASS * 9.81 * 0.013 * (P.v > 0.1 ? 1 : 0), Fg = MASS * 9.81 * grade;
    const brakeEff = 0.65 + 0.35 * Math.min(car.brakes.F, car.brakes.R) / 100;
    const Fb = P.brake * 0.92 * MASS * 9.81 * brakeEff * (P.v > 0.05 ? 1 : 0);
    let a = (Fe - Fd - Fr - Fg - Fb) / MASS;
    P.v = Math.max(0, P.v + a * h);
    // freios: uma contagem por aplicação
    if (P.brake > 0.15 && !P.braking) { P.braking = true; P.brakeMax = 0; }
    if (P.braking) { P.brakeMax = Math.max(P.brakeMax, P.brake); if (P.brake < 0.08) { P.braking = false; const hard = P.brakeMax > 0.75 && P.v > 2; const loss = hard ? 0.45 : 0.1; car.brakes.F = Math.max(0, car.brakes.F - loss); car.brakes.R = Math.max(0, car.brakes.R - loss); this.trip.brakes = (this.trip.brakes || 0) + 1; } }
    // direção e aderência
    const tF = tireCond('wheel_FL', 'wheel_FR'), grip = 0.95 * (0.62 + 0.38 * tF / 100);
    const maxDelta = (0.52 / (1 + P.v / 9)) * G.settings.driving.steer;
    P.delta = damp(P.delta, P.steer * maxDelta, 10, h);
    let kc = Math.tan(P.delta) / DIM.L * 1.6;
    kc += car.geom.toe * 0.0009; // convergência fora: puxa para um lado
    const vib = vibration();
    const latA = P.v * P.v * Math.abs(kc), maxA = grip * 9.81;
    if (latA > maxA && P.v > 8) { kc = Math.sign(kc) * maxA / (P.v * P.v); P.skidT += h; if (P.skidT > 0.5 && !P.skid) { P.skid = 1; tireWearSkid(); this.trip.skids = (this.trip.skids || 0) + 1; } } else { P.skidT = 0; P.skid = 0; }
    const road = this.road.at(P.s);
    P.psi += P.v * (kc - road.k) * h;
    P.psi = clamp(P.psi, -0.6, 0.6);
    P.psi *= Math.exp(-h * (P.v > 1 ? (Math.abs(P.steer) > 0.05 ? 0.15 : 1.2) : 0)); // volante volta ao centro: o carro tende a seguir a pista
    const ds = P.v * Math.cos(P.psi) * h;
    P.s += ds; P.d += P.v * Math.sin(P.psi) * h;
    if (vib > 0) P.d += Math.sin(this.trip.dist * 40) * vib * 0.0006;
    // desgaste por distância (seção 35)
    const dkm = ds / 1000;
    P.km += dkm; this.trip.dist = P.km; car.odometer += dkm;
    const lInst = clamp((P.throttle - 0.55) / 0.45, 0, 1) * (P.rpm > 2500 ? 1 : 0.6);
    P.load = lerp(P.load, lInst, 1 - Math.exp(-h / 4));
    f.fuel = Math.max(0, f.fuel - (3 + 2 * P.load) * (turbo > 1.1 ? 1.15 : 1) * dkm);
    const mis = Math.abs(car.geom.toe) > 1.5;
    for (const w of ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR']) { const t = tireOf(w); if (t) t.cond = Math.max(0, t.cond - 0.7 * (mis && w.startsWith('wheel_F') ? 1.5 : 1) * dkm); }
    f.oilQuality = Math.max(0, f.oilQuality - 0.8 * dkm);
    f.oilLevel = Math.max(0, f.oilLevel - (0.05 + (car.leaks.oil ? 2 : 0)) * dkm);
    if (car.leaks.radiator) f.coolant = Math.max(0, f.coolant - 4 * dkm);
    const heat = 60 + 16 * P.load * (turbo > 1.1 ? 1.4 : 1) + (f.coolant < 60 ? (60 - f.coolant) * 1.1 : 0) + (instOf('radiator') ? 0 : 40) - Math.min(6, P.v / 6);
    f.temp += (heat - f.temp) * (1 - Math.exp(-h / 35));
    // colisões
    this.collide(h);
    // eventos
    this.trip.maxV = Math.max(this.trip.maxV || 0, P.v);
    if (f.fuel <= 0 && !this.trip.fuelOut) { this.trip.fuelOut = true; this.event('Combustível zerado: o motor perdeu alimentação.', 'wear'); }
    if (f.temp >= 80 && !this.warnState.temp80) { this.warnState.temp80 = true; G.audio.play('warning'); this.event('Índice térmico em 80: aviso.', 'wear'); }
    if (f.temp >= 100 && !this.warnState.temp100) { this.warnState.temp100 = true; this.event('Temperatura em 100: proteção cortou a tração.', 'hit'); this.endTrip('guincho', 'Proteção térmica'); return; }
    if (f.oilLevel <= 8 && !this.warnState.oil) { this.warnState.oil = true; this.event('Perda de pressão de óleo: parada de proteção.', 'hit'); this.endTrip('guincho', 'Pressão de óleo'); return; }
    if (this.cut && P.v < 0.3 && !this.ended && (this.immobile || f.fuel <= 0)) { this.endTrip('guincho', this.immobile ? 'Imobilização' : 'Sem combustível'); return; }
    if (Math.floor((car.odometer) / 5) > Math.floor((car.odometer - dkm) / 5)) this.event(`Revisão dos ${fmt(Math.floor(car.odometer / 5) * 5, 0)} km aberta para a chegada.`, 'wear');
    this.lastSave += h;
    if (this.lastSave >= 5) { this.lastSave = 0; this.checkpoint(); }
  }
  event(txt, kind = '') { this.trip.events.push({ km: this.P.km, txt, kind }); }

  // ---------- colisões: contato registra região, lado e velocidade relativa; a mesma encostada não bate a cada quadro
  collide(h) {
    const P = this.P;
    const L = 4.02, Wd = 1.69;
    for (const o of this.traffic.list) {
      const ds = o.s - P.s, dd = o.d - P.d;
      const ox = (L + o.len) / 2 - Math.abs(ds), oy = (Wd + o.wid) / 2 - Math.abs(dd);
      const key = o.id, prev = this.hitCd.get(key);
      if (ox > 0 && oy > 0) {
        let region, vrel, x;
        if (ox < oy * 1.6) { // contato longitudinal
          vrel = (ds > 0 ? P.v - o.v : o.v - P.v) * 3.6;
          const edge = Math.abs(dd) > 0.55 ? (dd > 0 ? '_d' : '_e') : '';
          region = ds > 0 ? (edge ? 'canto' + edge : 'frente') : 'traseira' + edge;
          if (ds > 0) { const vm = (P.v * MASS + o.v * MASS * (o.kind === 'truck' ? 4 : 1)) / (MASS + MASS * (o.kind === 'truck' ? 4 : 1)); P.v = Math.max(0, vm - 1); o.v = Math.max(o.v, vm + 0.5); P.s = o.s - (L + o.len) / 2 - 0.05; }
          else { P.v = Math.max(P.v, o.v * 0.9); P.s = o.s + (L + o.len) / 2 + 0.05; o.v *= 0.7; }
          x = ds > 0 ? 1.9 : -1.9;
        } else { // contato lateral
          const latV = Math.abs(P.v * Math.sin(P.psi)) * 3.6 + Math.abs(P.v - o.v) * 0.6;
          vrel = Math.max(6, latV);
          x = clamp(ds, -1.9, 1.9);
          const nearWheel = Math.abs(x - 1.21) < 0.45 || Math.abs(x + 1.3) < 0.45;
          region = (nearWheel && vrel > 18 ? 'roda' : 'lateral') + (dd > 0 ? '_d' : '_e');
          P.d -= Math.sign(dd) * (oy + 0.04); P.psi *= -0.3; P.psi -= Math.sign(dd) * 0.05;
          o.d += Math.sign(dd) * 0.2;
        }
        const fresh = !prev || prev.sep > 0.6;
        if (Math.abs(vrel) >= 8 && (fresh || Math.abs(vrel) > prev.peak + 6)) this.hit(region, Math.abs(vrel), x, false);
        this.hitCd.set(key, { sep: 0, peak: Math.max(fresh ? 0 : prev?.peak || 0, Math.abs(vrel)) });
      } else if (prev) { prev.sep += h; if (prev.sep > 3) this.hitCd.delete(key); }
    }
    // defensas: raspada comprida
    const limR = RAIL_R - 0.85, limL = RAIL_L + 0.85;
    if (P.d > limR || P.d < limL) {
      const side = P.d > limR ? 'R' : 'L';
      const latKmh = Math.abs(P.v * Math.sin(P.psi)) * 3.6;
      if (!this.scraping) { this.scraping = true; this.scrapeLen = 0; this.scrapeSide = side; this.scrapeLat = latKmh; G.audio.play(latKmh > 14 ? 'crashMetal' : 'scrape', { v: 0.5 }); }
      this.scrapeLen += P.v * h; this.scrapeLat = Math.max(this.scrapeLat, latKmh);
      P.d = side === 'R' ? limR : limL; P.psi *= 0.4; P.v *= Math.exp(-h * 0.5);
    } else if (this.scraping) {
      this.scraping = false;
      if (this.scrapeLen > 0.5 || this.scrapeLat > 6) { const r = applyScrape(this.scrapeSide, this.scrapeLen, this.scrapeLat); this.trip.hits++; this.afterHit(r, this.scrapeSide === 'R' ? 'lateral_d' : 'lateral_e'); }
    }
  }
  hit(region, vrel, x, sliding) {
    if (vrel < 3) return;
    const r = applyImpact({ region, side: region.endsWith('_d') ? 'R' : 'L', x, vrel, sliding });
    this.trip.hits++;
    const mats = [...r.materials];
    G.audio.play(mats.includes('metal') ? 'crashMetal' : 'crashPlastic', { v: clamp(vrel / 40, 0.3, 1) });
    if (mats.includes('glass')) G.audio.play('crashGlass');
    this.event(`Batida: ${regionText(region)} a ${Math.round(vrel)} km/h relativos.${r.events.length ? ' ' + r.events.join(' ') : ''}`, 'hit');
    this.afterHit(r, region);
  }
  afterHit(r, region) {
    this.hitFlash(region);
    for (const slot of r.fly || []) this.flyOff(slot);
    this.syncCarVisual();
    this.slowmo = 0.35;
    this.lastHitRegion = region;
    save('impacto');
    if (r.critical && !this.ended) { this.immobile = true; this.event(r.critical, 'hit'); toast('▲ ' + esc(r.critical), 'bad', 5000); }
    else this.showWarn(region);
  }
  flyOff(slot) {
    const part = this.car.parts[slot]; if (!part) return;
    const clone = part.clone(true); const wp = new THREE.Vector3(); part.getWorldPosition(wp);
    const q = new THREE.Quaternion(); part.getWorldQuaternion(q);
    clone.position.copy(wp); clone.quaternion.copy(q); this.scene.add(clone);
    const p = this.road.at(this.P.s);
    const fwd = new THREE.Vector3(Math.cos(p.h + this.P.psi), 0, Math.sin(p.h + this.P.psi));
    this.flying.push({ o: clone, v: fwd.multiplyScalar(this.P.v * 0.9).add(new THREE.Vector3(0, 3, 0)), w: new THREE.Vector3(Math.random() * 6, Math.random() * 6, Math.random() * 6), t: 0 });
    detach(slot);
    caption('peça solta');
  }
  hitFlash(region) {
    const d = document.querySelector('.cardiag'); if (d) d.dataset.hit = region;
    if (!G.settings.access.noFlash) { const f = document.createElement('div'); f.className = 'hitflash'; document.body.appendChild(f); setTimeout(() => f.remove(), 450); }
    this.shake = 0.35 * G.settings.camera.shake;
  }
  showWarn(region) { const t = document.getElementById('hwwarn'); if (t) { t.textContent = `Batida: ${regionText(region)}. Continue ou volte à oficina (Esc).`; t.style.display = 'block'; clearTimeout(this.wt); this.wt = setTimeout(() => (t.style.display = 'none'), 4000); } }
  onPass(o) {
    if (!this.trip.passes) this.trip.passes = 0; this.trip.passes++;
    if (Math.abs(o.d - this.P.d) < 5) G.audio.play('pass', { v: 0.6 });
    if (!this.trip.hintShown) { this.trip.hintShown = true; this.hint('Dica: para encerrar a viagem, aperte Esc e escolha "Voltar à oficina".'); }
  }
  hint(t) { const e = document.getElementById('hwhint'); if (!e) return; e.textContent = t; e.style.display = 'block'; clearTimeout(this.ht); this.ht = setTimeout(() => (e.style.display = 'none'), 6500); }

  // ---------- desenho
  render(dt) {
    const P = this.P, road = this.road;
    if (!this.cutscene) {
      road.update(P.s);
      if (!this.paused && !this.counting) this.traffic.update(dt * (this.slowmo ? 0.4 : 1) > 0 ? dt : 0, P);
    }
    if (this.slowmo) this.slowmo = Math.max(0, this.slowmo - dt);
    const p = road.at(P.s), w = road.world(P.s, P.d);
    const car = this.car;
    if (!this.towing) {
      car.root.position.set(w.x, w.y, w.z); car.root.rotation.set(0, -(p.h + P.psi), 0);
      car.root.rotation.z = -Math.atan(p.g) * 0.9;
    }
    this.dist = (this.dist || 0) + P.v * dt;
    animateWheels(car, this.dist, P.delta * 2);
    car.brake = P.brake > 0.1 ? 1 : 0; car.lights = 0;
    applyCarVisual(car, G.ws.visState());
    // câmera
    const fwd = new THREE.Vector3(Math.cos(p.h + P.psi * 0.6), 0, Math.sin(p.h + P.psi * 0.6));
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    if (!this.cutscene) {
      if (this.camMode === 'painel') {
        const eye = car.root.localToWorld(new THREE.Vector3(-0.15, 1.12, -0.36));
        this.cam.position.copy(eye); this.cam.lookAt(eye.clone().add(fwd.clone().multiplyScalar(10)).add(new THREE.Vector3(0, -0.3, 0)));
      } else {
        const dmgSide = this.lastHitRegion?.endsWith('_d') ? 1 : this.lastHitRegion?.endsWith('_e') ? -1 : 0;
        const tgt = w.clone().add(fwd.clone().multiplyScalar(-6.4)).add(new THREE.Vector3(0, 2.3, 0)).add(right.clone().multiplyScalar(dmgSide * 1.1));
        if (!this.camPos) this.camPos = tgt.clone();
        this.camPos.lerp(tgt, 1 - Math.exp(-dt * 6));
        this.cam.position.copy(this.camPos);
        const look = w.clone().add(fwd.clone().multiplyScalar(5)).add(new THREE.Vector3(0, 0.9, 0));
        this.cam.lookAt(look);
      }
      if (this.shake > 0) { this.shake = Math.max(0, this.shake - dt); this.cam.position.x += (Math.random() - 0.5) * this.shake; this.cam.position.y += (Math.random() - 0.5) * this.shake; }
      const asp = window.innerWidth / window.innerHeight, base = G.settings.camera.fov;
      const wantFov = asp >= 1.2 ? base : Math.min(115, Math.max(base, (2 * Math.atan(Math.tan((35 * Math.PI) / 180) / asp) * 180) / Math.PI));
      if (Math.abs(this.cam.fov - wantFov) > 0.1 || Math.abs(this.cam.aspect - asp) > 0.001) { this.cam.fov = wantFov; this.cam.aspect = asp; this.cam.updateProjectionMatrix(); }
    }
    this.sun.position.set(w.x + 60, w.y + 120, w.z + 40); this.sun.target.position.copy(w);
    this.mountains.position.set(w.x, 0, w.z);
    // peças voando
    for (const f of this.flying.slice()) {
      f.t += dt; f.v.y -= 9.8 * dt; f.o.position.addScaledVector(f.v, dt); f.o.rotation.x += f.w.x * dt; f.o.rotation.y += f.w.y * dt;
      const gy = road.at(P.s).y; if (f.o.position.y < gy + 0.1) { f.o.position.y = gy + 0.1; f.v.y *= -0.4; f.v.multiplyScalar(0.7); }
      if (f.t > 3.5) { this.scene.remove(f.o); this.flying.splice(this.flying.indexOf(f), 1); }
    }
    // som
    if (!this.cut) G.audio.engineSet(P.rpm, P.throttle * 0.8 + 0.1, G.state.prep?.turbo?.installed ? P.throttle * (P.rpm / 6000) : 0); else G.audio.engineSet(Math.max(0, P.rpm * 0.3), 0, 0);
    G.audio.roadSet(P.v, this.scraping ? 1 : 0);
    const diag = vibration() > 0 || G.state.car.hang.exhaust || G.state.car.fluids.temp >= 80;
    G.audio.duck(diag ? 0.35 : 0.7);
    this.updateHUD();
  }

  // ---------- HUD (seção 34: velocidade, marcha e rotação no canto inferior esquerdo; distância e recorde acima)
  buildHUD() {
    const hud = document.getElementById('hud');
    hud.onclick = null;
    hud.innerHTML = `<div class="hw-top"><span class="dist" id="hwdist">0,0 km</span><span class="rec" id="hwrec"></span><button class="btn sm ghost" id="hwpause">${G.touch ? 'Pausa' : 'Esc · Pausa'}</button></div>
      <div class="hw-bl"><div><div class="spd" id="hwspd">0<small>km/h</small></div><div class="rpm"><div class="lbl"><span>RPM</span><span id="hwrpmv">0</span></div><div class="bar" id="hwrpm"><i></i></div></div></div><div class="gear" id="hwgear">1</div></div>
      <div class="hw-r"><div class="gauge"><div class="row"><span>COMBUSTÍVEL</span><span id="hwfuelv"></span></div><div class="bar" id="hwfuel"><i></i></div></div><div class="gauge"><div class="row"><span>TEMPERATURA</span><span id="hwtempv"></span></div><div class="bar" id="hwtemp"><i></i></div></div><div class="warns" id="hwwarns"></div></div>
      <div class="cardiag" id="hwdiag" aria-label="Desenho do Astra com setores atingidos"></div>
      <div class="hw-hint" id="hwhint" style="display:none"></div><div class="hw-hint warnline" id="hwwarn" style="display:none"></div>
      <div class="tc" aria-label="Controles de toque">
        <button class="tcb tl" data-k="left" aria-label="Virar à esquerda">◀</button><button class="tcb tr" data-k="right" aria-label="Virar à direita">▶</button>
        <button class="tcb brk" data-k="down" aria-label="Frear">FREIO</button><button class="tcb gas" data-k="up" aria-label="Acelerar">ACELERAR</button>
        <button class="tcs cam" id="tccam" aria-label="Trocar câmera">CÂMERA</button><button class="tcs gd" id="tcgd" aria-label="Reduzir marcha">−</button><button class="tcs gu" id="tcgu" aria-label="Subir marcha">+</button>
      </div>`;
    document.getElementById('hwpause').onclick = () => this.pause();
    for (const b of hud.querySelectorAll('.tcb')) {
      const k = b.dataset.k;
      const on = (e) => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (er) { /* ok */ } if (!this.paused && !this.counting) { this.keys[k] = true; b.classList.add('on'); } };
      const off = () => { this.keys[k] = false; b.classList.remove('on'); };
      b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('lostpointercapture', off);
      b.addEventListener('contextmenu', (e) => e.preventDefault());
    }
    document.getElementById('tccam').onclick = () => { this.camMode = this.camMode === 'painel' ? 'perseguicao' : 'painel'; };
    document.getElementById('tcgd').onclick = () => this.shift(-1);
    document.getElementById('tcgu').onclick = () => this.shift(1);
    this.syncTouch();
    this.hudT = 0; this.diagSig = '';
  }
  updateHUD() {
    this.hudT = (this.hudT || 0) + 1; if (this.hudT % 3) return;
    const P = this.P, st = G.state, f = st.car.fluids;
    const $ = (id) => document.getElementById(id); if (!$('hwdist')) return;
    $('hwdist').textContent = fmt(P.km, 1) + ' km';
    $('hwrec').textContent = 'Recorde ' + fmt(Math.max(st.records.best, 0), 1) + ' km';
    $('hwspd').innerHTML = Math.round(P.v * 3.6) + '<small>km/h</small>';
    $('hwgear').textContent = P.gear;
    $('hwrpmv').textContent = Math.round(P.rpm);
    const rb = $('hwrpm'); rb.firstChild.style.width = Math.min(100, (P.rpm / 6500) * 100) + '%'; rb.classList.toggle('bad', P.rpm > 5800);
    const fb = $('hwfuel'); fb.firstChild.style.width = f.fuel + '%'; fb.classList.toggle('bad', f.fuel < 15); $('hwfuelv').textContent = Math.floor(f.fuel);
    const tb = $('hwtemp'); tb.firstChild.style.width = Math.min(100, f.temp) + '%'; tb.classList.toggle('am', f.temp >= 80 && f.temp < 95); tb.classList.toggle('bad', f.temp >= 95); $('hwtempv').textContent = Math.round(f.temp);
    const w = [];
    if (f.fuel < 15) w.push(['Reserva de combustível', f.fuel <= 0 ? 'cr' : 'am']);
    if (f.temp >= 80) w.push(['Temperatura alta', f.temp >= 95 ? 'cr' : 'am']);
    if (f.oilLevel < 20) w.push(['Pressão de óleo', 'cr']);
    if (vibration() > 0) w.push(['Vibração na roda', 'am']);
    if (Math.abs(st.car.geom.toe) > 1.5) w.push(['O carro puxa para um lado', 'am']);
    if (st.car.hang.bumper_F > 0.3 || st.car.hang.bumper_R > 0.3) w.push(['Peça solta pendurada', 'am']);
    if (st.car.hang.exhaust) w.push(['Escape batendo', 'am']);
    if (this.immobile) w.push(['Falha crítica: imobilização', 'cr']);
    const sig = w.map((x) => x.join()).join('|');
    if (sig !== this.wsig) { this.wsig = sig; $('hwwarns').innerHTML = w.map(([t, k]) => `<div class="warn-it ${k}">${esc(t)}</div>`).join(''); }
    // desenho do Astra com setores
    const ds = JSON.stringify([st.car.paint, st.car.lamps, Object.keys(st.defects).length, $('hwdiag').dataset.hit]);
    if (ds !== this.diagSig) { this.diagSig = ds; $('hwdiag').innerHTML = carDiagram(); }
  }

  syncTouch() {
    const on = touchControls() && G.mode === 'highway' && this.running;
    document.body.classList.toggle('tc-on', on);
    document.body.classList.toggle('tc-manual', on && G.settings.driving.gearbox === 'manual');
  }
  // ---------- pausa: Esc congela o mundo
  pause(blur) {
    if (this.paused || this.cutscene || this.ended) return;
    this.paused = true; this.keys = {}; document.querySelectorAll('.tcb.on').forEach((b) => b.classList.remove('on'));
    G.audio.engineSet(900, 0.05, 0);
    const st = G.state;
    openWin({
      id: 'hwpause', title: 'Pausa', crumb: `${fmt(this.P.km, 1)} km nesta saída`, cls: 'narrow', noClose: false,
      body: `${blur ? '<p class="dim">A janela perdeu o foco: controles, consumo, tráfego e testes pausados.</p>' : ''}<div class="links">${[['resume', 'Retomar'], ['state', 'Consultar o estado'], ['return', 'Voltar à oficina'], ['settings', 'Configurações'], ['quit', 'Salvar e sair']].map(([k, n]) => `<button class="btn ${k === 'resume' ? 'primary' : ''}" data-act="${k}" style="width:100%;margin:3px 0">${n}</button>`).join('')}</div>`,
      onAct: async (a) => {
        if (a === 'resume') { closeWin('hwpause', true); this.paused = false; this.countdown(); }
        if (a === 'state') G.ui.sheet();
        if (a === 'settings') G.ui.settings?.();
        if (a === 'quit') { closeWin('hwpause', true); this.checkpoint(); this.dispose(); G.ui.quitToMenu(); }
        if (a === 'return') {
          const ok = await confirmDlg({ title: 'Voltar à oficina', text: `Encerrar a viagem de ${fmt(this.P.km, 1)} km? A distância será registrada e os danos voltarão com você.`, yes: 'Voltar à oficina', no: 'Continuar dirigindo', focusNo: true });
          if (ok) { closeWin('hwpause', true); this.paused = false; this.endTrip(this.trip.hits > 0 ? 'guincho' : 'voluntária', this.trip.hits > 0 ? 'Assistência após batida' : 'Saída de serviço'); }
        }
      },
      onClose: () => { if (this.paused && !this.ended) { this.paused = false; this.countdown(); } },
    });
  }
  async countdown() {
    if (this.counting) return; this.counting = true; this.syncTouch();
    const el = document.createElement('div'); el.className = 'count'; document.body.appendChild(el);
    for (const n of ['3', '2', '1']) { el.textContent = n; G.audio.play('tick'); await wait(G.settings.access.reduceMotion ? 250 : 420); }
    el.remove(); this.counting = false; this.keys = {};
  }
  checkpoint() {
    const st = G.state; const P = this.P;
    Object.assign(this.trip, { s: P.s, d: P.d, v: P.v, psi: P.psi, gear: P.gear, traffic: this.traffic.serialize() });
    st.trip = this.trip; save('viagem');
  }

  // ---------- fim da saída: o laudo é confirmado antes da cena (pular ou recarregar leva ao mesmo laudo)
  async endTrip(kind, why) {
    if (this.ended) return; this.ended = true;
    const st = G.state, P = this.P;
    this.event(kind === 'voluntária' ? 'Volta solicitada pelo jogador pela saída de serviço.' : `${why}: guincho chamado (sem cobrança).`, kind === 'voluntária' ? '' : 'hit');
    const rep = buildReport(this.trip, kind, why);
    st.report = rep; st.trip = null; st.location = 'oficina';
    st.trips.push({ t: Date.now(), dist: rep.dist, end: kind === 'voluntária' ? 'volta voluntária' : why, config: rep.config, hits: this.trip.hits });
    if (st.trips.length > 60) st.trips.splice(0, st.trips.length - 60);
    st.records.totalKm += rep.dist; rep.record = rep.dist > st.records.best; st.records.best = Math.max(st.records.best, rep.dist);
    st.records.byConfig[rep.config] = Math.max(st.records.byConfig[rep.config] || 0, rep.dist);
    while (st.car.odometer >= st.revision.nextKm) { openRevision(st); st.revision.nextKm += 5; }
    const br = Math.min(st.car.brakes.F, st.car.brakes.R);
    if (br < 30 && !Object.values(st.defects).some((d) => d.type === 'pads' && !d.resolved)) { const id = 'd' + st.seq++; st.defects[id] = { id, slot: 'wheel_FL', type: 'pads', label: 'Pastilhas e lonas no fim da vida útil', sev: br < 20 ? 'block' : 'func', cause: 'desgaste', km: st.car.odometer, known: true, resolved: false, evidence: { inspect: { t: Date.now(), before: true } }, visible: true }; rep.newDefects.push(id); }
    save('fim da viagem');
    if (kind === 'voluntária') { await fade(true); this.dispose(); await G.ui.backToWorkshop(rep, false); return; }
    await this.towScene();
    this.dispose(); await G.ui.backToWorkshop(rep, true);
  }
  async towScene() {
    // cena do guincho, sete segundos, pulável
    this.cutscene = true; this.towing = true;
    const P = this.P, road = this.road, car = this.car;
    let skip = false; const btn = document.createElement('button'); btn.className = 'btn'; btn.textContent = 'Pular cena'; btn.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:40'; btn.onclick = () => { skip = true; }; document.body.appendChild(btn);
    const tow = buildTowTruck(); this.scene.add(tow);
    const p = road.at(P.s), side = this.lastHitRegion?.endsWith('_e') ? -1 : 1;
    const cw = road.world(P.s, P.d);
    const fwd = new THREE.Vector3(Math.cos(p.h), 0, Math.sin(p.h)), right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const T = async (dur, fn) => { const t0 = performance.now(); while (!skip) { const k = Math.min(1, (performance.now() - t0) / 1000 / dur); fn(easeInOut(k)); if (k >= 1) break; await new Promise((r) => requestAnimationFrame(r)); } };
    G.audio.engine(false); G.audio.road(false);
    // 0–1,5 s: plano baixo do lado atingido; o guincho entra no quadro
    this.cam.position.copy(cw).add(right.clone().multiplyScalar(side * 4.5)).add(fwd.clone().multiplyScalar(2.5)).setY(cw.y + 0.6); this.cam.lookAt(cw.clone().setY(cw.y + 0.5));
    const blink = setInterval(() => { car.lights = car.lights ? 0 : 1; }, 400);
    await T(1.5, (k) => { const tp = cw.clone().add(fwd.clone().multiplyScalar(lerp(-30, -7.5, k))); tow.position.copy(tp); tow.rotation.y = -p.h; });
    // 1,5–3,5 s: plano lateral; a plataforma inclina e o cabo recolhe o carro
    G.audio.play('winch');
    this.cam.position.copy(cw).add(right.clone().multiplyScalar(side * 9)).add(fwd.clone().multiplyScalar(-3)).setY(cw.y + 2); this.cam.lookAt(cw.clone().add(fwd.clone().multiplyScalar(-3)));
    await T(2, (k) => { tow.userData.bed.rotation.z = Math.sin(k * Math.PI) * 0.14; const cp = cw.clone().add(fwd.clone().multiplyScalar(lerp(0, -4.9, k))); car.root.position.set(cp.x, cp.y + 0.97 * Math.min(1, k * 1.4), cp.z); });
    clearInterval(blink); car.lights = 0;
    // 3,5–5 s: corte pelo giro da roda da prancha
    await T(1.0, (k) => { for (const w of tow.userData.wheels) w.rotation.y += 0.3; this.cam.position.copy(tow.position).add(right.clone().multiplyScalar(side * 2.2)).setY(cw.y + 0.6); this.cam.lookAt(tow.userData.wheels[0].getWorldPosition(new THREE.Vector3())); });
    G.audio.play('platform');
    btn.remove(); this.scene.remove(tow);
    this.cutscene = false; this.towing = false;
  }
  dispose() {
    if (!this.running) return;
    this.running = false;
    window.removeEventListener('keydown', this.onKey); window.removeEventListener('keyup', this.offKey);
    this.traffic?.dispose(); this.road?.dispose();
    for (const f of this.flying) this.scene.remove(f.o); this.flying = [];
    G.audio.road(false); G.audio.engine(false); G.audio.music('oficina'); G.audio.duck(1);
    document.getElementById('hud').innerHTML = '';
    document.body.classList.remove('tc-on', 'tc-manual');
  }
}

// ---------- auxiliares
function tireOf(w) { const wi = instOf(w); return wi && wi.children.tire ? G.state.inst[wi.children.tire] : null; }
function tireCond(a, b) { const ta = tireOf(a), tb = tireOf(b); return Math.min(ta ? ta.cond : 0, tb ? tb.cond : 0); }
function tireWearSkid() { for (const w of ['wheel_FL', 'wheel_FR']) { const t = tireOf(w); if (t) t.cond = Math.max(0, t.cond - 0.3); } }
function vibration() { let v = 0; for (const w of ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR']) { const wi = instOf(w), t = tireOf(w); if (wi?.flags?.bent) v += 2; if (t?.flags?.cut) v += 1; } return v; }
export function snapshotWear(st) {
  const tires = {}; for (const w of ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR']) tires[w] = tireOf(w)?.cond ?? 0;
  return { fuel: st.car.fluids.fuel, oilQuality: st.car.fluids.oilQuality, oilLevel: st.car.fluids.oilLevel, coolant: st.car.fluids.coolant, brakesF: st.car.brakes.F, tires, credits: st.credits, defects: Object.keys(st.defects) };
}
function buildReport(trip, kind, why) {
  const st = G.state, end = snapshotWear(st), s0 = trip.start;
  const newDefs = Object.values(st.defects).filter((d) => !s0.defects.includes(d.id));
  const costs = st.ledger.slice(trip.ledgerAt || 0);
  return {
    t: Date.now(), dist: trip.dist, end: kind, why, events: trip.events, config: trip.config, seen: false, before: trip.before || null, after: null,
    wear: [['Gasolina', s0.fuel, end.fuel], ['Qualidade do óleo', s0.oilQuality, end.oilQuality], ['Arrefecimento', s0.coolant, end.coolant], ['Freios', s0.brakesF, end.brakesF], ...Object.keys(end.tires).map((w) => [`Pneu ${SLOTS[w].name.replace('Roda ', '')}`, s0.tires[w], end.tires[w]])],
    newDefects: newDefs.map((d) => d.id), costs: costs.map((o) => ({ kind: o.kind, amount: o.amount, note: o.note })), hits: trip.hits, sessionCosts: trip.sessionCosts || [],
  };
}
function openRevision(st) {
  const id = 'd' + st.seq++;
  st.defects[id] = { id, slot: 'engine', type: 'revision', label: `Revisão periódica dos ${st.revision.nextKm} km`, sev: 'finish', cause: 'desgaste', km: st.revision.nextKm, known: true, resolved: false, evidence: { inspect: { t: Date.now(), before: true } } };
  const sid = 's' + st.seq++;
  st.services[sid] = { id: sid, defect: id, slot: 'engine', kind: 'recover', type: 'revision', base: 20, cause: 'desgaste', cap: null, paid: 0, basePaid: false, bestBonus: 0, bestQ: null, lastQ: null, installed: false, tested: false, assist: st.assist, hints: 0, km: st.revision.nextKm, support: false };
  st.revision.open = sid;
}
function carDiagram() {
  const st = G.state, hitAt = document.getElementById('hwdiag')?.dataset.hit || '';
  const bad = (slot) => Object.values(st.defects).some((d) => !d.resolved && d.cause === 'colisão' && d.slot.split('/')[0] === slot);
  const col = (slots, reg) => (reg && hitAt.startsWith(reg) ? '#ff5b68' : slots.some(bad) ? '#f2c14e' : '#2f5675');
  return `<svg viewBox="0 0 70 140" width="62" height="124"><rect x="10" y="8" width="50" height="124" rx="14" fill="#122637" stroke="#3fe0c5" stroke-width="1.5"/>
    <rect x="14" y="10" width="42" height="18" rx="6" fill="${col(['bumper_F', 'grille', 'hood'], 'frente')}"/>
    <rect x="10" y="22" width="12" height="20" fill="${col(['headlight_L', 'fender_L'], 'canto_e')}"/><rect x="48" y="22" width="12" height="20" fill="${col(['headlight_R', 'fender_R'], 'canto_d')}"/>
    <rect x="10" y="46" width="8" height="54" fill="${col(['door_FL', 'door_RL', 'mirror_L', 'quarter_L'], 'lateral_e')}"/><rect x="52" y="46" width="8" height="54" fill="${col(['door_FR', 'door_RR', 'mirror_R', 'quarter_R'], 'lateral_d')}"/>
    <rect x="14" y="112" width="42" height="18" rx="6" fill="${col(['bumper_R', 'tailgate', 'taillight_L', 'taillight_R'], 'traseira')}"/>
    <rect x="24" y="50" width="22" height="40" rx="3" fill="#0b1620"/></svg>`;
}
