// Multímetro operável (seção 15), testador de bateria e teste geral pela chave (seções 19 e 26).
import { G } from '../ctx.js';
import { TEST_POINTS } from '../data/parts.js';
import { instOf, save } from '../state.js';
import { S, addEvidence, serviceOf } from './logic.js';
import { circuit, capacityTest, keyCheck, prexit } from './checks.js';
import { record, refresh, needTool, safetyStop, checkServices } from './panel.js';
import { openWin, closeWin, toast, isLayer } from '../screens/layers.js';
import { esc, fmt, $, el, wait } from '../util.js';

const M = { fn: 'vdc', black: null, red: null, active: 'red', key: false, crank: false, lights: false, el: null };
export const meterState = M;

export function initMeter() {
  G.ui.meterOpen = openMeter;
  G.ui.probe = placeProbe;
  G.ui.batTest = batTest;
  G.ui.charge = charge;
  G.ui.keyTest = keyTest;
}

function readValue() {
  const ws = G.ws;
  if (M.fn === 'off') return { txt: 'OFF', unit: '' };
  if (M.jackRed !== (M.fn === 'adc' ? 'A' : 'VΩ') || M.jackBlack !== 'COM') return { txt: '— —', unit: unit(), warn: 'Cabos fora dos bornes da função escolhida.' };
  if (!ws.probes.red || !ws.probes.black) return { txt: '0.00', unit: unit() };
  const c = circuit({ key: M.key, crank: M.crank, lights: M.lights || ws.lights });
  const a = c.V[ws.probes.red], b = c.V[ws.probes.black];
  if (M.fn === 'vdc') {
    if (a === undefined || b === undefined || Number.isNaN(a) || Number.isNaN(b)) return { txt: (Math.random() * 0.3).toFixed(2), unit: 'V', unstable: true };
    const v = a - b; return { v, txt: fmt(v, 2), unit: 'V' };
  }
  if (M.fn === 'ohm' || M.fn === 'cont') {
    if (c.connected) return { blocked: true };
    const pair = [ws.probes.red, ws.probes.black].sort().join('-');
    const R = { 'Bp-ST': 0.1, 'Bn-EG': 0.1, 'Bn-CH': 0.1, 'CH-EG': 0.1 }[pair];
    if (R === undefined) return { txt: 'OL', unit: 'Ω' };
    return { v: R, txt: fmt(R, 1), unit: 'Ω', beep: M.fn === 'cont' };
  }
  if (M.fn === 'adc') return { blocked: 'curr' };
  return { txt: '0.0', unit: 'V~' };
}
const unit = () => ({ vdc: 'V⎓', ohm: 'Ω', cont: '•))', adc: 'A⎓', vac: 'V~', off: '' }[M.fn]);

