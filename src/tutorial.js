// Tutorial passo a passo: um instrutor diz o que fazer agora, destaca onde tocar e avança sozinho quando a ação
// acontece. Cada passo é uma condição sobre a partida; o passo atual é o primeiro que ainda não vale. Assim o
// tutorial acompanha quem faz as coisas fora de ordem e retoma do ponto certo depois de recarregar.
import { G, onFrame } from './ctx.js';
import { DEFS, TEST_POINTS, LIFT_POINTS } from './data/parts.js';
import { TOOL } from './data/tools.js';
import { ITEM } from './data/catalog.js';
import { instOf, save } from './state.js';
import { serviceOf, liftPadsOk, isOpen, allChecked, hiddenNow, pathName } from './workshop/logic.js';
import { prexit } from './workshop/checks.js';
import { meterState as M } from './workshop/meter.js';
import { ui as PUI } from './workshop/panel.js';
import { openWin, closeWin, isLayer, toast } from './screens/layers.js';
import { esc, fmt, cr } from './util.js';

const T = { pass: new Set(), cur: null, base: null, offer: false, flag: {}, d0: null, html: '', el: null, spec: null, view: null, revealed: null, err: 0 };
let coach, ring;

// ---------- utilidades de interface
const $q = (s) => document.querySelector(s);
const L = (id, s) => `#layers [data-layer=${id}] ${s}`;
const st = () => G.state;
function shown(el) {
  if (!el || !el.isConnected) return false;
  if (el.style && el.style.display === 'none') return false;
  const r = el.getBoundingClientRect();
  return r.width > 1 && r.height > 1;
}
const mk = (key) => () => G.ws?.mkEls.find((e) => e._key === key && e.style.display !== 'none') || null;
const mkPre = (pre) => () => G.ws?.mkEls.find((e) => e._key?.startsWith(pre) && e.style.display !== 'none') || null;
const resolve = (y) => (typeof y === 'function' ? resolve(y()) : typeof y === 'string' ? $q(y) : y);
function pick(x) {
  const list = (Array.isArray(x) ? x : [x]).map(resolve).filter(Boolean);
  return { el: list.find(shown) || null, hidden: list[0] || null };
}
const overlap = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
const touchy = () => !!G.touch;
const tap = () => (touchy() ? 'Toque' : 'Clique');
const toolFor = (fit) => Object.values(TOOL).find((t) => t.fit === fit && !t.ppe)?.id || null;
const linkOf = (inst, lid) => inst && DEFS[inst.def].links.find((l) => l.id === lid);
const lbl = (el, fb) => esc((el?.textContent || fb || '').replace(/\s+/g, ' ').trim());

// ---------- peças do passo: seleção, aba, ferramenta, vínculo e botão
function selSub(path) {
  const w = G.ws;
  if (w.mode === 'meter') return { t: 'Guarde o multímetro (botão <b>Guardar o multímetro</b>).', el: L('meter', '[data-act=done]') };
  if (w.mode === 'lift') return { t: `${tap()} em <b>Concluir</b> para sair do elevador.`, el: '.side [data-act=mode-off]' };
  if (w.sel?.path === path) return null;
  return { t: `Selecione <b>${esc(pathName(path))}</b>: ${tap().toLowerCase()} no destaque ou na própria peça, no carro.`, el: [`.side [data-act=goto][data-arg="${path}"]`, '#coach [data-c=go]'], go: path };
}
function tabSub() {
  if (!G.ws.sel || PUI.tab === 'peca') return null;
  return { t: `Abra a aba <b>Peça</b> do painel.`, el: '.side [data-act=tab][data-arg=peca]' };
}
function toolSub(id, bit) {
  const w = G.ws;
  if (!id || (w.tool === id && (!bit || w.bit === bit))) return null;
  if (!isLayer('tools')) return { t: `Pegue a ferramenta <b>${esc(TOOL[id].name)}</b>${bit ? ` com a ponta <b>${esc(TOOL[bit].size)}</b>` : ''}: abra <b>Ferramentas</b> no rodapé.`, el: '.foot [data-act=tools]' };
  if (w.tool !== id) return { t: `Na gaveta, ${tap().toLowerCase()} em <b>${esc(TOOL[id].name)}</b>.`, el: L('tools', `[data-act=pick][data-arg=${id}]`), win: 'tools' };
  return { t: `Agora encaixe a ponta certa no torquímetro: <b>${esc(TOOL[bit].size)}</b> (quadro no alto da gaveta).`, el: L('tools', `[data-act=bit][data-arg=${bit}]`), win: 'tools' };
}
function ppeSub() {
  const p = G.ws.ppe;
  if (p.oculos && p.luvas) return null;
  if (!isLayer('tools')) return { t: 'Segurança primeiro: abra <b>Ferramentas</b> e vista óculos e luvas (seção Proteção).', el: '.foot [data-act=tools]' };
  const id = !p.oculos ? 'oculos' : 'luvas';
  return { t: `Em Proteção, ${tap().toLowerCase()} em <b>${esc(TOOL[id].name)}</b> para usar.`, el: L('tools', `[data-act=ppe][data-arg=${id}]`), win: 'tools' };
}
function engineOffSub() {
  if (!G.ws.engine.on) return null;
  return { t: 'Desligue o motor: botão vermelho <b>Motor ligado · desligar</b>, no alto.', el: '.topbar [data-act=engineOff]' };
}
function hoodSub() {
  if (st().car.hoodOpen) return null;
  return { t: `${tap()} em <b>Abrir capô</b>.`, el: '.side [data-act=hood]' };
}
const OPS = { loosen: 'Soltar', tighten: 'Encostar e assentar', torque: 'Apertar com torquímetro', slacken: 'Afrouxar para regular', release: 'Soltar', engage: 'Encaixar', connect: 'Encaixar conector', disconnect: 'Soltar travas e desconectar', lock2: 'Fechar trava secundária', replaceFx: 'Trocar fixador' };
const toolOf = (l, op) => (op === 'torque' ? ['torq', toolFor(l.fit)] : ['loosen', 'tighten', 'slacken', 'release'].includes(op) || (op === 'engage' && l.t === 'clamp') ? [toolFor(l.fit), null] : [null, null]);
const undoOp = (l) => (l.t === 'clip' || l.t === 'clamp' ? 'release' : l.t === 'connector' ? 'disconnect' : 'loosen');
function opSub(path, lid, op) {
  const s = selSub(path) || tabSub(); if (s) return s;
  const inst = instOf(path), l = linkOf(inst, lid);
  if (!inst || !l) return null;
  if (hiddenNow(inst, l)) { // o vínculo ficou escondido: libere o que o cobre
    const a = (l.after || []).find((x) => inst.links[x] !== 'out');
    if (a) { const r = opSub(path, a, undoOp(linkOf(inst, a))); return r && { ...r, t: `<b>${esc(l.name)}</b> ficou escondido. ${r.t}` }; }
  }
  if (inst.links[lid] === 'damaged') op = 'replaceFx';
  const [tool, bit] = op === 'replaceFx' ? [null, null] : toolOf(l, op);
  const ts = tool && toolSub(tool, bit); if (ts) return ts;
  if (G.ws.sel.link !== lid) return { t: `No painel, ${tap().toLowerCase()} no vínculo <b>${esc(l.name)}</b> (ou no número dele, no carro).`, el: [`.side [data-act=link][data-arg=${lid}]`, mk(path + ':' + lid)] };
  const sel = `.side [data-act=op][data-arg=${lid}][data-op=${op}]`, b = $q(sel);
  if (b && b.classList.contains('off')) { const why = b.closest('.row')?.nextElementSibling; return { t: `Ainda não dá: ${lbl(why?.classList.contains('why') ? why : null, 'confira o aviso no painel')}`, el: sel }; }
  return { t: `${tap()} em <b>${lbl(b, OPS[op])}</b>.`, el: sel };
}
// vários vínculos em sequência: o primeiro que falta
function seqSub(path, items) {
  const inst = instOf(path); if (!inst) return selSub(path);
  for (const [lid, op, ok] of items) if (!ok(inst.links[lid])) return opSub(path, lid, op);
  return null;
}
function actSub(path, act, arg, tool) {
  const s = selSub(path) || tabSub(); if (s) return s;
  const ts = tool && toolSub(tool); if (ts) return ts;
  const sel = `.side [data-act=${act}]` + (arg ? `[data-arg="${arg}"]` : ''), b = $q(sel);
  return { t: `${tap()} em <b>${lbl(b, '…')}</b> no painel.`, el: sel };
}
function decideSub(path) {
  if (isLayer('decide')) return { t: `${tap()} na primeira opção: é a que a evidência sustenta.`, el: L('decide', '[data-act=pick][data-arg="0"]'), win: 'decide' };
  return actSub(path, 'decide');
}
function shopSub(item, path) {
  const it = ITEM[item];
  if (isLayer('buy')) {
    const as = $q(L('buy', '[data-act=assist]'));
    if (st().credits < it.price && as) return { t: `Sem saldo: ${tap().toLowerCase()} em <b>Recuperar mobilidade</b>. A peça vem sem custo; o serviço não rende créditos.`, el: as, win: 'buy' };
    if (st().credits < it.price) return { t: 'Saldo insuficiente. Devolva peças sem uso (Bandeja e estoque) ou conclua outro serviço.', el: null, win: 'buy' };
    return { t: `Confira e ${tap().toLowerCase()} em <b>Comprar por ${cr(it.price)}</b>.`, el: L('buy', '[data-act=pay]'), win: 'buy' };
  }
  if (isLayer('shop')) return { t: `Na loja, ache <b>${esc(it.name)}</b> e ${tap().toLowerCase()} em <b>Comprar</b>.`, el: L('shop', `[data-act=buy][data-arg=${item}]`), win: 'shop' };
  return selSub(path) || tabSub() || { t: `${tap()} em <b>Ver peça na loja</b>.`, el: ['.side [data-act=shop]', '.foot [data-act=shop]'] };
}
function installSub(path) {
  if (isLayer('pick')) return { t: `${tap()} na peça <b>nova</b> (a primeira da lista).`, el: L('pick', '[data-act=p][data-arg="0"]'), win: 'pick' };
  return actSub(path, 'install');
}
function atStation(name, label) {
  const w = G.ws; if (w.cam.stName === name && !w.sel && !w.mode) return null;
  return { t: `Vá até <b>${label}</b>.`, el: [name === 'bench' ? '.foot [data-act=cam][data-arg=bench]' : `.side [data-act=station][data-arg=${name}]`, '#coach [data-c=go]'], go: 'st:' + name };
}

