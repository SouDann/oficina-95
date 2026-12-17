// Onde a batida acertou (seção 36): região, lado, direção e velocidade relativa. Chapa amassa, plástico
// clareia e solta abas, lente trinca. Peça solta conserva a velocidade e sai da cena; o carro mantém o encaixe vazio.
// Nunca retirar vida global do carro de forma aleatória.
import { G } from '../ctx.js';
import { SLOTS, PANEL_NAMES, adj } from '../data/parts.js';
import { instOf } from '../state.js';
import { newDefect } from '../workshop/logic.js';
import { rng, clamp } from '../util.js';

const R = rng(Date.now() & 0xffffff);
const S = () => G.state;
G.debug.impact = (o) => applyImpact(o);
const REGION_TXT = { frente: 'frente central', canto_e: 'canto dianteiro esquerdo', canto_d: 'canto dianteiro direito', lateral_e: 'lateral esquerda', lateral_d: 'lateral direita', roda_e: 'roda esquerda', roda_d: 'roda direita', traseira: 'traseira', traseira_e: 'canto traseiro esquerdo', traseira_d: 'canto traseiro direito' };
export const regionText = (r) => REGION_TXT[r] || r;

function defectOn(slot, type, label, sev, extra = {}) {
  const st = S();
  const ex = Object.values(st.defects).find((d) => !d.resolved && d.slot === slot && d.type === type && d.cause === 'colisão');
  if (ex) { ex.hits = (ex.hits || 1) + 1; if (sev === 'block') ex.sev = 'block'; return ex; }
  return newDefect(slot, type, label, sev, 'colisão', { visible: extra.visible !== false, ...extra });
}
function mark(panel, type, u, v, size) {
  const st = S(); const p = st.car.paint[panel] = st.car.paint[panel] || { marks: [], fade: 0 };
  p.marks.push({ type, u: clamp(u, 0.05, 0.95), v: clamp(v, 0.1, 0.9), size: clamp(size, 0.2, 1), seed: R.int(1, 9999) });
  if (p.marks.length > 14) p.marks.splice(0, p.marks.length - 14);
}
const nm = (slot) => SLOTS[slot]?.name || PANEL_NAMES[slot] || slot;

// painel lateral pela posição longitudinal do contato (x no carro)
function sidePanel(x, side) {
  const s = side === 'R' ? 'R' : 'L';
  if (x > 0.85) return 'fender_' + s;
  if (x > -0.3) return 'door_F' + s;
  if (x > -1.07) return 'door_R' + s;
  return 'quarter_' + s;
}

