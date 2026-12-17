// Partida (seção 42): carro, bancada, economia, aprendizagem, preparação e viagem.
// Gravação local no navegador, com exportação/importação e migração por versão.
import { G } from './ctx.js';
import { DEFS, SLOTS } from './data/parts.js';
import { storeRaw, store } from './util.js';

export const VERSION = 1;
const K = (i) => 'oficina95.slot.' + i;
const KM = (i) => 'oficina95.meta.' + i;

export function newInstance(st, def, o = {}) {
  const id = 'p' + st.seq++;
  const d = DEFS[def];
  const inst = { id, def, item: o.item || 'orig', cond: o.cond ?? 100, links: {}, torque: {}, order: [], children: {}, meta: o.meta || {}, flags: {} };
  for (const l of d.links) { inst.links[l.id] = o.loose ? 'out' : 'checked'; if (l.nm && !o.loose) inst.torque[l.id] = l.nm; }
  if (d.children) for (const [c, cdef] of Object.entries(d.children)) inst.children[c] = o.bare ? null : newInstance(st, cdef, { cond: o.childCond ?? 100 }).id;
  st.inst[id] = inst;
  return inst;
}
const tread = (cond) => +(0.8 + cond * 0.07).toFixed(1);
export const treadOf = tread;

export function newGame(opts = {}) {
  const st = {
    version: VERSION, createdAt: Date.now(), savedAt: Date.now(), seq: 1, opSeq: 1,
    assist: opts.assist || 'guiada', credits: 300, ledger: [], inst: {}, defects: {}, services: {}, measures: [], stock: [], tray: [],
    car: {
      slots: {}, odometer: 0, lift: { pads: {}, h: 0, locked: false }, doorSupport: null, hoodOpen: false, gateOpen: false, doors: {},
      fluids: { fuel: 45, oilLevel: 80, oilQuality: 75, coolant: 90, temp: 35 }, brakes: { F: 85, R: 85 }, geom: { toe: 0 },
      paint: { hood: { marks: [], fade: 0.65 }, bumper_F: { marks: [{ type: 'scratch', u: 0.7, v: 0.6, size: 0.8, seed: 3 }, { type: 'scratch', u: 0.25, v: 0.45, size: 0.5, seed: 8 }], fade: 0 } },
      lamps: { headlight_R: { opaque: 0.55 } }, hang: {}, sag: { door_FL: 1 }, leaks: {}, engineMap: 'original',
      align: null, // regulagem da porta instalada
    },
    knowledge: { symptoms: {}, notes: '', favorites: [], recent: [], read: {} },
    learning: {}, records: { best: 0, totalKm: 0, byConfig: {}, dyno: [] }, trips: [], trip: null, report: null,
    revision: { nextKm: 5, open: null }, photos: {}, flags: { arrived: false }, prep: { project: 'original' },
    location: 'workshop',
  };
  for (const [slot, sd] of Object.entries(SLOTS)) {
    const inst = newInstance(st, sd.def);
    st.car.slots[slot] = inst.id;
  }
  const I = (slot) => st.inst[st.car.slots[slot]];
  // estado inicial (seção 02): os índices são internos; o jogador vê sintomas e resultados
  I('door_FL').cond = 18;
  const bat = I('battery'); bat.cond = 10; bat.meta.charge = 0.32;
  for (const w of ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR']) {
    const t = st.inst[I(w).children.tire]; t.cond = 85; t.meta = { tread: [tread(85), tread(85) + 0.1, tread(85)], pressure: 30, balance: { i: [4, 30], o: [3, 200] } };
  }
  const tfr = st.inst[I('wheel_FR').children.tire]; tfr.cond = 15; tfr.meta.tread = [tread(15), tread(15) + 0.1, tread(15)];
  I('headlight_R').cond = 55;
  I('hood').cond = 85; I('bumper_F').cond = 85;
  for (const s of Object.keys(st.car.slots)) { const i = I(s); if (i.cond === 100) i.cond = 85; }
  st.inst[I('battery').id].meta.charge = 0.32;
  const D = (id, slot, type, label, sev, o = {}) => { st.defects[id] = { id, slot, type, label, sev, cause: 'inicial', km: 0, known: false, resolved: false, evidence: {}, ...o }; };
  D('d_porta', 'door_FL', 'deformed', 'Chapa vincada e dobradiças desalinhadas', 'block', { symptom: 'A porta não trava: a borda raspa no paralama e o fecho volta.' });
  D('d_bateria', 'battery', 'capacity', 'Bateria reprovada no teste de capacidade', 'block', { symptom: 'A chave faz clique e não gira. As luzes enfraquecem.' });
  D('d_pneu', 'wheel_FR/tire', 'worn', 'Pneu dianteiro direito com sulco abaixo do limite de jogo', 'block', { symptom: 'Sulco visivelmente gasto no pneu dianteiro direito.' });
  D('d_lente', 'headlight_R', 'opaque', 'Lente do farol direito opaca', 'finish', { symptom: 'A lente do farol direito está amarelada.' });
  D('d_capo', 'hood', 'faded', 'Pintura do capô desbotada', 'finish', { symptom: 'O capô perdeu o brilho e a cor.' });
  D('d_pc', 'bumper_F', 'scratch', 'Riscos no para-choque dianteiro', 'finish', { symptom: 'Riscos claros no para-choque.' });
  st.knowledge.symptoms.door_FL = 'A porta não travou na chegada.';
  return st;
}