// ---------- janelas que atrapalham, gesto de giro e partes escondidas
function closeSub(scrim) {
  const w = scrim.querySelector('.win');
  const b = w?.querySelector('.win-f [data-act=close]') || w?.querySelector('.win-f [data-act=done]') || w?.querySelector('.win-h [data-act=close]');
  const title = w?.querySelector('.win-h h2')?.textContent || '';
  return { t: `Feche a janela <b>${esc(title)}</b> para continuar (${tap().toLowerCase()} em <b>${lbl(b, 'Fechar')}</b>).`, el: b };
}
function blocker(el) {
  if (el.closest('#coach')) return null;
  const ls = [...document.querySelectorAll('#layers > .scrim')];
  const at = ls.findIndex((l) => l.contains(el));
  const r = el.getBoundingClientRect();
  for (let i = ls.length - 1; i > at; i--) {
    const l = ls[i], w = l.querySelector('.win');
    if (!l.classList.contains('clear')) return l;
    if (w && overlap(r, w.getBoundingClientRect()) > 0) return l;
  }
  return null;
}
function gestureSub() {
  if (!isLayer('gesture')) return null;
  const go = $q(L('gesture', '[data-act=go]'));
  if (go) return { t: `O torquímetro já está no valor da ficha. ${tap()} em <b>Ajustar e aplicar</b>.`, el: go, win: 'gesture' };
  const auto = $q(L('gesture', '[data-act=auto]'));
  const loosening = ($q(L('gesture', '.dial text'))?.textContent || '').includes('anti');
  if (auto) return { t: loosening ? `A rosca cedeu. ${tap()} em <b>Giro contínuo</b> para terminar de soltar.` : `Engate iniciado. ${tap()} em <b>Giro contínuo</b> para assentar (ou continue girando).`, el: auto, win: 'gesture' };
  const hold = $q(L('gesture', '[data-hold]'));
  const anti = ($q(L('gesture', '.dial text'))?.textContent || '').includes('anti');
  if (hold) return { t: 'Segure o botão de giro até a barra encher.', el: hold, win: 'gesture' };
  const dir = anti ? '<b>anti-horário ↺</b>' : '<b>horário ↻</b>';
  return { t: touchy() ? `Arraste a bolinha ciano em volta do círculo, no sentido ${dir}, até a barra encher.` : `Arraste a bolinha ciano em volta do círculo no sentido ${dir} (ou segure a seta ${anti ? '←' : '→'}).`, el: L('gesture', '.dial'), win: 'gesture' };
}
function finalize(sub) {
  if (!sub) return null;
  const { el, hidden } = pick(sub.el);
  const ls = [...document.querySelectorAll('#layers > .scrim')], top = ls[ls.length - 1];
  if (top && top.dataset.layer === 'confirm' && sub.win !== 'confirm') {
    const no = top.querySelector('[data-act=no]');
    return { t: `${tap()} em <b>${lbl(no, 'Cancelar')}</b>.${/Trocar/.test(no?.textContent || '') ? ' A ponta não serve neste fixador.' : ''}`, el: no };
  }
  if (el) { const b = blocker(el); return b ? closeSub(b) : { ...sub, el }; }
  if (top && !top.classList.contains('clear') && sub.win !== top.dataset.layer) return closeSub(top);
  if (hidden && hidden.closest?.('#hud .side')) {
    const tg = $q('#hud .side.collapsed .sheet-tg');
    if (tg && shown(tg)) { if (T.autoOpen !== hidden) { T.autoOpen = hidden; PUI.collapsed = false; G.ui.refresh?.(); } return { t: `Abra o painel: ${tap().toLowerCase()} em <b>▴ Mostrar painel</b>.`, el: tg }; }
    const dock = [...ls].reverse().find((l) => l.classList.contains('dock-left'));
    if (dock) return closeSub(dock);
  }
  return { ...sub, el: null };
}

// ---------- multímetro
const TPN = (id) => TEST_POINTS[id].name;
function meterOpenSub() {
  if (isLayer('meter')) return null;
  return selSub('battery') || tabSub() || hoodSub() || toolSub('multimetro') || { t: `${tap()} em <b>Multímetro</b> no painel.`, el: '.side [data-act=meter]' };
}
function jacksSub() {
  if (M.fn !== 'vdc') return { t: 'No seletor, escolha <b>V⎓</b> (tensão contínua).', el: L('meter', '[data-act=fn][data-arg=vdc]') };
  if (M.jackBlack !== 'COM') return { t: 'Ligue o cabo preto no borne <b>COM</b>.', el: L('meter', '[data-act=jack][data-arg=COM]') };
  if (M.jackRed !== 'VΩ') return { t: 'Ligue o cabo vermelho no borne <b>VΩ</b>.', el: L('meter', '[data-act=jack][data-arg="VΩ"]') };
  return null;
}
function probeSub(red, black) {
  const p = G.ws.probes;
  if (p.red !== red) {
    if (p.active !== 'red') return { t: `${tap()} em <b>Mover vermelha</b>.`, el: L('meter', '[data-act=active][data-arg=red]') };
    return { t: `Encoste a ponta <b class="bad">vermelha</b> em <b>${esc(TPN(red))}</b>: ${tap().toLowerCase()} no marcador <b>${red}</b> no carro.`, el: mk('tp:' + red) };
  }
  if (p.black !== black) {
    if (p.active !== 'black') return { t: `${tap()} em <b>Mover preta</b>.`, el: L('meter', '[data-act=active][data-arg=black]') };
    return { t: `Encoste a ponta preta em <b>${esc(TPN(black))}</b>: ${tap().toLowerCase()} no marcador <b>${black}</b> no carro.`, el: mk('tp:' + black) };
  }
  return null;
}
const crankReady = (a, b) => !!(M.crankRead && M.crankPair?.[0] === a && M.crankPair?.[1] === b && !M.cranking);
const recSub = (t = 'Registrar leitura') => ({ t: `${tap()} em <b>${t}</b>.`, el: L('meter', '[data-act=rec]') });
const crankSub = () => (M.cranking ? { t: 'Medindo durante a partida…', el: null } : { t: `${tap()} em <b>Partida (segurar)</b>: o motor tenta girar enquanto o multímetro mede.`, el: L('meter', '#crankBtn') });

// =====================================================================================================
// LIÇÕES
// =====================================================================================================
function basicSteps() {
  const ws = G.ws, cam = ws.cam;
  const base = () => { T.base = { az: cam.az, el: cam.el, dist: cam.dist }; };
  return [
    { id: 'b0', t: 'Bem-vindo à oficina! O Astra chegou de guincho com três defeitos que impedem a saída: <b>bateria</b>, <b>porta</b> e <b>pneu</b>. Eu mostro cada toque: o contorno âmbar piscando marca onde tocar, e o passo avança sozinho quando você faz a ação.', manual: 'Começar' },
    { id: 'b1', t: touchy() ? 'Gire a câmera: arraste um dedo na tela, em volta do carro.' : 'Gire a câmera: arraste com o botão esquerdo do mouse, em volta do carro.', sticky: true, enter: base, done: () => T.base && Math.abs(cam.az - T.base.az) + Math.abs(cam.el - T.base.el) > 0.35 },
    { id: 'b2', t: touchy() ? 'Aproxime e afaste: faça pinça com dois dedos.' : 'Aproxime e afaste: role a roda do mouse.', sticky: true, enter: base, done: () => T.base && Math.abs(Math.log(cam.dist / T.base.dist)) > 0.12 },
    { id: 'b3', t: `Os números sobre o carro são pendências. ${tap()} num deles (ou numa linha da lista do painel) para levar a câmera até a peça.`, sticky: true, done: () => !!ws.sel, el: [mkPre('pend:'), '.side [data-act=goto]'] },
    { id: 'b4', t: 'Este é o painel da peça: o que foi observado, os botões de ação e os <b>vínculos</b> (parafusos, presilhas, conectores). O botão ciano é a ação recomendada.', manual: 'Entendi', el: '#hud .side' },
    { id: 'b5', t: `${tap()} em <b>‹ Voltar</b>, no alto, para sair da peça.`, sticky: true, done: () => !ws.sel && !ws.mode, el: '.topbar [data-act=back]' },
    { id: 'b6', t: 'No rodapé ficam as câmeras, <b>Ferramentas</b>, <b>Loja</b>, <b>Guia</b>, <b>Chave</b> e <b>Ir à rodovia</b>. O número vermelho em “Ir à rodovia” conta o que ainda impede a saída.', manual: 'Entendi', el: '.foot' },
    { id: 'b7', t: 'O ciclo do jogo: ver o sintoma → medir → decidir → comprar → trocar → testar. A instalação paga o valor-base e o teste paga o bônus pela nota. Próximo: a bateria.', manual: 'Concluir' },
  ];
}

