// Controlador da oficina (seções 09–10): seleção por clique, câmera por estação, marcadores numerados,
// animações de porta/capô/elevador e estado visual do Astra derivado da partida.
import * as THREE from 'three';
import { G } from '../ctx.js';
import { SLOTS, FIXED, DEFS, linkPos, TEST_POINTS, LIFT_POINTS } from '../data/parts.js';
import { instOf } from '../state.js';
import { applyCarVisual, animateWheels } from '../gfx/astra.js';
import { OrbitCam, STATIONS } from './camera.js';
import { S, linkDef, hiddenNow, stateTxt, isOpen } from './logic.js';
import { clamp, damp, esc } from '../util.js';

const ray = new THREE.Raycaster();
const v3 = new THREE.Vector3();

export class Workshop {
  constructor(env) {
    this.env = env; this.car = env.car; this.cam = new OrbitCam();
    this.sel = null; this.tool = null; this.bit = null; this.ppe = {}; this.mode = null; this.isolate = false;
    this.engine = { on: false, rpm: 0, t: 0 }; this.lights = false;
    this.markersOn = true; this.mkEls = []; this.probes = { red: null, black: null, active: 'red' };
    this.carriageY = 0; this.bench = null; this.custom = [];
    this.bindInput();
  }
  get st() { return G.state; }

