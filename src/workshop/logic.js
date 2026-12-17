// Regras de montagem (seção 12), segurança (seção 08), serviços e pagamento (seções 24 e 25).
import { G } from '../ctx.js';
import { DEFS, SLOTS, PANEL_NAMES } from '../data/parts.js';
import { ITEM } from '../data/catalog.js';
import { ledger, newInstance, instOf } from '../state.js';
import { roundHalfUp, clamp, fmt } from '../util.js';
import { TOOL } from '../data/tools.js';

export const S = () => G.state;
export const linkDef = (inst, id) => DEFS[inst.def].links.find((l) => l.id === id);
export const STATE_TXT = { checked: 'conferido', seated: 'assentado, sem conferência', loose: 'parcialmente solto', out: 'fora, na bandeja', damaged: 'danificado' };
export const STATE_TXT_C = { checked: 'travado', seated: 'só trava primária', out: 'desconectado', damaged: 'terminal danificado' };
export const STATE_TXT_CLIP = { checked: 'encaixada', out: 'solta', damaged: 'quebrada' };
export const stateTxt = (l, s) => (l.t === 'connector' ? STATE_TXT_C[s] : l.t === 'clip' || l.t === 'clamp' ? STATE_TXT_CLIP[s] : STATE_TXT[s]) || s;
const isTurn = (l) => ['bolt', 'nut', 'screw'].includes(l.t);
export const pathName = (path) => { const [top, c] = path.split('/'); const sd = SLOTS[top]; if (!c) return sd?.name || PANEL_NAMES[top] || top; const cd = DEFS[DEFS[sd.def].children[c]]; return `${cd.name} · ${sd.name}`; };

// ---------- onde está uma instância
export function whereIs(inst) {
  const st = S();
  for (const [s, id] of Object.entries(st.car.slots)) {
    if (id === inst.id) return { where: 'car', path: s };
    const p = id && st.inst[id];
    if (p) for (const [c, cid] of Object.entries(p.children || {})) if (cid === inst.id) return { where: 'car', path: s + '/' + c, parent: p };
  }
  for (const p of Object.values(st.inst)) {
    if (p.loc === 'car' || !p.children) continue;
    for (const [c, cid] of Object.entries(p.children)) if (cid === inst.id) return { where: p.loc || 'bancada', path: null, parent: p, child: c };
  }
  return { where: inst.loc || 'avaliacao', path: null };
}
export const isOpen = (slot) => (S().car.doors[slot] || 0) > 0.5;
export const engineOn = () => !!G.ws?.engine?.on;

// ---------- acesso e ordem
function access(inst, ctx, l, removing) {
  const st = S(), car = st.car, d = DEFS[inst.def], why = [];
  if (ctx.where === 'car') {
    const top = ctx.path.split('/')[0];
    if (engineOn() && (['battery', 'radiator'].includes(top) || top.startsWith('wheel') || top.startsWith('headlight') || top === 'grille'))
      return { block: 'Motor funcionando: desligue antes de intervir. Afaste as ferramentas das partes móveis e da ventoinha.' };
    if ((d.needOpen === true || ctx.path.includes('/')) && top.startsWith('door_') && !isOpen(top)) why.push('Abra a porta para alcançar este ponto.');
    if (d.needOpen === 'door' && !isOpen('door_F' + SLOTS[top].side)) why.push('Abra a porta dianteira deste lado para alcançar as porcas internas.');
    if (d.needHood && !car.hoodOpen && top !== 'hood') why.push('Abra o capô.');
    if (top === 'hood' && !car.hoodOpen) why.push('Abra o capô para alcançar as dobradiças.');
    if (d.needGate && !car.gateOpen) why.push('Abra a tampa traseira.');
    if (d.under && !(car.lift.h > 1 && car.lift.locked)) return { block: 'Sem apoio confirmado. O carro pode cair. Eleve no elevador com os apoios da ficha e trave antes de acessar a parte inferior.' };
    if (d.ppe) { const miss = d.ppe.filter((p) => !G.ws?.ppe?.[p]); if (miss.length) return { block: `Use ${miss.map((p) => TOOL[p].name.toLowerCase()).join(' e ')}: risco de eletrólito e faísca na bateria.` }; }
    if (d.cold && car.fluids.temp > 50) return { block: 'Circuito quente ou pressurizado. Não abra agora: aguarde esfriar e confira as condições de novo.', wait: true };
    if (d.drain && ['hs', 'hi'].includes(l.id) && removing && car.fluids.coolant > 0) why.push('Posicione a bandeja coletora e drene o circuito antes de soltar as mangueiras.');
  }
  if (d.needsOff) {
    const parent = ctx.parent || (ctx.where === 'car' && ctx.path.includes('/') ? instOf(ctx.path.split('/')[0]) : null);
    for (const c of d.needsOff) if (parent?.children?.[c]) why.push(`Remova antes: ${DEFS[DEFS[parent.def].children[c]].name.toLowerCase()}.`);
  }
  if (removing && l.after) for (const a of l.after) if (inst.links[a] !== 'out') why.push(`Antes: ${linkDef(inst, a).name.toLowerCase()}.`);
  // montagem é o inverso da remoção: l só monta depois dos vínculos que saíam depois dele
  if (!removing) for (const x of DEFS[inst.def].links) if ((x.after || []).includes(l.id) && inst.links[x.id] === 'out' && x.id !== l.id) why.push(`Antes: ${x.name.toLowerCase()}.`);
  return { block: null, why };
}