function batterySteps() {
  const s = st(), car = s.car, d = s.defects.d_bateria; if (!d) return [];
  const res = () => d.resolved;
  const dec = () => !!serviceOf('d_bateria') || res();
  const oldB = () => { const b = instOf('battery'); return b && b.item === 'orig' ? b : null; };
  const newB = () => { const b = instOf('battery'); return b && b.item !== 'orig' ? b : null; };
  const elec = () => {
    if (!isLayer('key')) return null;
    if ($q(L('key', '[data-act=elec]'))) return { t: `${tap()} em <b>Ver elétrica</b>: abre o capô e mostra a bateria.`, el: L('key', '[data-act=elec]'), win: 'key' };
    if (!$q(L('key', '#keyres .acts'))) return { t: 'Observe o painel e ouça a partida…', el: null, win: 'key' };
    return null;
  };
  const pre = () => elec() || selSub('battery') || tabSub() || hoodSub();
  const work = () => pre() || engineOffSub() || ppeSub();
  const oldL = (lid) => () => { const b = oldB(); return !b || b.links[lid] === 'out' || res(); };
  const newL = (lid, ok) => () => res() || (newB() && ok(newB().links[lid]));
  const on = (x) => x === 'seated' || x === 'checked';
  const chk = (x) => x === 'checked';
  const keySub = (keep) => {
    if (isLayer('key')) {
      const k = $q(L('key', keep ? '[data-act=keep]' : '[data-act=elec]'));
      return k ? { t: `${tap()} em <b>${lbl(k)}</b>.`, el: k, win: 'key' } : { t: 'Observe o painel e o som da partida…', el: null, win: 'key' };
    }
    return { t: `${tap()} em <b>Chave</b>, no rodapé.`, el: '.foot [data-act=key]' };
  };
  return [
    { id: 'k', t: 'Primeiro, veja o sintoma: gire a chave.', why: 'Diagnóstico começa pelo que o carro faz.', done: () => s.flags.keyTried || dec(), sub: () => keySub(false) },
    { id: 'rest', t: 'Meça a bateria parada (tensão em repouso).', why: 'Mostra a carga. Medir antes de decidir vale pontos.', done: () => !!d.evidence.rest || dec(),
      sub: () => elec() || meterOpenSub() || jacksSub() || probeSub('Bp', 'Bn') || (M.key ? { t: `A chave está ligada no multímetro: ${tap().toLowerCase()} em <b>Chave ligada</b> para desligar.`, el: L('meter', '[data-act=key]') } : null) || recSub() },
    { id: 'load', t: 'Agora meça durante a partida (sob carga).', why: 'Se a tensão desaba abaixo de 9 V, a bateria não aguenta o motor de partida.', done: () => !!d.evidence.load || dec(),
      sub: () => elec() || meterOpenSub() || jacksSub() || probeSub('Bp', 'Bn') || (crankReady('Bp', 'Bn') ? recSub() : crankSub()) },
    { id: 'drop', t: 'Confira o cabo: ponta vermelha no polo +, preta no terminal 30 do motor de partida, e meça na partida.', why: 'Perda pequena no cabo exclui o cabo e o motor de partida.', done: () => !!d.evidence.drop || dec(),
      sub: () => elec() || meterOpenSub() || jacksSub() || probeSub('Bp', 'ST') || (crankReady('Bp', 'ST') ? recSub() : crankSub()) },
    { id: 'dec', t: 'As medidas condenam a bateria. Decida a intervenção: substituir.', done: dec, sub: () => decideSub('battery') },
    { id: 'buy', t: 'Compre a bateria nova.', done: () => res() || !!newB() || Object.values(s.inst).some((i) => i.def === 'battery' && i.item !== 'orig' && i.loc !== 'devolvida'), sub: () => shopSub('bateria60', 'battery') },
    { id: 'neg', t: 'Solte o terminal <b>negativo (−)</b> primeiro.', why: 'Começar pelo negativo evita curto se a chave encostar na carroceria.', done: oldL('neg'), sub: () => work() || opSub('battery', 'neg', 'loosen') },
    { id: 'pos', t: 'Solte o terminal <b>positivo (+)</b>.', done: oldL('pos'), sub: () => work() || opSub('battery', 'pos', 'loosen') },
    { id: 'hold', t: 'Solte a barra de fixação da bateria.', done: oldL('hold'), sub: () => work() || opSub('battery', 'hold', 'loosen') },
    { id: 'rm', t: 'Retire a bateria velha.', done: () => !oldB() || res(), sub: () => work() || actSub('battery', 'remove') },
    { id: 'clean', t: 'Limpe os terminais com a escova.', why: 'Contato oxidado cria resistência e queda de tensão.', done: () => !!car.batteryClean || res() || (newB() && newB().links.pos !== 'out'), sub: () => work() || actSub('battery', 'clean', null, 'escova') },
    { id: 'in', t: 'Coloque a bateria nova no suporte.', done: () => !!newB() || res(), sub: () => work() || installSub('battery') },
    { id: 'tpos', t: 'Ligue o terminal <b>positivo (+)</b>: encostar e assentar.', why: 'Na montagem, o positivo vai primeiro e o negativo por último.', done: newL('pos', on), sub: () => work() || opSub('battery', 'pos', 'tighten') },
    { id: 'tneg', t: 'Ligue o terminal <b>negativo (−)</b>.', done: newL('neg', on), sub: () => work() || opSub('battery', 'neg', 'tighten') },
    { id: 'thold', t: 'Prenda a barra de fixação.', done: newL('hold', on), sub: () => work() || opSub('battery', 'hold', 'tighten') },
    { id: 'qpos', t: 'Aperto final com o torquímetro: terminal +.', why: 'O valor da ficha garante contato firme sem danificar o polo.', done: newL('pos', chk), sub: () => work() || opSub('battery', 'pos', 'torque') },
    { id: 'qneg', t: 'Aperto final com o torquímetro: terminal −.', done: newL('neg', chk), sub: () => work() || opSub('battery', 'neg', 'torque') },
    { id: 'qhold', t: 'Aperto final da barra de fixação.', done: newL('hold', chk), sub: () => work() || opSub('battery', 'hold', 'torque') },
    { id: 'start', t: 'Dê a partida pela chave para conferir o conserto. Deixe o motor funcionando.', done: () => !!s.flags.engineRanOk || res(), sub: () => keySub(true) },
    { id: 'chg', t: 'Contraprova: com o motor ligado e os faróis acesos, meça a tensão nos polos.', why: 'Acima de 13,5 V o alternador está carregando a bateria nova.', done: () => res() || s.measures.some((m) => m.kind === 'charge' && m.t > (serviceOf('d_bateria')?.installedAt || 0)),
      sub: () => (!G.ws.engine.on || (isLayer('key') && $q(L('key', '[data-act=keep]'))) ? keySub(true) : null) || meterOpenSub() || jacksSub() || probeSub('Bp', 'Bn') || (!G.ws.lights ? { t: `Acenda os faróis: ${tap().toLowerCase()} em <b>Faróis desligados</b> no multímetro.`, el: L('meter', '[data-act=lights]') } : null) || recSub() },
    { id: 'test', t: 'Teste o serviço. A nota define o bônus.', done: res, sub: () => pre() || actSub('battery', 'test') },
    { id: 'off', t: 'Bateria resolvida! Desligue o motor.', sticky: true, done: () => res() && !G.ws.engine.on, sub: () => engineOffSub() },
    { id: 'hood', t: 'Feche o capô: capô aberto impede a saída.', sticky: true, done: () => res() && !car.hoodOpen, sub: () => selSub('battery') || tabSub() || { t: `${tap()} em <b>Fechar capô</b>.`, el: '.side [data-act=hood]' } },
  ];
}