export function openMeter() {
  if (isLayer('meter')) return;
  M.jackRed = M.jackRed || null; M.jackBlack = M.jackBlack || null;
  const L = openWin({
    id: 'meter', title: 'Multímetro', cls: 'narrow', clear: true, dock: 'left',
    body: () => {
      const r = readValue(), ws = G.ws;
      const pt = (id) => (id ? esc(id) : '—');
      return `<div class="meter" style="position:static;width:auto">
        <div class="lcd ${r.unstable ? 'unst' : ''}">${r.blocked ? 'BLOQ' : r.txt}<small>${esc(r.unit || '')}</small></div>
        <div class="modes">${[['off', 'OFF'], ['vdc', 'V⎓'], ['vac', 'V~'], ['ohm', 'Ω'], ['cont', '•))'], ['adc', 'A⎓']].map(([k, t]) => `<button class="${M.fn === k ? 'on' : ''}" data-act="fn" data-arg="${k}">${t}</button>`).join('')}</div>
        <div class="jacks">
          <button class="jack r ${M.jackRed === 'A' ? 'plugged-r' : ''}" data-act="jack" data-arg="A"><i></i>10A</button>
          <button class="jack b ${M.jackBlack === 'COM' ? 'plugged-b' : ''}" data-act="jack" data-arg="COM"><i></i>COM</button>
          <button class="jack r ${M.jackRed === 'VΩ' ? 'plugged-r' : ''}" data-act="jack" data-arg="VΩ"><i></i>VΩ</button>
        </div></div>
        ${r.warn ? `<p class="why">${esc(r.warn)}</p>` : ''}
        ${r.unstable ? '<p class="why">Contato instável ou ponto sem referência: leitura flutuando.</p>' : ''}
        <div class="score" style="margin-top:8px"><span><b style="color:var(--red)">●</b> Ponta vermelha</span><b class="mono">${pt(ws.probes.red)}</b><span><b>●</b> Ponta preta</span><b class="mono">${pt(ws.probes.black)}</b></div>
        <div class="acts"><button class="btn sm ${ws.probes.active === 'red' ? 'sel' : ''}" data-act="active" data-arg="red">Mover vermelha</button><button class="btn sm ${ws.probes.active === 'black' ? 'sel' : ''}" data-act="active" data-arg="black">Mover preta</button><button class="btn sm" data-act="swap">Inverter pontas</button></div>
        <div class="lbl">Condição</div>
        <div class="acts"><button class="btn sm ${M.key ? 'sel' : ''}" data-act="key">Chave ${M.key ? 'ligada' : 'desligada'}</button><button class="btn sm" data-act="crank" id="crankBtn">Partida (segurar)</button><button class="btn sm ${M.lights || ws.lights ? 'sel' : ''}" data-act="lights">Faróis ${M.lights || ws.lights ? 'ligados' : 'desligados'}</button></div>
        ${G.ws.engine.on ? '<p class="why" style="color:var(--cyan)">Motor funcionando: alternador carregando.</p>' : ''}
        ${M.lastCrank != null ? `<p class="dim" style="font-size:.8rem">Mínimo durante a última partida: <b class="mono">${fmt(M.lastCrank, 2)} V</b></p>` : ''}`;
    },
    foot: () => `<button class="btn" data-act="done">Guardar o multímetro</button><button class="btn primary" data-act="rec">Registrar leitura</button>`,
    onAct: (a, e) => {
      const ws = G.ws;
      if (a === 'fn') { M.fn = e.dataset.arg; G.audio.play('tick'); }
      if (a === 'jack') { const j = e.dataset.arg; if (j === 'COM') M.jackBlack = M.jackBlack ? null : 'COM'; else M.jackRed = M.jackRed === j ? null : j; G.audio.play('connector'); }
      if (a === 'active') ws.probes.active = e.dataset.arg;
      if (a === 'swap') { [ws.probes.red, ws.probes.black] = [ws.probes.black, ws.probes.red]; }
      if (a === 'key') M.key = !M.key;
      if (a === 'lights') { ws.lights = !ws.lights; M.lights = ws.lights; }
      if (a === 'crank') return crankHold();
      if (a === 'rec') return registerReading();
      if (a === 'done') { closeWin('meter'); ws.setMode(null); return; }
      checkBlocks(); L.render(); refresh();
    },
    onClose: () => { if (G.ws.mode === 'meter') G.ws.setMode(null); },
  });
  M.L = L;
  clearInterval(M.timer);
  M.timer = setInterval(() => { if (!isLayer('meter')) { clearInterval(M.timer); return; } const lcd = L.win.querySelector('.lcd'); if (lcd) { const r = readValue(); lcd.innerHTML = `${r.blocked ? 'BLOQ' : r.txt}<small>${esc(r.unit || '')}</small>`; lcd.classList.toggle('unst', !!r.unstable); } }, 250);
}
function checkBlocks() {
  const r = readValue();
  if (r.blocked === true) { safetyStop('Medição de resistência e continuidade exige o trecho desenergizado e isolado. O estado da chave sozinho não comprova isolamento: solte o negativo da bateria conforme a ficha.', 'battery'); M.fn = 'vdc'; }
  if (r.blocked === 'curr' && G.ws.probes.red && G.ws.probes.black && M.jackRed === 'A') { safetyStop('Entrada de corrente ligada entre os polos da fonte: seria um curto-circuito. Treine corrente no circuito protegido da bancada ou use o alicate de corrente.', 'battery'); G.ws.probes.black = null; }
}
function placeProbe(id) {
  const ws = G.ws; const which = ws.probes.active;
  ws.probes[which] = id; G.audio.play('tick');
  if (G.settings.workshop.fixProbe && which === 'red' && !ws.probes.black) ws.probes.active = 'black';
  checkBlocks(); M.L?.render(); refresh();
}
async function crankHold() {
  const ws = G.ws; if (M.cranking) return;
  M.cranking = true; M.key = true;
  const c0 = circuit({ key: true, crank: true });
  G.audio.play('relay');
  if (c0.canCrank && !ws.engine.on) G.audio.play('crank', { n: 6 });
  M.crank = true; M.L?.render();
  const r = readValue();
  if (ws.probes.red && ws.probes.black && r.v != null) M.lastCrank = r.v;
  M.crankRead = r; M.crankPair = [ws.probes.red, ws.probes.black];
  await wait(900);
  M.crank = false; M.cranking = false; M.L?.render();
  if (!c0.canCrank) toast('Só um clique. As luzes enfraquecem.', 'am');
}
function registerReading() {
  const ws = G.ws, st = S();
  const cr = M.crankRead && M.crankPair?.[0] === ws.probes.red && M.crankPair?.[1] === ws.probes.black ? M.crankRead : null;
  const r = cr || readValue();
  if (r.unstable || r.txt === '— —' || r.blocked || !ws.probes.red || !ws.probes.black) { G.audio.play('deny'); toast('Leitura recusada: contato instável, pontas soltas ou função sem bornes certos.', 'am'); return; }
  const pair = ws.probes.red + '→' + ws.probes.black;
  const cond = cr ? 'durante a partida' : ws.engine.on ? 'motor funcionando' + (ws.lights ? ', faróis ligados' : '') : M.key ? 'chave ligada' : 'chave desligada, sem carga';
  const label = `${M.fn === 'vdc' ? 'Tensão' : 'Resistência'} ${TEST_POINTS[ws.probes.red].name} → ${TEST_POINTS[ws.probes.black].name}`;
  const kindOf = () => {
    const p = [ws.probes.red, ws.probes.black].sort().join('-');
    if (M.fn !== 'vdc') return 'res';
    if (p === 'Bn-Bp' && ws.engine.on && ws.lights) return 'charge';
    if (p === 'Bn-Bp' && cr) return 'load';
    if (p === 'Bn-Bp' && !M.key && !ws.engine.on) return 'rest';
    if (cr && (p === 'Bp-ST' || p === 'Bn-EG' || p === 'Bn-CH' || p === 'ALT-Bp')) return 'drop';
    return 'volt';
  };
  const kind = kindOf();
  record('battery', kind, label, `${r.txt} ${r.unit}`, cond, { pair });
  if (['rest', 'load', 'drop'].includes(kind)) addEvidence('battery', kind, r.v);
  if (kind === 'charge') toast(`Sistema de carga: ${r.txt} V nos polos com consumidores ligados. ${r.v > 13.5 ? 'Aprovado.' : 'Abaixo do esperado.'}`, r.v > 13.5 ? '' : 'am');
  else toast(`Registrado: ${esc(label)} = <b>${esc(r.txt)} ${esc(r.unit)}</b> (${esc(cond)}).`, '');
  if (kind === 'load') { for (const d of Object.values(st.defects)) if (d.slot === 'battery' && !d.resolved && r.v < 9) d.known = true; }
  if (cr) M.crankRead = null; // a leitura da partida vale uma vez; a próxima volta a ser a leitura ao vivo
  G.audio.play('beep');
  save('medição'); refresh(); M.L?.render();
}