export function hiddenNow(inst, l) { return l.hidden && (l.after || []).some((a) => inst.links[a] !== 'out'); }

// operações possíveis num vínculo
export function linkOps(inst, ctx, lid) {
  const l = linkDef(inst, lid), s = inst.links[lid], ops = [];
  const car = S().car, top = ctx.path?.split('/')[0];
  const mk = (op, label, removing, extra = {}) => { const a = access(inst, ctx, l, removing); ops.push({ op, label, removing, block: a.block, wait: a.wait, why: a.why || [], ...extra }); };
  if (s === 'damaged') { mk('replaceFx', l.t === 'clip' ? 'Trocar presilha (insumo)' : l.t === 'connector' ? 'Reparar terminal' : 'Trocar fixador (3 Cr)', false); return ops; }
  if (isTurn(l)) {
    if (s === 'checked' || s === 'seated' || s === 'loose') mk('loosen', 'Soltar', true, { tool: l.fit });
    if (s === 'out' && ctx.mounted !== false) mk('tighten', 'Encostar e assentar', false, { tool: l.fit });
    if (s === 'seated' && l.nm) mk('torque', `Apertar com torquímetro`, false, { tool: 'torque' });
    if (s === 'checked' && l.adj) mk('slacken', 'Afrouxar para regular', true, { tool: l.fit });
  } else if (l.t === 'clip' || l.t === 'clamp') {
    if (s === 'checked') mk('release', l.t === 'clamp' ? 'Soltar abraçadeira' : 'Soltar presilha', true, { tool: l.fit });
    if (s === 'out' && ctx.mounted !== false) mk('engage', l.t === 'clamp' ? 'Posicionar abraçadeira' : 'Encaixar', false, { tool: l.t === 'clamp' ? l.fit : null });
  } else if (l.t === 'connector') {
    if (s === 'checked' || s === 'seated') mk('disconnect', 'Soltar travas e desconectar', true);
    if (s === 'out' && ctx.mounted !== false) mk('connect', 'Encaixar conector', false);
    if (s === 'seated' && (l.locks || 1) > 1) mk('lock2', 'Fechar trava secundária', false);
  }
  // regras especiais
  for (const o of ops) {
    if (ctx.where === 'car' && inst.def === 'battery') {
      if (o.op === 'loosen' && lid === 'pos' && inst.links.neg !== 'out') o.why.push('Solte primeiro o negativo: a ferramenta pode fechar curto na carroceria.');
      if (o.op === 'tighten' && lid === 'neg' && inst.links.pos === 'out') o.why.push('Ligue primeiro o positivo; o negativo é o último.');
      if (o.op === 'tighten' && lid === 'pos' && !S().car.batteryClean) o.hint = 'Dica: limpe polos e terminais com a escova antes de ligar.';
    }
    if (ctx.where === 'car' && inst.def === 'wheel') {
      const lifted = car.lift.h > 0.05, safe = car.lift.h >= 0.3 && car.lift.locked && liftPadsOk();
      if (o.op === 'loosen' && (s === 'checked' || s === 'seated') && lifted) o.why.push('A roda gira no ar: quebre o aperto com o carro no chão (meia volta) e eleve depois.');
      if (o.op === 'loosen' && s === 'loose' && !safe) o.block = 'Sem apoio confirmado. O carro pode cair. Volte à preparação e confira os pontos de apoio indicados na ficha.';
      if (o.op === 'torque' && lifted) o.why.push('Desça o carro: o aperto final é feito com a roda apoiada no chão.');
    }
    if (ctx.where === 'car' && (inst.def === 'door' || inst.def === 'door_rear') && o.op === 'loosen' && /^h[ul]/.test(lid)) {
      const left = ['hu1', 'hu2', 'hl1', 'hl2'].filter((h) => inst.links[h] !== 'out');
      if (left.length === 1 && S().car.doorSupport !== top) o.block = 'Sem apoio confirmado. A porta pode cair. Posicione o suporte de porta antes de liberar a última fixação.';
    }
  }
  return ops;
}