// ---------- gravação
export function slotMeta(i) { return store(KM(i)); }
export function hasSlot(i) { return !!storeRaw(K(i)); }
export function lastSlot() { const v = store('oficina95.last'); return Number.isInteger(v) ? v : null; }

export function save(reason = '') {
  const st = G.state; if (!st || G.slot == null) return false;
  if (G.practice) return true; // cópia descartável
  st.savedAt = Date.now();
  let json;
  try { json = JSON.stringify(st); } catch (e) { G.ui.saveIcon?.('err'); return false; }
  const prev = storeRaw(K(G.slot));
  const ok = storeRaw(K(G.slot), json);
  if (!ok) { G.ui.saveIcon?.('err'); G.ui.saveFailed?.(); return false; }
  if (prev && reason === 'migrate') storeRaw(K(G.slot) + '.bak', prev);
  const meta = { savedAt: st.savedAt, credits: st.credits, km: st.car.odometer, best: st.records.best, location: st.trip ? 'viagem pausada' : 'oficina', thumb: G.ui.thumb || slotMeta(G.slot)?.thumb || null, assist: st.assist };
  store(KM(G.slot), meta);
  store('oficina95.last', G.slot);
  G.ui.saveIcon?.('on');
  G.debug.log.push(['save', reason, st.credits]);
  return true;
}
export function load(i) {
  const raw = storeRaw(K(i)); if (!raw) return null;
  let st;
  try { st = JSON.parse(raw); } catch (e) { return null; }
  return migrate(st);
}
export function migrate(st) {
  if (!st || typeof st !== 'object' || !st.car) return null;
  if (!st.version) st.version = 1;
  // versões futuras: converter aqui, preservando a original (.bak)
  return st;
}
export function deleteSlot(i) { storeRaw(K(i), null); storeRaw(KM(i), null); storeRaw(K(i) + '.bak', null); }
export function exportSlot(i) { const raw = storeRaw(K(i)); if (!raw) return null; return JSON.stringify({ jogo: 'oficina95', versao: VERSION, espaco: i, partida: JSON.parse(raw), meta: slotMeta(i) }); }
export function importSlot(i, text) {
  let o; try { o = JSON.parse(text); } catch (e) { return 'O texto não é uma partida válida.'; }
  const st = migrate(o?.partida || o);
  if (!st) return 'O arquivo não contém uma partida do Oficina 95.';
  if (!storeRaw(K(i), JSON.stringify(st))) return 'Sem espaço para gravar no navegador.';
  store(KM(i), o.meta || { savedAt: Date.now(), credits: st.credits, km: st.car.odometer, best: st.records?.best || 0, location: 'oficina' });
  return null;
}

// ---------- registro de saldo e estoque (cada operação com identificador único)
export function ledger(kind, amount, ref, note) {
  const st = G.state;
  const op = { id: 'op' + st.opSeq++, t: Date.now(), km: st.car.odometer, kind, amount, ref, note };
  st.ledger.push(op);
  st.credits += amount;
  if (st.ledger.length > 600) st.ledger.splice(0, st.ledger.length - 600);
  return op;
}
export const instOf = (slotPath) => {
  const st = G.state; const [top, child] = slotPath.split('/');
  const id = st.car.slots[top]; if (!id) return null;
  if (!child) return st.inst[id];
  const cid = st.inst[id].children?.[child];
  return cid ? st.inst[cid] : null;
};