const CHILD = {
  lock: { name: 'Fechadura', out: [['s', 'loosen'], ['rod', 'release']], in: [['s', 'tighten', 'seat'], ['rod', 'engage', 'chk'], ['s', 'torque', 'chk']] },
  regulator: { name: 'Máquina de vidro', out: [['n', 'loosen'], ['m', 'disconnect']], in: [['n', 'tighten', 'seat'], ['n', 'torque', 'chk'], ['m', 'connect', 'chk']] },
  handle: { name: 'Maçaneta externa', out: [['s', 'loosen']], in: [['s', 'tighten', 'seat'], ['s', 'torque', 'chk']] },
};
function doorSteps() {
  const s = st(), car = s.car, d = s.defects.d_porta; if (!d) return [];
  const res = () => d.resolved;
  const dec = () => !!serviceOf('d_porta') || res();
  const nd = () => Object.values(s.inst).find((i) => i.item === 'porta_de' && i.loc !== 'devolvida');
  const od = () => { const c = instOf('door_FL'); if (c && c.item === 'orig') return c; return Object.values(s.inst).find((i) => i.def === 'door' && i.item === 'orig' && i.meta.origin === 'door_FL' && i.loc === 'bancada'); };
  const oldOn = () => { const c = instOf('door_FL'); return c && c.item === 'orig' ? c : null; };
  const newOn = () => { const c = instOf('door_FL'); return c && c.item === 'porta_de' ? c : null; };
  const oldOff = () => !oldOn() || res();
  const trimOff = () => oldOff() || !oldOn().children.trim;
  const ch = (door, c) => door && door.children[c] && s.inst[door.children[c]];
  const seat = (x) => x === 'seated' || x === 'checked';
  const chk = (x) => x === 'checked';
  const out = (x) => x === 'out';
  const H = ['hu1', 'hu2', 'hl1', 'hl2'];
  const atBench = () => atStation('bench', 'a <b>Bancada</b> (botão no rodapé)');
  // operação num filho da porta: na bancada ou já no carro
  const childSub = (door, c, lid, op) => {
    if (door.loc !== 'bancada') return opSub('door_FL/' + c, lid, op);
    const b = atBench(); if (b) return b;
    const sel = op === 'remove' ? `.side [data-act=benchRemove][data-arg="${door.id}|${c}"]` : op === 'install' ? `.side [data-act=benchInstall][data-arg^="${door.id}|${c}|"]` : `.side [data-act=benchOp][data-arg="${door.id}|${c}|${lid}|${op}"]`;
    if (!$q(sel)) return { t: `Na bancada, ${tap().toLowerCase()} em <b>${CHILD[c]?.name || 'Forro da porta'}</b> da <b>${door.item === 'orig' ? 'porta original' : 'porta nova'}</b>.`, el: `.side [data-act=benchSel][data-arg="${door.id}|${c}"]` };
    const ci = ch(door, c), l = ci && linkOf(ci, lid);
    if (l && op !== 'remove' && op !== 'install') { const [tool, bit] = toolOf(l, op); const ts = tool && toolSub(tool, bit); if (ts) return ts; }
    return { t: `${tap()} em <b>${lbl($q(sel), OPS[op] || op)}</b>.`, el: sel };
  };
  const steps = [
    { id: 'close', t: 'Veja o sintoma: teste o fechamento da porta dianteira esquerda.', done: () => !!d.evidence.close || dec(), sub: () => (isOpen('door_FL') ? actSub('door_FL', 'door') : actSub('door_FL', 'closeTest')) },
    { id: 'gaps', t: 'Meça as folgas com as lâminas.', why: 'A medida comprova o desalinhamento e vale pontos de diagnóstico.', done: () => !!d.evidence.gap || dec(), sub: () => actSub('door_FL', 'gaps', null, 'laminas') },
    { id: 'insp', t: 'Inspecione a chapa e as dobradiças.', done: () => !!d.evidence.inspect || dec(), sub: () => actSub('door_FL', 'inspect') },
    { id: 'dec', t: 'Decida: substituir a porta.', why: 'Chapa vincada no reforço não volta só com regulagem.', done: dec, sub: () => decideSub('door_FL') },
    { id: 'buy', t: 'Compre a porta dianteira esquerda.', done: () => !!nd() || res(), sub: () => shopSub('porta_de', 'door_FL') },
    { id: 'open', t: 'Abra a porta.', done: () => oldOff() || isOpen('door_FL'), sub: () => actSub('door_FL', 'door') },
    { id: 'sup', t: 'Posicione o suporte de porta.', why: 'Sem apoio, a porta cai quando a última dobradiça sair.', done: () => oldOff() || car.doorSupport === 'door_FL', sub: () => actSub('door_FL', 'support', null, 'suporte_porta') },
    { id: 'trim', t: 'Retire o forro: moldura, dois parafusos, presilhas e o conector do vidro.', why: 'Fechadura, vidro e maçaneta ficam atrás do forro.', done: () => trimOff() || DEFS.trim.links.every((l) => ch(oldOn(), 'trim')?.links[l.id] === 'out'),
      sub: () => seqSub('door_FL/trim', [['bezel', 'release', out], ['s2', 'loosen', out], ['s1', 'loosen', out], ['clips', 'release', out], ['sw', 'disconnect', out]]) },
    { id: 'trimrm', t: 'Retire o forro da porta.', done: trimOff, sub: () => actSub('door_FL/trim', 'remove') },
    { id: 'conn', t: 'Desconecte o chicote da coluna A.', done: () => oldOff() || oldOn().links.conn === 'out', sub: () => opSub('door_FL', 'conn', 'disconnect') },
    { id: 'lim', t: 'Solte o parafuso do limitador.', done: () => oldOff() || oldOn().links.lim === 'out', sub: () => opSub('door_FL', 'lim', 'loosen') },
    { id: 'hinge', t: 'Solte os quatro parafusos das dobradiças.', done: () => oldOff() || H.every((h) => oldOn().links[h] === 'out'), sub: () => seqSub('door_FL', H.map((h) => [h, 'loosen', out])) },
    { id: 'rm', t: 'Remova a porta: ela vai no suporte até a bancada.', done: oldOff, sub: () => actSub('door_FL', 'remove') },
    { id: 'bench', t: 'Na bancada, coloque a porta nova ao lado da original.', done: () => res() || !!newOn() || (nd() && nd().loc !== 'novas'), sub: () => atBench() || { t: `${tap()} em <b>Levar à bancada</b>.`, el: '.side [data-act=benchTo]' } },
    { id: 'btrim', t: 'A porta original ainda tem o forro: retire-o na bancada.',
      done: () => res() || !!ch(nd(), 'lock') || (oldOff() ? !(od() && od().children.trim) : trimOff()), sub: () => { const o = od(), ti = ch(o, 'trim'); const l = DEFS.trim.links.find((x) => ti.links[x.id] !== 'out'); return l ? childSub(o, 'trim', l.id, undoOp(l)) : childSub(o, 'trim', null, 'remove'); } },
  ];
  // transferência dos componentes aprovados: fechadura, máquina de vidro e maçaneta
  for (const [c, C] of Object.entries(CHILD)) {
    const moved = () => res() || !!ch(nd(), c);
    steps.push({ id: 'o_' + c, t: `${C.name}: solte da porta original.`, done: () => moved() || !od() || !ch(od(), c) || C.out.every(([lid]) => ch(od(), c).links[lid] === 'out'),
      sub: () => { const o = od(); const nx = C.out.find(([lid]) => ch(o, c).links[lid] !== 'out'); return childSub(o, c, nx[0], nx[1]); } });
    steps.push({ id: 'r_' + c, t: `${C.name}: retire e aprove para reúso.`, done: () => moved() || !od() || !ch(od(), c), sub: () => childSub(od(), c, null, 'remove') });
    steps.push({ id: 'i_' + c, t: `${C.name}: apresente na porta nova.`, done: moved, sub: () => (nd().loc === 'bancada' ? childSub(nd(), c, null, 'install') : installSub('door_FL/' + c)) });
    steps.push({ id: 'm_' + c, t: `${C.name}: monte na porta nova${C.in.some((x) => x[1] === 'torque') ? ', com aperto final no torquímetro' : ''}.`, done: () => res() || (!!ch(nd(), c) && allChecked(ch(nd(), c))),
      sub: () => { const n = nd(), ci = ch(n, c); const nx = C.in.find(([lid, , w]) => !(w === 'chk' ? chk : seat)(ci.links[lid])); return nx ? childSub(n, c, nx[0], nx[1]) : null; } });
  }
  steps.push(
    { id: 'sup2', t: 'De volta ao carro: posicione o suporte de porta.', done: () => res() || !!newOn() || car.doorSupport === 'door_FL', sub: () => actSub('door_FL', 'support', null, 'suporte_porta') },
    { id: 'in', t: 'Apresente a porta nova no lugar.', done: () => res() || !!newOn(), sub: () => installSub('door_FL') },
    { id: 'hs', t: 'Encoste os quatro parafusos das dobradiças (sem aperto final ainda).', why: 'Só assentados, eles ainda deixam regular a porta.', done: () => res() || (newOn() && H.every((h) => seat(newOn().links[h]))), sub: () => seqSub('door_FL', H.map((h) => [h, 'tighten', seat])) },
    { id: 'ls', t: 'Encoste o parafuso do limitador.', done: () => res() || (newOn() && seat(newOn().links.lim)), sub: () => opSub('door_FL', 'lim', 'tighten') },
    { id: 'cn', t: 'Encaixe o conector do chicote.', done: () => res() || (newOn() && newOn().links.conn !== 'out'), sub: () => opSub('door_FL', 'conn', 'connect') },
    { id: 'cl', t: 'Feche a trava secundária do conector.', why: 'Só com a trava primária o vidro falha quando a porta abre, e o teste reprova.', done: () => res() || (newOn() && newOn().links.conn === 'checked'), sub: () => opSub('door_FL', 'conn', 'lock2') },
    { id: 'al', t: 'Regule a porta: folgas iguais (4,00 mm), linha e nivelamento no zero.', why: 'O alinhamento vale até 40 pontos no teste.', done: () => { const a = car.align?.door_FL; return res() || !!(a && ['x', 'y', 'f', 'r'].every((k) => Math.abs(a[k]) < 0.01)); }, sub: () => alignSub(newOn) },
    { id: 'ht', t: 'Aperto final das dobradiças com o torquímetro.', done: () => res() || (newOn() && H.every((h) => chk(newOn().links[h]))), sub: () => seqSub('door_FL', H.map((h) => [h, 'torque', chk])) },
    { id: 'lt', t: 'Aperto final do limitador.', done: () => res() || (newOn() && chk(newOn().links.lim)), sub: () => opSub('door_FL', 'lim', 'torque') },
    { id: 'tin', t: 'Recoloque o forro na porta nova.', done: () => res() || !!ch(newOn(), 'trim'), sub: () => installSub('door_FL/trim') },
    { id: 'tm', t: 'Monte o forro: conector, presilhas, parafusos (com aperto final) e por último a moldura.', why: 'O parafuso de baixo some sob a moldura: aperte-o antes de encaixá-la.', done: () => res() || (!!ch(newOn(), 'trim') && allChecked(ch(newOn(), 'trim'))),
      sub: () => seqSub('door_FL/trim', [['sw', 'connect', chk], ['clips', 'engage', chk], ['s1', 'tighten', seat], ['s2', 'tighten', seat], ['s1', 'torque', chk], ['s2', 'torque', chk], ['bezel', 'engage', chk]]) },
    { id: 'sout', t: 'Retire o suporte de porta.', done: () => res() || (!!newOn() && car.doorSupport !== 'door_FL'), sub: () => actSub('door_FL', 'support') },
    { id: 'shut', t: 'Feche a porta.', sticky: true, done: () => res() || (!!newOn() && allChecked(newOn()) && !isOpen('door_FL')), sub: () => actSub('door_FL', 'door') },
    { id: 'test', t: 'Teste o serviço da porta.', done: res, sub: () => actSub('door_FL', 'test') },
  );
  return steps;
}
function alignSub(newOn) {
  const n = newOn(); if (!n) return null;
  const H = ['hu1', 'hu2', 'hl1', 'hl2'];
  if (!H.every((h) => n.links[h] === 'seated')) {
    const h = H.find((x) => n.links[x] === 'checked');
    if (h) { const r = opSub('door_FL', h, 'slacken'); return r && { ...r, t: `Para mover a porta, afrouxe as dobradiças. ${r.t}` }; }
  }
  if (!isLayer('align')) return actSub('door_FL', 'align');
  const a = st().car.align.door_FL;
  const pickA = (k, neg, pos, txt) => ({ t: txt, el: L('align', `[data-act="${a[k] > 0 ? neg : pos}"]`), win: 'align' });
  if (Math.abs(a.x) > 0.01) return pickA('x', 'x-', 'x+', `Folgas ${fmt(4 + a.x, 2)} mm e ${fmt(4 - a.x, 2)} mm: ${tap().toLowerCase()} em <b>${a.x > 0 ? '◀ frente' : 'trás ▶'}</b> até as duas ficarem em 4,00.`);
  if (Math.abs(a.y) > 0.01) return pickA('y', 'y+', 'y-', `Linha da carroceria ${fmt(a.y, 2)} mm fora: ${tap().toLowerCase()} em <b>${a.y > 0 ? '▲ subir' : '▼ descer'}</b> até zerar.`);
  if (Math.abs(a.f) > 0.01) return pickA('f', 'f-', 'f+', `Nivelamento da frente ${fmt(a.f, 2)} mm: ${tap().toLowerCase()} em <b>${a.f > 0 ? 'entrar (frente)' : 'sair (frente)'}</b> até zerar.`);
  return pickA('r', 'r-', 'r+', `Nivelamento de trás ${fmt(a.r, 2)} mm: no batente, ${tap().toLowerCase()} em <b>${a.r > 0 ? 'entrar' : 'sair'}</b> até zerar.`);
}

