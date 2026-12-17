// Preparação e acerto (seções 27–33): projetos, catálogo com compatibilidade, orçamento sem duplicação,
// instalação paga em parcelas (5% do preço de referência), dinamômetro (P01) e notebook de mapas (P02).
// As tabelas editam o modelo virtual: não há conexão com central física nem arquivo utilizável fora do jogo.
import { G } from '../ctx.js';
import { PREP, PREP_BY, GROUPS, STATUS, FOREIGN, PROJECTS, ENGINES, prepBase } from './catalog.js';
import { save, ledger } from '../state.js';
import { refresh, flashMoney } from '../workshop/panel.js';
import { learn } from '../workshop/learning.js';
import { openWin, closeWin, toast, confirmDlg } from '../screens/layers.js';
import { esc, cr, fmt, clamp, roundHalfUp } from '../util.js';

const BASE_MAP = [[22, 26, 30], [36, 58, 44], [50, 54, 58]];
const TURBO_CORE = PROJECTS.find((p) => p.id === 'turbo_rapido').items;
function P() {
  const st = G.state;
  st.prep = st.prep || {};
  const p = st.prep;
  p.project = p.project || 'original'; p.cart = p.cart || []; p.owned = p.owned || {}; p.basePaid = p.basePaid || {}; p.bonusPaid = p.bonusPaid || 0;
  if (!p.installed || Array.isArray(p.installed)) p.installed = {};
  if (!Array.isArray(p.maps) || !p.maps.length) p.maps = [{ name: 'A · mapa-base', cells: BASE_MAP.map((r) => r.slice()), base: true }];
  if (!(p.active >= 0 && p.active < p.maps.length)) p.active = 0;
  p.turbo = p.turbo || { installed: false, leak: false, approved: false };
  p.dyno = p.dyno || [];
  return p;
}
export function initPrep() { G.ui.prep = openPrep; G.ui.dyno = () => openPrep('dino'); }