// aplica um impacto: devolve { events: [...], fly: [slots], critical: string|null }
export function applyImpact({ region, side, x = 0, vrel, sliding = false }) {
  const st = S(), car = st.car, out = { events: [], fly: [], critical: null, materials: new Set() };
  const v = Math.abs(vrel);
  const ev = (txt) => out.events.push(txt);
  if (region === 'frente') {
    out.materials.add('plastic');
    mark('bumper_F', 'scratch', R.range(0.3, 0.7), 0.6, v / 30);
    defectOn('bumper_F', 'scratch', 'Riscos no para-choque dianteiro', 'finish');
    if (v >= 22) { car.hang.bumper_F = Math.min(1, (car.hang.bumper_F || 0) + v / 70); defectOn('bumper_F', 'hanging', 'Capa do para-choque dianteiro solta (abas rompidas)', 'block'); ev('Abas da capa do para-choque romperam.'); }
    if (v >= 25 && instOf('grille')) { defectOn('grille', 'broken', 'Grade frontal quebrada', 'finish'); ev('Grade quebrada.'); }
    if (v >= 30) { out.materials.add('metal'); mark('hood', 'dent', R.range(0.6, 0.9), 0.5, v / 50); defectOn('hood', 'dent', 'Capô amassado na frente', 'finish'); }
    if (v >= 40 && instOf('radiator')) { car.leaks.radiator = true; defectOn('radiator', 'leak', 'Radiador perdeu estanqueidade', 'func', { visible: false, symptom: 'A temperatura sobe e o reservatório baixa.' }); ev('O impacto alcançou o conjunto atrás da capa.'); }
    for (const h of ['headlight_L', 'headlight_R']) if (v >= 34 && instOf(h)) { const lp = car.lamps[h] = car.lamps[h] || {}; lp.aim = { v: R.range(1.5, 4), h: R.range(-3, 3) }; lp.beamOff = true; defectOn(h, 'beam', `Facho do ${nm(h).toLowerCase()} deslocado`, 'func'); }
    if (v >= 55 && car.hang.bumper_F >= 1 && instOf('bumper_F')) { out.fly.push('bumper_F'); }
    if (v >= 68) out.critical = 'Impacto frontal forte: radiador e suportes comprometidos. Imobilização.';
  } else if (region === 'canto_e' || region === 'canto_d') {
    const s = region === 'canto_d' ? 'R' : 'L', hl = 'headlight_' + s, fd = 'fender_' + s, wh = 'wheel_F' + s;
    out.materials.add('plastic'); out.materials.add('glass');
    mark('bumper_F', 'scratch', s === 'R' ? 0.85 : 0.15, 0.6, v / 25); defectOn('bumper_F', 'scratch', 'Riscos no para-choque dianteiro', 'finish');
    mark(fd, v >= 15 ? 'dent' : 'scratch', 0.75, 0.55, v / 40); defectOn(fd, v >= 15 ? 'dent' : 'scratch', `${nm(fd)} ${adj(fd, v >= 15 ? 'amassad' : 'riscad')}`, 'finish');
    if (instOf(hl)) {
      const lp = car.lamps[hl] = car.lamps[hl] || {};
      if (v >= 26) { lp.broken = true; defectOn(hl, 'broken', `${nm(hl)} ${adj(hl, 'quebrad')} (lente e abas)`, 'block'); ev('Uma aba quebrou e a lente trincou.'); }
      else if (v >= 9) { lp.aim = { v: R.range(1, 3), h: (s === 'R' ? 1 : -1) * R.range(1.5, 3.5) }; lp.beamOff = true; defectOn(hl, 'beam', `Facho do ${nm(hl).toLowerCase()} deslocado`, 'func'); ev('Uma aba do farol quebrou e o facho mudou.'); }
    }
    if (v >= 30) { car.geom.toe = clamp(car.geom.toe + (s === 'R' ? 1 : -1) * R.range(1.6, 3), -6, 6); defectOn(wh, 'toe', 'Direção desviada (convergência fora)', 'func', { visible: false, symptom: 'O carro puxa para um lado.' }); }
    if (v >= 40) { const w = instOf(wh), t = w && w.children.tire && st.inst[w.children.tire]; if (t) { t.cond = Math.max(0, t.cond - 45); t.flags.cut = true; defectOn(wh + '/tire', 'cut', `Pneu ${nm(wh).replace('Roda ', '')} raspou e cortou`, 'block'); } }
    if (v >= 62) out.critical = 'Roda dianteira travada pelo impacto. Imobilização.';
  } else if (region === 'lateral_e' || region === 'lateral_d') {
    const s = region === 'lateral_d' ? 'R' : 'L';
    out.materials.add('metal');
    const panel = sidePanel(x, s);
    mark(panel, sliding ? 'scratch' : v >= 14 ? 'dent' : 'scratch', R.range(0.2, 0.8), R.range(0.3, 0.6), sliding ? 0.6 : v / 35);
    defectOn(panel, sliding || v < 14 ? 'scratch' : 'dent', `${nm(panel)} ${adj(panel, sliding || v < 14 ? 'riscad' : 'amassad')}`, 'finish');
    if (x > 0.2 && x < 0.9 && v >= 18 && instOf('mirror_' + s)) { out.fly.push('mirror_' + s); out.materials.add('glass'); ev('O retrovisor se soltou.'); }
    if (v >= 45) out.critical = 'Impacto lateral forte. Imobilização.';
  } else if (region === 'roda_e' || region === 'roda_d') {
    const s = region === 'roda_d' ? 'R' : 'L', wh = (x > 0 ? 'wheel_F' : 'wheel_R') + s;
    out.materials.add('metal');
    const w = instOf(wh);
    if (w && v >= 22) { const t = w.children.tire && st.inst[w.children.tire]; if (t) { t.cond = Math.max(0, t.cond - (v >= 35 ? 60 : 30)); t.flags.cut = true; defectOn(wh + '/tire', 'cut', `Pneu ${nm(wh).replace('Roda ', '')} danificado`, 'block'); } }
    if (w && v >= 32) { w.flags.bent = true; defectOn(wh, 'rim', `Aro ${nm(wh).replace('Roda ', '').toLowerCase()} empenado`, 'block', { visible: false, symptom: 'Depois da batida começou a vibrar.' }); }
    if (x > 0 && v >= 25) { car.geom.toe = clamp(car.geom.toe + (s === 'R' ? 1 : -1) * R.range(1.5, 2.5), -6, 6); defectOn('wheel_F' + s, 'toe', 'Direção desviada (convergência fora)', 'func', { visible: false, symptom: 'O carro puxa para um lado.' }); }
    if (v >= 50) out.critical = 'Roda impossibilitada de rodar. Imobilização.';
  } else if (region.startsWith('traseira')) {
    out.materials.add('plastic');
    const s = region === 'traseira_d' ? 'R' : region === 'traseira_e' ? 'L' : (R() < 0.5 ? 'L' : 'R');
    mark('bumper_R', 'scratch', s === 'R' ? 0.8 : 0.2, 0.6, v / 25); defectOn('bumper_R', 'scratch', 'Riscos no para-choque traseiro', 'finish');
    if (v >= 18 && instOf('taillight_' + s)) { (car.lamps['taillight_' + s] = car.lamps['taillight_' + s] || {}).broken = true; out.materials.add('glass'); defectOn('taillight_' + s, 'broken', `${nm('taillight_' + s)} quebrada`, 'block'); ev('Lanterna quebrada: falha de sinalização.'); }
    if (v >= 24) { car.hang.bumper_R = Math.min(1, (car.hang.bumper_R || 0) + v / 70); defectOn('bumper_R', 'hanging', 'Capa do para-choque traseiro solta', 'block'); }
    if (v >= 30) { mark('tailgate', 'dent', 0.5, 0.3, v / 45); defectOn('tailgate', 'dent', 'Tampa traseira amassada (fecho deslocado)', 'finish'); out.materials.add('metal'); }
    if (v >= 30 && instOf('exhaust')) { car.hang.exhaust = 1; defectOn('exhaust', 'loose', 'Escape solto (coxim rompido)', 'func', { symptom: 'Ruído de escape batendo embaixo.' }); }
  }
  return out;
}