function tireSteps() {
  const s = st(), car = s.car, d = s.defects.d_pneu; if (!d) return [];
  const res = () => d.resolved;
  const dec = () => !!serviceOf('d_pneu') || res();
  const nt = () => Object.values(s.inst).find((i) => i.def === 'tire' && i.item === 'pneu' && i.loc !== 'devolvida');
  const W = () => instOf('wheel_FR') || Object.values(s.inst).find((i) => i.def === 'wheel' && i.meta.origin === 'wheel_FR' && i.loc === 'estacao');
  const tireOf = (w) => w && w.children.tire && s.inst[w.children.tire];
  const onCar = () => !!instOf('wheel_FR');
  const fresh = () => tireOf(W())?.item === 'pneu';
  const back = () => res() || (onCar() && fresh());
  const off = () => res() || !onCar() || fresh();
  const B = ['b1', 'b2', 'b3', 'b4'];
  const lk = (ok) => () => { const w = instOf('wheel_FR'); return !!w && B.every((b) => ok(w.links[b])); };
  const seat = (x) => x === 'seated' || x === 'checked';
  const chk = (x) => x === 'checked';
  const loose = (x) => x === 'loose' || x === 'out';
  const out = (x) => x === 'out';
  const liftSub = () => (G.ws.mode === 'lift' ? null : actSub('wheel_FR', 'lift'));
  const doorsSub = () => { const o = ['door_FL', 'door_FR', 'door_RL', 'door_RR'].find((x) => instOf(x) && isOpen(x)); return o ? actSub(o, 'door') : null; };
  const station = () => atStation('tires', 'a <b>Estação de pneus</b>');
  const tb = (step, t) => ({ t: `${tap()} em <b>${t}</b>.`, el: `.side [data-act=tireStep][data-arg="${W().id}|${step}"]` });
  return [
    { id: 'tr', t: 'Meça o sulco do pneu dianteiro direito.', why: 'Abaixo de 2,2 mm o pneu reprova.', done: () => !!d.evidence.tread || dec(), sub: () => actSub('wheel_FR', 'tread', null, 'sulco') },
    { id: 'tl', t: 'Compare com o pneu do outro lado do eixo (dianteiro esquerdo).', why: 'Trocar um pneu só é aceito se o outro do eixo estiver bom.', done: () => !!d.evidence.tread_opp || dec(), sub: () => actSub('wheel_FL', 'tread', null, 'sulco') },
    { id: 'dec', t: 'Decida: trocar o pneu.', done: dec, sub: () => decideSub('wheel_FR') },
    { id: 'buy', t: 'Compre o pneu 175/65 R14.', done: () => !!nt() || res(), sub: () => shopSub('pneu', 'wheel_FR/tire') },
    { id: 'brk', t: 'Com o carro no chão, quebre o aperto dos quatro parafusos (meia volta).', why: 'Com a roda no ar, ela giraria junto.', done: () => off() || lk(loose)(), sub: () => seqSub('wheel_FR', B.map((b) => [b, 'loosen', loose])) },
    { id: 'pads', t: 'Elevador: posicione os quatro apoios nos pontos da soleira.', why: 'Fora desses pontos o apoio amassa a peça ou o carro cai.', done: () => off() || liftPadsOk(),
      sub: () => liftSub() || (() => { const id = ['fl', 'fr', 'rl', 'rr'].find((k) => !car.lift.pads[k]); return { t: `${tap()} no apoio <b>${esc(LIFT_POINTS.find((p) => p.id === id).name.toLowerCase())}</b> (losango âmbar).`, el: mk('lp:' + id) }; })() },
    { id: 'up', t: 'Eleve o carro à altura de roda (portas fechadas).', done: () => off() || car.lift.h >= 0.3, sub: () => doorsSub() || liftSub() || { t: `${tap()} em <b>Elevar à altura de roda</b>.`, el: '.side [data-act=liftUp][data-arg="0.45"]' } },
    { id: 'lock', t: 'Trave o elevador.', why: 'Sem trava, o trabalho embaixo do carro fica bloqueado.', done: () => off() || car.lift.locked, sub: () => liftSub() || { t: `${tap()} em <b>Travar</b>.`, el: '.side [data-act=liftLock]' } },
    { id: 'bout', t: 'Agora solte de vez os quatro parafusos.', done: () => off() || lk(out)(), sub: () => seqSub('wheel_FR', B.map((b) => [b, 'loosen', out])) },
    { id: 'rm', t: 'Retire a roda: ela vai para a estação de pneus.', done: off, sub: () => actSub('wheel_FR', 'remove') },
    { id: 'dm', t: 'Na estação de pneus, esvazie, destalone e desmonte o pneu velho.', done: () => back() || fresh() || !tireOf(W()),
      sub: () => { const o = tireOf(W()); return station() || (!o.meta.deflated ? tb('deflate', 'Retirar núcleo da válvula') : !o.meta.bead ? tb('bead', 'Destalonar') : tb('demount', 'Desmontar o pneu')); } },
    { id: 'mt', t: 'Inspecione o aro e monte o pneu novo.', done: () => back() || fresh(), sub: () => station() || (!W().flags.rimChecked ? tb('inspect', 'Inspecionar aro e válvula') : tb('mount', 'Montar pneu novo')) },
    { id: 'inf', t: 'Assente os talões e calibre em 30 psi (pressão da ficha).', done: () => res() || !!tireOf(W())?.meta.seated,
      sub: () => (isLayer('pressure') ? presSub() : station() || tb('inflate', 'Assentar talões e calibrar')) },
    { id: 'bal', t: 'Balanceie: gire, meça e aplique pesos até no máximo 5 g por plano.', why: 'Roda desbalanceada vibra na estrada e perde pontos no teste.', done: () => res() || !!(tireOf(W())?.meta.residual && tireOf(W()).meta.residual.every((g) => g <= 5)), sub: () => balSub(W()) },
    { id: 'in', t: 'Volte ao carro e instale a roda.', done: back, sub: () => installSub('wheel_FR') },
    { id: 'psi', t: 'Confira a pressão: 30 psi. Se ficou diferente, corrija com o calibrador.', done: () => res() || (back() && Math.abs((tireOf(W())?.meta.pressure || 0) - 30) <= 0.5),
      sub: () => (isLayer('pressure') ? presSub() : actSub('wheel_FR', 'pressure', null, 'calibrador')) },
    { id: 'bs', t: 'Encoste os quatro parafusos da roda.', done: () => res() || lk(seat)(), sub: () => seqSub('wheel_FR', B.map((b) => [b, 'tighten', seat])) },
    { id: 'down', t: 'Desça o carro: o aperto final é com a roda no chão.', done: () => res() || car.lift.h <= 0.05, sub: () => liftSub() || { t: `${tap()} em <b>Destravar e descer</b>.`, el: '.side [data-act=liftDown]' } },
    { id: 'star', t: 'Aperto final em estrela: parafuso 1, o oposto 2, depois 3 e 4.', why: 'Em cruz a roda assenta por igual; a ordem conta pontos.', done: () => res() || lk(chk)(), sub: () => seqSub('wheel_FR', B.map((b) => [b, 'torque', chk])) },
    { id: 'roll', t: 'Ensaio de rolagem: confere a vibração e testa o serviço.', done: res, sub: () => actSub('wheel_FR', 'roll') },
  ];
}
function presSub() {
  const p = G.ui.presVal?.(); if (p == null) return null;
  const d = 30 - p;
  if (Math.abs(d) < 0.25) return { t: `Em 30 psi. ${tap()} em <b>Aplicar e registrar</b>.`, el: L('pressure', '[data-act=ok]'), win: 'pressure' };
  const big = Math.abs(d) >= 5, a = d > 0 ? (big ? 'p5' : 'p') : big ? 'm5' : 'm';
  return { t: `Pressão em ${fmt(p, 1)} psi: ${tap().toLowerCase()} em <b>${{ p5: '+ 5', p: '+ 0,5', m5: '− 5', m: '− 0,5' }[a]}</b> até chegar a 30.`, el: L('pressure', `[data-act=${a}]`), win: 'pressure' };
}
function balSub(w) {
  if (!isLayer('balance')) return atStation('tires', 'a <b>Estação de pneus</b>') || { t: `${tap()} em <b>Balancear</b>.`, el: `.side [data-act=balance][data-arg="${w.id}"]` };
  const B = G.ui.balInfo?.(); if (!B) return null;
  if (!B.spun) return { t: `${tap()} em <b>Girar e medir</b>.`, el: L('balance', '[data-act=spin]'), win: 'balance' };
  const [ri, ro] = B.res, pl = ri > 5 ? 'i' : ro > 5 ? 'o' : null;
  if (!pl) return { t: `Resíduo de até 5 g nos dois planos. ${tap()} em <b>Concluir</b>.`, el: L('balance', '[data-act=close]'), win: 'balance' };
  const nm = pl === 'i' ? 'interno' : 'externo', g = pl === 'i' ? ri : ro, dd = B.d[pl];
  if (Math.abs(dd) > 5) { const a = (dd > 0 ? 'rr' : 'rl') + (Math.abs(dd) > 17 ? '30' : ''); return { t: `Plano ${nm}: ${g} g fora. Gire a roda até o indicador marcar 12h (faltam ${Math.round(Math.abs(dd))}°).`, el: L('balance', `[data-act=${a}]`), win: 'balance' }; }
  const want = Math.max(5, Math.round(g / 5) * 5);
  if (B.g !== want) return { t: `Ajuste o peso para <b>${want} g</b> (o resíduo é ${g} g).`, el: L('balance', `[data-act=${B.g < want ? 'gp' : 'gm'}]`), win: 'balance' };
  return { t: `${tap()} em <b>Aplicar no plano ${nm} (12h)</b>. Depois, gire e meça de novo.`, el: L('balance', `[data-act=w${pl}]`), win: 'balance' };
}