  // ---------- entrada
  bindInput() {
    const cv = G.renderer.r.domElement;
    const pts = new Map(); let down = null, moved = 0, pinch = 0;
    const dist = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    cv.addEventListener('pointerdown', (e) => {
      if (G.mode !== 'workshop' && G.mode !== 'menu') return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { cv.setPointerCapture(e.pointerId); } catch (er) { /* ok */ }
      if (pts.size === 1) { down = { x: e.clientX, y: e.clientY, b: e.button }; moved = 0; }
      else { down = null; pinch = dist(); } // dois dedos: pinça para aproximar
    });
    cv.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size >= 2) { const d = dist(); if (pinch && G.mode === 'workshop') this.cam.zoom((pinch - d) * 4); pinch = d; return; }
      if (!down) return;
      const dx = e.clientX - down.x, dy = e.clientY - down.y; moved += Math.abs(dx) + Math.abs(dy);
      if (moved > (e.pointerType === 'touch' ? 9 : 4) && G.mode === 'workshop') this.cam.orbit(dx, dy);
      down.x = e.clientX; down.y = e.clientY;
    });
    const up = (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId); if (pts.size < 2) pinch = 0;
      if (!down || pts.size) return;
      const wasClick = moved <= (e.pointerType === 'touch' ? 9 : 4) && down.b === 0 && e.type === 'pointerup'; down = null;
      if (wasClick && G.mode === 'workshop') this.click(e.clientX, e.clientY);
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', (e) => { if (G.mode === 'workshop') { e.preventDefault(); this.cam.zoom(e.deltaY); } }, { passive: false });
    cv.addEventListener('dblclick', (e) => { if (G.mode !== 'workshop') return; const h = this.raycast(e.clientX, e.clientY); if (h) { this.cam.target.copy(h.point); } });
  }
  // centraliza a cena na área livre (fora da faixa superior, do rodapé, do painel e das janelas ancoradas)
  // e abre o campo de visão para que o enquadramento da estação caiba também em telas estreitas
  fitView() {
    const cam = this.cam.cam, W = window.innerWidth, H = window.innerHeight;
    let top = 0, bottom = 0, left = 0, right = 0;
    if (G.mode === 'workshop') {
      const rect = (sel) => document.querySelector(sel)?.getBoundingClientRect();
      const tb = rect('.topbar'), ft = rect('.foot'), sd = rect('#hud .side'), dk = rect('#layers .scrim.dock-left > .win');
      if (tb) top = tb.bottom;
      if (ft) bottom = H - ft.top;
      if (sd && sd.height) { if (sd.width > W * 0.8) bottom = Math.max(bottom, H - sd.top); else right = Math.max(0, W - sd.left); }
      if (dk) { if (dk.width > W * 0.8) top = Math.max(top, dk.bottom); else left = dk.right; }
      // instrutor do tutorial em faixa larga (celular): a cena se ajusta ao espaço que sobra
      const co = document.querySelector('#coach.on:not(.mini)')?.getBoundingClientRect();
      if (co && co.width > W * 0.6) { if (co.top <= top + 24) top = Math.max(top, co.bottom); else if (co.bottom >= H - bottom - 24) bottom = Math.max(bottom, H - co.top); }
    }
    const visW = Math.max(120, W - left - right), visH = Math.max(120, H - top - bottom);
    const asp = visW / visH, rad = Math.PI / 180;
    const vf = asp >= 1.1 ? 50 : (2 * Math.atan(Math.tan(27.5 * rad) / asp)) / rad;
    const F = Math.min(140, (2 * Math.atan(Math.tan((vf / 2) * rad) * (H / visH))) / rad);
    const cx = left + visW / 2, cy = top + visH / 2;
    const v = cam.view;
    if (Math.abs(cam.fov - F) > 0.05 || !v || Math.abs(v.offsetX - (W / 2 - cx)) > 0.5 || Math.abs(v.offsetY - (H / 2 - cy)) > 0.5 || v.fullWidth !== W || v.fullHeight !== H) {
      cam.fov = F; cam.aspect = W / H;
      cam.setViewOffset(W, H, W / 2 - cx, H / 2 - cy, W, H);
    }
  }
  raycast(x, y) {
    const r = G.renderer.r.domElement.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), this.cam.cam);
    const hits = ray.intersectObjects([this.car.root, this.env.props, this.env.lift.group, ...this.env.scene.children.filter((c) => c.isGroup && c !== this.car.root)], true);
    for (const h of hits) {
      let o = h.object, vis = true; for (let p = o; p; p = p.parent) if (!p.visible) { vis = false; break; }
      if (!vis) continue;
      let slot = null, station = null; for (let p = o; p; p = p.parent) { slot = slot || p.userData.slot; station = station || p.userData.station; }
      if (slot || station) return { ...h, slot, station, name: o.name };
      return { ...h };
    }
    return null;
  }
  click(x, y) {
    const h = this.raycast(x, y); if (!h) return;
    if (this.mode === 'meter' || this.mode === 'lift') return; // marcadores tratam
    if (h.slot) {
      let path = h.slot;
      if (path.startsWith('door_') && h.name === 'trimPanel' && instOf(path)?.children.trim) path += '/trim';
      if (path === 'windshield' || path === 'roof' && false) return;
      G.audio.play('click');
      this.select(path);
    } else if (h.station) { G.audio.play('click'); this.goStation(h.station); }
  }

  // ---------- seleção e estações
  stationFor(path) {
    const top = path.split('/')[0];
    if (top === 'engine' || top === 'battery' || top === 'radiator') return 'engine';
    if (SLOTS[top]) { if (top === 'hood' && this.st.car.hoodOpen) return 'engine'; return SLOTS[top].station; }
    if (FIXED[top]) return FIXED[top].station;
    return 'overview';
  }
  select(path, { cam = true, link = null } = {}) {
    if (path === 'lift') { this.goStation('wheel_FR'); this.setMode('lift'); return; }
    if (path === 'fluids' || path === 'key') { this.goStation(path === 'fluids' ? 'fluids' : 'dash'); G.ui.refresh(); return; }
    this.sel = { path, link };
    if (cam) { const stn = this.stationFor(path); if (this.cam.stName !== stn) this.cam.go(stn); }
    G.ui.refresh();
  }
  selectLink(id) { if (!this.sel) return; this.sel.link = this.sel.link === id ? null : id; G.ui.refresh(); }
  goStation(name) {
    const map = { lift: 'wheel_FR', tools: 'overview', gate: 'gate', dyno: 'notebook' };
    const stn = map[name] || name;
    this.sel = null; this.mode = null;
    this.cam.go(STATIONS[stn] ? stn : 'overview');
    G.ui.refresh();
    G.ui.stationOpened?.(name);
  }
  overview() { this.sel = null; this.mode = null; this.isolate = false; this.cam.go('overview'); G.ui.refresh(); }
  back() {
    if (this.mode) { this.setMode(null); return true; }
    if (this.sel?.link) { this.sel.link = null; G.ui.refresh(); return true; }
    if (this.sel?.path.includes('/')) { this.select(this.sel.path.split('/')[0], { cam: false }); return true; }
    if (this.sel || this.cam.stName !== 'overview') { this.overview(); return true; }
    return false;
  }
  setMode(m) {
    this.mode = m;
    if (m === 'meter' && this.cam.stName !== 'engine') this.cam.go('engine');
    if (m === 'lift') this.cam.go('lift'); // os quatro apoios à vista
    G.ui.refresh();
  }
  setTool(id) { this.tool = id; G.ui.refresh(); }

  // ---------- animações
  setDoor(slot, open) { this.st.car.doors[slot] = open ? 1 : 0; }
  async animDoorClose(slot, outcome) {
    // abre, fecha e mostra o resultado (raspa e volta / trava)
    const car = this.car;
    this.st.car.doors[slot] = 1;
    await this.waitDoor(slot, 1);
    this.st.car.doors[slot] = 0;
    const tgt = outcome === 'latch' ? 0 : 0.12;
    await this.waitDoor(slot, tgt + 0.02, 0.07);
    if (outcome === 'latch') { G.audio.play('doorClose'); this.st.car.doors[slot] = 0; }
    else { G.audio.play('doorScrape'); await new Promise((r) => setTimeout(r, 160)); G.audio.play('doorBounce'); this.st.car.doors[slot] = 0.22; car.doorAngle[slot] = 0.22 * 1.15; await new Promise((r) => setTimeout(r, 300)); }
  }
  waitDoor(slot, target, tol = 0.04) { return new Promise((res) => { const f = () => { if (Math.abs((this.car.doorAngle[slot] || 0) / 1.15 - target) < tol) res(); else setTimeout(f, 30); }; f(); }); }
  waitLift() { return new Promise((res) => { const f = () => { if (Math.abs(this.car.lift - this.st.car.lift.h) < 0.01) res(); else setTimeout(f, 40); }; f(); }); }

  // ---------- estado visual a partir da partida
  visState() {
    const st = this.st, car = st.car, vis = { present: {}, paint: car.paint, lamp: car.lamps, hang: car.hang, sag: {}, tireOn: {} };
    for (const s of Object.keys(SLOTS)) vis.present[s] = !!car.slots[s];
    const d = instOf('door_FL'); if (d && d.item === 'orig' && d.cond < 40) vis.sag.door_FL = 1;
    for (const w of ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR']) { const wi = instOf(w); vis.tireOn[w] = !!(wi && wi.children.tire); }
    return vis;
  }
  doorChildrenVis() {
    for (const s of ['door_FL', 'door_FR', 'door_RL', 'door_RR']) {
      const di = instOf(s), inner = this.car.anchors[s + '_inner']; if (!inner) continue;
      inner.traverse((o) => {
        if (o.name === 'trimPanel') o.visible = !!di?.children.trim;
        if (o.name === 'glass') o.visible = !!di?.children.regulator;
        if (o.name === 'handle') o.visible = !!di?.children.handle;
      });
    }
  }

  update(dt) {
    const st = this.st; if (!st) { this.cam.update(dt); this.fitView(); return; }
    const car = this.car, sc = st.car;
    for (const s of ['door_FL', 'door_FR', 'door_RL', 'door_RR']) car.doorAngle[s] = damp(car.doorAngle[s] || 0, (sc.doors[s] || 0) * 1.15, 9, dt);
    car.hoodAngle = damp(car.hoodAngle, sc.hoodOpen ? 0.95 : 0, 6, dt);
    car.gateAngle = damp(car.gateAngle, sc.gateOpen ? 1.1 : 0, 6, dt);
    const tgtC = sc.lift.h > 0 ? sc.lift.h + 0.13 : 0;
    const prevC = this.carriageY;
    this.carriageY += clamp(tgtC - this.carriageY, -0.6 * dt, 0.6 * dt);
    if (Math.abs(prevC - this.carriageY) > 1e-4 && !this.liftSnd) { this.liftSnd = true; G.audio.play('lift', { dur: 1.2 }); setTimeout(() => (this.liftSnd = false), 1150); }
    this.env.lift.carriage.position.y = this.carriageY;
    car.lift = Math.max(0, this.carriageY - 0.13);
    for (const a of this.env.lift.arms) { const ang = Math.asin(clamp(this.carriageY / 1.7, 0, 0.99)); a.rotation.z = a.userData.k * ang; a.position.y = 0.03 + this.carriageY / 2; }
    this.env.lift.pads.forEach((p, i) => { p.visible = !!sc.lift.pads[['fl', 'fr', 'rl', 'rr'][i]]; });
    this.cam.liftY = car.lift;
    car.lights = this.lights ? 1 : 0;
    applyCarVisual(car, this.visState());
    this.doorChildrenVis();
    // suporte de porta
    const ds = this.env.doorStand;
    if (sc.doorSupport && car.anchors[sc.doorSupport + '_inner'] && instOf(sc.doorSupport)) {
      const front = sc.doorSupport[5] === 'F';
      car.anchors[sc.doorSupport + '_inner'].localToWorld(v3.set(front ? 0.25 : -0.65, 0.3, sc.doorSupport.endsWith('L') ? -0.78 : 0.78));
      ds.visible = true; ds.position.set(v3.x, 0, v3.z); ds.rotation.y = -(sc.doorSupport.endsWith('L') ? -1 : 1) * car.doorAngle[sc.doorSupport];
      ds.children[1].scale.y = Math.max(0.2, (v3.y - 0.06) / 0.28); ds.children[1].position.y = (v3.y) / 2; ds.children[2].position.y = v3.y - 0.02;
    } else if (sc.doorSupport) { ds.visible = true; } else ds.visible = false;
    // motor em marcha lenta
    if (this.engine.on) {
      this.engine.t += dt;
      const target = this.engine.rev ? 2600 : 850;
      this.engine.rpm = damp(this.engine.rpm, target + Math.sin(this.engine.t * 7) * 15, 4, dt);
      G.audio.engineSet(this.engine.rpm, this.engine.rev ? 0.4 : 0.12);
      car.body.position.x = Math.sin(this.engine.t * 60) * 0.0015;
      const fan = car.parts.radiator?.getObjectByName('fan'); if (fan && sc.fluids.temp > 60) fan.rotation.y += dt * 30;
      sc.fluids.temp = Math.min(72, sc.fluids.temp + dt * 0.8);
    } else { car.body.position.x = 0; if (sc.fluids.temp > 35) sc.fluids.temp = Math.max(35, sc.fluids.temp - dt * 0.05); }
    this.cam.update(dt);
    this.fitView();
    this.bench?.update?.(dt);
    this.updateMarkers();
  }

  // ---------- marcadores numerados (fixações, conexões e superfícies de medição)
  frameObj(frame) {
    if (frame === 'body') return this.car.body;
    if (frame === 'battery') return this.car.parts.battery;
    if (frame.startsWith('door:')) return this.car.anchors[frame.slice(5) + '_inner'];
    if (frame.startsWith('wheel:')) return this.car.wheels[frame.slice(6)]?.steer;
    if (frame.startsWith('bench:')) return this.bench?.frames?.[frame.slice(6)];
    return null;
  }
  markerList() {
    const out = [], st = this.st; if (!st || G.mode !== 'workshop') return out;
    if (this.mode === 'meter') {
      for (const [id, tp] of Object.entries(TEST_POINTS)) out.push({ key: 'tp:' + id, frame: 'body', p: tp.p, cls: 'tp', text: id, tip: tp.name, onClick: () => G.ui.probe?.(id), sel: this.probes.red === id || this.probes.black === id });
      return out.concat(this.custom);
    }
    if (this.mode === 'lift') {
      for (const lp of LIFT_POINTS) out.push({ key: 'lp:' + lp.id, frame: 'body', p: lp.p, cls: 'pad' + (st.car.lift.pads[lp.id] ? ' chk' : ''), text: st.car.lift.pads[lp.id] ? '✓' : '◆', tip: lp.name, onClick: () => G.ui.liftPad?.(lp) });
      return out;
    }
    if (this.custom.length) return this.custom;
    if (this.sel) {
      const path = this.sel.path, top = path.split('/')[0];
      const inst = instOf(path);
      if (inst && SLOTS[top]) {
        const d = DEFS[inst.def];
        d.links.forEach((l, i) => {
          const hid = hiddenNow(inst, l);
          if (hid && !this.isolate) return;
          const lp = linkPos(path, l.id); if (!lp?.p) return;
          const s = inst.links[l.id];
          const cls = hid ? 'out' : s === 'out' ? 'out' : s === 'checked' ? 'chk' : s === 'damaged' ? 'dmg' : 'seat';
          out.push({ key: path + ':' + l.id, frame: lp.frame, p: lp.p, cls, text: hid ? '?' : String(i + 1) + (l.count ? '' : ''), tip: (hid ? 'Vínculo oculto: ' : '') + l.name + (l.count ? ` (×${l.count})` : '') + ' — ' + stateTxt(l, s), sel: this.sel.link === l.id, onClick: () => G.ui.linkClicked?.(l.id, hid) });
        });
      }
      return out;
    }
    // vista geral: pendências da pré-saída e acabamentos conhecidos
    if (this.markersOn) {
      const seen = new Set(); let n = 0;
      const items = G.ui.prexitItems ? G.ui.prexitItems() : [];
      for (const it of items) {
        const top = it.path.split('/')[0]; if (seen.has(top)) continue;
        const o = top === 'key' ? null : this.car.parts[top]; if (!o) continue; seen.add(top);
        out.push({ key: 'pend:' + top, obj: o, cls: it.sev === 'block' ? 'dmg' : 'seat', text: String(++n), tip: it.label, onClick: () => this.select(it.path) });
      }
      for (const d of Object.values(st.defects)) {
        if (d.resolved || d.sev !== 'finish' || !(d.known || d.symptomShown || d.cause === 'inicial')) continue;
        const top = d.slot.split('/')[0]; if (seen.has(top)) continue; seen.add(top);
        const o = this.car.parts[top]; if (!o) continue;
        out.push({ key: 'pend:' + top, obj: o, cls: 'seat', text: '•', tip: (SLOTS[top]?.name || top) + ': ' + (d.known ? d.label : d.symptom || 'acabamento'), onClick: () => this.select(d.slot) });
      }
    }
    return out;
  }
  updateMarkers() {
    const list = this.markerList(), host = document.getElementById('markers');
    const cam = this.cam.cam, W = window.innerWidth, H = window.innerHeight;
    const placed = [], minD = G.touch ? 38 : 30;
    const OFF = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2]];
    while (this.mkEls.length < list.length) { const e = document.createElement('button'); e.className = 'mk'; e.addEventListener('click', (ev) => { ev.stopPropagation(); e._cb?.(); }); host.appendChild(e); this.mkEls.push(e); }
    this.mkEls.forEach((e, i) => {
      const m = list[i];
      if (!m) { e.style.display = 'none'; return; }
      if (m.obj) { const b = new THREE.Box3().setFromObject(m.obj); b.getCenter(v3); }
      else { const fo = this.frameObj(m.frame); if (!fo) { e.style.display = 'none'; return; } fo.localToWorld(v3.set(m.p[0], m.p[1], m.p[2])); }
      const camDist = v3.distanceTo(cam.position);
      v3.project(cam);
      if (v3.z > 1 || v3.z < -1) { e.style.display = 'none'; return; }
      e.style.display = 'grid';
      let px = ((v3.x + 1) / 2) * W, py = ((1 - v3.y) / 2) * H;
      for (const [ox, oy] of OFF) { const qx = px + ox * minD, qy = py + oy * minD; if (!placed.some(([a, b]) => Math.hypot(a - qx, b - qy) < minD - 2)) { px = qx; py = qy; break; } }
      placed.push([px, py]);
      e.style.left = px + 'px'; e.style.top = py + 'px';
      const cls = 'mk ' + (m.cls || '') + (m.sel ? ' sel' : '') + (camDist > 14 ? ' far' : '');
      if (e.className !== cls) e.className = cls;
      if (e._key !== m.key || e._txt !== m.text + m.tip) { e.innerHTML = `${esc(m.text)}<span class="tip">${esc(m.tip || '')}</span>`; e.setAttribute('aria-label', m.tip || m.text); e._key = m.key; e._txt = m.text + m.tip; }
      e._cb = m.onClick;
    });
  }
  hideMarkers() { this.mkEls.forEach((e) => (e.style.display = 'none')); }

  // ---------- motor
  engineStart() { this.engine.on = true; this.engine.rpm = 300; this.engine.t = 0; G.audio.engine(true); G.audio.duck(0.45); }
  engineStop() { if (!this.engine.on) return; this.engine.on = false; G.audio.engine(false); G.audio.duck(1); }
}
export { animateWheels };
