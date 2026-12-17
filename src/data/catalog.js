// Loja (seção 23): catálogo inicial e valores de referência. Os preços em créditos pertencem ao jogo.
// fits: lugares onde a peça encaixa. "Comparar versões" explica o impedimento antes de pagar.
export const CATEGORIES = [
  ['motor', 'Motor e distribuição', 'Juntas, correias, polias e suportes'],
  ['injecao', 'Injeção e combustível', 'Filtros, bomba, sensores e bicos'],
  ['ignicao', 'Ignição', 'Velas, cabos e bobina'],
  ['eletrica', 'Elétrica e partida', 'Terminais, relés, fusíveis, cabos e alternador'],
  ['arref', 'Arrefecimento', 'Mangueiras, bomba, válvula e ventoinha'],
  ['lub', 'Lubrificação', 'Filtros, vedações e lubrificantes'],
  ['trans', 'Transmissão', 'Embreagem, coifas, juntas e semieixos'],
  ['susp', 'Suspensão e direção', 'Terminais, buchas e amortecedores'],
  ['rodas', 'Rodas e pneus', 'Rodas, válvulas, pneus e pesos'],
  ['freios', 'Freios', 'Discos, pastilhas, tambores e sapatas'],
  ['lataria', 'Lataria e portas', 'Capô, portas, fechos, para-lamas e capas'],
  ['ilum', 'Iluminação', 'Lâmpadas, faróis, lanternas e suportes'],
  ['vidros', 'Vidros e interior', 'Máquinas, comandos, travas e guarnições'],
  ['pintura', 'Pintura e acabamento', 'Abrasivos, proteção, tintas e vernizes'],
  ['escape', 'Escape e climatização', 'Suportes, dutos, ventilação e filtros'],
];