async function batTest() {
  if (!needTool('testador_bat')) return;
  const b = instOf('battery'); if (!b) { toast('Sem bateria no suporte.', 'am'); return; }
  G.audio.play('connector'); await wait(400); G.audio.play('beep');
  const r = capacityTest();
  record('battery', 'cap', 'Teste de capacidade', `${fmt(r.v, 1)} V · ${r.cca} A · ${r.verdict}`, 'garras nos polos');
  addEvidence('battery', 'load', r.cca); addEvidence('battery', 'cap', r.cca);
  if (r.verdict === 'REPROVADA') for (const d of Object.values(S().defects)) if (d.slot === 'battery' && !d.resolved) d.known = true;
  openWin({ id: 'battest', title: 'Testador de bateria', cls: 'narrow', body: `<div class="meter" style="position:static;width:auto;border-color:var(--cyan)"><div class="lcd" style="font-size:1.4rem">${r.verdict}</div></div><p>${esc(r.txt)}</p><p class="dim" style="font-size:.82rem">Valores de simulação. Tensão em repouso mede carga; o teste sob carga mede capacidade.</p>`, foot: '<button class="btn primary" data-act="close">Registrar</button>' });
  save('medição'); refresh();
}
async function charge() {
  const b = instOf('battery'); if (!b) return;
  if (b.links.pos !== 'out' || b.links.neg !== 'out') { toast('Desconecte a bateria para recarregar na bancada (negativo primeiro).', 'am'); return; }
  G.audio.play('connector'); toast('Carregador ligado. Avançando o tempo…', ''); await wait(1200);
  b.meta.charge = 1; G.audio.play('beep');
  toast('Carga completa: 12,6 V em repouso. Teste a capacidade de novo antes de concluir.', '', 6000);
  save('recarga'); refresh();
}

