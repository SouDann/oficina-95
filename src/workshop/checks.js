// Testes que comprovam o serviço, modelo elétrico didático, teste geral da chave e lista de pré-saída (seções 18–26).
import { G } from '../ctx.js';
import { DEFS, SLOTS } from '../data/parts.js';
import { instOf } from '../state.js';
import { S, allChecked, engineOn, isOpen, liftPadsOk, serviceOf } from './logic.js';
import { clamp, r1, fmt } from '../util.js';

// ---------- porta: regulagem com quatro pontos de comparação (até 10 cada)
export function doorAlign(slot) { const a = S().car.align?.[slot]; return a || null; }
export function alignPoints(a) {
  if (!a) return null;
  const P1 = 4 + a.x, P2 = 4 - a.x;
  const sc = (dev, tol) => Math.round(10 * Math.max(0, 1 - Math.abs(dev) / tol));
  const flush = (Math.abs(a.f) + Math.abs(a.r)) / 2;
  return [
    { id: 'P1', name: 'Folga dianteira (para-lama)', val: P1, ref: 4, unit: 'mm', pts: sc(a.x, 1.5) },
    { id: 'P2', name: 'Folga traseira (porta traseira)', val: P2, ref: 4, unit: 'mm', pts: sc(a.x, 1.5) },
    { id: 'P3', name: 'Altura da linha da carroceria', val: a.y, ref: 0, unit: 'mm', pts: sc(a.y, 3) },
    { id: 'P4', name: 'Nivelamento (frente / trás)', val: `${r1(a.f)} / ${r1(a.r)}`, ref: '0 / 0', unit: 'mm', pts: sc(flush, 2) },
  ];
}
export function doorLatches(slot) {
  const d = instOf(slot); if (!d) return false;
  if (d.item === 'orig' && d.cond < 40) return false;
  const lock = d.children.lock && S().inst[d.children.lock];
  if (!lock || !allChecked(lock)) return false;
  const a = doorAlign(slot); if (a && (Math.abs(a.y) > 2.5 || Math.abs(a.r) > 2.5)) return false;
  return ['hu1', 'hu2', 'hl1', 'hl2'].every((h) => d.links[h] !== 'out');
}

// ---------- modelo elétrico didático da bateria e cabos (valores de simulação)
export function batteryModel() {
  const bi = instOf('battery'); if (!bi) return null;
  const charge = bi.meta.charge ?? 0.85, integ = bi.cond;
  return { E: 11.6 + 1.05 * charge, Ri: 0.012 + ((100 - integ) / 100) * 0.05, integ, charge, inst: bi };
}
export function circuit({ crank = false, lights = false, key = false } = {}) {
  const bm = batteryModel(); const bi = bm?.inst;
  if (!bm) return { present: false, V: {} };
  const connected = bi.links.pos !== 'out' && bi.links.neg !== 'out' && bi.links.pos !== 'damaged' && bi.links.neg !== 'damaged';
  const running = engineOn() && connected;
  const canCrank = bm.E - 160 * bm.Ri >= 9.0;
  let I = 0, Vt;
  if (running) { Vt = 14.12 - (lights ? 0.12 : 0); I = 0; }
  else if (connected) { if (key) I += 4; if (lights) I += 9; if (crank) I += canCrank ? 160 : 70; Vt = bm.E - I * bm.Ri; }
  else Vt = bm.E;
  const rp = 0.0011 + (bi.links.pos === 'seated' ? 0.006 : 0) + (S().car.batteryClean === false ? 0.002 : 0);
  const rg = 0.0009 + (bi.links.neg === 'seated' ? 0.006 : 0);
  const V = { Bp: Vt, Bn: 0 };
  if (connected) { V.ST = Vt - I * rp; V.EG = I * rg; V.CH = I * (rg + 0.0003); V.ALT = running ? Vt + 0.06 : Vt - I * rp * 0.4; }
  return { present: true, connected, running, Vt, I, V, canCrank, cranks: crank && connected && canCrank, bm };
}
export function capacityTest() {
  const bm = batteryModel(); if (!bm) return null;
  const cca = Math.round(450 * (bm.integ / 100) * (0.7 + 0.3 * bm.charge));
  const v = r1(bm.E);
  if (bm.integ < 40) return { v, cca, verdict: 'REPROVADA', txt: `Tensão ${fmt(v, 1)} V · corrente de partida medida ${cca} A de 450 A. Capacidade insuficiente: substituir.` };
  if (bm.charge < 0.5) return { v, cca, verdict: 'RECARREGAR', txt: `Tensão ${fmt(v, 1)} V · carga baixa. Recarregue e repita o teste.` };
  return { v, cca, verdict: 'APROVADA', txt: `Tensão ${fmt(v, 1)} V · ${cca} A de 450 A. Bateria aprovada.` };
}

