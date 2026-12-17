// Estações de trabalho: bancada, pneus e balanceamento, regulagem da porta, cabine branca (lixa, pintura, polimento,
// funilaria), regulador de faróis, alinhador, arrefecimento, ensaio de rolagem, calibragem, abastecimento e revisão.
import * as THREE from 'three';
import { G } from '../ctx.js';
import { DEFS, SLOTS, PANEL_NAMES } from '../data/parts.js';
import { ITEM, FLUID_PRICE } from '../data/catalog.js';
import { instOf, save, ledger, newInstance } from '../state.js';
import { S, linkOps, linkDef, stateTxt, allOut, allChecked, fits, stockOf, useConsumable, serviceOf, openService, payBase, payBonus, defectsAt, addEvidence, newDefect } from './logic.js';
import { alignPoints, doorAlign, runTest } from './checks.js';
import { refresh, doOp, needTool, safetyStop, checkServices, record, testService, flashMoney, showTestResult } from './panel.js';
import { openWin, closeWin, toast, isLayer, confirmDlg, refreshWin } from '../screens/layers.js';
import { esc, fmt, cr, clamp, rng, hash, r1, wait } from '../util.js';
import { learn, learnPractice } from './learning.js';

export function initStations() {
  Object.assign(G.ui, { stationPanel, stationAct, align: alignUI, pressure: pressureUI, rollTest, polish: (p) => surfaceJob(p, 'polish'), aim: aimUI, toe: toeUI, fillCoolant, stationOpened });
}
function stationOpened(name) { if (name === 'bench') syncBench(); }

// ---------- painéis laterais das estações
function stationPanel(stn) {
  const st = S(); if (!st) return null;
  if (stn === 'bench') return benchPanel();
  if (stn === 'tires') return tiresPanel();
  if (stn === 'paint') return paintPanel();
  if (stn === 'fluids') return fluidsPanel();
  if (stn === 'elec') return `<div class="side-b"><h3>Bancada de eletrônica</h3><p class="obs">Fonte de bancada com limitação de corrente, suportes, cabos identificados e osciloscópio. Circuitos didáticos e ensaios autorizados.</p><div class="acts"><button class="btn primary" data-act="practice" data-arg="E01">Aula E01: queda de tensão</button></div><p class="dim" style="font-size:.82rem">Praticar usa uma cópia descartável: não gasta nem paga créditos e não altera o Astra.</p></div>`;
  if (stn === 'notebook') return `<div class="side-b"><h3>Notebook e dinamômetro</h3><p class="obs">Projetos, comparador de peças, notebook de mapas e dinamômetro com rolos sob o eixo dianteiro.</p><div class="acts"><button class="btn primary" data-act="prep">Abrir preparação</button><button class="btn" data-act="dyno">Dinamômetro</button></div></div>`;
  if (stn === 'dash') return dashPanel();
  return null;
}
function stationAct(name, arg) {
  const fn = { benchSel, benchOp, benchRemove, benchInstall, benchTo, tireStep, balance: balanceUI, fuel, paintStart, revision: revisionUI, practice: G.ui.practice, dyno: () => G.ui.dyno?.(), refix, oilchange: oilChange, brakejob: brakeJob, engineOff: G.ui.engineOff }[name];
  if (fn) return fn(arg);
}

// ---------- bancada: transferir somente componentes aprovados
const B = { door: null, child: null, link: null };
function benchDoors() { return Object.values(S().inst).filter((i) => (i.def === 'door' || i.def === 'door_rear') && i.loc === 'bancada'); }
function benchPanel() {
  const st = S(), doors = benchDoors();
  let h = `<div class="side-b"><h3>Bancada</h3><p class="obs">Esteira de trabalho, bandejas e painel de ferramentas. A transferência usa os mesmos vínculos do carro.</p>`;
  if (!doors.length) h += `<p class="dim">Nenhuma porta na bancada. Portas removidas e portas novas do estoque aparecem aqui.</p>`;
  const novas = Object.values(st.inst).filter((i) => (i.def === 'door' || i.def === 'door_rear') && i.loc === 'novas');
  for (const n of novas) h += `<div class="acts"><button class="btn sm primary" data-act="benchTo" data-arg="${n.id}">Levar à bancada: ${esc(ITEM[n.item]?.name || 'porta nova')}</button></div>`;
  for (const d of doors) {
    const nm = d.item === 'orig' ? 'Porta original (avariada)' : ITEM[d.item]?.name || 'Porta nova';
    h += `<div class="card" style="margin-top:8px"><div class="lbl">${esc(nm)}</div>`;
    for (const [c, cdef] of Object.entries(DEFS[d.def].children)) {
      const ci = d.children[c] && st.inst[d.children[c]];
      const sel = B.door === d.id && B.child === c;
      h += `<div class="link ${sel ? 'sel' : ''}" data-act="benchSel" data-arg="${d.id}|${c}"><span class="n">${c[0].toUpperCase()}</span><span class="nm">${esc(DEFS[cdef].name)}</span><span class="st ${ci ? (allChecked(ci) ? 'ok' : 'warn') : 'dim'}">${ci ? (allChecked(ci) ? 'montado' : allOut(ci) ? 'solto' : 'parcial') : 'vazio'}</span></div>`;
      if (sel) h += benchChildDetail(d, c, ci);
    }
    h += `</div>`;
  }
  const tray = Object.values(st.inst).filter((i) => i.loc === 'bandeja');
  if (tray.length) h += `<div class="lbl" style="margin-top:10px">Bandeja</div>` + tray.map((t) => `<div class="link"><span class="n">•</span><span class="nm">${esc(DEFS[t.def].name)} <span class="dim">(aprovado)</span></span></div>`).join('');
  return h + '</div>';
}
function benchChildDetail(d, c, ci) {
  const st = S();
  if (!ci) {
    const cdef = DEFS[d.def].children[c];
    const cands = Object.values(st.inst).filter((i) => i.def === cdef && i.loc === 'bandeja');
    if (!cands.length) return `<p class="why">Vazio. ${c === 'trim' ? 'O forro sai no carro e volta depois que a porta estiver montada.' : 'Remova este item da porta original para transferir.'}</p>`;
    return `<div class="acts"><button class="btn sm primary" data-act="benchInstall" data-arg="${d.id}|${c}|${cands[0].id}">Apresentar ${esc(DEFS[cdef].name.toLowerCase())} da bandeja</button></div>`;
  }
  let h = '<div class="links">';
  DEFS[ci.def].links.forEach((l, i) => {
    const s = ci.links[l.id];
    const ops = linkOps(ci, { where: 'bancada', parent: d, child: c }, l.id);
    h += `<div class="link"><span class="n">${i + 1}</span><span class="nm">${esc(l.name)}${l.count ? ` ×${l.count}` : ''}<br>${ops.map((o) => `<button class="btn sm ${o.why.length ? 'off' : ''}" data-act="benchOp" data-arg="${d.id}|${c}|${l.id}|${o.op}" title="${esc(o.why[0] || '')}">${esc(o.label)}</button>`).join(' ')}</span><span class="st">${esc(stateTxt(l, s))}</span></div>`;
  });
  h += '</div>';
  if (allOut(ci)) h += `<div class="acts"><button class="btn sm primary" data-act="benchRemove" data-arg="${d.id}|${c}">Retirar e aprovar para reúso</button></div>`;
  return h;
}
function benchSel(arg) { const [d, c] = arg.split('|'); if (B.door === d && B.child === c) { B.door = null; B.child = null; } else { B.door = d; B.child = c; } refresh(); }
async function benchOp(arg) {
  const [did, c, lid, op] = arg.split('|'); const st = S(), d = st.inst[did], ci = st.inst[d.children[c]];
  await doOp(null, lid, op, { inst: ci, ctx: { where: 'bancada', parent: d, child: c } });
  syncBench();
}
function benchRemove(arg) {
  const [did, c] = arg.split('|'); const st = S(), d = st.inst[did], ci = st.inst[d.children[c]];
  d.children[c] = null; ci.loc = 'bandeja'; ci.flags.approved = true; G.audio.play('clunk');
  toast(`${esc(DEFS[ci.def].name)} na bandeja: aprovado para reúso.`, ''); save('bancada'); syncBench(); refresh();
}
function benchInstall(arg) {
  const [did, c, cid] = arg.split('|'); const st = S(), d = st.inst[did], ci = st.inst[cid];
  d.children[c] = ci.id; ci.loc = 'filho'; for (const l of DEFS[ci.def].links) ci.links[l.id] = 'out'; ci.torque = {}; ci.order = [];
  G.audio.play('clunk'); toast(`${esc(DEFS[ci.def].name)} apresentado na porta. Monte os vínculos.`, ''); B.door = did; B.child = c; save('bancada'); syncBench(); refresh();
}
function benchTo(id) { const i = S().inst[id]; i.loc = 'bancada'; i.flags.used = true; G.audio.play('clunk'); save('bancada'); syncBench(); refresh(); }