export function liftPadsOk() { const p = S().car.lift.pads; return ['fl', 'fr', 'rl', 'rr'].every((k) => p[k]); }

// aplica uma operação concluída (depois do gesto)
export function applyLinkOp(inst, ctx, lid, op, extra = {}) {
  const l = linkDef(inst, lid), st = S();
  switch (op) {
    case 'loosen':
      if (inst.def === 'wheel' && ctx.where === 'car' && inst.links[lid] !== 'loose' && st.car.lift.h <= 0.05) inst.links[lid] = 'loose';
      else inst.links[lid] = 'out';
      delete inst.torque[lid]; inst.order = inst.order.filter((x) => x !== lid);
      break;
    case 'slacken': inst.links[lid] = 'seated'; delete inst.torque[lid]; inst.order = inst.order.filter((x) => x !== lid); break;
    case 'tighten': inst.links[lid] = 'seated'; break;
    case 'torque': inst.links[lid] = 'checked'; inst.torque[lid] = extra.nm; inst.order.push(lid); break;
    case 'release': case 'disconnect': inst.links[lid] = 'out'; break;
    case 'engage': inst.links[lid] = 'checked'; break;
    case 'connect': inst.links[lid] = (l.locks || 1) > 1 ? 'seated' : 'checked'; break;
    case 'lock2': inst.links[lid] = 'checked'; break;
    case 'damage': inst.links[lid] = 'damaged'; break;
    case 'replaceFx': inst.links[lid] = 'out'; inst.flags.replacedFx = (inst.flags.replacedFx || 0) + 1; break;
    default: break;
  }
  inst.flags.touched = true;
}

