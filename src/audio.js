// Áudio sintetizado (WebAudio): ferramentas, porta, motor, estrada, batidas e música leve.
// Nenhum arquivo externo. Cada evento pode gerar uma legenda (seção 40/41).
import { G } from './ctx.js';
import { clamp } from './util.js';

const CAP = {
  seat: 'clique de encaixe', noseat: 'contato parcial — a ponta não assenta', ratchet: 'catraca', torque: 'clique do torquímetro',
  clip: 'presilha solta', clipIn: 'presilha encaixa', connector: 'trava do conector', clunk: 'peça apoiada', lift: 'elevador hidráulico',
  liftLock: 'travas do elevador', air: 'ar comprimido', spin: 'balanceadora girando', doorOpen: 'porta abre', doorScrape: 'a borda raspa no paralama',
  doorBounce: 'o fecho volta', doorClose: 'porta fecha e trava', relay: 'clique', crank: 'motor de partida girando', start: 'o motor pega',
  stall: 'o motor apaga', crashMetal: 'batida: metal', crashPlastic: 'batida: plástico', crashGlass: 'batida: vidro e lente', scrape: 'raspada na lateral',
  horn: 'buzina', warning: 'alerta', gate: 'portão sobe', winch: 'guincho elétrico', platform: 'estalo da plataforma', cash: 'créditos recebidos',
  deny: 'ação bloqueada', spray: 'pistola de pintura', beep: 'bipe do instrumento', fan: 'ventoinha', drain: 'óleo escorrendo', pass: 'veículo passando',
};

export class AudioEngine {
  constructor() { this.ok = false; this.loops = {}; this.duckLevel = 1; this.musicOn = false; }