// porta(s) na bancada em 3D
const benchVis = { group: null, clones: {} };
export function syncBench() {
  const ws = G.ws, env = ws.env; if (!env) return;
  if (!benchVis.group) { benchVis.group = env.benchItems; }
  const doors = benchDoors();
  for (const [id, cl] of Object.entries(benchVis.clones)) if (!doors.find((d) => d.id === id)) { benchVis.group.remove(cl); delete benchVis.clones[id]; }
  doors.forEach((d, i) => {
    let cl = benchVis.clones[d.id];
    if (!cl) {
      const src = ws.car.anchors['door_FL_inner'];
      cl = src.clone(true); cl.traverse((o) => { o.userData = { bench: d.id }; });
      const g = new THREE.Group(); g.add(cl); cl.position.set(-0.25, 0.08, 0.77);
      g.position.set(i === 0 ? -4 : -2, 0, -7.2); benchVis.group.add(g); benchVis.clones[d.id] = g;
    }
    const inner = cl.children[0] || cl;
    cl.traverse((o) => {
      if (o.name === 'trimPanel') o.visible = !!d.children.trim;
      if (o.name === 'glass') o.visible = !!d.children.regulator;
      if (o.name === 'handle') o.visible = !!d.children.handle;
      if (o.name && o.name.startsWith('mirror')) o.visible = false;
    });
  });
  ws.bench = { frames: Object.fromEntries(doors.map((d) => [d.id, benchVis.clones[d.id]?.children[0]])) };
}

// ---------- estação de pneus
const T = { wheel: null, rot: 0 };
function tiresPanel() {
  const st = S(), wheels = Object.values(st.inst).filter((i) => i.def === 'wheel' && (i.loc === 'estacao' || i.loc === 'novas'));
  let h = `<div class="side-b"><h3>Estação de pneus</h3><p class="obs">Desmontadora e balanceadora. A máquina mede um resultado; cabe a você interpretar e corrigir.</p>`;
  if (!wheels.length) return h + `<p class="dim">Nenhuma roda na estação. Remova uma roda do carro (elevador travado) ou compre um aro.</p></div>`;
  for (const w of wheels) {
    const t = w.children.tire && st.inst[w.children.tire];
    const m = t?.meta || {};
    const step = !t ? 'mount' : (t.item === 'orig' && !t.flags.remounted) || t.flags.old ? (m.deflated ? (m.bead ? 'demount' : 'bead') : 'deflate') : !m.seated ? 'inflate' : !m.residual || m.residual.some((g) => g > 5) ? 'balance' : 'done';
    h += `<div class="card" style="margin-top:8px"><div class="lbl">Roda ${esc(w.meta.origin ? SLOTS[w.meta.origin]?.name.replace('Roda ', '') : 'nova')}</div>
      <p style="margin:4px 0">${t ? `${esc(DEFS[t.def].name)} · ${t.item === 'orig' ? 'usado' : 'novo'}${m.pressure ? ` · ${fmt(m.pressure, 1)} psi` : ''}${m.residual ? ` · resíduo ${m.residual.join(' / ')} g` : ''}` : 'Aro sem pneu.'}</p>
      <div class="acts">
        ${step === 'deflate' ? `<button class="btn sm primary" data-act="tireStep" data-arg="${w.id}|deflate">Retirar núcleo da válvula</button>` : ''}
        ${step === 'bead' ? `<button class="btn sm primary" data-act="tireStep" data-arg="${w.id}|bead">Destalonar</button>` : ''}
        ${step === 'demount' ? `<button class="btn sm primary" data-act="tireStep" data-arg="${w.id}|demount">Desmontar o pneu</button>` : ''}
        ${!t ? `<button class="btn sm" data-act="tireStep" data-arg="${w.id}|inspect">Inspecionar aro e válvula</button><button class="btn sm primary" data-act="tireStep" data-arg="${w.id}|mount">Montar pneu novo</button>` : ''}
        ${step === 'inflate' ? `<button class="btn sm primary" data-act="tireStep" data-arg="${w.id}|inflate">Assentar talões e calibrar</button>` : ''}
        ${t && (t.item !== 'orig' || t.flags.remounted) && m.seated ? `<button class="btn sm ${step === 'balance' ? 'primary' : ''}" data-act="balance" data-arg="${w.id}">Balancear</button>` : ''}
      </div>${step === 'done' ? '<p class="ok" style="margin:4px 0">Pronta para voltar ao carro: selecione a roda no carro e use "Instalar peça".</p>' : ''}</div>`;
  }
  return h + '</div>';
}
async function tireStep(arg) {
  const [wid, step] = arg.split('|'); const st = S(), w = st.inst[wid]; const t = w.children.tire && st.inst[w.children.tire];
  if (step === 'deflate') { t.meta.deflated = true; t.meta.pressure = 0; G.audio.play('air', { dur: 1 }); }
  if (step === 'bead') { t.meta.bead = true; G.audio.play('clunk'); }
  if (step === 'demount') { w.children.tire = null; t.loc = 'avaliacao'; if (t.cond < 20 || t.flags.cut) t.flags.old = true; G.audio.play('clunk'); toast(t.flags.old ? 'Pneu reprovado na área de avaliação (descarte).' : 'Pneu em bom estado na área de avaliação: pode ser reaproveitado.', ''); }
  if (step === 'inspect') { G.audio.play('tick'); toast(w.flags.bent ? 'Aro empenado: substitua a roda.' : 'Aro sem trincas nem empeno. Válvula nova colocada.', w.flags.bent ? 'bad' : ''); w.flags.rimChecked = true; }
  if (step === 'mount') {
    const tires = Object.values(st.inst).filter((i) => i.def === 'tire' && (i.loc === 'novas' || (['avaliacao', 'reuso'].includes(i.loc) && i.cond >= 20 && !i.flags.cut))).sort((a, b) => (a.loc !== 'novas') - (b.loc !== 'novas'));
    if (!tires.length) { toast('Nenhum pneu novo no estoque. Compre o pneu 175/65 R14 na loja.', 'am'); G.ui.shop('wheel_FR/tire'); return; }
    if (!w.flags.rimChecked) { toast('Inspecione aro e válvula antes de montar.', 'am'); return; }
    const nt = tires[0]; w.children.tire = nt.id; nt.loc = 'filho'; nt.flags.used = true; nt.flags.remounted = true; nt.meta.seated = false; nt.meta.residual = null;
    const r = rng(hash(nt.id)); nt.meta.imb = { i: [Math.round(r.range(20, 45)), Math.round(r.range(0, 359))], o: [Math.round(r.range(10, 30)), Math.round(r.range(0, 359))] }; nt.meta.weights = [];
    G.audio.play('clunk'); toast('Pneu montado no aro com lubrificante de montagem.', '');
  }
  if (step === 'inflate') { save('pneu'); return pressureUI(null, t); }
  save('pneu'); refresh();
}
function residual(t) {
  const res = [];
  for (const p of ['i', 'o']) {
    const [g, a] = t.meta.imb[p]; let x = g * Math.cos((a * Math.PI) / 180), y = g * Math.sin((a * Math.PI) / 180);
    for (const w of t.meta.weights.filter((q) => q.p === p)) { x += w.g * Math.cos((w.a * Math.PI) / 180); y += w.g * Math.sin((w.a * Math.PI) / 180); }
    res.push(Math.round(Math.hypot(x, y)));
  }
  return res;
}
function corrAngle(t, p) { // ângulo onde o peso deve ficar (oposto ao desequilíbrio residual)
  const [g, a] = t.meta.imb[p]; let x = g * Math.cos((a * Math.PI) / 180), y = g * Math.sin((a * Math.PI) / 180);
  for (const w of t.meta.weights.filter((q) => q.p === p)) { x += w.g * Math.cos((w.a * Math.PI) / 180); y += w.g * Math.sin((w.a * Math.PI) / 180); }
  return ((Math.atan2(y, x) * 180) / Math.PI + 180 + 360) % 360;
}
export function balanceUI(wid, practice) {
  const st = S(); const w = practice ? null : st.inst[wid];
  const t = practice || st.inst[w.children.tire];
  let spun = !!t.meta.residual, g = 10, rot = 0;
  const L = openWin({
    id: 'balance', title: 'Balanceadora', crumb: practice ? 'Praticar · cópia descartável' : 'Estação de pneus', cls: 'mid',
    body: () => {
      const res = spun ? residual(t) : null;
      const ind = (p) => { if (!spun) return '<span class="dim">gire a roda</span>'; const ca = corrAngle(t, p); const d = ((-ca - rot + 720 + 540) % 360) - 180; return Math.abs(d) <= 5 ? '<b class="ok">● 12h: posição correta</b>' : `<span class="warn">${d > 0 ? '▶' : '◀'} gire ${Math.abs(Math.round(d))}°</span>`; };
      return `<svg viewBox="-110 -110 220 220" width="220" height="220" class="dial-svg"><circle r="100" fill="#161718"/><circle r="70" fill="#9aa3ab"/><circle r="24" fill="#5c6167"/>
        <g transform="rotate(${rot})">${t.meta.weights.map((q) => `<rect x="-6" y="-${q.p === 'i' ? 66 : 76}" width="12" height="8" fill="#f2c14e" transform="rotate(${q.a})"/>`).join('')}<line x1="0" y1="0" x2="0" y2="-70" stroke="#3fe0c5" stroke-width="3"/></g>
        <polygon points="0,-108 -8,-122 8,-122" fill="#f0506e" transform="translate(0,6)"/></svg>
        <div class="grid2"><div class="card"><div class="lbl">Plano interno</div><div class="big-num">${res ? res[0] + ' g' : '—'}</div>${ind('i')}</div><div class="card"><div class="lbl">Plano externo</div><div class="big-num">${res ? res[1] + ' g' : '—'}</div>${ind('o')}</div></div>
        <div class="row" style="margin-top:8px;flex-wrap:wrap"><button class="btn sm" data-act="rl30" aria-label="Girar 30 graus para a esquerda">◀◀ 30°</button><button class="btn sm" data-act="rl" aria-label="Girar 5 graus para a esquerda">◀ 5°</button><button class="btn sm" data-act="rr" aria-label="Girar 5 graus para a direita">5° ▶</button><button class="btn sm" data-act="rr30" aria-label="Girar 30 graus para a direita">30° ▶▶</button><span class="sp"></span><span>Peso:</span><button class="btn sm" data-act="gm">−5</button><b class="mono" id="balg">${g} g</b><button class="btn sm" data-act="gp">+5</button></div>
        <div class="acts"><button class="btn" data-act="wi">Aplicar no plano interno (12h)</button><button class="btn" data-act="wo">Aplicar no plano externo (12h)</button><button class="btn" data-act="clr">Retirar pesos</button></div>
        <p class="dim" style="font-size:.8rem">Gire a roda até o indicador mostrar 12h e aplique o peso indicado. Gire de novo para medir o resíduo. Meta: até 5 g por plano.</p>`;
    },
    foot: () => `<button class="btn" data-act="close">Concluir</button><button class="btn primary" data-act="spin">Girar e medir</button>`,
    onAct: (a) => {
      if (a === 'rl' || a === 'rl30') rot = (rot - (a === 'rl' ? 5 : 30) + 360) % 360;
      if (a === 'rr' || a === 'rr30') rot = (rot + (a === 'rr' ? 5 : 30)) % 360;
      if (a === 'gm') g = clamp(g - 5, 5, 60);
      if (a === 'gp') g = clamp(g + 5, 5, 60);
      if (a === 'wi' || a === 'wo') { if (!spun) { toast('Gire e meça antes de aplicar pesos.', 'am'); return; } t.meta.weights.push({ p: a === 'wi' ? 'i' : 'o', g, a: (360 - rot) % 360 }); G.audio.play('clipIn'); spun = false; }
      if (a === 'clr') { t.meta.weights = []; spun = false; }
      if (a === 'spin') { G.audio.play('spin'); spun = true; t.meta.residual = residual(t); if (!practice) save('balanceamento'); if (t.meta.residual.every((x) => x <= 5)) { toast('Resíduo dentro da meta nos dois planos.', ''); if (practice) learnPractice('pneu', true, 'balanceamento'); } }
      L.render(); refresh();
    },
    after: (win) => { win.tabIndex = -1; },
  });
  // estado lido pelo tutorial: ângulo, peso escolhido, resíduo e quanto falta girar em cada plano
  G.ui.balInfo = () => (isLayer('balance') ? { rot, g, spun, res: residual(t), d: { i: ((-corrAngle(t, 'i') - rot + 720 + 540) % 360) - 180, o: ((-corrAngle(t, 'o') - rot + 720 + 540) % 360) - 180 } } : null);
  const key = (e) => { if (!isLayer('balance')) { window.removeEventListener('keydown', key); return; } if (e.key === 'ArrowLeft') { rot = (rot - 5 + 360) % 360; L.render(); } if (e.key === 'ArrowRight') { rot = (rot + 5) % 360; L.render(); } };
  window.addEventListener('keydown', key);
}
function pressureUI(path, tireInst) {
  const st = S();
  let t = tireInst;
  if (!t && path) { if (!needTool('calibrador')) return; const wi = instOf(path.split('/')[0]); t = wi && st.inst[wi.children.tire]; }
  if (!t) return;
  let p = t.meta.pressure || 0;
  G.ui.presVal = () => (isLayer('pressure') ? p : null);
  const L = openWin({
    id: 'pressure', title: 'Calibrador', crumb: path ? SLOTS[path.split('/')[0]].name : 'Estação de pneus', cls: 'narrow',
    body: () => `<div class="row" style="justify-content:center;gap:8px;flex-wrap:wrap"><button class="btn" data-act="m5">− 5</button><button class="btn" data-act="m">− 0,5</button><div class="big-num" style="min-width:5.5em;text-align:center">${fmt(p, 1)} psi</div><button class="btn" data-act="p">+ 0,5</button><button class="btn" data-act="p5">+ 5</button></div><p class="dim">Pressão de jogo indicada na ficha: 30 psi (simulação).</p>`,
    foot: `<button class="btn primary" data-act="ok">Aplicar e registrar</button>`,
    onAct: (a) => {
      if (a === 'm') p = Math.max(0, p - 0.5); if (a === 'p') p = Math.min(45, p + 0.5);
      if (a === 'm5') p = Math.max(0, p - 5); if (a === 'p5') p = Math.min(45, p + 5);
      if (a === 'ok') { t.meta.pressure = p; t.meta.seated = true; G.audio.play('air', { dur: 0.6 }); record(path || 'estacao', 'pressure', 'Pressão do pneu', `${fmt(p, 1)} psi`, 'pneu frio'); checkServices(); save('pressão'); closeWin('pressure'); refresh(); return; }
      L.render();
    },
  });
}