// ---------- peças inteiras
export function allOut(inst) { return DEFS[inst.def].links.every((l) => inst.links[l.id] === 'out'); }
export function allChecked(inst) { return DEFS[inst.def].links.every((l) => inst.links[l.id] === 'checked'); }
export function canRemove(inst, ctx) {
  const st = S(), car = st.car, why = []; const d = DEFS[inst.def];
  if (!allOut(inst)) why.push('Ainda há vínculos presos: ' + d.links.filter((l) => inst.links[l.id] !== 'out').map((l) => l.name.toLowerCase()).join('; ') + '.');
  if (ctx.where === 'car') {
    const top = ctx.path.split('/')[0];
    if (d.support === 'suporte_porta' && !ctx.path.includes('/') && car.doorSupport !== top) return { block: 'Sem apoio confirmado. A porta pode cair. Posicione o suporte de porta.', why };
    if (d.support === 'elevador' && !(car.lift.h >= 0.3 && car.lift.locked && liftPadsOk())) return { block: 'Sem apoio confirmado. O carro pode cair. Volte à preparação e confira os pontos de apoio indicados na ficha.', why };
    if (ctx.path.includes('/') && top.startsWith('door_') && !isOpen(top)) why.push('Abra a porta.');
    if (top === 'radiator' && car.fluids.coolant > 0) why.push('Drene o circuito na bandeja coletora.');
    if (engineOn()) return { block: 'Motor funcionando: desligue antes de remover peças.', why };
  }
  return { block: null, why };
}
export function removePart(inst, ctx) {
  const st = S();
  if (ctx.where === 'car') {
    const [top, c] = ctx.path.split('/');
    if (c) { instOf(top).children[c] = null; } else { st.car.slots[top] = null; if (st.car.doorSupport === top && top.startsWith('door_')) { /* porta segue apoiada até a bancada */ } }
  } else if (ctx.parent) ctx.parent.children[ctx.child] = null;
  inst.loc = 'avaliacao'; inst.parentId = null;
  if (!inst.meta.origin && ctx.path) inst.meta.origin = ctx.path;
  inst.flags.removedAt = st.car.odometer;
}
export function fits(inst, path) {
  if (!path) return false;
  const [top, c] = path.split('/');
  const sd = SLOTS[top]; if (!sd) return false;
  const want = c ? DEFS[sd.def].children[c] : sd.def;
  if (inst.def !== want && !(DEFS[inst.def].name === DEFS[want]?.name)) return false;
  if (inst.item === 'orig') {
    if (!inst.meta.origin) return true;
    if (inst.def === 'tire' || inst.def === 'wheel') return true;
    if (c) return inst.meta.origin.split('/')[1] === c && sideOf(inst.meta.origin) === sideOf(path);
    return inst.meta.origin === path;
  }
  const it = ITEM[inst.item]; if (!it) return false;
  if (c) return (it.fits || []).some((f) => f.endsWith('/' + c)) || (it.fits || []).includes(path);
  return (it.fits || []).includes(path);
}
const sideOf = (p) => SLOTS[p.split('/')[0]]?.side;
export function canInstall(inst, path) {
  const st = S(), car = st.car, top = path.split('/')[0], d = DEFS[inst.def];
  if (!fits(inst, path)) return { block: null, why: ['Peça incompatível com este lugar.'] };
  const why = [];
  if (d.support === 'suporte_porta' && !path.includes('/') && car.doorSupport !== top) return { block: 'Sem apoio confirmado. Posicione o suporte de porta para apresentar a peça.', why };
  if (d.support === 'elevador' && !(car.lift.h >= 0.3 && car.lift.locked && liftPadsOk())) return { block: 'Sem apoio confirmado. Eleve e trave o carro para montar a roda.', why };
  if (path.includes('/') && top.startsWith('door_') && !isOpen(top)) why.push('Abra a porta.');
  if (d.needHood && !car.hoodOpen) why.push('Abra o capô.');
  if (engineOn()) return { block: 'Motor funcionando: desligue antes de montar peças.', why };
  return { block: null, why };
}
export function installPart(inst, path) {
  const st = S(); const [top, c] = path.split('/');
  if (c) instOf(top).children[c] = inst.id; else st.car.slots[top] = inst.id;
  for (const l of DEFS[inst.def].links) if (inst.links[l.id] !== 'damaged') inst.links[l.id] = 'out';
  inst.torque = {}; inst.order = [];
  inst.loc = 'car'; inst.flags.used = true; inst.flags.installedAt = st.car.odometer;
  if (!inst.meta.origin) inst.meta.origin = path;
  // peça nova: lente, retenção e pintura daquele lugar voltam ao estado de fábrica
  if (inst.item !== 'orig' && !c) {
    if (st.car.lamps[top]) st.car.lamps[top] = {};
    if (st.car.hang[top]) st.car.hang[top] = 0;
    const panel = SLOTS[top]?.panel; if (panel && st.car.paint[panel]) st.car.paint[panel] = { marks: [], fade: 0 };
  }
}

// ---------- estoque e compras
export function buy(itemId) {
  const st = S(), it = ITEM[itemId];
  if (st.credits < it.price) return { ok: false, why: 'Saldo insuficiente.' };
  ledger('compra', -it.price, itemId, it.name);
  if (it.def) {
    const inst = newInstance(st, it.def, { item: itemId, bare: true, loose: true, cond: 100 });
    inst.loc = 'novas'; inst.meta.price = it.price; inst.meta.bought = Date.now();
    if (it.def === 'tire') inst.meta = { ...inst.meta, tread: [7.8, 7.9, 7.8], pressure: 0, balance: null, fresh: true };
    if (it.def === 'headlight') inst.cond = 100;
    return { ok: true, inst };
  }
  st.consum = st.consum || {}; st.consum[itemId] = (st.consum[itemId] || 0) + 1;
  return { ok: true };
}
export function returnItem(instOrItem) {
  const st = S();
  if (typeof instOrItem === 'string') {
    if (!(st.consum?.[instOrItem] > 0)) return false;
    st.consum[instOrItem]--; const it = ITEM[instOrItem]; ledger('devolução', it.price, instOrItem, it.name + ' (devolvida)'); return true;
  }
  const inst = instOrItem;
  if (inst.loc !== 'novas' || inst.flags.used || inst.flags.returned || inst.meta.support) return false;
  inst.flags.returned = true; inst.loc = 'devolvida';
  ledger('devolução', inst.meta.price, inst.item, ITEM[inst.item].name + ' (devolvida)');
  return true;
}
export function useConsumable(id) { const st = S(); if (!(st.consum?.[id] > 0)) return false; st.consum[id]--; return true; }
export const stockOf = (loc) => Object.values(S().inst).filter((i) => i.loc === loc);