let TAB = 'proj', FILTER = 'T', SEL = [1, 1];
export function openPrep(tab) {
  if (tab) TAB = tab;
  P();
  openWin({ id: 'prep', title: 'Preparação', crumb: 'Ficha do carro atual e cópia de planejamento', cls: 'wide', body, onAct, after: (w) => drawDyno(w) });
}
function body() {
  const p = P(), st = G.state;
  const tabs = [['proj', 'Projetos'], ['cat', 'Catálogo'], ['orc', 'Orçamento'], ['inst', 'Instalação'], ['dino', 'Dinamômetro'], ['map', 'Notebook e mapas']];
  let h = `<div class="tabs">${tabs.map(([k, n]) => `<button class="tab ${TAB === k ? 'on' : ''}" data-act="tab" data-arg="${k}">${n}</button>`).join('')}</div>`;
  if (TAB === 'proj') {
    h += `<p>A preparação é opcional: a restauração completa e o recorde de distância são possíveis com o 2.0 original. Nenhuma compra é obrigatória.</p><table class="t"><tr><th>Caminho</th><th>Decisão</th><th>Efeito esperado</th><th></th></tr>${PROJECTS.map((pr) => `<tr class="${p.project === pr.id ? 'hl' : ''}"><td class="k1">${esc(pr.name)}</td><td>${esc(pr.decision)}</td><td>${esc(pr.effect)}</td><td><button class="btn sm ${p.project === pr.id ? 'sel' : ''}" data-act="proj" data-arg="${pr.id}">${p.project === pr.id ? 'Em estudo' : 'Estudar'}</button></td></tr>`).join('')}</table>`;
    if (p.project === 'motor') h += `<div class="card" style="margin-top:10px"><div class="lbl">Três alternativas de projeto virtual</div><table class="t"><tr><th>Conjunto</th><th>Identidade na direção</th><th>Principal desafio</th></tr>${ENGINES.map((e) => `<tr><td class="k1">${esc(e[0])}</td><td>${esc(e[1])}</td><td>${esc(e[2])}</td></tr>`).join('')}</table><p class="dim" style="font-size:.82rem">Essas famílias representam alternativas de jogo e não afirmam compatibilidade física com o Astra 1995. Uma adaptação sem dados técnicos permanece no modo conceitual.</p></div>`;
    h += `<div class="callout cy">Antes de gastar, salve a referência: foto, ensaio de referência, lista de componentes e mapa inicial. As peças originais ficam etiquetadas no estoque e voltar ao conjunto anterior exige reinstalação e nova validação. A comparação digital é gratuita. ${p.reference ? '<b>Referência salva.</b>' : '<button class="btn sm primary" data-act="ref">Salvar referência</button>'}</div>`;
  }
  if (TAB === 'cat') {
    h += `<div class="row">${GROUPS.map(([k, n]) => `<button class="btn sm ${FILTER === k ? 'sel' : ''}" data-act="filter" data-arg="${k}">${k} · ${esc(n)}</button>`).join('')}<button class="btn sm ${FILTER === 'X' ? 'sel' : ''}" data-act="filter" data-arg="X">Outros carros</button></div>`;
    const g = GROUPS.find((x) => x[0] === FILTER);
    if (g) h += `<p class="dim" style="font-size:.85rem">${esc(g[2])}</p>`;
    const list = FILTER === 'X' ? FOREIGN : PREP.filter((i) => i.id[0] === FILTER);
    h += `<table class="t"><tr><th>ID</th><th>Componente ou conjunto</th><th class="n">Cr</th><th>Compatibilidade e verificação</th><th></th></tr>${list.map((i) => `<tr><td class="mono k1">${i.id}</td><td>${esc(i.name)}${p.owned[i.id] ? ` <span class="chip cy">no estoque</span>` : ''}${p.installed[i.id] ? ' <span class="chip ok">instalado</span>' : ''}</td><td class="n"><b>${i.cr}</b></td><td><span class="chip ${STATUS[i.st][0]}">${STATUS[i.st][1]}</span> ${esc(i.ver)}</td><td>${i.st === 'bad' || i.st === 'nodata' ? '' : `<button class="btn sm ${p.cart.includes(i.id) ? 'sel' : ''}" data-act="cart" data-arg="${i.id}">${p.cart.includes(i.id) ? 'No carrinho' : 'Adicionar'}</button>`}</td></tr>`).join('')}</table>`;
  }
  if (TAB === 'orc') {
    const items = p.cart.map((id) => PREP_BY[id]).filter(Boolean);
    const groups = { T: 'Escape e turbo', A: 'Admissão e linhas', E: 'Combustível e controle', M: 'Motor', R: 'Transmissão, rodas e freios', V: 'Elétrica e acabamento' };
    const by = {}; for (const i of items) (by[i.id[0]] = by[i.id[0]] || []).push(i);
    const total = items.filter((i) => !p.owned[i.id] && !p.installed[i.id]).reduce((a, i) => a + i.cr, 0);
    h += items.length ? `<table class="t"><tr><th>Grupo</th><th>Itens no carrinho</th><th class="n">Subtotal em Cr</th></tr>${Object.entries(by).map(([k, l]) => `<tr><td class="k1">${groups[k]}</td><td class="mono" style="font-size:.8rem">${l.map((i) => i.id).join(', ')}</td><td class="n">${fmt(l.reduce((a, i) => a + i.cr, 0))}</td></tr>`).join('')}<tr class="hl"><td><b>Total de ${items.length} itens</b></td><td>Antes de adaptações, reforços e consumíveis adicionais${items.some((i) => p.owned[i.id] || p.installed[i.id]) ? '; já adquiridos não entram no total a pagar' : ''}</td><td class="n"><b>${fmt(items.reduce((a, i) => a + i.cr, 0))}</b></td></tr></table>
      <div class="callout am">Ainda requer inspeção: freios, pneus, arrefecimento, pistões, bielas, junta e escape só aparecem como aprovados após a avaliação do projeto. Se a embreagem não comportar o torque, o trio R02, R03 e R04 acrescenta ${cr(337)}.</div>
      <div class="row"><span>A pagar agora: <b class="mono">${cr(total)}</b> · saldo <b class="mono cy">${cr(st.credits)}</b></span><span class="sp"></span><button class="btn" data-act="clear">Esvaziar carrinho</button><button class="btn primary ${st.credits < total || !total ? 'off' : ''}" data-act="buyall">Comprar o carrinho</button></div>
      <p class="dim" style="font-size:.82rem">Pagamento pelo trabalho: cada item novo instalado pela primeira vez abre uma parcela de 5% do preço de referência (mínimo 1 Cr). O bônus segue a regra de 4,5 vezes pela validação. Desinstalar e recolocar não gera crédito novo. O turbo T01 custa 420 Cr, paga 21 na montagem e até 95 no ensaio aprovado com nota máxima.</p>` : '<p class="dim">Carrinho vazio. Estude um projeto ou adicione itens no catálogo.</p>';
  }
  if (TAB === 'inst') {
    const owned = Object.keys(p.owned).filter((id) => p.owned[id] && !p.installed[id]);
    const inst = Object.keys(p.installed);
    h += `<p>Montagem por etapas: lado quente, linhas de serviço, lado frio e controle. Uma peça dependente do teste do conjunto aguarda a aprovação conjunta. ${p.turbo.approved ? '<span class="chip ok">projeto aprovado</span>' : p.turbo.installed ? '<span class="chip warn">turbo instalado, sem aprovação</span>' : ''}</p>
      <div class="grid2"><div class="card"><div class="lbl">Para instalar (${owned.length})</div>${owned.length ? `<table class="t">${owned.map((id) => `<tr><td class="mono k1">${id}</td><td>${esc(PREP_BY[id].name)}</td><td class="right"><button class="btn sm primary" data-act="inst" data-arg="${id}">Instalar</button></td></tr>`).join('')}</table><div class="acts"><button class="btn sm" data-act="install">Instalar todos</button></div>` : '<p class="dim">Nada no estoque de preparação.</p>'}</div>
      <div class="card"><div class="lbl">Instalados (${inst.length})</div>${inst.length ? `<table class="t">${inst.map((id) => `<tr><td class="mono k1">${id}</td><td>${esc(PREP_BY[id].name)}</td><td class="n">${cr(p.basePaid[id] || 0)}</td></tr>`).join('')}</table>` : '<p class="dim">Nenhum.</p>'}${p.installed.E05 && p.turbo.approved ? '<div class="acts"><button class="btn sm danger" data-act="swapinj">Trocar injetores (E05)</button></div>' : ''}</div></div>
      ${p.turbo.installed && p.turbo.leak && p.turbo.found ? '<div class="callout">Mangote do tubo frio sem vedação: a abraçadeira ficou assentada, sem conferência. <button class="btn sm primary" data-act="seal">Refazer a vedação e conferir</button></div>' : ''}`;
  }
  if (TAB === 'dino') {
    const last = p.dyno.slice(-6);
    h += `<p>Rodas e rolos sincronizados sob o eixo dianteiro. O ensaio interrompe diante de detonação simulada, pressão fora de controle, perda de lubrificação, capacidade de combustível insuficiente ou temperatura crítica.</p>
      <canvas class="work" id="dyno" width="640" height="220" style="width:100%;max-width:640px"></canvas>
      <div class="acts"><button class="btn primary" data-act="run">Rodar ensaio (${String.fromCharCode(65 + p.dyno.length)})</button>${p.turbo.installed ? '<button class="btn" data-act="leak">Teste de estanqueidade</button>' : ''}${p.turbo.installed && !p.turbo.approved ? '<button class="btn" data-act="hot">Repetir a quente e em carga parcial</button>' : ''}${p.turbo.installed && !p.turbo.approved ? '<button class="btn" data-act="approve">Aprovar versão</button>' : ''}</div>
      ${last.length ? `<table class="t"><tr><th>Ensaio</th><th class="n">Resposta</th><th class="n">Consumo relativo</th><th class="n">Estabilidade</th><th>Decisão</th></tr>${last.map((d) => `<tr><td>${esc(d.name)}</td><td class="n">${d.resp}</td><td class="n">${d.cons}</td><td class="n">${d.stab}</td><td>${esc(d.dec)}</td></tr>`).join('')}</table><p class="dim" style="font-size:.8rem">Resposta e estabilidade crescem até 100. Consumo usa o ensaio vedado como índice 100 e melhora ao cair.</p>` : '<p class="dim">Nenhum ensaio ainda.</p>'}`;
  }
  if (TAB === 'map') {
    const m = p.maps[p.active];
    const base = p.maps[0].cells;
    h += `<p>Central ${p.installed.E10 ? '<b>programável</b>: entradas e saídas atribuídas e sinais validados antes do mapa-base.' : '<b>original</b>: diagnóstico, leitura e reprogramação são capacidades distintas. Sem método documentado, o editor trabalha numa cópia de estudo.'} Índices didáticos de comando, sem unidade física.</p>
      <div class="row">${p.maps.map((x, i) => `<button class="btn sm ${p.active === i ? 'sel' : ''}" data-act="ver" data-arg="${i}">${esc(x.name)}${p.approved === i ? ' ✓' : ''}</button>`).join('')}<span class="sp"></span><button class="btn sm" data-act="dup">Duplicar versão</button><button class="btn sm" data-act="load">Carregar mapa de outro motor</button></div>
      <table class="map-t"><tr><th>Carga \\ Rotação</th><th>Baixa</th><th>Média</th><th>Alta</th></tr>${['Baixa', 'Intermediária', 'Alta'].map((r, i) => `<tr><th>${r}</th>${m.cells[i].map((v, j) => `<td class="${SEL[0] === i && SEL[1] === j ? 'sel' : ''} ${v !== base[i][j] ? 'chg' : ''} ${p.frozen && i === 1 && j === 1 ? 'act' : ''}" data-act="cell" data-arg="${i},${j}">${v}</td>`).join('')}</tr>`).join('')}</table>
      <div class="acts"><button class="btn sm" data-act="dec">−1</button><button class="btn sm" data-act="inc">+1</button><button class="btn sm" data-act="interp">Interpolar com vizinhas</button><button class="btn sm" data-act="undo">Desfazer</button><button class="btn sm" data-act="freeze">Congelar o registro no tranco</button></div>
      ${p.frozen ? '<div class="callout am">Registro congelado no instante do tranco: a região de carga intermediária e rotação média estava ativa. As vizinhas usadas para interpolar são 36 e 44. A saliência é uma hipótese de trabalho, não uma prova de falha por si só.</div>' : ''}
      <p class="dim" style="font-size:.8rem">${m.base ? 'A versão-base não é editada: duplique antes.' : 'Edite uma região por vez e repita a mesma carga no dinamômetro.'}</p>`;
  }
  return h;
}
async function onAct(a, el, L) {
  const p = P(), st = G.state, arg = el.dataset.arg;
  if (a === 'tab') TAB = arg;
  if (a === 'proj') { p.project = arg; const pr = PROJECTS.find((x) => x.id === arg); if (pr.items.length) { p.cart = Array.from(new Set([...pr.items])); toast(`Projeto "${esc(pr.name)}": ${pr.items.length} itens no carrinho de planejamento.`, ''); } }
  if (a === 'ref') { p.reference = { t: Date.now(), km: st.car.odometer }; p.dyno.push({ name: 'Referência (original)', resp: 61, cons: 100, stab: 92, dec: 'Base para medir alterações.' }); toast('Referência salva: foto, ensaio, lista e mapa inicial.', ''); }
  if (a === 'filter') FILTER = arg;
  if (a === 'cart') { const i = p.cart.indexOf(arg); if (i >= 0) p.cart.splice(i, 1); else p.cart.push(arg); }
  if (a === 'clear') p.cart = [];
  if (a === 'buyall') {
    const items = p.cart.filter((id) => !p.owned[id] && !p.installed[id]).map((id) => PREP_BY[id]);
    const total = items.reduce((x, i) => x + i.cr, 0);
    if (st.credits < total) { toast('Saldo insuficiente para o carrinho.', 'am'); return; }
    if (!p.reference && !(await confirmDlg({ title: 'Comprar sem referência?', text: 'Sem a referência salva, não há ensaio para comparar depois. Salvar a referência é gratuito.', yes: 'Comprar mesmo assim', no: 'Voltar', focusNo: true }))) return;
    for (const i of items) { ledger('preparação', -i.cr, i.id, i.name); p.owned[i.id] = 1; }
    G.audio.play('cash'); toast(`Compra registrada: ${items.length} itens (${cr(total)}).`, 'money'); flashMoney(); TAB = 'inst';
  }
  if (a === 'inst' || a === 'install') {
    if (G.ws.engine.on) { toast('Desligue o motor antes de montar.', 'am'); return; }
    const ids = a === 'inst' ? [arg] : Object.keys(p.owned).filter((id) => p.owned[id] && !p.installed[id]);
    let paid = 0;
    for (const id of ids) {
      p.installed[id] = true; p.owned[id] = 0;
      if (!p.basePaid[id]) { const b = prepBase(PREP_BY[id].cr); p.basePaid[id] = b; paid += b; }
    }
    if (paid) { ledger('instalação', paid, 'prep', `Preparação: ${ids.length} item(ns) instalados`); G.audio.play('cash'); flashMoney(); }
    G.audio.play('ratchet', { n: 6 });
    const turboSet = ['T01', 'T03', 'T08', 'A05', 'A08', 'A09', 'E05', 'E10'];
    if (!p.turbo.installed && turboSet.every((x) => p.installed[x])) { p.turbo.installed = true; p.turbo.leak = true; p.turbo.found = false; p.turbo.approved = false; toast('Conjunto turbo montado. Faça os ensaios no dinamômetro antes de ir à rodovia.', ''); }
    if (paid) toast(`+${cr(paid)} · parcela de montagem da preparação`, 'money');
  }
  if (a === 'swapinj') { if (p.approved != null) { p.turbo.approved = false; p.suspended = p.approved; p.approved = null; toast('Injetores trocados: a aprovação do mapa fica suspensa. A versão anterior continua arquivada.', 'am', 6000); G.audio.play('warning'); } }
  if (a === 'seal') { p.turbo.leak = false; G.audio.play('clipIn'); toast('Mangote assentado, abraçadeira conferida. Grave o ensaio B sem mudar o mapa.', ''); }
  if (a === 'leak') { G.audio.play('air', { dur: 1.2 }); if (p.turbo.leak) { p.turbo.found = true; toast('Teste de estanqueidade: fuga no mangote do tubo frio. A pressão medida fica abaixo da solicitada.', 'bad', 6000); } else toast('Teste de estanqueidade: sem fuga.', ''); TAB = 'inst'; }
  if (a === 'run') runDyno(p);
  if (a === 'hot') { if (!p.dyno.length) { toast('Rode um ensaio antes.', 'am'); return; } p.hotRepeat = true; G.audio.play('spin'); toast('Repetido a quente e em carga parcial: resultados consistentes.', ''); }
  if (a === 'approve') return approve(p);
  if (a === 'ver') p.active = +arg;
  if (a === 'dup') { const src = p.maps[p.active]; const n = String.fromCharCode(65 + p.maps.length); p.maps.push({ name: `${n} · cópia de ${src.name.split(' ·')[0]}`, cells: src.cells.map((r) => r.slice()), base: false }); p.active = p.maps.length - 1; }
  if (a === 'load') { G.audio.play('deny'); toast('Mapa do motor 2.0 16V incompatível com o conjunto instalado (2.0 8V MPFI). O mapa atual foi preservado.', 'bad', 6000); }
  if (a === 'cell') SEL = arg.split(',').map(Number);
  if (['inc', 'dec', 'interp', 'undo'].includes(a)) {
    const m = p.maps[p.active]; if (m.base) { toast('Duplique a versão antes de editar.', 'am'); return; }
    const [i, j] = SEL; m.hist = m.hist || [];
    if (a === 'undo') { const h = m.hist.pop(); if (h) m.cells = h; }
    else { m.hist.push(m.cells.map((r) => r.slice())); if (a === 'inc') m.cells[i][j]++; if (a === 'dec') m.cells[i][j]--; if (a === 'interp') { const row = m.cells[i]; const l = row[j - 1] ?? row[j], r = row[j + 1] ?? row[j]; const before = row[j]; row[j] = Math.round((l + r) / 2); toast(`Interpolado: ${before} → ${row[j]} (diferença de ${Math.abs(before - row[j])} unidades).`, ''); } }
    if (p.approved === p.active) { p.approved = null; p.turbo.approved = false; }
  }
  if (a === 'freeze') { p.frozen = true; SEL = [1, 1]; }
  save('preparação'); L.render(); refresh();
}
function runDyno(p) {
  const st = G.state;
  if (!p.reference && !p.dyno.length) p.dyno.push({ name: 'Referência (original)', resp: 61, cons: 100, stab: 92, dec: 'Base.' });
  const m = p.maps[p.active].cells;
  let r;
  if (!p.turbo.installed) r = { resp: 61, cons: 100, stab: 92, dec: 'Conjunto original: referência.' };
  else if (p.turbo.leak) r = { resp: 52, cons: 118, stab: 58, dec: 'Corrigir montagem: pressão medida abaixo da solicitada.' };
  else { const spike = Math.abs(m[1][1] - (m[1][0] + m[1][2]) / 2); r = spike > 6 ? { resp: 76, cons: 100, stab: 89, dec: 'Usar como referência. Tranco na carga intermediária.' } : { resp: 84, cons: 98, stab: 94, dec: 'Aprovar se todos os testes passarem.' }; r.spike = spike; }
  const name = `${String.fromCharCode(65 + p.dyno.filter((d) => !d.name.startsWith('Ref')).length)} · ${p.maps[p.active].name.split(' ·')[0] === 'A' ? 'mapa-base' : p.maps[p.active].name}`;
  p.dyno.push({ name, ...r, map: p.active, t: Date.now(), leak: p.turbo.leak });
  st.records.dyno = st.records.dyno || []; st.records.dyno.push({ name, resp: r.resp, cons: r.cons, stab: r.stab });
  G.audio.engine(true); G.audio.engineSet(5200, 0.9, p.turbo.installed ? 1 : 0); setTimeout(() => G.audio.engine(false), 1800);
  if (p.turbo.leak) toast('A pressão medida fica abaixo da solicitada. Investigue estanqueidade, atuador e sensor antes de editar a tabela.', 'am', 6000);
}
function approve(p) {
  const st = G.state, last = p.dyno[p.dyno.length - 1];
  if (!last || last.leak || last.stab < 90 || last.map !== p.active) { G.audio.play('deny'); toast('Sem aprovação: rode o ensaio com a versão ativa, sem fuga e sem tranco.', 'am'); return; }
  if (!p.hotRepeat) { toast('Repita a quente e em carga parcial antes de aprovar.', 'am'); return; }
  p.approved = p.active; p.turbo.approved = true;
  const q = clamp(last.stab + 6, 0, 100);
  let target = 0; for (const id of Object.keys(p.installed)) target += roundHalfUp((4.5 * (p.basePaid[id] || 0) * q) / 100);
  const inc = Math.max(0, target - p.bonusPaid);
  if (inc > 0) { ledger('teste', inc, 'prep', 'Validação da preparação'); p.bonusPaid = target; G.audio.play('cash'); flashMoney(); }
  if (!st.flags.restored) st.flags.integrated = true;
  learn({ slot: 'engine', type: 'prep', assist: st.assist, hints: 0 }, { q, ev: { pts: 20 }, items: [{ label: 'Contraprova', pts: 20, max: 20 }] });
  st.learning.preparacao = st.learning.preparacao || { level: 0, cases: [] }; st.learning.preparacao.level = Math.max(st.learning.preparacao.level, 2);
  toast(`Versão aprovada (nota ${q}). +${cr(inc)} de bônus. O mapa fica vinculado ao motor, à central, aos injetores, aos sensores e ao sistema de ar.`, 'money', 7000);
  save('aprovação'); refresh();
}
function drawDyno(w) {
  const c = w.querySelector('#dyno'); if (!c) return; const g = c.getContext('2d'); const p = P();
  g.fillStyle = '#0a141d'; g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = '#24435c'; for (let x = 40; x < c.width; x += 60) { g.beginPath(); g.moveTo(x, 10); g.lineTo(x, 200); g.stroke(); }
  g.fillStyle = '#93abbd'; g.font = '11px JetBrains Mono'; g.fillText('rpm →', c.width - 60, 214); g.fillText('torque / pressão', 6, 14);
  const runs = p.dyno.slice(-3); const cols = ['#5b7183', '#f2c14e', '#3fe0c5'];
  runs.forEach((d, k) => {
    g.strokeStyle = cols[(k + 3 - runs.length) % 3]; g.lineWidth = 2; g.beginPath();
    for (let x = 0; x <= 560; x += 8) { const rpm = 1500 + (x / 560) * 5000; let t = 170 - Math.pow((rpm - 3200) / 2400, 2) * 60; t *= 0.6 + d.resp / 200; if (d.spike > 6 && rpm > 3300 && rpm < 3800) t -= 18; const y = 200 - t * 0.9; x ? g.lineTo(40 + x, y) : g.moveTo(40 + x, y); }
    g.stroke(); g.fillStyle = g.strokeStyle; g.fillText(d.name, 50 + k * 170, 30);
  });
  if (p.turbo.installed) { g.setLineDash([5, 4]); g.strokeStyle = '#f0506e'; g.beginPath(); g.moveTo(240, 120); g.lineTo(600, 120); g.stroke(); g.setLineDash([]); g.fillStyle = '#f0506e'; g.fillText('pressão solicitada', 480, 114); if (p.turbo.leak) { g.strokeStyle = '#ff5b68'; g.beginPath(); g.moveTo(240, 150); g.lineTo(600, 145); g.stroke(); g.fillText('medida (fuga)', 480, 160); } }
}