  init() {
    if (this.ok) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
    } catch (e) { return false; }
    const c = this.ctx;
    this.master = c.createGain(); this.master.connect(c.destination);
    this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -14; this.comp.ratio.value = 4; this.comp.connect(this.master);
    this.bus = {};
    for (const b of ['ui', 'engine', 'tools', 'ambient', 'music', 'alerts']) { const g = c.createGain(); g.connect(this.comp); this.bus[b] = g; }
    this.musicGain = c.createGain(); this.musicGain.connect(this.bus.music);
    const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    this.ok = true;
    this.applyVolumes(G.settings.audio);
    return true;
  }
  resume() { if (this.ok && this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); }
  applyVolumes(a) {
    if (!this.ok) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(a.master, t, 0.05);
    this.bus.ui.gain.setTargetAtTime(0.7, t, 0.05);
    this.bus.engine.gain.setTargetAtTime(a.engine, t, 0.05);
    this.bus.tools.gain.setTargetAtTime(a.tools, t, 0.05);
    this.bus.ambient.gain.setTargetAtTime(a.ambient, t, 0.05);
    this.bus.music.gain.setTargetAtTime(a.music * 0.55, t, 0.05);
    this.bus.alerts.gain.setTargetAtTime(a.alerts, t, 0.05);
  }
  get now() { return this.ctx.currentTime; }
  cap(name, txt) {
    if (!G.settings?.audio?.captions) return;
    const t = txt || CAP[name];
    if (t && G.ui.caption) G.ui.caption(t);
  }

  // --- primitivas
  tone(f, dur, { type = 'sine', vol = 0.3, bus = 'ui', delay = 0, slide = 0, attack = 0.005, q } = {}) {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, f * slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.bus[bus]); o.start(t); o.stop(t + dur + 0.05);
  }
  noise(dur, { vol = 0.3, bus = 'tools', delay = 0, type = 'bandpass', f = 1500, q = 1, slide = 0, attack = 0.004 } = {}) {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime + delay, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; s.loop = true; fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
    if (slide) fl.frequency.exponentialRampToValueAtTime(Math.max(40, f * slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(this.bus[bus]); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  // --- eventos nomeados
  play(name, o = {}) {
    this.cap(name, o.caption);
    if (!this.ok) return;
    const T = (f, d, x) => this.tone(f, d, x), N = (d, x) => this.noise(d, x);
    switch (name) {
      case 'click': T(1300, 0.05, { vol: 0.12, type: 'triangle' }); break;
      case 'hover': T(1800, 0.03, { vol: 0.04 }); break;
      case 'deny': T(220, 0.14, { type: 'square', vol: 0.09, bus: 'alerts' }); T(165, 0.18, { type: 'square', vol: 0.08, bus: 'alerts', delay: 0.1 }); break;
      case 'save': T(880, 0.06, { vol: 0.05 }); T(1320, 0.08, { vol: 0.05, delay: 0.05 }); break;
      case 'cash': [880, 1108, 1318, 1760].forEach((f, i) => T(f, 0.18, { type: 'triangle', vol: 0.12, bus: 'alerts', delay: i * 0.06 })); break;
      case 'toast': T(990, 0.09, { vol: 0.07, type: 'triangle' }); break;
      case 'seat': N(0.03, { f: 4000, q: 2, vol: 0.4 }); T(2400, 0.04, { vol: 0.12, bus: 'tools', type: 'square' }); break;
      case 'noseat': N(0.12, { f: 2600, q: 6, vol: 0.25, slide: 0.6 }); T(300, 0.1, { type: 'sawtooth', vol: 0.05, bus: 'tools' }); break;
      case 'ratchet': for (let i = 0; i < (o.n || 4); i++) N(0.018, { f: 5200, q: 3, vol: 0.35, delay: i * 0.055 }); break;
      case 'tick': N(0.012, { f: 4800, q: 4, vol: 0.18 }); break;
      case 'torque': N(0.04, { f: 3000, q: 1, vol: 0.6 }); T(1800, 0.05, { type: 'square', vol: 0.1, bus: 'tools' }); break;
      case 'clip': N(0.05, { f: 1800, q: 2, vol: 0.4 }); T(700, 0.05, { type: 'triangle', vol: 0.12, bus: 'tools', slide: 1.6 }); break;
      case 'clipIn': N(0.04, { f: 1400, q: 2, vol: 0.35 }); T(500, 0.06, { type: 'triangle', vol: 0.12, bus: 'tools', slide: 0.7 }); break;
      case 'connector': N(0.02, { f: 3500, q: 3, vol: 0.4 }); N(0.02, { f: 3000, q: 3, vol: 0.4, delay: 0.09 }); break;
      case 'clunk': T(90, 0.22, { vol: 0.5, bus: 'tools', slide: 0.6 }); N(0.12, { f: 400, q: 1, vol: 0.25 }); break;
      case 'lift': N(o.dur || 1.6, { type: 'lowpass', f: 300, vol: 0.18, attack: 0.2 }); T(70, o.dur || 1.6, { type: 'sawtooth', vol: 0.05, bus: 'tools', attack: 0.2 }); break;
      case 'liftLock': for (let i = 0; i < 4; i++) N(0.03, { f: 2200, q: 2, vol: 0.4, delay: i * 0.12 }); break;
      case 'air': N(o.dur || 0.8, { type: 'highpass', f: 2500, vol: 0.2, attack: 0.05 }); break;
      case 'spin': T(60, 2.2, { type: 'sawtooth', vol: 0.07, bus: 'tools', slide: 3, attack: 0.3 }); N(2.2, { type: 'lowpass', f: 600, vol: 0.12, attack: 0.3 }); break;
      case 'beep': T(2200, 0.08, { type: 'square', vol: 0.06, bus: 'tools' }); break;
      case 'spray': N(o.dur || 0.25, { type: 'highpass', f: 3500, vol: 0.12, attack: 0.02 }); break;
      case 'polish': N(o.dur || 0.3, { type: 'bandpass', f: 900, q: 0.7, vol: 0.12, attack: 0.03 }); break;
      case 'drain': N(1.4, { type: 'bandpass', f: 500, q: 0.5, vol: 0.12, attack: 0.2 }); break;
      case 'doorOpen': N(0.25, { f: 900, q: 4, vol: 0.12, slide: 1.4 }); N(0.06, { f: 2000, q: 3, vol: 0.25 }); break;
      case 'doorScrape': N(0.45, { f: 2600, q: 8, vol: 0.28, slide: 0.55 }); T(380, 0.4, { type: 'sawtooth', vol: 0.05, bus: 'tools', slide: 0.8 }); break;
      case 'doorBounce': T(110, 0.18, { vol: 0.4, bus: 'tools' }); N(0.1, { f: 1500, q: 3, vol: 0.3, delay: 0.05 }); N(0.08, { f: 900, q: 3, vol: 0.2, delay: 0.2 }); break;
      case 'doorClose': T(75, 0.25, { vol: 0.6, bus: 'tools', slide: 0.7 }); N(0.06, { f: 600, q: 1, vol: 0.4 }); N(0.025, { f: 3200, q: 4, vol: 0.3, delay: 0.04 }); break;
      case 'latch': N(0.025, { f: 3000, q: 4, vol: 0.35 }); break;
      case 'relay': N(0.03, { f: 3000, q: 1.5, vol: 0.6, bus: 'engine' }); T(140, 0.06, { type: 'square', vol: 0.12, bus: 'engine' }); break;
      case 'crank': for (let i = 0; i < (o.n || 8); i++) { T(55, 0.12, { type: 'sawtooth', vol: 0.22, bus: 'engine', delay: i * 0.13, slide: 1.3 }); N(0.1, { type: 'lowpass', f: 500, vol: 0.18, bus: 'engine', delay: i * 0.13 }); } break;
      case 'start': T(60, 0.7, { type: 'sawtooth', vol: 0.3, bus: 'engine', slide: 1.8, attack: 0.02 }); N(0.5, { type: 'lowpass', f: 700, vol: 0.3, bus: 'engine', slide: 1.5 }); break;
      case 'stall': T(48, 0.6, { type: 'sawtooth', vol: 0.2, bus: 'engine', slide: 0.5 }); break;
      case 'crashMetal': N(0.5, { type: 'lowpass', f: 1800, vol: 0.7 * (o.v || 1), bus: 'alerts', slide: 0.3 }); T(70, 0.35, { vol: 0.6 * (o.v || 1), bus: 'alerts', slide: 0.5 }); [1730, 2310, 3120].forEach((f, i) => T(f, 0.5, { type: 'triangle', vol: 0.05, bus: 'alerts', delay: 0.02 * i })); break;
      case 'crashPlastic': N(0.22, { f: 1300, q: 1.5, vol: 0.6 * (o.v || 1), bus: 'alerts' }); N(0.05, { f: 3000, q: 2, vol: 0.4, bus: 'alerts', delay: 0.06 }); break;
      case 'crashGlass': for (let i = 0; i < 7; i++) T(3000 + Math.random() * 3000, 0.25, { type: 'triangle', vol: 0.06, bus: 'alerts', delay: i * 0.035 }); N(0.2, { type: 'highpass', f: 5000, vol: 0.3, bus: 'alerts' }); break;
      case 'scrape': N(o.dur || 0.4, { f: 1800, q: 5, vol: 0.25, bus: 'alerts', slide: 0.8 }); break;
      case 'horn': T(415, 0.5, { type: 'square', vol: 0.08, bus: 'ambient' }); T(523, 0.5, { type: 'square', vol: 0.06, bus: 'ambient' }); break;
      case 'warning': T(1046, 0.16, { type: 'triangle', vol: 0.15, bus: 'alerts' }); T(784, 0.22, { type: 'triangle', vol: 0.15, bus: 'alerts', delay: 0.18 }); break;
      case 'blinker': N(0.015, { f: 2500, q: 5, vol: 0.12, bus: 'ambient' }); break;
      case 'pass': N(1.1, { f: 700, q: 0.8, vol: 0.25 * (o.v || 1), bus: 'ambient', slide: 0.45, attack: 0.4 }); break;
      case 'gate': N(2.2, { type: 'bandpass', f: 220, q: 1.2, vol: 0.25, bus: 'ambient', attack: 0.3 }); for (let i = 0; i < 10; i++) N(0.02, { f: 1600, q: 3, vol: 0.08, bus: 'ambient', delay: i * 0.2 }); break;
      case 'winch': T(95, 1.8, { type: 'sawtooth', vol: 0.06, bus: 'ambient', slide: 1.2, attack: 0.2 }); N(1.8, { type: 'bandpass', f: 800, q: 2, vol: 0.06, bus: 'ambient', attack: 0.2 }); break;
      case 'platform': T(85, 0.3, { vol: 0.5, bus: 'ambient' }); N(0.06, { f: 2400, q: 2, vol: 0.4, bus: 'ambient' }); break;
      case 'fan': N(1.5, { type: 'bandpass', f: 300, q: 0.6, vol: 0.2, bus: 'engine', attack: 0.3 }); break;
      case 'jingle': [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => T(f, 0.32, { type: 'triangle', vol: 0.12, bus: 'music', delay: i * 0.12 })); break;
      case 'approved': [659, 880, 1318].forEach((f, i) => T(f, 0.25, { type: 'triangle', vol: 0.12, bus: 'alerts', delay: i * 0.09 })); break;
      default: break;
    }
  }

  // --- motor contínuo
  engine(on) {
    if (!this.ok) return;
    const c = this.ctx;
    if (on && !this.loops.engine) {
      const out = c.createGain(); out.gain.value = 0.0001; out.connect(this.bus.engine);
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600; lp.Q.value = 2; lp.connect(out);
      const o1 = c.createOscillator(), o2 = c.createOscillator(), o3 = c.createOscillator();
      o1.type = 'sawtooth'; o2.type = 'square'; o3.type = 'sawtooth';
      const g1 = c.createGain(), g2 = c.createGain(), g3 = c.createGain(); g1.gain.value = 0.35; g2.gain.value = 0.12; g3.gain.value = 0.18;
      o1.connect(g1).connect(lp); o2.connect(g2).connect(lp); o3.connect(g3).connect(lp);
      const n = c.createBufferSource(); n.buffer = this.noiseBuf; n.loop = true; const nf = c.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 180; nf.Q.value = 0.8;
      const ng = c.createGain(); ng.gain.value = 0.25; n.connect(nf).connect(ng).connect(lp);
      const turbo = c.createOscillator(); turbo.type = 'sine'; const tg = c.createGain(); tg.gain.value = 0; turbo.connect(tg).connect(this.bus.engine);
      [o1, o2, o3, n, turbo].forEach((x) => x.start());
      out.gain.setTargetAtTime(0.32, c.currentTime, 0.2);
      this.loops.engine = { out, lp, o1, o2, o3, n, nf, turbo, tg };
      this.engineSet(850, 0.1);
    } else if (!on && this.loops.engine) {
      const e = this.loops.engine; delete this.loops.engine;
      e.out.gain.setTargetAtTime(0.0001, c.currentTime, 0.15);
      setTimeout(() => { [e.o1, e.o2, e.o3, e.n, e.turbo].forEach((x) => { try { x.stop(); } catch (er) { /* já parado */ } }); }, 900);
    }
  }
  engineSet(rpm, load = 0.3, boost = 0) {
    const e = this.loops.engine; if (!e) return;
    const t = this.ctx.currentTime, f = Math.max(14, rpm / 30);
    e.o1.frequency.setTargetAtTime(f * 2, t, 0.05); e.o2.frequency.setTargetAtTime(f * 1.005, t, 0.05); e.o3.frequency.setTargetAtTime(f * 3.01, t, 0.05);
    e.nf.frequency.setTargetAtTime(120 + rpm * 0.05, t, 0.05);
    e.lp.frequency.setTargetAtTime(380 + rpm * 0.22 + load * 900, t, 0.06);
    e.out.gain.setTargetAtTime(0.18 + load * 0.22 + rpm / 40000, t, 0.08);
    e.turbo.frequency.setTargetAtTime(1800 + rpm * 0.9, t, 0.1);
    e.tg.gain.setTargetAtTime(boost * 0.025, t, 0.15);
  }

  // --- ruído de estrada e vento
  road(on) {
    if (!this.ok) return;
    const c = this.ctx;
    if (on && !this.loops.road) {
      const n = c.createBufferSource(); n.buffer = this.noiseBuf; n.loop = true;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 300;
      const g = c.createGain(); g.gain.value = 0.0001;
      n.connect(f).connect(g).connect(this.bus.ambient); n.start();
      const s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
      const sf = c.createBiquadFilter(); sf.type = 'bandpass'; sf.frequency.value = 2200; sf.Q.value = 6;
      const sg = c.createGain(); sg.gain.value = 0; s.connect(sf).connect(sg).connect(this.bus.alerts); s.start();
      this.loops.road = { n, f, g, s, sg, sf };
    } else if (!on && this.loops.road) {
      const r = this.loops.road; delete this.loops.road;
      r.g.gain.setTargetAtTime(0.0001, c.currentTime, 0.1); r.sg.gain.setTargetAtTime(0, c.currentTime, 0.05);
      setTimeout(() => { try { r.n.stop(); r.s.stop(); } catch (e) { /* ok */ } }, 500);
    }
  }
  roadSet(speed, scrape = 0) {
    const r = this.loops.road; if (!r) return;
    const t = this.ctx.currentTime, v = clamp(speed / 50, 0, 1.2);
    r.f.frequency.setTargetAtTime(200 + v * 1600, t, 0.1);
    r.g.gain.setTargetAtTime(0.02 + v * 0.22, t, 0.1);
    r.sg.gain.setTargetAtTime(scrape * 0.25, t, 0.04);
  }

  // --- música instrumental leve (gerada)
  music(theme) {
    if (!this.ok) return;
    this.theme = theme;
    if (!theme) { this.musicOn = false; this.musicGain.gain.setTargetAtTime(0.0001, this.now, 0.4); return; }
    this.musicGain.gain.setTargetAtTime(this.duckLevel, this.now, 0.5);
    if (this.musicOn) return;
    this.musicOn = true; this.step = 0; this.nextT = this.now + 0.1;
    const tick = () => {
      if (!this.musicOn) return;
      const spb = 60 / (this.theme === 'rodovia' ? 104 : 88) / 2; // colcheias
      while (this.nextT < this.now + 0.15) { this.musicStep(this.step++, this.nextT, spb); this.nextT += spb; }
      setTimeout(tick, 40);
    };
    tick();
  }
  duck(level) { this.duckLevel = level; if (this.ok && this.musicOn) this.musicGain.gain.setTargetAtTime(level, this.now, 0.3); }
  musicStep(i, t, spb) {
    const c = this.ctx;
    const prog = this.theme === 'rodovia'
      ? [[57, 60, 64, 67], [53, 57, 60, 64], [48, 52, 55, 59], [55, 59, 62, 65]]
      : [[57, 60, 64, 67], [50, 53, 57, 60], [55, 59, 62, 65], [48, 52, 55, 59]];
    const bar = Math.floor(i / 8) % 4, s = i % 8, ch = prog[bar];
    const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
    const note = (m, dur, type, vol, at) => {
      const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = mtof(m);
      g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      o.connect(g); g.connect(this.musicGain); o.start(at); o.stop(at + dur + 0.05);
    };
    const arp = [0, 1, 2, 3, 2, 1, 2, 3];
    note(ch[arp[s]] + 12, spb * 1.6, 'triangle', 0.05, t);
    if (s === 0 || s === 4) note(ch[0] - 12, spb * 3.6, 'sine', 0.09, t);
    if (s === 0) ch.forEach((m) => note(m, spb * 7.5, 'sine', 0.018, t));
    if (this.theme === 'rodovia' && (s === 2 || s === 6)) { const n = c.createBufferSource(); n.buffer = this.noiseBuf; const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000; const g = c.createGain(); g.gain.setValueAtTime(0.025, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05); n.connect(f).connect(g).connect(this.musicGain); n.start(t, Math.random()); n.stop(t + 0.06); }
  }
}