const I = (id, cat, name, price, base, o = {}) => ({ id, cat, name, price, base, ...o });
export const ITEMS = [
  I('kit_distribuicao', 'motor', 'Kit de distribuição', 290, 80, { ref: true, box: 'Correia, tensor e polia.' }),
  I('injetor', 'injecao', 'Injetor', 190, 60, { ref: true, box: 'Um injetor com anéis de vedação.' }),
  I('jogo_velas', 'ignicao', 'Jogo de velas', 120, 40, { ref: true, box: 'Quatro velas.' }),
  I('bateria60', 'eletrica', 'Bateria 60 Ah', 180, 60, { fits: ['battery'], def: 'battery', box: 'Bateria selada 12 V 60 Ah, polo positivo à direita.', code: 'não verificado (simulação)' }),
  I('bateria45', 'eletrica', 'Bateria 45 Ah', 150, 60, { fits: [], def: 'battery', why: 'Capacidade abaixo da indicada para o motor 2.0 e polos invertidos em relação ao suporte: incompatível.', box: 'Bateria 12 V 45 Ah, polo positivo à esquerda.' }),
  I('fixador', 'eletrica', 'Fixador de reposição', 3, 0, { insumo: true, box: 'Parafuso ou porca equivalente ao original.' }),
  I('radiador', 'arref', 'Radiador', 260, 80, { fits: ['radiator'], def: 'radiator', box: 'Radiador com tampa. Fluido não incluso (2 Cr por ponto).' }),
  I('kit_revisao', 'lub', 'Kit de revisão (óleo e filtro)', 125, 40, { kit: 'oil', box: 'Óleo para o motor, filtro e arruela do bujão (uso único).' }),
  I('kit_embreagem', 'trans', 'Kit de embreagem', 300, 80, { ref: true, box: 'Disco, platô e rolamento.' }),
  I('terminal', 'susp', 'Terminal de direção', 145, 40, { ref: true, box: 'Terminal com porca autotravante.' }),
  I('pneu', 'rodas', 'Pneu 175/65 R14', 120, 40, { fits: ['wheel_FL/tire', 'wheel_FR/tire', 'wheel_RL/tire', 'wheel_RR/tire'], def: 'tire', box: 'Pneu novo. Válvula e pesos de balanceamento inclusos na estação.' }),
  I('pneu185', 'rodas', 'Pneu 185/60 R14', 135, 40, { fits: [], def: 'tire', why: 'Medida diferente da do eixo: a troca individual só é aceita com o mesmo pneu do lado oposto.', box: 'Pneu 185/60 R14.' }),
  I('roda', 'rodas', 'Roda 14" (aro)', 150, 40, { fits: ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR'], def: 'wheel', box: 'Aro sem pneu. Monte o pneu na estação.' }),
  I('pastilhas', 'freios', 'Jogo de pastilhas e lonas de freio', 200, 60, { kit: 'brakes', box: 'Pastilhas dianteiras, lonas traseiras e molas.' }),
  I('porta_de', 'lataria', 'Porta dianteira esquerda', 130, 40, { fits: ['door_FL'], def: 'door', box: 'Porta nua com dobradiças e borracha de vedação. Vem sem acabamento interno: forro, fechadura, máquina de vidro, vidro e maçaneta são transferidos.', code: '5 portas, lado esquerdo' }),
  I('porta_dd', 'lataria', 'Porta dianteira direita', 130, 40, { fits: ['door_FR'], def: 'door', box: 'Porta nua (lado direito). Sem acabamento interno.' }),
  I('porta_te', 'lataria', 'Porta traseira esquerda', 140, 40, { fits: ['door_RL'], def: 'door_rear', box: 'Porta nua (traseira esquerda).' }),
  I('porta_td', 'lataria', 'Porta traseira direita', 140, 40, { fits: ['door_RR'], def: 'door_rear', box: 'Porta nua (traseira direita).' }),
  I('porta_3p', 'lataria', 'Porta dianteira esquerda (3 portas)', 150, 40, { fits: [], def: 'door', why: 'Versão de 3 portas: porta mais longa, recorte e dobradiças diferentes. Não serve no hatch 5 portas.', box: 'Porta longa de 3 portas.' }),
  I('capa_pcd', 'lataria', 'Capa de para-choque dianteiro', 110, 40, { fits: ['bumper_F'], def: 'bumper', box: 'Capa pintada na cor do carro (simulação). Presilhas inclusas.' }),
  I('capa_pct', 'lataria', 'Capa de para-choque traseiro', 110, 40, { fits: ['bumper_R'], def: 'bumper', box: 'Capa pintada na cor do carro (simulação). Presilhas inclusas.' }),
  I('grade', 'lataria', 'Grade frontal', 60, 20, { fits: ['grille'], def: 'grille', box: 'Grade com presilhas.' }),
  I('paralama_e', 'lataria', 'Para-lama dianteiro esquerdo', 120, 40, { fits: ['fender_L'], def: 'fender', box: 'Para-lama pintado na cor do carro (simulação).' }),
  I('paralama_d', 'lataria', 'Para-lama dianteiro direito', 120, 40, { fits: ['fender_R'], def: 'fender', box: 'Para-lama pintado na cor do carro (simulação).' }),
  I('capo', 'lataria', 'Capô', 150, 40, { fits: ['hood'], def: 'hood', box: 'Capô pintado na cor do carro (simulação).' }),
  I('presilhas', 'lataria', 'Jogo de presilhas', 10, 0, { insumo: true, box: 'Presilhas de forro e de capa.' }),
  I('farol_e', 'ilum', 'Farol esquerdo', 135, 40, { fits: ['headlight_L'], def: 'headlight', box: 'Farol completo com lâmpada.' }),
  I('farol_d', 'ilum', 'Farol direito', 135, 40, { fits: ['headlight_R'], def: 'headlight', box: 'Farol completo com lâmpada.' }),
  I('lanterna_e', 'ilum', 'Lanterna traseira esquerda', 80, 40, { fits: ['taillight_L'], def: 'taillight', box: 'Lanterna com soquetes.' }),
  I('lanterna_d', 'ilum', 'Lanterna traseira direita', 80, 40, { fits: ['taillight_R'], def: 'taillight', box: 'Lanterna com soquetes.' }),
  I('kit_polimento', 'ilum', 'Kit de recuperação de lente', 25, 20, { kit: 'lens', box: 'Abrasivos finos, polidor e verniz UV para lente.' }),
  I('retrovisor_e', 'vidros', 'Retrovisor externo esquerdo', 70, 20, { fits: ['mirror_L'], def: 'mirror', box: 'Retrovisor completo.' }),
  I('retrovisor_d', 'vidros', 'Retrovisor externo direito', 70, 20, { fits: ['mirror_R'], def: 'mirror', box: 'Retrovisor completo.' }),
  I('guarnicao', 'vidros', 'Guarnição', 65, 20, { ref: true, box: 'Borracha de vedação.' }),
  I('kit_retoque', 'pintura', 'Kit de retoque vinho metálico', 60, 20, { kit: 'paint', box: 'Tinta vinho metálico, verniz, abrasivos e fita para um painel.' }),
  I('kit_funilaria', 'pintura', 'Insumos de funilaria', 30, 20, { kit: 'dent', box: 'Massa, abrasivos e primer para recuperar um amassado.' }),
  I('suporte_escape', 'escape', 'Suporte de escape', 65, 20, { fits: ['exhaust'], def: 'exhaust', box: 'Coxim de borracha com suporte.' }),
];
export const ITEM = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
export const itemsFor = (slotPath) => ITEMS.filter((i) => (i.fits || []).includes(slotPath));
export const variantsFor = (slotPath) => { const ok = itemsFor(slotPath); const defs = new Set(ok.map((i) => i.def)); return ITEMS.filter((i) => defs.has(i.def) && !ok.includes(i)); };
export const FLUID_PRICE = { fuel: 1, oil: 2, coolant: 2 };