// raspada na defensa: acumula riscos ao longo da lateral
export function applyScrape(side, metres, lateralKmh) {
  const s = side === 'R' ? 'R' : 'L';
  const panels = ['fender_' + s, 'door_F' + s, 'door_R' + s, 'quarter_' + s];
  const n = Math.min(4, 1 + Math.floor(metres / 6));
  for (let i = 0; i < n; i++) { mark(panels[i], lateralKmh > 14 && i === 1 ? 'dent' : 'scratch', R.range(0.2, 0.8), 0.45, 0.4 + metres / 40); defectOn(panels[i], 'scratch', `${nm(panels[i])} ${adj(panels[i], 'riscad')} na defensa`, 'finish'); }
  const out = { events: [`Raspada comprida na ${s === 'R' ? 'lateral direita' : 'lateral esquerda'} (${Math.round(metres)} m).`], fly: [] };
  if (lateralKmh > 22 && instOf('mirror_' + s)) out.fly.push('mirror_' + s);
  return out;
}

// remove do carro a peça que se soltou: o encaixe fica vazio e a oficina recebe a pendência
export function detach(slot) {
  const st = S(); const id = st.car.slots[slot]; if (!id) return;
  st.inst[id].loc = 'perdida'; st.car.slots[slot] = null;
  if (slot.startsWith('bumper')) st.car.hang[slot] = 0;
  newDefect(slot, 'detached', `${nm(slot)} se soltou na rodovia`, 'block', 'colisão', { known: true, visible: true });
}