// a primeira pendência da pré-saída, com o toque que a resolve
function pendSub() {
  const it = prexit().groups.flatMap((g) => g.items)[0]; if (!it) return null;
  const d = it.path && Object.values(st().defects).find((x) => !x.resolved && x.slot.split('/')[0] === it.path.split('/')[0] && ['d_bateria', 'd_porta', 'd_pneu'].includes(x.id));
  let r;
  if (d) r = { t: `faça a lição <b>${d.id === 'd_bateria' ? 'Bateria' : d.id === 'd_porta' ? 'Porta' : 'Pneu'}</b> (☰ no alto do instrutor).`, el: '#coach [data-c=list]' };
  else if (/^Capô aberto/.test(it.label)) r = actSub('hood', 'hood');
  else if (/^door_/.test(it.path || '') && /aberta\.$/.test(it.label)) r = actSub(it.path.split('/')[0], 'door');
  else if (/Suporte de porta/.test(it.label)) r = actSub(it.path, 'support');
  else if (it.path === 'lift') r = G.ws.mode === 'lift' ? { t: `${tap()} em <b>Destravar e descer</b>.`, el: '.side [data-act=liftDown]' } : actSub('wheel_FR', 'lift');
  else if (it.path === 'key') r = isLayer('key') ? { t: 'Observe o painel…', el: null, win: 'key' } : { t: `${tap()} em <b>Chave</b>, no rodapé.`, el: '.foot [data-act=key]' };
  else if (isLayer('prexit')) r = { t: `${tap()} em <b>Levar até a peça</b> e resolva pelo painel.`, el: L('prexit', '[data-act=go]'), win: 'prexit' };
  else r = { t: `${tap()} em <b>Ir à rodovia</b> para ver a lista.`, el: '.foot [data-act=exit]' };
  return r && { ...r, t: `Falta: <b>${esc(it.label)}</b> ${r.t}` };
}

function roadSteps() {
  const hw = () => G.hw;
  const onHw = () => G.mode === 'highway' && !!hw()?.running && !hw().ended;
  const tc = () => document.body.classList.contains('tc-on');
  return [
    { id: 'pend', t: 'Para sair, o Astra precisa estar sem pendências: o número vermelho em “Ir à rodovia” mostra quantas faltam.', done: () => T.flag.hw || onHw() || prexit().ok,
      sub: pendSub },
    { id: 'go', t: 'Tudo aprovado: saia para a rodovia.', sticky: true, done: () => T.flag.hw || onHw(),
      sub: () => (isLayer('prexit') ? { t: `${tap()} em <b>Partir para a rodovia</b>.`, el: L('prexit', '[data-act=depart]'), win: 'prexit' } : { t: `${tap()} em <b>Ir à rodovia</b>.`, el: '.foot [data-act=exit]' }) },
    { id: 'gas', t: () => (tc() ? 'Acelere: segure <b>ACELERAR</b>. Passe de 40 km/h.' : 'Acelere: segure <b>↑</b> (ou W). Passe de 40 km/h.'), sticky: true, done: () => !!hw()?.P && hw().P.v * 3.6 > 40, el: () => (tc() ? '.tc .gas' : null) },
    { id: 'lane', t: () => (tc() ? 'Troque de faixa com <b>◀</b> e <b>▶</b>.' : 'Troque de faixa com <b>←</b> e <b>→</b> (ou A e D).'), sticky: true, enter: () => { T.d0 = hw()?.P ? hw().P.d : null; }, done: () => T.d0 != null && !!hw()?.P && Math.abs(hw().P.d - T.d0) > 2.5, el: () => (tc() ? '.tc .tl' : null) },
    { id: 'pass', t: () => `Ultrapasse um carro. ${tc() ? '<b>FREIO</b>' : '<b>↓</b>'} freia. Batidas viram danos para consertar na volta.`, sticky: true, done: () => !!hw()?.trip && ((hw().trip.passes || 0) >= 1 || hw().P.km > 1) },
    { id: 'back', t: 'Volte à oficina quando quiser: Pausa → Voltar à oficina. A distância vira recorde.', done: () => !!T.flag.back,
      sub: () => (G.mode !== 'highway' ? { t: 'Voltando…', el: null } : isLayer('confirm') ? { t: `${tap()} em <b>Voltar à oficina</b>.`, el: L('confirm', '[data-act=yes]'), win: 'confirm' } : isLayer('hwpause') ? { t: `${tap()} em <b>Voltar à oficina</b>.`, el: L('hwpause', '[data-act=return]'), win: 'hwpause' } : { t: `${tap()} em <b>Pausa</b>${tc() ? '' : ' (ou Esc)'}.`, el: '#hwpause' }) },
    { id: 'rep', t: 'O laudo compara o antes e o depois e lista os danos novos como pendências. Conserte, teste e saia de novo para ir mais longe!', manual: 'Concluir' },
  ];
}

const LESSONS = [
  { id: 'basico', name: 'Primeiros passos', desc: 'Girar a câmera, escolher peças, painel e rodapé.', steps: basicSteps, end: 'Você já sabe se mover pela oficina.' },
  { id: 'bateria', name: 'Bateria: a chave só dá um clique', desc: 'Medir com o multímetro, trocar a bateria, apertar com torquímetro e testar.', steps: batterySteps, end: 'Bateria trocada e testada: a instalação pagou a base e o teste pagou o bônus.' },
  { id: 'porta', name: 'Porta que não trava', desc: 'Trocar a porta, passar fechadura, vidro e maçaneta na bancada e regular.', steps: doorSteps, end: 'Porta nova montada, regulada e testada.' },
  { id: 'pneu', name: 'Pneu gasto', desc: 'Medir o sulco, elevar o carro, trocar e balancear o pneu, apertar em estrela.', steps: tireSteps, end: 'Pneu trocado, balanceado e testado no ensaio de rolagem.', pre: () => engineOffSub() },
  { id: 'rodovia', name: 'Primeira saída à rodovia', desc: 'Sair, dirigir, ultrapassar e voltar para o laudo.', steps: roadSteps, end: 'Você completou o ciclo: oficina, rodovia e laudo.' },
];
const LES = Object.fromEntries(LESSONS.map((l) => [l.id, l]));