// ---------- teste geral pela chave
function dashSVG(rpm, o = {}) {
  const P = (r, d) => [Math.cos((d * Math.PI) / 180) * r, Math.sin((d * Math.PI) / 180) * r];
  let s = '';
  for (let i = 0; i <= 8; i++) { const d = -225 + 270 * (i / 8); const [x1, y1] = P(46, d), [x2, y2] = P(56, d); s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${i >= 7 ? '#f0506e' : '#3fe0c5'}" stroke-width="3"/>`; const [tx, ty] = P(36, d); s += `<text x="${tx}" y="${ty + 3}" fill="#e8eef3" font-size="9" font-family="JetBrains Mono" text-anchor="middle">${i}</text>`; }
  const nd = -225 + 270 * Math.min(1, rpm / 8000); const [nx, ny] = P(50, nd);
  s += `<line x1="0" y1="0" x2="${nx}" y2="${ny}" stroke="#f0506e" stroke-width="3" stroke-linecap="round"/><circle r="4" fill="#fff"/>`;
  const lamp = (x, on, col, t) => `<g transform="translate(${x},70)"><rect x="-13" y="-8" width="26" height="16" rx="3" fill="${on ? col : '#1b2733'}" opacity="${on ? 1 : 0.6}"/><text y="4" font-size="8" text-anchor="middle" fill="${on ? '#111' : '#5b7183'}" font-family="JetBrains Mono" font-weight="800">${t}</text></g>`;
  s += lamp(-44, o.bat, '#ff5b68', 'BAT') + lamp(-14, o.oil, '#ff5b68', 'ÓLEO') + lamp(16, o.chk, '#f2c14e', 'MOT') + lamp(46, o.temp, '#ff5b68', 'TEMP');
  return `<svg viewBox="-80 -70 160 150" width="260" height="240" style="opacity:${o.dim ?? 1}">${s}</svg>`;
}
export async function keyTest() {
  const ws = G.ws, st = S();
  if (isLayer('key')) return;
  ws.engineStop();
  const res = keyCheck();
  st.flags.keyTried = true;
  const L = openWin({
    static: true, id: 'key', title: 'Teste geral pela chave', cls: 'mid', clear: true,
    body: `<div class="row" style="justify-content:center"><div id="dash">${dashSVG(0, { dim: 0.4 })}</div></div><div id="keyres"><p class="dim">Girando a chave…</p></div>`,
    foot: '<button class="btn" data-act="close">Fechar</button>',
    onAct: (a, e) => {
      if (a === 'elec') { closeWin('key'); st.car.hoodOpen = true; ws.select('battery'); }
      if (a === 'why') { closeWin('key'); G.ui.guide('M01'); }
      if (a === 'stop') { ws.engineStop(); closeWin('key'); refresh(); }
      if (a === 'keep') { closeWin('key'); toast('Motor em marcha lenta. Meça a carga nos polos com os faróis ligados.', ''); refresh(); }
      if (a === 'pend') { closeWin('key'); const p = prexit(); const it = p.groups.flatMap((g) => g.items)[0]; if (it) G.ui.goto(it.path); }
    },
    onClose: () => { if (ws.engine.on && !ws.keepRunning) { /* mantém funcionando até desligar */ } },
  });
  const dash = () => L.win.querySelector('#dash'), out = () => L.win.querySelector('#keyres');
  if (res.prepBlock) {
    G.audio.play('deny');
    out().innerHTML = `<div class="callout"><b>▲ Acionamento impedido.</b><br>${res.prepBlock.map(esc).join('<br>')}</div>`;
    return;
  }
  await wait(350);
  if (res.panel === 'silêncio') { out().innerHTML = '<p><b>Silêncio.</b> O painel não acende.</p>' + actions(['elec']); return; }
  dash().innerHTML = dashSVG(0, { bat: true, oil: true, chk: true, dim: res.panel === 'acende e pisca' ? 0.7 : 1 });
  await wait(500);
  G.audio.play('relay');
  if (res.crank === 'clique') {
    for (let i = 0; i < 3; i++) { dash().innerHTML = dashSVG(0, { bat: true, oil: true, dim: 0.35 }); await wait(120); dash().innerHTML = dashSVG(0, { bat: true, oil: true, dim: 0.8 }); await wait(120); }
    for (const d of Object.values(st.defects)) if (d.slot === 'battery') { d.symptomShown = true; d.evidence.keytest = { t: Date.now(), before: true }; }
    st.knowledge.symptoms.battery = 'A chave faz clique e não gira. As luzes enfraquecem.';
    out().innerHTML = `<div class="score"><span>Painel</span><b class="mono ok">acende</b><span>Arranque</span><b class="mono bad">só um clique</b><span>Funcionamento</span><b class="mono dim">—</b></div><p>As luzes enfraquecem e ouve-se um clique.</p>` + actions(['elec', 'why']);
    save('chave'); refresh(); return;
  }
  G.audio.play('crank', { n: 7 });
  for (let r = 0; r <= 300; r += 50) { dash().innerHTML = dashSVG(r, { bat: true, oil: true }); await wait(120); }
  if (!res.started) { out().innerHTML = `<div class="score"><span>Painel</span><b class="mono ok">acende</b><span>Arranque</span><b class="mono ok">gira</b><span>Funcionamento</span><b class="mono bad">não pega</b></div><p>${esc(res.result)}</p>` + actions(['why2']); return; }
  G.audio.play('start'); ws.engineStart();
  for (let r = 300; r <= 1300; r += 200) { dash().innerHTML = dashSVG(r, {}); await wait(80); }
  for (let k = 0; k < 6; k++) { dash().innerHTML = dashSVG(ws.engine.rpm || 850, {}); await wait(120); }
  st.flags.engineRanOk = true;
  for (const svc of Object.values(st.services)) if (svc.slot === 'battery') svc.started = true;
  const p = prexit();
  const next = p.groups.flatMap((g) => g.items).find((i) => i.sev === 'block');
  out().innerHTML = `<div class="score"><span>Painel</span><b class="mono ok">acende</b><span>Arranque</span><b class="mono ok">gira</b><span>Funcionamento</span><b class="mono ok">marcha lenta estável</b></div><p>O motor pega. O conta-giros se estabiliza em cerca de 850 rpm.</p>${next ? `<p class="why">Próximo teste relevante: ${esc(next.label)}</p>` : '<p class="ok">Sem pendências impeditivas.</p>'}` + actions(['stop', 'keep', next ? 'pend' : null].filter(Boolean));
  checkServices(); save('chave'); refresh();
  const tick = setInterval(() => { if (!isLayer('key') || !ws.engine.on) { clearInterval(tick); return; } const d = dash(); if (d) d.innerHTML = dashSVG(ws.engine.rpm, {}); }, 200);
}
function actions(list) {
  const B = { elec: ['elec', 'Ver elétrica', true], why: ['why', 'Por que não gira?'], why2: ['why', 'Gira, mas não pega?'], stop: ['stop', 'Desligar motor'], keep: ['keep', 'Manter funcionando', true], pend: ['pend', 'Ver pendência', true] };
  return `<div class="acts">${list.map((k) => { const [a, t, p] = B[k]; return `<button class="btn ${p ? 'primary' : ''}" data-act="${a}">${t}</button>`; }).join('')}</div>`;
}