// ---------- teste geral pela chave: o painel pode acender, o motor pode funcionar e o carro pode estar apto (seção 26)
export function keyCheck() {
  const st = S(), car = st.car, out = { steps: [] };
  const prep = [];
  for (const w of ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR']) { const i = instOf(w); if (!i || !allChecked(i)) prep.push('Roda solta ou fora do cubo: ' + SLOTS[w].name.toLowerCase() + '.'); }
  if (car.lift.h > 0.05) prep.push('Carro elevado: desça e destrave o elevador.');
  if (!instOf('radiator') || car.fluids.coolant < 20) prep.push('Circuito de arrefecimento aberto ou sem fluido.');
  if (car.fluids.oilLevel < 20) prep.push('Nível de óleo abaixo do mínimo.');
  if (prep.length) { out.prepBlock = prep; return out; }
  const c = circuit({ key: true });
  const panel = c.present && c.connected && c.Vt > 9.5;
  out.panel = panel ? (c.Vt < 12.2 ? 'acende e pisca' : 'acende') : 'silêncio';
  if (!panel) { out.crank = 'silêncio'; out.result = 'O painel não acende.'; return out; }
  const cr = circuit({ key: true, crank: true });
  out.crankV = cr.Vt;
  if (!cr.canCrank) { out.crank = 'clique'; out.result = 'Só um clique. As luzes enfraquecem e o motor não gira.'; return out; }
  out.crank = 'gira';
  const ok = car.fluids.fuel > 0 && st.car.engineMap !== 'incompatível';
  out.run = ok ? 'marcha lenta estável' : 'gira, mas não pega';
  out.result = ok ? 'O motor pega. O conta-giros se estabiliza.' : 'O motor gira, mas não pega.';
  out.started = ok;
  return out;
}

// ---------- pré-saída: o que precisa acontecer para liberar a rodovia
export function prexit() {
  const st = S(), car = st.car, G6 = [];
  const grp = (id, name) => { const g = { id, name, items: [] }; G6.push(g); return g; };
  const add = (g, label, path, sev = 'block') => g.items.push({ label, path, sev });
  const g1 = grp('prep', 'Preparação');
  for (const [slot, id] of Object.entries(car.slots)) {
    const sd = SLOTS[slot], i = id && st.inst[id];
    if (!i) { if (!['mirror_L', 'mirror_R', 'grille', 'exhaust'].includes(slot)) add(g1, `${sd.name}: peça ausente.`, slot); continue; }
    if (!allChecked(i)) add(g1, `${sd.name}: fixações ou conexões abertas.`, slot);
    for (const [c, cid] of Object.entries(i.children || {})) {
      const ci = cid && st.inst[cid];
      if (!ci) add(g1, `${sd.name}: falta ${DEFS[DEFS[i.def].children[c]].name.toLowerCase()}.`, slot + '/' + c);
      else if (!allChecked(ci) && DEFS[ci.def].links.length) add(g1, `${DEFS[ci.def].name} (${sd.name.toLowerCase()}): fixações abertas.`, slot + '/' + c);
    }
  }
  if (car.lift.h > 0.05) add(g1, 'Carro elevado: desça e destrave o elevador.', 'lift');
  if (car.doorSupport) add(g1, 'Suporte de porta ainda posicionado.', car.doorSupport);
  if (car.leaks?.radiator) add(g1, 'Vazamento ativo no arrefecimento.', 'radiator');
  const g2 = grp('arranque', 'Painel e arranque');
  const c = circuit({ key: true, crank: true });
  if (!c.present || !c.connected) add(g2, 'Bateria ausente ou desconectada.', 'battery');
  else if (!st.flags.keyTried) add(g2, 'Teste pela chave pendente.', 'key', 'test');
  else if (!c.canCrank) add(g2, 'Arranque reprovado: só um clique.', 'battery');
  const g3 = grp('func', 'Funcionamento');
  if (car.fluids.fuel <= 0) add(g3, 'Sem combustível.', 'fluids');
  if (!st.flags.engineRanOk && c.canCrank) add(g3, 'Dê a partida para confirmar a marcha lenta.', 'key', 'test');
  const g4 = grp('tracao', 'Tração e controle');
  for (const w of ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR']) {
    const wi = instOf(w); if (!wi) continue;
    const t = wi.children.tire && st.inst[wi.children.tire];
    if (!t) add(g4, `${SLOTS[w].name}: sem pneu.`, w);
    else if (t.cond < 20) add(g4, `${SLOTS[w].name}: pneu reprovado na inspeção (sulco).`, w + '/tire');
    else if (t.meta.fresh && !(t.meta.pressure > 0)) add(g4, `${SLOTS[w].name}: pneu sem calibragem.`, w + '/tire');
    if (t?.flags?.cut) add(g4, `${SLOTS[w].name}: pneu cortado.`, w + '/tire');
    if (wi.flags?.bent) add(g4, `${SLOTS[w].name}: aro empenado.`, w);
  }
  const svcT = Object.values(st.services).filter((s) => s.slot.startsWith('wheel_') && s.installed && !s.tested);
  for (const s of svcT) add(g4, `${SLOTS[s.slot.split('/')[0]].name}: falta o ensaio de rolagem.`, s.slot, 'test');
  if (Math.abs(car.geom.toe) > 1.5) add(g4, 'Geometria dianteira fora: o carro puxa.', 'wheel_FL');
  if (car.brakes.F < 20 || car.brakes.R < 20) add(g4, 'Freios abaixo do limite.', 'wheel_FL');
  const g5 = grp('carroceria', 'Carroceria e visão');
  for (const d of ['door_FL', 'door_FR', 'door_RL', 'door_RR']) if (instOf(d) && !doorLatches(d)) add(g5, `${SLOTS[d].name}: não trava.`, d);
  if (car.hoodOpen) add(g5, 'Capô aberto.', 'hood', 'test');
  if (car.gateOpen) add(g5, 'Tampa traseira aberta.', 'tailgate', 'test');
  for (const d of ['door_FL', 'door_FR', 'door_RL', 'door_RR']) if (isOpen(d)) add(g5, `${SLOTS[d].name}: aberta.`, d, 'test');
  for (const h of ['headlight_L', 'headlight_R']) { const lp = car.lamps[h] || {}; if (!instOf(h) || lp.broken || (lp.opaque || 0) > 0.85) add(g5, `${SLOTS[h].name}: iluminação abaixo do mínimo.`, h); }
  for (const h of ['taillight_L', 'taillight_R']) { const lp = car.lamps[h] || {}; if (!instOf(h) || lp.broken) add(g5, `${SLOTS[h].name}: sinalização inoperante.`, h); }
  for (const m of ['mirror_L', 'mirror_R']) if (!instOf(m)) add(g5, `${SLOTS[m].name}: ausente.`, m);
  for (const [k, v] of Object.entries(car.hang || {})) if (v > 0.3) add(g5, `${SLOTS[k]?.name || k}: peça solta pendurada.`, k);
  const g6 = grp('reservas', 'Reservas de jogo');
  if (car.fluids.fuel < 10) add(g6, `Gasolina em ${Math.floor(car.fluids.fuel)}: mínimo 10.`, 'fluids');
  if (car.fluids.oilLevel < 40) add(g6, `Óleo em ${Math.floor(car.fluids.oilLevel)}: mínimo 40.`, 'fluids');
  if (car.fluids.coolant < 40) add(g6, `Arrefecimento em ${Math.floor(car.fluids.coolant)}: mínimo 40.`, 'fluids');
  const total = G6.reduce((a, g) => a + g.items.length, 0);
  return { groups: G6, total, ok: total === 0 };
}

// ---------- avaliação de cada serviço (nota Q de 0 a 100)
const EVID = {
  deformed: [['inspect', 10, 'Inspeção visual da chapa e das dobradiças'], ['gap', 10, 'Folgas medidas e comparadas']],
  capacity: [['rest', 5, 'Tensão em repouso'], ['load', 10, 'Ensaio sob carga ou teste de capacidade'], ['drop', 5, 'Perda nos cabos sob carga']],
  worn: [['tread', 10, 'Sulco medido em mais de uma posição'], ['tread_opp', 10, 'Pneu do mesmo eixo comparado']],
  opaque: [['inspect', 10, 'Inspeção da lente'], ['beam', 10, 'Facho comparado com o lado oposto']],
  leak: [['inspect', 10, 'Sinais de perda localizados'], ['pressure', 10, 'Teste de estanqueidade']],
  toe: [['toe', 20, 'Convergência medida no alinhador']],
  oil: [['oil_check', 20, 'Nível e condição do óleo conferidos']],
};
export function evidenceScore(def) {
  const rules = EVID[def.type] || [['inspect', 20, 'Dano inspecionado antes de decidir']];
  const items = rules.map(([k, max, label]) => ({ label, max, pts: def.evidence[k] && def.evidence[k].before !== false ? max : 0 }));
  return { pts: items.reduce((a, b) => a + b.pts, 0), items };
}
const linksScore = (inst, max) => {
  if (!inst) return 0;
  const L = DEFS[inst.def].links; if (!L.length) return max;
  let ok = 0;
  for (const l of L) { const s = inst.links[l.id]; if (s === 'checked' && (!l.nm || Math.abs((inst.torque[l.id] || 0) - l.nm) <= l.nm * 0.15 + 0.5)) ok++; else if (s === 'checked' || s === 'seated') ok += 0.4; }
  return Math.round((max * ok) / L.length);
};

export function runTest(svc) {
  const st = S(), def = st.defects[svc.defect];
  const ev = evidenceScore(def);
  const items = [], warn = [];
  let critical = null, q = 0;
  const kindKey = svc.type === 'deformed' ? 'door' : svc.type === 'capacity' ? 'battery' : (svc.type === 'worn' || svc.type === 'cut') ? 'tire' : svc.kind;
  if (kindKey === 'door') {
    const slot = svc.slot, d = instOf(slot);
    const ab = d && d.links.lim === 'checked' && ['hu1', 'hu2', 'hl1', 'hl2'].every((h) => d.links[h] !== 'out');
    items.push({ label: 'Abertura completa', max: 25, pts: ab ? 25 : 0, note: ab ? 'Curso livre até o limitador.' : 'Limitador solto: a porta passa do curso.' });
    const latch = doorLatches(slot);
    items.push({ label: 'Fechamento e trava', max: 25, pts: latch ? 25 : 0, note: latch ? 'Fecha sem retorno e mantém a retenção.' : 'Não trava.' });
    if (!latch) critical = 'A porta não trava.';
    const a = doorAlign(slot), pts = alignPoints(a);
    const torqued = d && ['hu1', 'hu2', 'hl1', 'hl2'].every((h) => d.links[h] === 'checked');
    const al = pts && torqued ? pts.reduce((x, p) => x + p.pts, 0) : 0;
    items.push({ label: 'Alinhamento (4 pontos)', max: 40, pts: al, note: !torqued ? 'Dobradiças sem aperto final: a regulagem não se mantém.' : pts.map((p) => `${p.id} ${p.pts}`).join(' · ') });
    const trim = d?.children.trim && st.inst[d.children.trim], reg = d?.children.regulator && st.inst[d.children.regulator];
    const ved = trim && allChecked(trim) && reg && allChecked(reg) ? 10 : trim ? 5 : 0;
    items.push({ label: 'Vedação e acabamento', max: 10, pts: ved, note: ved === 10 ? 'Forro firme, vedação contínua, sem ruído.' : 'Forro ou vidro incompletos.' });
    const conn = d?.links.conn;
    if (conn === 'seated') { critical = critical || 'O vidro funciona com a porta parada e falha ao abrir. O gráfico guarda o instante da interrupção: examine a retenção do conector e a rota do chicote.'; warn.push('Trava secundária aberta no conector da coluna A.'); }
    if (!reg || !trim) critical = critical || 'Funções elétricas da porta incompletas.';
    q = items.reduce((x, i) => x + i.pts, 0);
    return { q, items, critical, warn, ev };
  }
  if (kindKey === 'battery') {
    const b = instOf('battery');
    items.push({ label: 'Evidência de diagnóstico', max: 20, pts: ev.pts, note: ev.items.map((i) => `${i.label} ${i.pts}/${i.max}`).join(' · ') });
    let m = 0; const notes = [];
    for (const [k, mx] of [['neg', 8], ['pos', 8], ['hold', 7]]) { const okk = b.links[k] === 'checked' && Math.abs((b.torque[k] || 0) - DEFS.battery.links.find((l) => l.id === k).nm) <= 1; m += okk ? mx : b.links[k] === 'checked' ? mx / 2 : 0; if (!okk) notes.push(k === 'hold' ? 'fixação' : `terminal ${k === 'neg' ? '−' : '+'}`); }
    if (st.car.batteryClean) m += 7; else notes.push('polos sem limpeza');
    items.push({ label: 'Montagem e conexões', max: 30, pts: Math.round(m), note: notes.length ? 'Pendente: ' + notes.join(', ') : 'Torques e limpeza conferidos.' });
    const c = circuit({ key: true, crank: true });
    items.push({ label: 'Precisão funcional', max: 30, pts: c.canCrank && st.flags.engineRanOk ? 30 : c.canCrank ? 15 : 0, note: st.flags.engineRanOk ? 'Arranque e marcha lenta confirmados.' : 'Dê a partida pela chave.' });
    const ch = st.measures.some((x) => x.kind === 'charge' && x.t > (svc.installedAt || 0));
    items.push({ label: 'Contraprova', max: 20, pts: ch ? 20 : 0, note: ch ? 'Sistema de carga testado com consumidores ligados.' : 'Meça a tensão nos polos com o motor funcionando e os faróis ligados.' });
    if (!c.canCrank) critical = 'O motor não gira.';
  } else if (kindKey === 'tire') {
    const w = svc.slot.split('/')[0], wi = instOf(w), t = wi && st.inst[wi.children.tire];
    items.push({ label: 'Evidência de diagnóstico', max: 20, pts: ev.pts, note: ev.items.map((i) => `${i.label} ${i.pts}/${i.max}`).join(' · ') });
    let m = 0; const notes = [];
    for (const l of DEFS.wheel.links) { if (wi.links[l.id] === 'checked' && Math.abs((wi.torque[l.id] || 0) - l.nm) <= 11) m += 5; else notes.push(l.name.toLowerCase()); }
    const o = wi.order; const opp = { b1: 'b2', b2: 'b1', b3: 'b4', b4: 'b3' };
    const star = o.length >= 4 && opp[o[0]] === o[1] && opp[o[2]] === o[3];
    if (star) m += 10; else notes.push('sequência em estrela');
    items.push({ label: 'Montagem e conexões', max: 30, pts: m, note: notes.length ? 'Pendente: ' + notes.join(', ') : 'Torque e estrela conferidos.' });
    const pr = t?.meta.pressure || 0, prPts = Math.abs(pr - 30) <= 0.5 ? 10 : Math.abs(pr - 30) <= 2 ? 5 : 0;
    const res = t?.meta.residual || [99, 99], bal = res.reduce((a, g) => a + (g <= 5 ? 10 : g <= 15 ? 5 : 0), 0);
    items.push({ label: 'Precisão funcional', max: 30, pts: prPts + bal, note: `Pressão ${fmt(pr, 1)} psi · resíduo ${res.map((g) => g + ' g').join(' / ')}` });
    const roll = !!svc.rollOk;
    items.push({ label: 'Contraprova', max: 20, pts: roll ? 20 : 0, note: roll ? 'Ensaio de rolagem sem vibração.' : 'Faça o ensaio de rolagem com o carro no chão.' });
    if (!allChecked(wi)) critical = 'Parafusos de roda sem aperto final.';
    if (!t || t.cond < 20) critical = 'Pneu reprovado.';
  } else {
    // serviços genéricos: evidência 20, montagem 30, regulagem/precisão 30, contraprova 20 (seção 24)
    const top = svc.slot.split('/')[0];
    items.push({ label: 'Evidência de diagnóstico', max: 20, pts: ev.pts, note: ev.items.map((i) => `${i.label} ${i.pts}/${i.max}`).join(' · ') });
    const inst = instOf(svc.slot);
    const prec = svc.precision ?? null;
    if (svc.kind === 'replace') items.push({ label: 'Montagem e conexões', max: 30, pts: linksScore(inst, 30), note: inst && allChecked(inst) ? 'Fixações conferidas.' : 'Há fixações sem conferência.' });
    else items.push({ label: 'Preparação e proteção', max: 30, pts: Math.round(svc.prepScore ?? 0), note: svc.prepNote || '' });
    items.push({ label: 'Regulagem ou precisão funcional', max: 30, pts: Math.round(prec ?? (inst && allChecked(inst) ? 30 : 0)), note: svc.precNote || '' });
    const cp = !!svc.counter;
    items.push({ label: 'Contraprova', max: 20, pts: cp ? 20 : 0, note: cp ? svc.counterNote || 'Teste repetido na condição de uso.' : svc.counterHint || 'Repita o teste na condição de uso.' });
    if (svc.kind === 'replace' && (!inst || !allChecked(inst))) critical = 'Fixações obrigatórias pendentes.';
  }
  q = items.reduce((x, i) => x + i.pts, 0);
  return { q: clamp(Math.round(q), 0, 100), items, critical, warn, ev };
}