// =====================================================================================================
// MOTOR DO TUTORIAL
// =====================================================================================================
function tut() { const s = st(); if (!s) return null; if (!s.tutorial) s.tutorial = { on: false, lesson: null, ack: {}, done: {}, offered: false, min: false }; s.tutorial.ack = s.tutorial.ack || {}; s.tutorial.done = s.tutorial.done || {}; return s.tutorial; }
const keyOf = (les, s) => les.id + ':' + s.id;
function isDone(les, s) {
  const k = keyOf(les, s), tu = tut();
  if (tu.ack[k]) return true;
  if (s.manual) return false;
  if (T.pass.has(k)) return true;
  let d = false; try { d = !!s.done(); } catch (e) { d = false; }
  if (d && s.sticky) T.pass.add(k);
  return d;
}
function stepsOf(les) { try { return les.steps().filter((s) => !(s.skip && s.skip())); } catch (e) { console.error(e); return []; } }
function status(les) {
  const steps = stepsOf(les), n = steps.length;
  let k = 0; for (; k < n; k++) if (!isDone(les, steps[k])) break;
  return { k, n, done: !!tut().done[les.id] || (n > 0 && k >= n && les.id !== 'basico' && les.id !== 'rodovia') };
}
function compute() {
  const tu = tut(), les = LES[tu.lesson]; if (!les) return null;
  const steps = stepsOf(les), n = steps.length;
  let k = 0; for (; k < n; k++) if (!isDone(les, steps[k])) break;
  if (k >= n) return { les, k: n, n, fin: true };
  const s = steps[k], key = keyOf(les, s);
  if (T.cur !== key) { const first = !T.cur; T.cur = key; T.base = null; T.d0 = null; try { s.enter?.(); } catch (e) { /* ok */ } if (!first) G.audio?.play('tick'); }
  let sub;
  if (s.manual) sub = { el: pick(s.el || null).el };
  else if (G.ws?.testing || isLayer('roll')) sub = { t: 'Observe o teste…', el: null };
  else sub = finalize(gestureSub() || (les.pre && les.pre()) || (s.sub ? s.sub() : null) || { el: s.el || null });
  return { les, k, n, s, sub };
}
function visible() {
  const s = st(), tu = s && s.tutorial;
  if (!s || !tu || G.practice) return false;
  if (G.mode === 'workshop') return !!(tu.on || T.offer);
  if (G.mode === 'highway') return !!(tu.on && tu.lesson === 'rodovia');
  return false;
}

function tick() {
  const s = st();
  if (s?.tutorial?.on && s.tutorial.lesson === 'rodovia') { if (G.mode === 'highway') T.flag.hw = true; else if (T.flag.hw && G.mode === 'workshop') T.flag.back = true; }
  if (!visible()) { if (coach.classList.contains('on')) { for (const e of [$q('#toasts'), $q('#captions')]) if (e) { e.style.left = ''; e.style.maxWidth = ''; e.style.top = ''; e.style.bottom = ''; } } coach.classList.remove('on'); T.el = null; T.view = null; return; }
  let v;
  try { v = T.offer && !s.tutorial.on ? { offer: true } : compute(); } catch (e) { if (T.err++ < 3) console.error(e); v = null; }
  if (!v) { coach.classList.remove('on'); T.el = null; return; }
  if (v.fin && !s.tutorial.done[v.les.id]) { s.tutorial.done[v.les.id] = true; G.audio?.play('approved'); save('tutorial'); }
  T.view = v;
  render(v);
  const el = v.sub?.el || null;
  T.spec = v.sub?.el ? v.sub : null;
  if (el !== T.el) { T.el = el; if (el && T.revealed !== el) { T.revealed = el; sheetFor(el); reveal(el); } }
  place();
}

function nextLesson(id) { const i = LESSONS.findIndex((l) => l.id === id); return LESSONS.slice(i + 1).find((l) => !status(l).done) || LESSONS.find((l) => !status(l).done && l.id !== id) || null; }
function render(v) {
  const tu = tut();
  let h;
  if (v.offer) h = `<div class="ch-h"><span class="ch-tag">Tutorial</span><b>Precisa de ajuda?</b></div><p class="ch-m">O tutorial passo a passo mostra exatamente onde tocar para consertar o Astra e sair para a rodovia.</p><div class="ch-a"><button class="btn sm primary" data-c="list">Ver lições</button><button class="btn sm" data-c="nooffer">Agora não</button></div>`;
  else if (tu.min) h = `<button class="ch-pill" data-c="min" aria-label="Abrir o tutorial"><span class="ch-tag">?</span> ${v.fin ? 'Lição concluída' : `Passo ${v.k + 1}/${v.n}`} <b>▸</b></button>`;
  else if (v.fin) {
    const nx = nextLesson(v.les.id);
    h = `<div class="ch-h"><span class="ch-tag">Tutorial</span><b>${esc(v.les.name)}</b><button class="ch-b" data-c="x" aria-label="Fechar o tutorial">✕</button></div><div class="ch-bar"><i style="width:100%"></i></div><p class="ch-m ok">✓ Lição concluída.</p><p class="ch-w" style="display:block">${esc(v.les.end)}</p><div class="ch-a">${nx ? `<button class="btn sm primary" data-c="next" data-arg="${nx.id}">Próxima: ${esc(nx.name)}</button>` : '<span class="ok" style="font-weight:700">Você concluiu todas as lições!</span>'}<button class="btn sm" data-c="list">Lições</button></div>`;
  } else {
    const t = typeof v.s.t === 'function' ? v.s.t() : v.s.t;
    h = `<div class="ch-h"><span class="ch-tag">Tutorial</span><b>${esc(v.les.name)}</b><span class="ch-n">${v.k + 1}/${v.n}</span>${!v.s.manual ? '<button class="ch-b" data-c="skip" aria-label="Pular este passo" title="Pular este passo">»</button>' : ''}<button class="ch-b" data-c="list" aria-label="Lições" title="Lições">☰</button><button class="ch-b" data-c="min" aria-label="Minimizar" title="Minimizar">–</button><button class="ch-b" data-c="x" aria-label="Fechar o tutorial" title="Fechar o tutorial">✕</button></div>
      <div class="ch-bar"><i style="width:${Math.round((v.k / v.n) * 100)}%"></i></div><p class="ch-m">${t}</p>${v.sub?.t ? `<p class="ch-s">${v.sub.t}</p>` : ''}${v.s.why ? `<p class="ch-w">Por quê: ${v.s.why}</p>` : ''}
      <div class="ch-a">${v.sub?.go ? `<button class="btn sm" data-c="go">Levar até lá</button>` : ''}${v.s.manual ? `<button class="btn sm primary" data-c="ok">${esc(v.s.manual)}</button>` : ''}</div>`;
  }
  coach.classList.add('on'); coach.classList.toggle('mini', !!tu.min && !v.offer);
  if (h !== T.html) { coach.innerHTML = h; T.html = h; }
}

// celular: com o alvo no carro, recolhe o painel inferior; com o alvo no painel, abre
function sheetFor(el) {
  if (innerWidth > 760 || G.mode !== 'workshop') return;
  const inSide = !!el.closest('#hud .side'), onCar = el.classList.contains('mk');
  if (onCar && !PUI.collapsed && $q('#hud .side')) { PUI.collapsed = true; G.ui.refresh?.(); }
  else if (inSide && PUI.collapsed) { PUI.collapsed = false; G.ui.refresh?.(); }
}

// rola listas e rodapé até o alvo aparecer
function reveal(el) {
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const cs = getComputedStyle(p);
    const oy = /(auto|scroll)/.test(cs.overflowY) && p.scrollHeight > p.clientHeight + 2;
    const ox = /(auto|scroll)/.test(cs.overflowX) && p.scrollWidth > p.clientWidth + 2;
    if (!oy && !ox) continue;
    const pr = p.getBoundingClientRect(), er = el.getBoundingClientRect();
    if (oy) { if (er.top < pr.top + 4) p.scrollTop -= pr.top - er.top + 12; else if (er.bottom > pr.bottom - 4) p.scrollTop += Math.min(er.top - pr.top - 12, er.bottom - pr.bottom + 12); }
    if (ox) { if (er.left < pr.left + 4) p.scrollLeft -= pr.left - er.left + 12; else if (er.right > pr.right - 4) p.scrollLeft += er.right - pr.right + 12; }
  }
}