// ---------- defeitos, evidência e serviços
export function defectsAt(path) { return Object.values(S().defects).filter((d) => !d.resolved && (d.slot === path || d.slot.startsWith(path + '/'))); }
export function addEvidence(path, key, value) {
  for (const d of Object.values(S().defects)) {
    if (d.resolved) continue;
    if (d.slot === path || d.slot.split('/')[0] === path.split('/')[0]) { if (!d.evidence[key]) d.evidence[key] = { t: Date.now(), value, before: !serviceOf(d.id)?.installed }; }
  }
}
export function serviceOf(defId) { return Object.values(S().services).find((s) => s.defect === defId); }
export function newDefect(slot, type, label, sev, cause, o = {}) {
  const st = S(); const id = 'd' + st.seq++;
  st.defects[id] = { id, slot, type, label, sev, cause, km: st.car.odometer, known: !!o.known, resolved: false, evidence: {}, ...o };
  return st.defects[id];
}
// valor-base: colisão reduz a base da reposição pela metade (seção 25)
export function openService(defId, kind, o = {}) {
  const st = S(), d = st.defects[defId];
  let svc = serviceOf(defId); if (svc) return svc;
  const top = d.slot.split('/')[0];
  let base = o.base ?? (d.base || DEFS[SLOTS[top]?.def]?.base || 20);
  if (d.slot.endsWith('/tire')) base = 40;
  if (kind === 'recover' || kind === 'adjust' || kind === 'paint' || kind === 'polish') base = o.base ?? 20;
  if (d.cause === 'colisão' && kind === 'replace') base = Math.floor(base / 2);
  svc = { id: 's' + st.seq++, defect: defId, slot: d.slot, kind, type: d.type, base, cause: d.cause, cap: o.cap ?? null, paid: 0, basePaid: false, bestBonus: 0, bestQ: null, lastQ: null, installed: false, tested: false, assist: st.assist, hints: 0, km: st.car.odometer, support: false };
  if (d.cause === 'colisão' && kind !== 'replace') svc.cap = o.cap ?? 0;
  if (d.supportCase) svc.support = true;
  st.services[svc.id] = svc;
  d.known = true; d.decided = kind;
  return svc;
}
function payAmount(svc, amt) { if (svc.support) return 0; if (svc.cap != null) amt = Math.max(0, Math.min(amt, svc.cap - svc.paid)); return amt; }
export function payBase(svc, label) {
  if (svc.basePaid) return 0;
  svc.basePaid = true; svc.installed = true;
  const amt = payAmount(svc, svc.base);
  if (amt > 0) { ledger('instalação', amt, svc.id, label); svc.paid += amt; }
  return amt;
}
// bônus = 4,5 × B × Q ÷ 100, arredondado (meia unidade para cima); repetir paga só a melhora
export function payBonus(svc, q, label, critical) {
  svc.lastQ = q; svc.tested = true;
  if (critical) return { paid: 0, suspended: true };
  const target = roundHalfUp((4.5 * svc.base * q) / 100);
  let inc = Math.max(0, target - svc.bestBonus);
  svc.bestQ = Math.max(svc.bestQ ?? 0, q);
  if (inc > 0) { svc.bestBonus = target; inc = payAmount(svc, inc); if (inc > 0) { ledger('teste', inc, svc.id, label); svc.paid += inc; } }
  return { paid: inc, suspended: false, target };
}
export function money() { return S().credits; }
export const kmTxt = (k) => fmt(k, 1) + ' km';
export { clamp };
