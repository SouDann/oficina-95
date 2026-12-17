// Peças, vínculos e posições (seções 12, 16 e 18). Cada fixador tem uma posição; uma peça só sai quando
// todos os vínculos aplicáveis forem liberados e houver espaço e apoio para o movimento.
// Valores de torque e medidas são índices de SIMULAÇÃO (seção 44), não especificações do veículo real.

// tipos de vínculo: bolt/nut/screw (girar), clip (presilha), connector (travas), clamp (abraçadeira)
const L = (id, t, name, o = {}) => ({ id, t, name, ...o });

export const DEFS = {
  door: {
    name: 'Porta dianteira', cat: 'Lataria e portas', base: 40, support: 'suporte_porta', heavy: true, needOpen: true,
    links: [
      L('conn', 'connector', 'Conector do chicote (coluna A)', { locks: 2 }),
      L('lim', 'bolt', 'Parafuso do limitador', { fit: 'hex10', nm: 10 }),
      L('hu1', 'bolt', 'Dobradiça superior — parafuso 1', { fit: 'hex13', nm: 25, adj: true }),
      L('hu2', 'bolt', 'Dobradiça superior — parafuso 2', { fit: 'hex13', nm: 25, adj: true }),
      L('hl1', 'bolt', 'Dobradiça inferior — parafuso 1', { fit: 'hex13', nm: 25, adj: true }),
      L('hl2', 'bolt', 'Dobradiça inferior — parafuso 2', { fit: 'hex13', nm: 25, adj: true }),
    ],
    children: { trim: 'trim', lock: 'lock', regulator: 'regulator', handle: 'handle' },
  },
  door_rear: { inherit: 'door', name: 'Porta traseira' },
  trim: {
    name: 'Forro da porta', cat: 'Vidros e interior', base: 20, onDoorOpen: true,
    links: [
      L('bezel', 'clip', 'Moldura da maçaneta interna', { fit: 'trimtool' }),
      L('s1', 'screw', 'Parafuso do apoio de braço', { fit: 'ph2', nm: 2 }),
      L('s2', 'screw', 'Parafuso sob a moldura', { fit: 'ph2', nm: 2, hidden: true, after: ['bezel'] }),
      L('clips', 'clip', 'Presilhas do forro', { fit: 'clipplier', count: 6, after: ['s1', 's2'] }),
      L('sw', 'connector', 'Conector do comando do vidro', { locks: 1, after: ['clips'] }),
    ],
  },
  lock: {
    name: 'Fechadura', cat: 'Lataria e portas', base: 20, needsOff: ['trim'],
    links: [L('s', 'screw', 'Parafusos da fechadura M6 × 23', { fit: 't30', nm: 7, count: 3 }), L('rod', 'clip', 'Haste da maçaneta', { fit: 'clipplier' })],
  },
  regulator: {
    name: 'Máquina de vidro e vidro', cat: 'Vidros e interior', base: 20, needsOff: ['trim'],
    links: [L('n', 'nut', 'Porcas da máquina de vidro', { fit: 'hex10', nm: 8, count: 4 }), L('m', 'connector', 'Conector do motor do vidro', { locks: 1 })],
  },
  handle: {
    name: 'Maçaneta externa', cat: 'Lataria e portas', base: 20, needsOff: ['trim'],
    links: [L('s', 'screw', 'Parafusos da maçaneta', { fit: 't25', nm: 5, count: 2 })],
  },
  battery: {
    name: 'Bateria', cat: 'Elétrica e partida', base: 60, needHood: true, ppe: ['oculos', 'luvas'],
    links: [
      L('neg', 'nut', 'Terminal negativo (−)', { fit: 'hex10', nm: 5 }),
      L('pos', 'nut', 'Terminal positivo (+)', { fit: 'hex10', nm: 5 }),
      L('hold', 'bolt', 'Barra de fixação', { fit: 'hex13', nm: 12 }),
    ],
  },
  wheel: {
    name: 'Roda', cat: 'Rodas e pneus', base: 40, support: 'elevador', heavy: true,
    links: [1, 2, 3, 4].map((i) => L('b' + i, 'bolt', 'Parafuso de roda ' + i, { fit: 'hex17', nm: 110, star: true })),
    children: { tire: 'tire' },
  },
  tire: { name: 'Pneu 175/65 R14', cat: 'Rodas e pneus', base: 40, links: [] },
  headlight: {
    name: 'Farol', cat: 'Iluminação', base: 40, needHood: true,
    links: [L('conn', 'connector', 'Conector do farol', { locks: 1 }), L('b', 'bolt', 'Parafusos do farol', { fit: 'hex10', nm: 6, count: 3 })],
  },
  taillight: {
    name: 'Lanterna traseira', cat: 'Iluminação', base: 40, needGate: true,
    links: [L('conn', 'connector', 'Conector da lanterna', { locks: 1 }), L('n', 'nut', 'Porcas da lanterna', { fit: 'hex8', nm: 4, count: 2 })],
  },
  bumper: {
    name: 'Capa de para-choque', cat: 'Lataria e portas', base: 40,
    links: [L('s', 'screw', 'Parafusos da capa', { fit: 't25', nm: 3, count: 4 }), L('c', 'clip', 'Presilhas superiores', { fit: 'clipplier', count: 4 })],
  },
  grille: { name: 'Grade frontal', cat: 'Lataria e portas', base: 20, needHood: true, links: [L('c', 'clip', 'Presilhas da grade', { fit: 'trimtool', count: 4 })] },
  mirror: {
    name: 'Retrovisor externo', cat: 'Vidros e interior', base: 20, needOpen: 'door',
    links: [L('cover', 'clip', 'Capa interna do retrovisor', { fit: 'trimtool' }), L('n', 'nut', 'Porcas do retrovisor', { fit: 'hex8', nm: 4, count: 3, after: ['cover'] })],
  },
  fender: { name: 'Para-lama dianteiro', cat: 'Lataria e portas', base: 40, needHood: true, links: [L('b', 'bolt', 'Parafusos do para-lama', { fit: 'hex10', nm: 9, count: 5 })] },
  hood: { name: 'Capô', cat: 'Lataria e portas', base: 40, needHood: true, links: [L('b', 'bolt', 'Parafusos das dobradiças do capô', { fit: 'hex10', nm: 12, count: 4 })] },
  radiator: {
    name: 'Radiador', cat: 'Arrefecimento', base: 80, needHood: true, cold: true, drain: true,
    links: [
      L('hs', 'clamp', 'Abraçadeira da mangueira superior', { fit: 'clamp' }),
      L('hi', 'clamp', 'Abraçadeira da mangueira inferior', { fit: 'clamp' }),
      L('fan', 'connector', 'Conector da ventoinha', { locks: 1 }),
      L('br', 'bolt', 'Parafusos dos suportes', { fit: 'hex10', nm: 8, count: 2 }),
    ],
  },
  exhaust: { name: 'Suporte de escape', cat: 'Escape e climatização', base: 20, under: true, links: [L('sup', 'clip', 'Coxim de borracha do escape', { fit: 'clipplier' })] },
};
for (const [k, d] of Object.entries(DEFS)) if (d.inherit) DEFS[k] = { ...DEFS[d.inherit], ...d, inherit: undefined };