// ensaio de rolagem: compara vibração com rotação; contraprova da rodagem
async function rollTest(path) {
  if (isLayer('roll') || G.ws.testing) return; // ensaio em andamento
  const st = S(), car = st.car;
  if (car.lift.h > 0.05) { toast('Desça o carro: o ensaio é feito com as rodas nos rolos.', 'am'); return; }
  for (const w of ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR']) { const wi = instOf(w); if (!wi || !allChecked(wi)) return safetyStop('Bloqueio de saída: fixação de roda sem aperto final. A rodovia não é o primeiro ensaio de um reparo crítico.', w); }
  const vib = {};
  for (const w of ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR']) { const wi = instOf(w), t = st.inst[wi.children.tire]; const res = t?.meta.residual || (t?.item === 'orig' ? [3, 3] : [30, 20]); vib[w] = Math.round(res[0] + res[1] + (wi.flags.bent ? 40 : 0) + (t?.meta.pressure && Math.abs(t.meta.pressure - 30) > 3 ? 8 : 0)); }
  G.audio.play('spin');
  const L = openWin({ static: true, id: 'roll', title: 'Ensaio de rolagem', crumb: 'Estação controlada', cls: 'mid', body: '<div id="rollb"><p>Rolos girando…</p></div>', foot: '<button class="btn" data-act="close">Fechar</button>' });
  const out = () => L.win.querySelector('#rollb');
  for (let v = 0; v <= 100; v += 20) { if (out()) out().innerHTML = `<div class="big-num">${v} km/h</div>${Object.entries(vib).map(([w, x]) => `<div class="row"><span style="width:180px">${esc(SLOTS[w].name)}</span><div class="bar ${x > 12 ? 'bad' : ''}" style="flex:1"><i style="width:${Math.min(100, (x * v) / 60)}%"></i></div></div>`).join('')}`; await wait(260); }
  const bad = Object.entries(vib).filter(([, x]) => x > 12);
  record(path || 'wheel_FR', 'roll', 'Ensaio de rolagem (60–100 km/h)', bad.length ? 'vibração em ' + bad.map(([w]) => SLOTS[w].name.toLowerCase()).join(', ') : 'sem vibração', 'carro no chão, rolos');
  if (out()) out().innerHTML += bad.length ? `<div class="callout">Vibração acima do limite: ${bad.map(([w]) => esc(SLOTS[w].name.toLowerCase())).join(', ')}. Compare balanceamento, geometria e desvio da roda antes de liberar.</div>` : '<div class="callout cy">Sem vibração em toda a faixa.</div>';
  const svcs = Object.values(st.services).filter((s) => s.slot.startsWith('wheel_') && s.installed);
  for (const s of svcs) { const w = s.slot.split('/')[0]; s.rollOk = vib[w] <= 12; }
  save('rolagem');
  for (const s of svcs.filter((x) => !x.tested || x.lastQ < 100)) { closeWin('roll'); await testService(s.id); }
  refresh();
}

// ---------- regulagem da porta: quatro pontos, linha de luz
function alignUI(path) {
  const top = path.split('/')[0], st = S(), d = instOf(top);
  st.car.align = st.car.align || {}; const a = st.car.align[top] || (st.car.align[top] = { x: 0.75, y: 1.5, f: 1, r: 1 });
  const loose = () => ['hu1', 'hu2', 'hl1', 'hl2'].every((h) => d.links[h] === 'seated');
  const L = openWin({
    id: 'align', title: 'Regulagem da porta', crumb: SLOTS[top].name, cls: 'mid', clear: true, dock: 'left',
    body: () => {
      const pts = alignPoints(a), sum = pts.reduce((x, p) => x + p.pts, 0);
      const lit = G.ws.tool === 'luz';
      const W = 460, H = 170, gapS = 6, x0 = 20, fw = 130, dw = 170;
      const g1 = (4 + a.x) * gapS, g2 = (4 - a.x) * gapS, dy = a.y * 4;
      const svg = `<svg viewBox="0 0 ${W} ${H}" width="100%" style="max-width:${W}px;display:block;margin:0 auto;background:#0a141d;border-radius:8px">
        <rect x="${x0}" y="30" width="${fw}" height="110" fill="#5a1222"/><rect x="${x0 + fw + g1}" y="${30 + dy}" width="${dw}" height="110" fill="#6d1527" stroke="#3fe0c5" stroke-width="1.5"/><rect x="${x0 + fw + g1 + dw + g2}" y="30" width="${W - (x0 + fw + g1 + dw + g2) - 10}" height="110" fill="#5a1222"/>
        ${lit ? `<line x1="${x0}" y1="80" x2="${x0 + fw}" y2="80" stroke="#f5c542" stroke-width="3"/><line x1="${x0 + fw + g1}" y1="${80 + dy + a.f * 3}" x2="${x0 + fw + g1 + dw}" y2="${80 + dy + a.r * 3}" stroke="#f5c542" stroke-width="3"/><line x1="${x0 + fw + g1 + dw + g2}" y1="80" x2="${W - 10}" y2="80" stroke="#f5c542" stroke-width="3"/>` : ''}
        <text x="${x0 + fw / 2}" y="160" fill="#93abbd" font-size="11" text-anchor="middle" font-family="JetBrains Mono">para-lama</text><text x="${x0 + fw + g1 + dw / 2}" y="160" fill="#e8eef3" font-size="11" text-anchor="middle" font-family="JetBrains Mono">porta</text>
        <text x="${x0 + fw + g1 / 2}" y="22" fill="#f2c14e" font-size="11" text-anchor="middle" font-family="JetBrains Mono">${fmt(4 + a.x, 2)}</text><text x="${x0 + fw + g1 + dw + g2 / 2}" y="22" fill="#f2c14e" font-size="11" text-anchor="middle" font-family="JetBrains Mono">${fmt(4 - a.x, 2)}</text></svg>`;
      return `${svg}${lit ? '' : '<p class="dim" style="font-size:.8rem;text-align:center">Selecione a lâmpada de inspeção (T) para ver a linha de luz que denuncia o desnível.</p>'}
        <table class="t" style="margin-top:8px"><tr><th>Ponto</th><th class="n">Medido</th><th class="n">Referência</th><th class="n">Pontos</th></tr>${pts.map((p) => `<tr><td>${p.id} · ${esc(p.name)}</td><td class="n">${typeof p.val === 'number' ? fmt(p.val, 2) : esc(p.val)} mm</td><td class="n">${typeof p.ref === 'number' ? fmt(p.ref, 1) : p.ref} mm</td><td class="n">${p.pts}/10</td></tr>`).join('')}<tr class="hl"><td colspan="3"><b>Alinhamento</b></td><td class="n"><b>${sum}/40</b></td></tr></table>
        <div class="grid2" style="margin-top:8px">
          <div class="card"><div class="lbl">Dobradiças ${loose() ? '<span class="ok">(afrouxadas)</span>' : '<span class="warn">(apertadas)</span>'}</div>
            <div class="acts"><button class="btn sm" data-act="x-">◀ frente</button><button class="btn sm" data-act="x+">trás ▶</button><button class="btn sm" data-act="y+">▲ subir</button><button class="btn sm" data-act="y-">▼ descer</button><button class="btn sm" data-act="f-">entrar (frente)</button><button class="btn sm" data-act="f+">sair (frente)</button></div></div>
          <div class="card"><div class="lbl">Batente</div><div class="acts"><button class="btn sm" data-act="r-">entrar</button><button class="btn sm" data-act="r+">sair</button></div><p class="dim" style="font-size:.78rem;margin:4px 0 0">Ajuste fino da retenção e do nivelamento traseiro.</p></div>
        </div>
        ${loose() ? '' : `<p class="why">Para mover a porta, afrouxe levemente os quatro parafusos das dobradiças ("Afrouxar para regular"). O aperto final vem depois, com o torquímetro.</p>`}`;
    },
    foot: `<button class="btn primary" data-act="close">Concluir</button>`,
    onAct: (act) => {
      const step = 0.25, map = { 'x-': ['x', -step], 'x+': ['x', step], 'y+': ['y', -step], 'y-': ['y', step], 'f-': ['f', -step], 'f+': ['f', step], 'r-': ['r', -step], 'r+': ['r', step] };
      const m = map[act]; if (!m) return;
      if (m[0] !== 'r' && !loose()) { G.audio.play('deny'); toast('Dobradiças apertadas: afrouxe para regular.', 'am'); return; }
      a[m[0]] = r1(clamp(a[m[0]] + m[1], -4, 4) * 100) / 100; a[m[0]] = Math.round(a[m[0]] * 100) / 100;
      G.audio.play('tick'); save('regulagem'); L.render(); refresh();
    },
  });
}

// ---------- superfícies: lixa, pintura, polimento de lente e funilaria (cabine branca)
function paintPanel() {
  const st = S();
  const jobs = Object.values(st.services).filter((s) => ['paint', 'recover', 'polish'].includes(s.kind) && !s.workDone && ['faded', 'scratch', 'dent', 'opaque'].includes(s.type));
  let h = `<div class="side-b"><h3>Cabine branca</h3><p class="obs">Luzes verticais, grelhas e mesa de preparo. A luz uniforme revela diferenças de cor. Use a máscara de pintura.</p>`;
  if (!jobs.length) h += `<p class="dim">Nenhum trabalho de acabamento aberto. Decida a intervenção num painel riscado, desbotado ou amassado.</p>`;
  for (const s of jobs) h += `<div class="link" data-act="paintStart" data-arg="${s.id}"><span class="n">•</span><span class="nm">${esc(st.defects[s.defect].label)}</span><span class="st">${s.kind === 'polish' ? 'polimento' : s.type === 'dent' ? 'funilaria + pintura' : 'pintura'}</span></div>`;
  return h + '</div>';
}
function paintStart(id) { const s = S().services[id]; surfaceJob(s.slot, s.kind === 'polish' ? 'polish' : s.type === 'dent' ? 'dent' : 'paint', s); }

export function surfaceJob(path, kind, svcIn) {
  const st = S(), top = path.split('/')[0];
  const svc = svcIn || Object.values(st.services).find((s) => s.slot === path && !s.workDone);
  if (!svc) { toast('Abra o serviço antes: "Decidir intervenção".', 'am'); return; }
  const kitId = kind === 'polish' ? 'kit_polimento' : kind === 'dent' ? 'kit_funilaria' : 'kit_retoque';
  if (!svc.kitUsed) {
    if (!(st.consum?.[kitId] > 0)) { toast(`Sem ${esc(ITEM[kitId].name.toLowerCase())} no estoque.`, 'am'); G.ui.shop(null, kitId); return; }
    if (kind === 'dent' && !(st.consum?.kit_retoque > 0)) { toast('A funilaria termina em pintura: tenha também um kit de retoque.', 'am'); G.ui.shop(null, 'kit_retoque'); return; }
    useConsumable(kitId); if (kind === 'dent') useConsumable('kit_retoque'); svc.kitUsed = true; save('insumo');
  }
  const N = 24, M2 = 12; // grade
  const grid = new Float32Array(N * M2), sanded = new Uint8Array(N * M2), dent = new Float32Array(N * M2);
  const r = rng(hash(svc.id));
  if (kind === 'dent') for (let k = 0; k < 2; k++) { const cx = r.range(5, 19), cy = r.range(3, 9), rad = r.range(2, 3.5); for (let y = 0; y < M2; y++) for (let x = 0; x < N; x++) { const d = Math.hypot(x - cx, y - cy) / rad; if (d < 1) dent[y * N + x] -= (1 - d) * 1.2; } }
  const haze = new Float32Array(N * M2).fill(kind === 'polish' ? 1 : 0);
  let phase = kind === 'dent' ? 'dent' : kind === 'polish' ? 'mask' : 'sand', masked = false, runs = 0, dist = 1, cured = false, lightOk = false;
  const phases = kind === 'polish' ? ['mask', 'polish', 'uv', 'check'] : kind === 'dent' ? ['dent', 'sand', 'mask', 'paint', 'cure', 'check'] : ['sand', 'mask', 'paint', 'cure', 'check'];
  const label = { dent: 'Funilaria', sand: 'Lixar', mask: 'Mascarar', paint: 'Pintar', cure: 'Cura', polish: 'Polir', uv: 'Verniz UV', check: 'Inspeção em duas luzes' };
  const reqTool = { dent: 'martelinho', sand: 'lixa', mask: 'fita', paint: 'pistola', polish: 'politriz' };
  const cov = () => { let ok = 0, n = 0; for (let i = 0; i < N * M2; i++) { const x = i % N, y = Math.floor(i / N); if (masked && (x === 0 || y === 0 || x === N - 1 || y === M2 - 1)) continue; n++; if (grid[i] >= 0.85 && grid[i] <= 1.7) ok++; } return ok / n; };
  const sandCov = () => sanded.reduce((a, b) => a + b, 0) / (N * M2);
  const flat = () => 1 - Math.min(1, dent.reduce((a, b) => a + Math.abs(b), 0) / (N * M2 * 0.25));
  const clarity = () => 1 - haze.reduce((a, b) => a + b, 0) / (N * M2);
  const L = openWin({
    static: true, id: 'surface', title: kind === 'polish' ? 'Recuperação de lente' : 'Cabine branca', crumb: (PANEL_NAMES[top] || SLOTS[top]?.name || top) + ' · ' + label[phase], cls: 'mid',
    body: () => `<div class="row">${phases.map((p) => `<span class="chip ${p === phase ? 'cy' : phases.indexOf(p) < phases.indexOf(phase) ? 'ok' : ''}">${label[p]}</span>`).join('')}</div>
      <canvas class="work" id="surf" width="${N * 20}" height="${M2 * 20}" style="width:100%;max-width:${N * 20}px;margin-top:8px;cursor:crosshair"></canvas>
      <div class="row" style="margin-top:6px">${phase === 'paint' ? `<span>Distância:</span><button class="btn sm" data-act="d-">mais perto</button><b class="mono">${dist === 0.7 ? 'perto' : dist === 1 ? 'ideal' : 'longe'}</b><button class="btn sm" data-act="d+">mais longe</button>` : ''}<span class="sp"></span><span class="mono" id="sinfo"></span></div>
      <p class="dim" style="font-size:.82rem" id="stip">${tip()}</p>`,
    foot: () => `<button class="btn" data-act="close">Pausar trabalho</button>${phase === 'mask' ? '<button class="btn primary" data-act="mask">Aplicar fita nas bordas</button>' : ''}${phase === 'cure' ? '<button class="btn primary" data-act="cure">Avançar o tempo de cura</button>' : ''}${phase === 'uv' ? '<button class="btn primary" data-act="uv">Aplicar verniz UV</button>' : ''}${phase === 'check' ? '<button class="btn primary" data-act="check">Inspecionar e concluir</button>' : ''}${['sand', 'paint', 'dent', 'polish'].includes(phase) ? '<button class="btn primary" data-act="next">Concluir etapa</button>' : ''}`,
    onAct: (a) => {
      if (a === 'd-') dist = dist === 1.3 ? 1 : 0.7; if (a === 'd+') dist = dist === 0.7 ? 1 : 1.3;
      if (a === 'mask') { if (!needTool('fita')) return; masked = true; G.audio.play('tick'); go(); return; }
      if (a === 'cure') { cured = true; G.audio.play('beep'); go(); return; }
      if (a === 'uv') { G.audio.play('spray'); go(); return; }
      if (a === 'next') { if (phase === 'sand' && sandCov() < 0.6) { toast('Lixe a maior parte do painel antes de seguir.', 'am'); return; } if (phase === 'paint' && cov() < 0.5) { toast('Cobertura insuficiente: continue as passadas.', 'am'); return; } go(); return; }
      if (a === 'check') return finish();
      L.render(); draw();
    },
    after: () => { setTimeout(() => { bind(); draw(); }, 0); },
    onClose: () => save('pintura'),
  });
  function tip() {
    return { dent: 'Martelo e tás: clique no fundo do amassado para trazê-lo ao nível; insistir cria pontos altos (Shift+clique abaixa).', sand: 'Lixa: arraste sobre todo o painel.', mask: 'Proteja as áreas vizinhas antes da tinta.', paint: 'Pistola: mantenha o botão pressionado e mova em passadas sobrepostas. Parar no mesmo ponto cria escorrimento.', cure: 'A cura completa evita marcas na remontagem.', polish: 'Politriz: arraste sobre a lente até sumir o amarelado.', uv: 'O verniz UV protege a lente recuperada.', check: 'A luz rasante mostra riscos, degraus e áreas desprotegidas.' }[phase];
  }
  function go() { const i = phases.indexOf(phase); phase = phases[i + 1] || 'check'; L.o.crumb = (PANEL_NAMES[top] || top) + ' · ' + label[phase]; L.render(); setTimeout(() => { bind(); draw(); }, 0); }
  function draw() {
    const c = L.win.querySelector('#surf'); if (!c) return; const g = c.getContext('2d'); const cw = 20;
    for (let y = 0; y < M2; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x; let col;
      if (kind === 'polish') { const hz = haze[i]; col = `rgb(${200 + hz * 30},${205 + hz * 10},${215 - hz * 120})`; }
      else if (phase === 'dent') { const v = dent[i]; col = `rgb(${109 + v * 40},${21 + v * 10},${39 + v * 10})`; }
      else { const p = grid[i]; const base = sanded[i] ? [120, 110, 112] : [109, 21, 39]; const paint = [116, 22, 42]; const k = Math.min(1, p); col = `rgb(${Math.round(base[0] * (1 - k) + paint[0] * k)},${Math.round(base[1] * (1 - k) + paint[1] * k)},${Math.round(base[2] * (1 - k) + paint[2] * k)})`; if (p > 1.7) col = '#a0283f'; }
      g.fillStyle = col; g.fillRect(x * cw, y * cw, cw, cw);
      if (phase === 'dent' || phase === 'check') { g.fillStyle = `rgba(245,197,66,${Math.min(0.5, Math.abs(dent[i]) * 0.6)})`; if (Math.abs(dent[i]) > 0.08) g.fillRect(x * cw, y * cw + 9, cw, 2); }
    }
    if (masked) { g.fillStyle = 'rgba(230,220,160,.85)'; g.fillRect(0, 0, N * cw, cw); g.fillRect(0, (M2 - 1) * cw, N * cw, cw); g.fillRect(0, 0, cw, M2 * cw); g.fillRect((N - 1) * cw, 0, cw, M2 * cw); }
    if (phase !== 'dent') { g.fillStyle = 'rgba(255,255,255,.08)'; for (let y = 0; y < M2 * cw; y += 40) g.fillRect(0, y, N * cw, 1); }
    const info = L.win.querySelector('#sinfo');
    if (info) info.textContent = phase === 'sand' ? `lixado ${Math.round(sandCov() * 100)}%` : phase === 'paint' ? `cobertura ${Math.round(cov() * 100)}% · escorrimentos ${runs}` : phase === 'dent' ? `nivelamento ${Math.round(flat() * 100)}%` : kind === 'polish' ? `transparência ${Math.round(clarity() * 100)}%` : '';
  }
  function bind() {
    const c = L.win.querySelector('#surf'); if (!c || c._b) return; c._b = true;
    let down = false, last = 0;
    const apply = (e) => {
      const rct = c.getBoundingClientRect(); const x = ((e.clientX - rct.left) / rct.width) * N, y = ((e.clientY - rct.top) / rct.height) * M2;
      const now = performance.now(); const dt = Math.min(0.06, (now - last) / 1000 || 0.016); last = now;
      if (phase === 'sand') { if (G.ws.tool !== 'lixa') { needTool('lixa'); down = false; return; } for (let yy = -1; yy <= 1; yy++) for (let xx = -1; xx <= 1; xx++) { const X = Math.floor(x + xx), Y = Math.floor(y + yy); if (X >= 0 && Y >= 0 && X < N && Y < M2) sanded[Y * N + X] = 1; } if (Math.random() < 0.2) G.audio.play('polish', { dur: 0.15 }); }
      if (phase === 'paint') {
        if (!G.ws.ppe.mascara) { safetyStop('Pintura sem máscara: use a máscara de pintura (Ferramentas › Proteção).', null); down = false; return; }
        if (G.ws.tool !== 'pistola') { needTool('pistola'); down = false; return; }
        const rad = 1.6 * dist, rate = 3.2 / (dist * dist);
        for (let Y = 0; Y < M2; Y++) for (let X = 0; X < N; X++) { if (masked && (X === 0 || Y === 0 || X === N - 1 || Y === M2 - 1)) continue; const d = Math.hypot(X + 0.5 - x, Y + 0.5 - y) / rad; if (d < 1) { const i = Y * N + X; const before = grid[i]; grid[i] += rate * dt * (1 - d * d); if (before <= 1.7 && grid[i] > 1.7) runs++; } }
        if (Math.random() < 0.3) G.audio.play('spray', { dur: 0.12 });
      }
      if (phase === 'dent') { if (G.ws.tool !== 'martelinho') { needTool('martelinho'); down = false; return; } const s = e.shiftKey ? -1 : 1; for (let Y = 0; Y < M2; Y++) for (let X = 0; X < N; X++) { const d = Math.hypot(X + 0.5 - x, Y + 0.5 - y) / 1.8; if (d < 1) dent[Y * N + X] += s * 0.22 * (1 - d); } G.audio.play('tick'); down = false; }
      if (phase === 'polish') { if (G.ws.tool !== 'politriz') { needTool('politriz'); down = false; return; } for (let Y = 0; Y < M2; Y++) for (let X = 0; X < N; X++) { const d = Math.hypot(X + 0.5 - x, Y + 0.5 - y) / 2.2; if (d < 1) haze[Y * N + X] = Math.max(0, haze[Y * N + X] - dt * 2.2 * (1 - d)); } if (Math.random() < 0.2) G.audio.play('polish', { dur: 0.15 }); }
      draw();
    };
    c.addEventListener('pointerdown', (e) => { down = true; last = performance.now(); c.setPointerCapture(e.pointerId); apply(e); });
    c.addEventListener('pointermove', (e) => { if (down) apply(e); });
    c.addEventListener('pointerup', () => { down = false; });
  }
  function finish() {
    const panelId = SLOTS[top]?.panel || top;
    let prec, prep, note;
    if (kind === 'polish') { prec = 30 * clarity(); prep = 15 + (masked ? 15 : 0); note = `Transparência ${Math.round(clarity() * 100)}%`; }
    else { const c = cov(); prec = clamp(30 * c - runs * 2, 0, 30); if (kind === 'dent') prec = Math.min(prec, 30 * flat() + 4); prep = clamp(20 * Math.min(1, sandCov() / 0.9), 0, 20) + (masked ? 10 : 0); note = `Cobertura ${Math.round(c * 100)}% · escorrimentos ${runs}${kind === 'dent' ? ` · nivelamento ${Math.round(flat() * 100)}%` : ''}`; }
    svc.precision = Math.round(prec); svc.precNote = note; svc.prepScore = Math.round(prep); svc.prepNote = kind === 'polish' ? (masked ? 'Pintura vizinha protegida.' : 'Sem fita: pintura vizinha exposta.') : `Lixado ${Math.round(sandCov() * 100)}% · ${masked ? 'mascarado' : 'sem máscara'}`;
    svc.workDone = true; svc.counter = cured || kind === 'polish'; svc.counterNote = 'Conferido em luz rasante e difusa.';
    if (kind === 'polish') { st.car.lamps[top] = { ...(st.car.lamps[top] || {}), opaque: clamp(0.55 * (1 - clarity()), 0, 1) }; }
    else st.car.paint[panelId] = { marks: (st.car.paint[panelId]?.marks || []).filter((m) => m.type === 'crease'), fade: svc.precision >= 24 ? 0 : 0.12 };
    G.audio.play('approved'); closeWin('surface');
    checkServices(); save('acabamento');
    toast('Trabalho concluído. Agora teste o serviço para registrar a nota.', '');
    G.ws.select(path); refresh();
  }
}

// ---------- regulador de faróis
function aimUI(path) {
  const st = S(), top = path.split('/')[0];
  const svc = Object.values(st.services).find((s) => s.slot === top && s.type === 'beam' && !s.workDone);
  const lp = st.car.lamps[top] = st.car.lamps[top] || {};
  lp.aim = lp.aim || { v: 3, h: -2 };
  const L = openWin({
    id: 'aim', title: 'Regulador de faróis', crumb: SLOTS[top].name, cls: 'mid',
    body: () => { const a = lp.aim; return `<svg viewBox="0 0 300 160" width="100%" style="max-width:420px;display:block;margin:0 auto;background:#111;border-radius:8px"><line x1="0" y1="80" x2="300" y2="80" stroke="#3fe0c5" stroke-dasharray="4"/><line x1="150" y1="0" x2="150" y2="160" stroke="#3fe0c5" stroke-dasharray="4"/><polygon points="0,${80 + a.v * 6} ${150 + a.h * 6},${80 + a.v * 6} ${185 + a.h * 6},${60 + a.v * 6} 300,${60 + a.v * 6} 300,160 0,160" fill="rgba(255,240,200,.35)"/></svg><p class="center">Recorte: vertical ${fmt(a.v, 1)} cm · horizontal ${fmt(a.h, 1)} cm (referência 0 / 0)</p><div class="acts"><button class="btn" data-act="u">▲</button><button class="btn" data-act="d">▼</button><button class="btn" data-act="l">◀</button><button class="btn" data-act="r">▶</button></div>`; },
    foot: `<button class="btn primary" data-act="ok">Concluir regulagem</button>`,
    onAct: (a) => {
      const A = lp.aim; if (a === 'u') A.v -= 0.5; if (a === 'd') A.v += 0.5; if (a === 'l') A.h -= 0.5; if (a === 'r') A.h += 0.5;
      if (a === 'ok') { const err = Math.hypot(A.v, A.h); lp.beamOff = err > 1; if (svc) { svc.workDone = true; svc.precision = Math.round(30 * clamp(1 - err / 5, 0, 1)); svc.precNote = `Erro ${fmt(err, 1)} cm`; svc.prepScore = 30; svc.prepNote = 'Lâmpada assentada antes da regulagem.'; } record(top, 'beam', 'Facho no regulador', `${fmt(A.v, 1)} / ${fmt(A.h, 1)} cm`, 'carro nivelado'); checkServices(); save('facho'); closeWin('aim'); refresh(); return; }
      G.audio.play('tick'); L.render();
    },
  });
}
// ---------- alinhador
function toeUI(path) {
  const st = S(), car = st.car; car.geom.toeL = car.geom.toeL ?? car.geom.toe / 2; car.geom.toeR = car.geom.toeR ?? car.geom.toe / 2;
  const svc = Object.values(st.services).find((s) => s.type === 'toe' && !s.workDone);
  addEvidence('wheel_FL', 'toe', car.geom.toe);
  const L = openWin({
    id: 'toe', title: 'Alinhador', crumb: 'Eixo dianteiro', cls: 'narrow',
    body: () => `<div class="grid2"><div class="card"><div class="lbl">Esquerda</div><div class="big-num">${fmt(car.geom.toeL, 1)} mm</div><div class="acts"><button class="btn sm" data-act="l-">−</button><button class="btn sm" data-act="l+">+</button></div></div><div class="card"><div class="lbl">Direita</div><div class="big-num">${fmt(car.geom.toeR, 1)} mm</div><div class="acts"><button class="btn sm" data-act="r-">−</button><button class="btn sm" data-act="r+">+</button></div></div></div><p>Convergência total: <b class="mono">${fmt(car.geom.toeL + car.geom.toeR, 1)} mm</b> (referência de jogo 0 ± 0,5) · volante ${Math.abs(car.geom.toeL - car.geom.toeR) < 0.6 ? 'centrado' : 'torto'}</p>`,
    foot: `<button class="btn primary" data-act="ok">Travar contraporcas e concluir</button>`,
    onAct: (a) => {
      const d = { 'l-': ['toeL', -0.5], 'l+': ['toeL', 0.5], 'r-': ['toeR', -0.5], 'r+': ['toeR', 0.5] }[a];
      if (d) { car.geom[d[0]] = Math.round((car.geom[d[0]] + d[1]) * 10) / 10; G.audio.play('tick'); }
      if (a === 'ok') { car.geom.toe = car.geom.toeL + car.geom.toeR; const err = Math.abs(car.geom.toe) + Math.abs(car.geom.toeL - car.geom.toeR) * 0.5; if (svc) { svc.workDone = true; svc.precision = Math.round(30 * clamp(1 - err / 3, 0, 1)); svc.prepScore = 30; svc.precNote = `Convergência ${fmt(car.geom.toe, 1)} mm`; } checkServices(); save('alinhamento'); closeWin('toe'); refresh(); return; }
      L.render();
    },
  });
}
// ---------- arrefecimento: completar e sangrar
async function fillCoolant() {
  const st = S(), car = st.car;
  const need = Math.max(0, 100 - car.fluids.coolant), cost = Math.ceil(need) * FLUID_PRICE.coolant;
  if (st.credits < cost) { toast(`Fluido custa ${cr(cost)}. Saldo insuficiente.`, 'am'); return; }
  ledger('fluido', -cost, 'coolant', 'Fluido de arrefecimento'); car.fluids.coolant = 100;
  G.audio.play('drain'); await wait(600);
  toast('Circuito cheio. Funcionando com o aquecedor aberto para sangrar o ar…', ''); G.audio.play('fan'); await wait(1200);
  car.fluids.coolant = 92; car.coolantBled = true; G.audio.play('beep');
  const svc = Object.values(st.services).find((s) => s.slot === 'radiator' && !s.workDone); if (svc) { svc.workDone = true; svc.precision = 30; svc.precNote = 'Nível estabilizado sem ar.'; svc.counter = true; svc.counterNote = 'Temperatura estável e circuito estanque.'; }
  toast('Ar removido. Reservatório completado. Teste de estanqueidade recomendado.', '');
  checkServices(); save('arrefecimento'); flashMoney(); refresh();
}

// ---------- abastecimento e níveis (seção 25)
function fluidsPanel() {
  const st = S(), f = st.car.fluids;
  const row = (k, name, v, price) => `<div class="card" style="margin-top:8px"><div class="row"><b style="flex:1">${name}</b><span class="mono">${Math.floor(v)}</span></div><div class="bar ${v < 15 ? 'bad' : v < 40 ? 'am' : ''}"><i style="width:${v}%"></i></div><div class="acts"><button class="btn sm" data-act="fuel" data-arg="${k}|5">+5 (${cr(5 * price)})</button><button class="btn sm" data-act="fuel" data-arg="${k}|20">+20 (${cr(20 * price)})</button><button class="btn sm" data-act="fuel" data-arg="${k}|max">Completar</button></div></div>`;
  const broke = f.fuel < 10 && st.credits < Math.ceil(10 - f.fuel) * FLUID_PRICE.fuel;
  return `<div class="side-b"><h3>Abastecimento e níveis</h3><p class="obs">Gasolina 1 Cr por ponto; óleo e fluido 2 Cr por ponto. Completar níveis não paga como reparo.</p>${row('fuel', 'Gasolina', f.fuel, 1)}${row('oil', 'Óleo (nível)', f.oilLevel, 2)}${row('coolant', 'Arrefecimento', f.coolant, 2)}${broke ? '<div class="callout cy">Sem saldo: o apoio cobre a reserva mínima de combustível para reiniciar o ciclo. <button class="btn sm primary" data-act="fuel" data-arg="assist|0">Recuperar mobilidade</button></div>' : ''}</div>`;
}
function fuel(arg) {
  const st = S(), f = st.car.fluids; const [k, n] = arg.split('|');
  if (k === 'assist') { f.fuel = Math.max(f.fuel, 10); ledger('apoio', 0, 'fuel', 'Reserva mínima de combustível (apoio)'); toast('Apoio: gasolina em 10, sem cobrança e sem revenda.', ''); save('apoio'); refresh(); return; }
  const key = k === 'oil' ? 'oilLevel' : k; const price = FLUID_PRICE[k];
  let add = n === 'max' ? 100 - f[key] : +n; add = Math.max(0, Math.min(add, 100 - f[key])); add = Math.floor(add);
  if (!add) { toast('Já está completo.', ''); return; }
  const cost = add * price; if (st.credits < cost) { add = Math.floor(st.credits / price); if (!add) { toast('Saldo insuficiente.', 'am'); return; } }
  ledger(k === 'fuel' ? 'combustível' : 'fluido', -add * price, k, (k === 'fuel' ? 'Gasolina' : k === 'oil' ? 'Óleo' : 'Fluido de arrefecimento') + ` +${add}`);
  f[key] += add; G.audio.play('drain');
  if (k === 'oil' && st.car.leaks.oil) toast('Nível completado, mas há vazamento ativo: o indicador vai cair de novo.', 'am');
  save('abastecimento'); flashMoney(); refresh();
}

// ---------- posto do motorista: chave, luzes e revisão periódica
function dashPanel() {
  const st = S(); const rev = st.revision.open && st.services[st.revision.open];
  return `<div class="side-b"><h3>Posto do motorista</h3><p class="obs">Chave, painel e comandos.</p><div class="acts"><button class="btn primary" data-act="key">Girar a chave</button><button class="btn" data-act="lights">${G.ws.lights ? 'Apagar' : 'Acender'} faróis</button>${G.ws.engine.on ? '<button class="btn" data-act="engineOff">Desligar motor</button>' : ''}</div>
    ${rev ? `<div class="callout am">Revisão dos ${fmt(rev.km, 0)} km aberta. <button class="btn sm primary" data-act="revision">Abrir lista</button></div>` : ''}</div>`;
}
G.ui.engineOff = () => { G.ws.engineStop(); refresh(); };
export function revisionUI() {
  const st = S(), svc = st.services[st.revision.open]; if (!svc) return;
  svc.check = svc.check || {};
  const items = [['t_FL', 'Sulco: dianteiro esquerdo', 'sulco'], ['t_FR', 'Sulco: dianteiro direito', 'sulco'], ['t_RL', 'Sulco: traseiro esquerdo', 'sulco'], ['t_RR', 'Sulco: traseiro direito', 'sulco'], ['oil', 'Óleo (vareta)', null], ['cool', 'Arrefecimento (reservatório)', null], ['fuel', 'Combustível (marcador)', null], ['lights', 'Luzes e sinalização', null]];
  const L = openWin({
    id: 'revision', title: `Revisão dos ${fmt(svc.km, 0)} km`, crumb: 'Preventiva · base 20, até 110 Cr', cls: 'mid',
    body: () => `<div class="links">${items.map(([k, n, tool]) => `<div class="link" data-act="it" data-arg="${k}"><span class="n" style="background:${svc.check[k] ? 'var(--ok)' : 'var(--amber)'}">${svc.check[k] ? '✓' : '•'}</span><span class="nm">${esc(n)}${svc.check[k] ? `<br><span class="dim mono">${esc(svc.check[k])}</span>` : ''}</span>${tool ? `<span class="st">${esc(tool === 'sulco' ? 'medidor de sulco' : '')}</span>` : ''}</div>`).join('')}</div>`,
    foot: `<button class="btn" data-act="close">Depois</button><button class="btn primary" data-act="done">Registrar e conferir</button>`,
    onAct: (a, e) => {
      if (a === 'it') {
        const k = e.dataset.arg;
        if (k.startsWith('t_')) { if (!needTool('sulco')) return; const wi = instOf('wheel_' + k.slice(2)); const t = wi && st.inst[wi.children.tire]; if (!t) return; const v = t.meta.tread || [0.8 + t.cond * 0.07]; svc.check[k] = `${fmt(Math.min(...v), 1)} mm`; record('wheel_' + k.slice(2) + '/tire', 'tread', 'Sulco (revisão)', svc.check[k], 'revisão periódica'); if (t.cond < 20 && !Object.values(st.defects).some((d) => d.slot === 'wheel_' + k.slice(2) + '/tire' && !d.resolved)) newDefect('wheel_' + k.slice(2) + '/tire', 'worn', `Pneu ${SLOTS['wheel_' + k.slice(2)].name.replace('Roda ', '')} com sulco abaixo do limite de jogo`, 'block', 'desgaste', { known: true }); }
        if (k === 'oil') { svc.check.oil = `nível ${Math.round(st.car.fluids.oilLevel)} · ${st.car.fluids.oilQuality > 45 ? 'condição aceitável' : 'degradado'}`; if (st.car.fluids.oilQuality < 50 && !Object.values(st.defects).some((d) => d.type === 'oil' && !d.resolved)) newDefect('engine', 'oil', 'Óleo degradado: troca indicada', 'func', 'desgaste', { known: true }); }
        if (k === 'cool') svc.check.cool = `nível ${Math.round(st.car.fluids.coolant)}`;
        if (k === 'fuel') svc.check.fuel = `${Math.round(st.car.fluids.fuel)}`;
        if (k === 'lights') { G.ws.lights = true; const bad = ['headlight_L', 'headlight_R', 'taillight_L', 'taillight_R'].filter((h) => !instOf(h) || st.car.lamps[h]?.broken); svc.check.lights = bad.length ? 'inoperantes: ' + bad.map((h) => SLOTS[h].name.toLowerCase()).join(', ') : 'todas funcionando'; }
        G.audio.play('tick'); save('revisão'); L.render(); return;
      }
      if (a === 'done') {
        const n = Object.keys(svc.check).length; if (n < 3) { toast('Meça mais itens antes de registrar.', 'am'); return; }
        svc.workDone = true; checkServices();
        const tires = ['t_FL', 't_FR', 't_RL', 't_RR'].filter((k) => svc.check[k]).length, lv = ['oil', 'cool', 'fuel'].filter((k) => svc.check[k]).length;
        const q = Math.round(tires * 10 + lv * 10 + (svc.check.lights ? 30 : 0));
        const res = { q, items: [{ label: 'Pneus medidos', max: 40, pts: tires * 10 }, { label: 'Níveis conferidos', max: 30, pts: lv * 10 }, { label: 'Luzes testadas', max: 30, pts: svc.check.lights ? 30 : 0 }], critical: null, ev: { pts: 20 } };
        const pay = payBonus(svc, q, 'Revisão periódica'); st.defects[svc.defect].resolved = true; st.revision.open = null;
        learn(svc, res); save('revisão'); closeWin('revision'); showTestResult(svc, res, pay); flashMoney(); refresh();
      }
    },
  });
}

// ---------- refixar capa solta com presilhas novas (dano de colisão: limitado ao custo do insumo)
function refix(id) {
  const st = S(), svc = st.services[id]; if (!svc) return;
  if (!useConsumable('presilhas')) { toast('Sem jogo de presilhas no estoque.', 'am'); G.ui.shop(null, 'presilhas'); return; }
  if (!needTool('alicate_presilha')) { st.consum.presilhas++; return; }
  st.car.hang[svc.slot] = 0; svc.workDone = true; svc.prepScore = 30; svc.prepNote = 'Abas recuperadas, presilhas novas.'; svc.precision = 30; svc.precNote = 'Vãos e apoios conferidos.';
  G.audio.play('clipIn'); checkServices(); save('refixação'); toast('Capa refixada. Teste o serviço.', ''); refresh();
}
// ---------- troca de óleo e filtro (L01): bandeja, bujão com arruela nova, filtro, nível e estanqueidade
function oilChange(id) {
  const st = S(), svc = st.services[id], car = st.car; if (!svc) return;
  if (!(car.lift.h > 1 && car.lift.locked)) return safetyStop('Sem apoio confirmado. Eleve à altura inferior e trave o elevador para acessar o bujão e o filtro.', 'wheel_FR');
  if (!svc.kitUsed) { if (!useConsumable('kit_revisao')) { toast('Sem kit de revisão no estoque.', 'am'); G.ui.shop(null, 'kit_revisao'); return; } svc.kitUsed = true; }
  const steps = [['drain', 'Drenar na bandeja coletora', 'bandeja'], ['plug', 'Soltar o bujão (17 mm)', 'soq17'], ['filter', 'Remover o filtro (chave de filtro)', 'chave_filtro'], ['newf', 'Instalar filtro novo (aperto à mão)', null], ['washer', 'Bujão com arruela nova (uso único)', 'soq17'], ['torque', 'Aperto do bujão: 25 N·m (simulação)', 'torq'], ['fill', 'Completar o óleo do kit', null], ['leak', 'Funcionar e conferir vazamentos', null]];
  svc.oil = svc.oil || {};
  const L = openWin({ id: 'oil', title: 'Troca de óleo e filtro', crumb: 'Lubrificação · descarte encerra a tarefa', cls: 'mid', clear: true, dock: 'left',
    body: () => `<div class="links">${steps.map(([k, n, t], i) => `<div class="link" data-act="st" data-arg="${k}"><span class="n" style="background:${svc.oil[k] ? 'var(--ok)' : 'var(--cyan)'}">${svc.oil[k] ? '✓' : i + 1}</span><span class="nm">${esc(n)}</span>${t ? `<span class="st">${esc(t)}</span>` : ''}</div>`).join('')}</div>`,
    foot: '<button class="btn" data-act="close">Fechar</button>',
    onAct: (a, el) => {
      if (a !== 'st') return; const k = el.dataset.arg, i = steps.findIndex((x) => x[0] === k);
      if (i > 0 && !svc.oil[steps[i - 1][0]]) { toast('Siga a ordem da ficha.', 'am'); return; }
      const t = steps[i][2]; if (t && !needTool(t)) return;
      svc.oil[k] = true; G.audio.play(k === 'drain' || k === 'fill' ? 'drain' : k === 'torque' ? 'torque' : 'ratchet');
      if (k === 'fill') { car.fluids.oilQuality = 100; car.fluids.oilLevel = 90; }
      if (k === 'leak') { svc.workDone = true; svc.prepScore = 30; svc.prepNote = 'Bujão com arruela nova e filtro conferidos.'; svc.precision = 30; svc.precNote = 'Nível dentro da faixa.'; svc.counter = true; svc.counterNote = 'Sem vazamento depois de funcionar.'; checkServices(); closeWin('oil'); toast('Óleo trocado. Teste o serviço; o óleo usado vai para descarte.', ''); }
      save('óleo'); L.render(); refresh();
    } });
}

// ---------- pastilhas e lonas: elevador, pinças, sapatas, assentamento e banco de freios
function brakeJob(id) {
  const st = S(), svc = st.services[id], car = st.car; if (!svc) return;
  if (!(car.lift.h >= 0.3 && car.lift.locked && ['fl', 'fr', 'rl', 'rr'].every((k) => car.lift.pads[k]))) return safetyStop('Sem apoio confirmado. O carro pode cair. Posicione os apoios, eleve e trave antes de mexer nos freios.', 'wheel_FL');
  if (!svc.kitUsed) { if (!useConsumable('pastilhas')) { toast('Sem jogo de pastilhas e lonas no estoque.', 'am'); G.ui.shop(null, 'pastilhas'); return; } svc.kitUsed = true; }
  const steps = [['caliper', 'Soltar os parafusos das pinças dianteiras', 'soq13'], ['pads', 'Trocar as pastilhas e recuar os pistões', null], ['torque', 'Aperto das pinças: 28 N·m (simulação)', 'torq'], ['drum', 'Trocar as lonas traseiras e regular', null], ['pedal', 'Bombear o pedal até a pastilha encostar', null], ['bench', 'Banco de freios: equilíbrio por eixo', null]];
  svc.br = svc.br || {};
  const L = openWin({ id: 'brakes', title: 'Pastilhas e lonas', crumb: 'Rodas, freios e transmissão', cls: 'mid', clear: true, dock: 'left',
    body: () => `<div class="links">${steps.map(([k, n, t], i) => `<div class="link" data-act="st" data-arg="${k}"><span class="n" style="background:${svc.br[k] ? 'var(--ok)' : 'var(--cyan)'}">${svc.br[k] ? '✓' : i + 1}</span><span class="nm">${esc(n)}</span>${t ? `<span class="st">${esc(t)}</span>` : ''}</div>`).join('')}</div><p class="dim" style="font-size:.82rem">Freios exigem estação apropriada e inspeção qualificada: sem improvisos e sem teste na rodovia com falha crítica.</p>`,
    foot: '<button class="btn" data-act="close">Fechar</button>',
    onAct: (a, el) => {
      if (a !== 'st') return; const k = el.dataset.arg, i = steps.findIndex((x) => x[0] === k);
      if (i > 0 && !svc.br[steps[i - 1][0]]) { toast('Siga a ordem da ficha.', 'am'); return; }
      const t = steps[i][2]; if (t && !needTool(t)) return;
      svc.br[k] = true; G.audio.play(k === 'torque' ? 'torque' : k === 'bench' ? 'spin' : 'ratchet');
      if (k === 'bench') { car.brakes.F = 100; car.brakes.R = 100; svc.workDone = true; svc.prepScore = 30; svc.prepNote = 'Pinças com aperto da ficha.'; svc.precision = 30; svc.precNote = 'Equilíbrio por eixo dentro da faixa.'; svc.counter = true; svc.counterNote = 'Banco de freios aprovado.'; checkServices(); closeWin('brakes'); toast('Freios renovados. Teste o serviço.', ''); }
      save('freios'); L.render(); refresh();
    } });
}