// posição do instrutor: o lugar livre que menos cobre o alvo, a janela aberta e o painel
function place() {
  const c = coach; if (!c.classList.contains('on')) return;
  const W = innerWidth, H = innerHeight, cw = c.offsetWidth, ch = c.offsetHeight;
  const R = (sel) => { const e = $q(sel); return e && shown(e) ? e.getBoundingClientRect() : null; };
  const tb = R('#hud .topbar') || R('#hud .hw-top'), ft = R('#hud .foot'), side = R('#hud .side');
  const top0 = (tb ? tb.bottom : 0) + 6, bot = (ft ? ft.top : H) - 6 - ch;
  const mob = W <= 760, cx = Math.max(6, (W - cw) / 2);
  const P = [];
  if (G.mode === 'highway') P.push([cx, top0 + 28], [12, top0 + 28], [cx, Math.round(H * 0.3)], [cx, bot - 140]);
  else if (mob) { if (side && side.width > W * 0.8) P.push([cx, side.top - 6 - ch]); P.push([cx, top0], [cx, bot], [cx, Math.round(H * 0.4 - ch / 2)]); }
  else { const rx = (side ? side.left : W) - cw - 12; P.push([12, bot], [12, top0], [cx, top0], [rx, top0], [rx, bot], [cx, bot]); }
  const avoid = [];
  if (T.el && shown(T.el) && !c.contains(T.el)) avoid.push([T.el.getBoundingClientRect(), 1000]);
  const wins = [...document.querySelectorAll('#layers > .scrim > .win')]; const tw = wins[wins.length - 1];
  if (tw) avoid.push([tw.getBoundingClientRect(), 6]);
  if (side) avoid.push([side, 3]);
  for (const sel of ['.toolchip', '.hw-bl', '.hw-r', '.cardiag', '.tc .tcb', '.tc .tcs', '.ws-hint', '#hwhint']) for (const e of document.querySelectorAll('#hud ' + sel)) if (shown(e)) avoid.push([e.getBoundingClientRect(), 2]);
  let best = P[0], bs = Infinity;
  P.forEach(([x, y], i) => {
    const yy = Math.max(top0, Math.min(y, H - ch - 4)), rc = { left: x, top: yy, right: x + cw, bottom: yy + ch };
    let sc = i * 0.6; for (const [r, w] of avoid) sc += (w * overlap(rc, r)) / 1000;
    if (sc < bs) { bs = sc; best = [x, yy]; }
  });
  c.style.left = Math.round(best[0]) + 'px'; c.style.top = Math.round(best[1]) + 'px';
  dodge({ left: best[0], top: best[1], right: best[0] + cw, bottom: best[1] + ch }, side, mob);
}
// avisos e legendas desviam do instrutor
function dodge(cb, side, mob) {
  const W = innerWidth, H = innerHeight, ts = $q('#toasts'), cap = $q('#captions');
  if (ts) {
    ts.style.left = ''; ts.style.maxWidth = ''; ts.style.top = ''; ts.style.bottom = '';
    if (mob) {
      const tr = T.el && shown(T.el) && !coach.contains(T.el) ? T.el.getBoundingClientRect() : null;
      if (cb.top < H * 0.3) { ts.style.top = Math.round(cb.bottom + 6) + 'px'; }
      else if (tr && tr.top < H * 0.4) { ts.style.top = 'auto'; ts.style.bottom = Math.round(H - cb.top + 6) + 'px'; }
    }
    else if (G.mode === 'workshop' && cb.bottom > H * 0.55 && cb.left < W * 0.3) { const l = cb.right + 12, r = side ? side.left - 12 : W - 12; ts.style.left = Math.round((l + r) / 2) + 'px'; ts.style.maxWidth = Math.max(240, r - l) + 'px'; }
    // ainda por cima do instrutor: a pilha passa para acima (ou abaixo) dele
    if (ts.children.length && overlap(ts.getBoundingClientRect(), cb) > 0) {
      if (cb.top > H / 2) { ts.style.top = 'auto'; ts.style.bottom = Math.round(H - cb.top + 8) + 'px'; }
      else { ts.style.top = Math.round(cb.bottom + 8) + 'px'; ts.style.bottom = 'auto'; }
    }
  }
  if (cap) {
    cap.style.top = ''; cap.style.bottom = '';
    if (cap.children.length && overlap(cap.getBoundingClientRect(), cb) > 0) {
      if (cb.top < H / 2) { cap.style.top = Math.round(cb.bottom + 6) + 'px'; cap.style.bottom = 'auto'; }
      else { cap.style.top = 'auto'; cap.style.bottom = Math.round(H - cb.top + 6) + 'px'; }
    }
  }
}

// o contorno acompanha o alvo a cada quadro (marcadores 3D se movem com a câmera)
function ringFrame() {
  let el = T.el;
  if (el && !el.isConnected && T.spec) { el = pick(T.spec.el).el; if (el) T.el = el; }
  if (!el || !coach.classList.contains('on') || !shown(el)) { ring.style.display = 'none'; return; }
  const r = el.getBoundingClientRect(), pad = 4;
  ring.style.display = 'block';
  ring.style.left = r.left - pad + 'px'; ring.style.top = r.top - pad + 'px';
  ring.style.width = r.width + pad * 2 + 'px'; ring.style.height = r.height + pad * 2 + 'px';
  ring.classList.toggle('low', r.top < 70);
  ring.classList.toggle('self', coach.contains(el));
}

function goTo(where) {
  const ws = G.ws; if (!where) return;
  if (where.startsWith('st:')) { ws.goStation(where.slice(3)); return; }
  ws.select(where);
}
function onCoach(e) {
  const b = e.target.closest('[data-c]'); if (!b) return;
  e.stopPropagation(); b.blur();
  G.audio?.play('click');
  const c = b.dataset.c, tu = tut(), v = T.view;
  if (c === 'min') { tu.min = !tu.min; save('tutorial'); }
  if (c === 'list') { T.offer = false; tu.offered = true; openTutorial(); }
  if (c === 'nooffer') { T.offer = false; tu.offered = true; save('tutorial'); toast('Quando quiser, o tutorial fica no botão <b>? Tutorial</b>, no alto.', '', 5000); }
  if (c === 'x') stop(true);
  if (c === 'ok' && v?.s) { tu.ack[keyOf(v.les, v.s)] = true; save('tutorial'); }
  if (c === 'skip' && v?.s) { tu.ack[keyOf(v.les, v.s)] = true; save('tutorial'); }
  if (c === 'go') goTo(v?.sub?.go);
  if (c === 'next') start(b.dataset.arg);
  T.html = ''; tick();
}

export function start(id) {
  const tu = tut(); if (!tu || !LES[id]) return;
  if (tu.done[id] || status(LES[id]).done) { for (const k of Object.keys(tu.ack)) if (k.startsWith(id + ':')) delete tu.ack[k]; for (const k of [...T.pass]) if (k.startsWith(id + ':')) T.pass.delete(k); delete tu.done[id]; }
  Object.assign(tu, { on: true, lesson: id, min: false, offered: true });
  T.offer = false; T.cur = null; T.flag = {}; T.html = '';
  save('tutorial'); tick();
}
export function stop(ask) {
  const tu = tut(); if (!tu) return;
  tu.on = false; tu.lesson = null; T.offer = false; T.el = null;
  save('tutorial'); tick();
  if (ask) toast('Tutorial fechado. Para voltar, use o botão <b>? Tutorial</b>, no alto.', '', 5000);
}
export const tutorialOn = () => visible() && !!tut()?.on;

export function openTutorial() {
  const tu = tut(); if (!tu) return;
  openWin({
    id: 'tutorial', title: 'Tutorial passo a passo', crumb: 'Escolha uma lição', cls: 'mid',
    body: () => `<p class="dim" style="margin-top:0">Cada lição mostra o próximo toque com um contorno âmbar e avança sozinha quando você faz a ação. Dá para minimizar o instrutor e continuar depois.</p>
      <div class="links">${LESSONS.map((les, i) => { const s = status(les); const cur = tu.on && tu.lesson === les.id; return `<div class="link" data-act="go" data-arg="${les.id}"><span class="n" style="${s.done ? 'background:var(--ok)' : ''}">${s.done ? '✓' : i + 1}</span><span class="nm"><b>${esc(les.name)}</b><br><span class="dim">${esc(les.desc)}</span></span><span class="st ${s.done ? 'ok' : cur || s.k ? 'warn' : ''}">${cur ? 'em andamento' : s.done ? 'refazer' : s.k ? `continuar · ${s.k}/${s.n}` : 'começar'}</span></div>`; }).join('')}</div>
      <div class="card" style="margin-top:12px"><div class="lbl">Como o jogo funciona</div><ol class="howto">
        <li><b>Veja o sintoma</b>: gire a Chave, teste a porta, olhe o pneu. As pendências aparecem numeradas sobre o carro.</li>
        <li><b>Meça</b> com o instrumento certo (multímetro, lâminas, medidor de sulco). Medir antes de decidir vale pontos.</li>
        <li><b>Decida</b> no painel da peça e <b>compre</b> na Loja, que já abre filtrada.</li>
        <li><b>Desmonte</b> os vínculos com a ferramenta certa (T). Se algo não sai, o painel diz o que falta antes.</li>
        <li><b>Monte</b>, dê o aperto final com o torquímetro e <b>teste</b>: a instalação paga o valor-base, o teste paga o bônus.</li>
        <li>Sem pendências, <b>Ir à rodovia</b> libera a saída. Dirija o mais longe que puder e volte para o laudo.</li></ol></div>`,
    foot: () => `${tu.on ? '<button class="btn" data-act="off">Fechar o tutorial</button>' : ''}<button class="btn primary" data-act="close">Voltar ao jogo</button>`,
    onAct: (a, el) => {
      if (a === 'go') { closeWin('tutorial'); start(el.dataset.arg); }
      if (a === 'off') { closeWin('tutorial'); stop(true); }
    },
  });
}

// partida aberta: novo jogo com tutorial começa pelos primeiros passos; partida antiga sem tutorial recebe a oferta
export function onGameStart(opts) {
  const s = st(); if (!s) return;
  T.pass.clear(); T.cur = null; T.flag = {}; T.html = '';
  if (opts) { s.tutorial = { on: !!opts.tutorial, lesson: opts.tutorial ? 'basico' : null, ack: {}, done: {}, offered: true, min: false }; save('tutorial'); }
  else if (!s.tutorial) { tut(); T.offer = true; }
  else T.offer = !s.tutorial.offered && !s.tutorial.on;
  tick();
}

export function initTutorial() {
  coach = document.createElement('div'); coach.id = 'coach'; coach.setAttribute('role', 'region'); coach.setAttribute('aria-label', 'Tutorial'); coach.setAttribute('aria-live', 'polite');
  ring = document.createElement('div'); ring.id = 'coach-ring'; ring.dataset.tag = G.touch ? 'TOQUE AQUI' : 'CLIQUE AQUI';
  document.body.append(coach, ring);
  coach.addEventListener('click', onCoach);
  window.addEventListener('touchstart', () => { ring.dataset.tag = 'TOQUE AQUI'; }, { once: true, passive: true });
  Object.assign(G.ui, { tutorial: openTutorial, tutorialOn, tutGame: onGameStart, tutStart: start });
  G.debug.tut = T;
  setInterval(tick, 160);
  window.addEventListener('resize', () => { T.html = ''; tick(); });
  onFrame(ringFrame);
}