// lugares de montagem no carro
const sideName = { L: 'esquerda', R: 'direita' };
const sideM = { L: 'esquerdo', R: 'direito' };
export const SLOTS = {};
const slot = (id, def, name, o) => { SLOTS[id] = { id, def, name, ...o }; };
for (const s of ['L', 'R']) {
  slot('door_F' + s, 'door', 'Porta dianteira ' + sideName[s], { side: s, station: 'door_' + s, region: 'Lateral ' + sideName[s], panel: 'door_F' + s });
  slot('door_R' + s, 'door_rear', 'Porta traseira ' + sideName[s], { side: s, station: 'side_R' + s, region: 'Lateral ' + sideName[s], panel: 'door_R' + s });
  slot('headlight_' + s, 'headlight', 'Farol ' + sideM[s], { side: s, station: 'front', region: 'Frente' });
  slot('taillight_' + s, 'taillight', 'Lanterna ' + sideName[s], { side: s, station: 'rear', region: 'Traseira' });
  slot('mirror_' + s, 'mirror', 'Retrovisor ' + sideM[s], { side: s, station: s === 'L' ? 'door_L' : 'door_R', region: 'Lateral ' + sideName[s] });
  slot('fender_' + s, 'fender', 'Para-lama ' + sideM[s], { side: s, station: 'front', region: 'Frente', panel: 'fender_' + s });
}
for (const [w, n] of [['FL', 'dianteira esquerda'], ['FR', 'dianteira direita'], ['RL', 'traseira esquerda'], ['RR', 'traseira direita']]) slot('wheel_' + w, 'wheel', 'Roda ' + n, { side: w[1], axle: w[0], station: 'wheel_' + w, region: 'Rodas' });
slot('battery', 'battery', 'Bateria', { station: 'engine', region: 'Cofre do motor' });
slot('radiator', 'radiator', 'Radiador', { station: 'engine', region: 'Cofre do motor' });
slot('bumper_F', 'bumper', 'Capa do para-choque dianteiro', { station: 'front', region: 'Frente', panel: 'bumper_F' });
slot('bumper_R', 'bumper', 'Capa do para-choque traseiro', { station: 'rear', region: 'Traseira', panel: 'bumper_R' });
slot('grille', 'grille', 'Grade frontal', { station: 'front', region: 'Frente' });
slot('hood', 'hood', 'Capô', { station: 'front', region: 'Frente', panel: 'hood' });
slot('exhaust', 'exhaust', 'Suporte do escape', { station: 'rear', region: 'Traseira' });
// painéis fixos (só recuperação e pintura)
export const FIXED = {
  quarter_L: { name: 'Lateral traseira esquerda', station: 'side_RL', region: 'Lateral esquerda', panel: 'quarter_L' },
  quarter_R: { name: 'Lateral traseira direita', station: 'side_RR', region: 'Lateral direita', panel: 'quarter_R' },
  tailgate: { name: 'Tampa traseira', station: 'rear', region: 'Traseira', panel: 'tailgate' },
  roof: { name: 'Teto', station: 'overview', region: 'Carroceria', panel: 'roof' },
};
// gênero gramatical para os adjetivos dos danos
export const MASC = { hood: 1, fender_L: 1, fender_R: 1, roof: 1, bumper_F: 1, bumper_R: 1, headlight_L: 1, headlight_R: 1, mirror_L: 1, mirror_R: 1, grille: 0, radiator: 1, exhaust: 1 };
export const adj = (slot, root) => root + (MASC[slot] ? 'o' : 'a');
export const PANEL_NAMES = { hood: 'Capô', fender_L: 'Para-lama esquerdo', fender_R: 'Para-lama direito', door_FL: 'Porta dianteira esquerda', door_FR: 'Porta dianteira direita', door_RL: 'Porta traseira esquerda', door_RR: 'Porta traseira direita', quarter_L: 'Lateral traseira esquerda', quarter_R: 'Lateral traseira direita', tailgate: 'Tampa traseira', roof: 'Teto', bumper_F: 'Para-choque dianteiro', bumper_R: 'Para-choque traseiro' };
export const PLASTIC = { bumper_F: 1, bumper_R: 1 };

export const childSlot = (path) => path.split('/');

// posições dos marcadores: quadro de referência + coordenadas locais (lado esquerdo; espelhado em z para o direito)
// quadros: body (carroceria), door:<slot> (grupo interno da porta), wheel:<slot>, battery, part:<slot>
export function linkPos(slotPath, linkId) {
  const [top, child] = slotPath.split('/');
  const sd = SLOTS[top]; const s = sd?.side === 'R' ? 1 : -1;
  const z = (v) => v * s;
  if (top.startsWith('door_')) {
    const front = top[5] === 'F'; const hx = front ? 0.84 : -0.27;
    if (!child) return { frame: 'body', p: { conn: [hx, 0.7, z(0.74)], lim: [hx - 0.01, 0.62, z(0.78)], hu1: [hx, 0.84, z(0.8)], hu2: [hx, 0.78, z(0.8)], hl1: [hx, 0.47, z(0.8)], hl2: [hx, 0.41, z(0.8)] }[linkId] };
    const cx = front ? 0.25 : -0.7;
    const P = {
      trim: { bezel: [cx - 0.08, 0.78, z(0.68)], s1: [cx - 0.05, 0.64, z(0.66)], s2: [cx - 0.1, 0.8, z(0.68)], clips: [cx, 0.42, z(0.68)], sw: [cx + 0.12, 0.68, z(0.68)] },
      lock: { s: [front ? -0.27 : -1.05, 0.72, z(0.77)], rod: [cx - 0.3, 0.73, z(0.71)] },
      regulator: { n: [cx + 0.05, 0.55, z(0.71)], m: [cx + 0.2, 0.5, z(0.71)] },
      handle: { s: [front ? -0.15 : -0.95, 0.8, z(0.78)] },
    };
    return { frame: 'door:' + top, p: P[child]?.[linkId] };
  }
  if (top.startsWith('wheel_')) { const i = +linkId.slice(1) - 1; const a = (i / 4) * Math.PI * 2 + Math.PI / 4; const order = [0, 2, 1, 3]; const aa = (order[i] / 4) * Math.PI * 2 + Math.PI / 4; return { frame: 'wheel:' + top, p: [Math.cos(aa) * 0.05, Math.sin(aa) * 0.05, s * 0.1] }; }
  if (top === 'battery') return { frame: 'battery', p: { neg: [-0.07, 0.14, 0.05], pos: [0.07, 0.14, 0.05], hold: [0, 0.12, -0.04] }[linkId] };
  if (top.startsWith('headlight_')) return { frame: 'body', p: { conn: [1.78, 0.66, z(0.57)], b: [1.84, 0.72, z(0.5)] }[linkId] };
  if (top.startsWith('taillight_')) return { frame: 'body', p: { conn: [-1.9, 0.7, z(0.72)], n: [-1.9, 0.86, z(0.72)] }[linkId] };
  if (top === 'bumper_F') return { frame: 'body', p: { s: [1.86, 0.3, -0.62], c: [1.9, 0.56, 0.2] }[linkId] };
  if (top === 'bumper_R') return { frame: 'body', p: { s: [-1.92, 0.3, -0.62], c: [-1.96, 0.58, 0.2] }[linkId] };
  if (top === 'grille') return { frame: 'body', p: [1.87, 0.7, 0] };
  if (top.startsWith('mirror_')) return { frame: 'door:door_F' + sd.side, p: { cover: [0.62, 0.99, z(0.72)], n: [0.6, 0.95, z(0.74)] }[linkId] };
  if (top.startsWith('fender_')) return { frame: 'body', p: [1.3, 0.83, z(0.74)] };
  if (top === 'hood') return { frame: 'body', p: [0.92, 0.88, -0.7] };
  if (top === 'radiator') return { frame: 'body', p: { hs: [1.6, 0.66, 0.3], hi: [1.62, 0.42, 0.36], fan: [1.62, 0.6, -0.3], br: [1.74, 0.68, 0.5] }[linkId] };
  if (top === 'exhaust') return { frame: 'body', p: [-1.6, 0.2, 0.45] };
  return null;
}
// pontos de prova do multímetro (quadro body)
export const TEST_POINTS = {
  Bp: { name: 'Polo + da bateria', p: [1.55, 0.735, -0.45] },
  Bn: { name: 'Polo − da bateria', p: [1.41, 0.735, -0.45] },
  ST: { name: 'Terminal 30 do motor de partida', p: [1.0, 0.5, -0.33] },
  EG: { name: 'Massa no bloco do motor', p: [1.06, 0.7, -0.24] },
  CH: { name: 'Massa na carroceria', p: [1.62, 0.6, -0.74] },
  ALT: { name: 'Saída B+ do alternador', p: [1.42, 0.69, 0.3] },
};
// apoios do elevador: aprovados (ficha) e pontos errados
export const LIFT_POINTS = [
  { id: 'fl', ok: true, name: 'Ponto de apoio dianteiro esquerdo (soleira)', p: [0.55, 0.2, -0.72] },
  { id: 'fr', ok: true, name: 'Ponto de apoio dianteiro direito (soleira)', p: [0.55, 0.2, 0.72] },
  { id: 'rl', ok: true, name: 'Ponto de apoio traseiro esquerdo (soleira)', p: [-0.8, 0.2, -0.72] },
  { id: 'rr', ok: true, name: 'Ponto de apoio traseiro direito (soleira)', p: [-0.8, 0.2, 0.72] },
  { id: 'x1', ok: false, name: 'Assoalho central', p: [-0.1, 0.18, -0.3] },
  { id: 'x2', ok: false, name: 'Cárter do motor', p: [1.3, 0.24, 0.1] },
];
