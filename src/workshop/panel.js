// Distribuição da tela de trabalho (seção 09): faixa superior, vista 3D, painel direito (Peça, Guia, Medições) e rodapé.
// Um único botão destacado executa a ação selecionada.
import { G } from '../ctx.js';
import { DEFS, SLOTS, FIXED, PANEL_NAMES, PLASTIC } from '../data/parts.js';
import { TOOL, toolIcon } from '../data/tools.js';
import { ITEM } from '../data/catalog.js';
import { instOf, save, treadOf } from '../state.js';
import {
  S, linkDef, linkOps, applyLinkOp, stateTxt, hiddenNow, canRemove, removePart, canInstall, installPart, fits, whereIs, defectsAt,
  addEvidence, serviceOf, openService, payBase, payBonus, isOpen, allChecked, allOut, pathName, stockOf, useConsumable, newDefect, liftPadsOk,
} from './logic.js';
import { runTest, prexit, alignPoints, doorAlign, doorLatches, circuit } from './checks.js';
import { gesture } from './gesture.js';
import { openWin, closeWin, confirmDlg, toast, isLayer, refreshAll } from '../screens/layers.js';
import { esc, fmt, cr, r1, clamp, $ } from '../util.js';
import { guideFor, currentStep } from '../data/guide.js';
import { learn } from './learning.js';

const P = { tab: 'peca', pending: false };
let hud;
export const ui = P;

export function buildHUD() {
  hud = $('#hud');
  hud.innerHTML = '';
  hud.addEventListener('click', onClick);
  G.ui.refresh = refresh;
  G.ui.linkClicked = (id, hidden) => { if (hidden) { toast('A vista isolada revela o vínculo, mas não libera a remoção: siga a sequência de acesso.', 'am'); return; } G.ws.selectLink(id); };
  G.ui.saveIcon = (k) => { const e = $('.saveic'); if (!e) return; e.className = 'saveic ' + k; setTimeout(() => e && (e.className = 'saveic'), 1200); };
  G.ui.saveFailed = () => toast('Falha ao gravar no navegador. A última versão íntegra foi mantida. Exporte a partida em Configurações › Dados.', 'bad', 8000);
}
G.ui.prexitItems = () => { const p = prexit(); return p.groups.flatMap((g) => g.items); };
// apoios do elevador: só os pontos aprovados da ficha (seção 08)
G.ui.liftPad = (lp) => {
  const car = S().car;
  if (car.lift.h > 0.05) { G.audio.play('deny'); toast('Desça o carro para reposicionar os apoios.', 'am'); return; }
  if (!lp.ok) { G.audio.play('deny'); toast(`Ponto não aprovado: ${esc(lp.name.toLowerCase())}. O apoio amassaria a peça. Confira os pontos indicados na ficha.`, 'bad', 5000); return; }
  car.lift.pads[lp.id] = !car.lift.pads[lp.id]; G.audio.play('clunk'); save('apoio'); refresh();
};
export function clearHUD() { if (hud) hud.innerHTML = ''; G.ws?.hideMarkers(); }

export function refresh() {
  if (P.pending) return; P.pending = true;
  requestAnimationFrame(() => { P.pending = false; try { render(); } catch (e) { console.error(e); } refreshAll(); });
}

function money(n) { return `<span class="money" id="money">${cr(n)}</span>`; }
function crumbs() {
  const ws = G.ws, sel = ws.sel; const parts = ['Oficina'];
  if (sel) { const top = sel.path.split('/')[0]; parts.push(SLOTS[top]?.region || FIXED[top]?.region || 'Cofre do motor'); parts.push(pathName(sel.path)); }
  else if (ws.cam.stName && ws.cam.stName !== 'overview') parts.push(ws.cam.st.name);
  return parts.map((p, i) => (i ? '<i>/</i>' : '') + (i === parts.length - 1 ? esc(p) : `<span>${esc(p)}</span>`)).join(' ');
}

function render() {
  if (G.mode !== 'workshop' || !hud) return;
  const st = S(), ws = G.ws;
  const pre = prexit();
  const tool = ws.tool ? TOOL[ws.tool] : null;
  const canBack = !!(ws.sel || ws.mode || ws.cam.stName !== 'overview');
  let h = `<div class="topbar">${canBack ? '<button class="btn sm ghost back" data-act="back" aria-label="Voltar">‹ Voltar</button>' : ''}<button class="btn sm ghost" data-act="pause" aria-label="Pausa">≡ Pausa</button><button class="btn sm ghost tutb" data-act="tutorial" aria-label="Tutorial passo a passo">?<span class="tl"> Tutorial</span></button><div class="crumbs">${crumbs()}</div>${ws.engine.on ? '<button class="btn sm danger" data-act="engineOff">Motor ligado · desligar</button>' : ''}<div class="station">${esc(ws.cam.st.name || '')}</div><div class="saveic" title="Gravação"></div>${money(st.credits)}</div>`;
  if (tool) h += `<div class="toolchip">${toolIcon(tool.id)}<span>${esc(tool.name)}${ws.tool === 'torq' && ws.bit ? ' + ' + esc(TOOL[ws.bit]?.size || '') : ''}</span><button class="btn sm ghost" data-act="tool-off" aria-label="Guardar ferramenta">✕</button></div>`;
  const side = sidePanel(pre);
  if (side) h += `<aside class="side ${P.collapsed ? 'collapsed' : ''}" aria-label="Painel da peça"><button class="sheet-tg" data-act="sheet" aria-expanded="${!P.collapsed}">${P.collapsed ? '▴ Mostrar painel' : '▾ Recolher painel'}</button>${side}</aside>`;
  const hint = hintText(pre);
  if (hint && st.assist !== 'independente' && P.hintHidden !== hint && !G.ui.tutorialOn?.()) h += `<div class="ws-hint">${hint}<button class="x" data-act="hint-x" data-arg="" aria-label="Dispensar dica">✕</button></div>`;
  h += footer(pre);
  hud.innerHTML = h;
}

// ---------- rodapé: atalhos de câmera, bandeja, ferramentas, loja e retorno à vista geral
function footer(pre) {
  const ws = G.ws, c = ws.cam.stName;
  const cb = (st, lb) => `<button class="btn ${c === st ? 'sel' : ''}" data-act="cam" data-arg="${st}">${lb}</button>`;
  const prim = primary();
  return `<nav class="foot" aria-label="Atalhos"><div class="foot-s">
    <div class="grp">${cb('overview', 'Geral')}${cb('door_L', 'Lateral E')}${cb('door_R', 'Lateral D')}${cb('engine', 'Cofre')}${cb('front', 'Frente')}${cb('rear', 'Traseira')}${cb('wheel_FR', 'Rodas')}${cb('bench', 'Bancada')}</div>
    <div class="vsep"></div>
    <div class="grp"><button class="btn" data-act="tools">Ferramentas <span class="k">T</span></button><button class="btn" data-act="stock">Bandeja e estoque</button><button class="btn" data-act="shop">Loja <span class="k">L</span></button><button class="btn" data-act="guide">Guia <span class="k">G</span></button><button class="btn" data-act="prep">Preparação</button><button class="btn" data-act="sheet-open">Ficha</button><button class="btn" data-act="key">Chave</button></div>
    </div><div class="foot-e">
    <button class="btn go" data-act="exit">Ir à rodovia ${pre.total ? `<span class="badge">${pre.total}</span>` : '✓'}</button>
    ${prim ? `<button class="btn primary prim" data-act="${prim.act}" data-arg="${esc(prim.arg || '')}" data-op="${esc(prim.op || '')}">${esc(prim.label)}</button>` : ''}
  </div></nav>`;
}

// ação principal destacada
function primary() {
  const ws = G.ws, sel = ws.sel; if (!sel) return null;
  if (sel.link) {
    const { inst, ctx } = ctxOf(sel.path); if (!inst) return null;
    // vínculo já conferido: não sugerir desfazer; a ação principal volta a ser a da peça
    if (inst.links[sel.link] !== 'checked') {
      const ops = linkOps(inst, ctx, sel.link).filter((o) => !o.block && !o.why.length);
      if (ops[0]) return { act: 'op', arg: sel.link, op: ops[0].op, label: ops[0].label };
      return null;
    }
  }
  const acts = partActions(sel.path).filter((a) => !a.off);
  const pri = acts.find((a) => a.pri) || null;
  return pri ? { act: pri.act, arg: pri.arg, label: pri.label } : null;
}

export function ctxOf(path) {
  const inst = instOf(path);
  if (!inst) return { inst: null, ctx: { where: 'car', path } };
  const [top, c] = path.split('/');
  return { inst, ctx: { where: 'car', path, parent: c ? instOf(top) : null } };
}

// ---------- painel direito
function sidePanel(pre) {
  const ws = G.ws;
  if (ws.mode === 'lift') return liftPanel();
  const stn = G.ui.stationPanel?.(ws.cam.stName);
  if (!ws.sel && stn) return stn;
  if (!ws.sel) return overviewPanel(pre);
  const tabs = ['peca', 'guia', 'medicoes'].map((t) => `<button class="tab ${P.tab === t ? 'on' : ''}" data-act="tab" data-arg="${t}">${{ peca: 'Peça', guia: 'Guia', medicoes: 'Medições' }[t]}</button>`).join('');
  const body = P.tab === 'guia' ? guideTab(ws.sel.path) : P.tab === 'medicoes' ? measuresTab(ws.sel.path) : partTab(ws.sel.path);
  return `<div class="tabs" role="tablist">${tabs}</div><div class="side-b">${body}</div>`;
}

function overviewPanel(pre) {
  const st = S();
  const known = Object.values(st.defects).filter((d) => !d.resolved && (d.known || d.symptomShown));
  let h = `<div class="side-b"><h3>Pendências</h3><p class="obs">${pre.total ? `${pre.total} pendência(s) impedem a saída.` : 'Nenhuma pendência impede a saída.'} Clique no carro ou numa linha para levar a câmera até a peça.</p>`;
  for (const g of pre.groups) {
    if (!g.items.length) continue;
    h += `<div class="lbl" style="margin-top:10px">${esc(g.name)}</div>`;
    for (const it of g.items) h += `<div class="link" data-act="goto" data-arg="${esc(it.path)}"><span class="n" style="background:${it.sev === 'block' ? 'var(--red)' : 'var(--amber)'}">${it.sev === 'block' ? '!' : '•'}</span><span class="nm">${esc(it.label)}</span></div>`;
  }
  const fin = known.filter((d) => d.sev === 'finish');
  if (fin.length) { h += `<div class="lbl" style="margin-top:12px">Acabamento (opcional)</div>`; for (const d of fin) h += `<div class="link" data-act="goto" data-arg="${esc(d.slot)}"><span class="n" style="background:var(--amber)">•</span><span class="nm">${esc(d.known ? d.label : d.symptom)}</span></div>`; }
  const rev = st.revision.open && st.services[st.revision.open];
  if (rev) h += `<div class="callout am">Revisão dos ${fmt(rev.km, 0)} km aberta: medir pneus, níveis e luzes. <button class="btn sm" data-act="cam" data-arg="dash">Abrir revisão</button></div>`;
  h += `<div class="sep"></div><div class="lbl">Estações</div><div class="acts">
    <button class="btn sm" data-act="station" data-arg="bench">Bancada</button><button class="btn sm" data-act="station" data-arg="tires">Pneus</button><button class="btn sm" data-act="station" data-arg="paint">Cabine branca</button><button class="btn sm" data-act="station" data-arg="elec">Eletrônica</button><button class="btn sm" data-act="station" data-arg="fluids">Abastecimento</button><button class="btn sm" data-act="station" data-arg="notebook">Notebook</button></div>`;
  return h + '</div>';
}

function partTab(path) {
  const st = S(), ws = G.ws, [top, child] = path.split('/');
  const sd = SLOTS[top], fx = FIXED[top];
  const { inst, ctx } = ctxOf(path);
  let h = `<h3>${esc(pathName(path))}</h3>`;
  const defs = defectsAt(path);
  const obs = [];
  for (const d of defs) { if (d.known) obs.push(`<b class="${d.sev === 'block' ? 'bad' : 'warn'}">${esc(d.label)}</b>`); else if (d.symptom && (d.symptomShown || d.cause === 'inicial')) obs.push(esc(d.symptom)); }
  if (st.knowledge.symptoms[path] && !obs.length) obs.push(esc(st.knowledge.symptoms[path]));
  if (!inst && sd) obs.push('<span class="warn">Peça fora do carro.</span>');
  if (inst && inst.item !== 'orig') obs.push('Peça de reposição' + (ITEM[inst.item] ? `: ${esc(ITEM[inst.item].name)}` : '') + '.');
  if (top === 'engine') obs.push(`Nível de óleo e condição: use a vareta.`);
  h += `<p class="obs">${obs.join('<br>') || 'Nada observado ainda. Inspecione ou meça.'}</p>`;
  // filhos (porta)
  if (inst && DEFS[inst.def].children && !child) {
    h += `<div class="lbl">Conjunto</div><div class="links">`;
    for (const [c, cdef] of Object.entries(DEFS[inst.def].children)) {
      const ci = inst.children[c] && st.inst[inst.children[c]];
      h += `<div class="link" data-act="goto" data-arg="${top}/${c}"><span class="n">${c === 'trim' ? 'F' : c === 'lock' ? 'T' : c === 'regulator' ? 'V' : c === 'handle' ? 'M' : 'P'}</span><span class="nm">${esc(DEFS[cdef].name)}</span><span class="st ${ci ? (allChecked(ci) ? 'ok' : 'warn') : 'bad'}">${ci ? (allChecked(ci) ? 'montado' : 'aberto') : 'ausente'}</span></div>`;
    }
    h += `</div>`;
  }
  // ações da peça
  const acts = partActions(path);
  if (acts.length) h += `<div class="acts">${acts.map((a) => `<button class="btn sm ${a.pri ? 'primary' : ''} ${a.off ? 'off' : ''}" data-act="${a.act}" data-arg="${esc(a.arg || '')}" ${a.off ? `title="${esc(a.off)}"` : ''}>${esc(a.label)}</button>`).join('')}</div>`;
  // vínculos
  if (inst && DEFS[inst.def].links.length) {
    h += `<div class="lbl">Vínculos</div><div class="links">`;
    DEFS[inst.def].links.forEach((l, i) => {
      const hid = hiddenNow(inst, l);
      if (hid && !ws.isolate) { h += `<div class="link"><span class="n" style="background:var(--dim)">?</span><span class="nm dim">Vínculo oculto — use "Isolar" para estudar</span></div>`; return; }
      const s = inst.links[l.id];
      const cls = s === 'checked' ? 'ok' : s === 'out' ? 'dim' : s === 'damaged' ? 'bad' : 'warn';
      h += `<div class="link ${ws.sel.link === l.id ? 'sel' : ''}" data-act="link" data-arg="${l.id}"><span class="n">${hid ? '?' : i + 1}</span><span class="nm">${esc(l.name)}${l.count ? ` ×${l.count}` : ''}</span><span class="st ${cls}">${esc(stateTxt(l, s))}</span></div>`;
      if (ws.sel.link === l.id) h += linkDetail(inst, ctx, l, hid);
    });
    h += `</div>`;
  }
  // serviço
  for (const d of defs) {
    const svc = serviceOf(d.id); if (!svc) continue;
    h += `<div class="card" style="margin-top:10px"><div class="lbl">Serviço</div><p style="margin:4px 0">${esc(d.label)} · ${svc.kind === 'replace' ? 'substituição' : svc.kind === 'adjust' ? 'regulagem' : 'recuperação'}${d.cause === 'colisão' ? ' · <span class="warn">dano de colisão</span>' : ''}</p>
      <div class="score"><span>Valor-base</span><b class="mono">${cr(svc.base)}</b><span>Instalação</span><b class="mono">${svc.basePaid ? 'paga' : 'pendente'}</b><span>Maior bônus pago</span><b class="mono">${cr(svc.bestBonus)}</b><span>Última nota</span><b class="mono">${svc.lastQ ?? '—'}</b>${svc.cap != null ? `<span>Limite (insumos)</span><b class="mono">${cr(svc.cap)}</b>` : ''}</div></div>`;
  }
  return h;
}

function linkDetail(inst, ctx, l, hid) {
  const ops = linkOps(inst, ctx, l.id);
  let h = `<div class="card" style="margin:2px 0 6px">`;
  if (l.fit && (S().assist === 'guiada' || G.ws.isolate)) h += `<p class="dim" style="margin:0 0 6px;font-size:.8rem">Ferramenta sugerida: <b class="cy">${esc(Object.values(TOOL).find((t) => t.fit === l.fit)?.name || '')}</b>${l.nm ? ` · aperto ${l.nm} N·m (simulação)` : ''}</p>`;
  if (inst.def === 'lock' && l.id === 's') h += `<p class="dim" style="margin:0 0 6px;font-size:.8rem">O catálogo lista o parafuso 90347216, M6 × 23, para a fechadura dianteira. Isso não determina a ponta nem o torque: a ficha confere os dois.</p>`;
  if (!ops.length) h += `<p class="dim" style="margin:0">Nada a fazer neste vínculo agora.</p>`;
  for (const o of ops) {
    const blocked = o.block || o.why.length;
    h += `<div class="row" style="margin:3px 0"><button class="btn sm ${blocked ? 'off' : 'primary'}" data-act="op" data-arg="${l.id}" data-op="${o.op}">${esc(o.label)}</button></div>`;
    if (o.block) h += `<p class="why bad">▲ ${esc(o.block)}</p>`;
    for (const w of o.why) h += `<p class="why">${esc(w)}</p>`;
    if (o.hint) h += `<p class="why" style="color:var(--cyan)">${esc(o.hint)}</p>`;
  }
  return h + '</div>';
}

// ações contextuais por peça
export function partActions(path) {
  const st = S(), car = st.car, ws = G.ws, [top, child] = path.split('/');
  const { inst, ctx } = ctxOf(path); const out = [];
  const A = (act, label, o = {}) => out.push({ act, label, arg: o.arg ?? path, pri: o.pri, off: o.off });
  const defs = defectsAt(path).filter((d) => !d.resolved);
  const svcOpen = defs.map((d) => serviceOf(d.id)).filter(Boolean);
  if (top.startsWith('door_') && !child) {
    if (inst) A('door', isOpen(top) ? 'Fechar porta' : 'Abrir porta');
    if (inst && !isOpen(top)) A('closeTest', 'Testar fechamento', { pri: !defs.some((d) => d.evidence.close) && defs.length > 0 });
    A('support', car.doorSupport === top ? 'Retirar suporte' : 'Posicionar suporte');
    if (inst) A('gaps', 'Medir folgas');
    if (inst && inst.item !== 'orig' && ['hu1', 'hu2', 'hl1', 'hl2'].every((h) => inst.links[h] !== 'out') && inst.links.lim !== 'out') A('align', 'Regular alinhamento', { pri: !svcOpen[0]?.tested && ['hu1', 'hu2', 'hl1', 'hl2'].some((h) => inst.links[h] === 'seated') });
  }
  if (top === 'hood' || top === 'engine' || top === 'battery' || top === 'radiator' || top.startsWith('headlight') || top === 'grille') A('hood', car.hoodOpen ? 'Fechar capô' : 'Abrir capô', { pri: !car.hoodOpen && top !== 'hood' });
  if (top === 'tailgate' || top.startsWith('taillight')) A('gate', car.gateOpen ? 'Fechar tampa' : 'Abrir tampa');
  if (inst || FIXED[top] || top === 'engine') A('inspect', 'Inspecionar', { pri: defs.length > 0 && !defs.some((d) => d.evidence.inspect) && !top.startsWith('battery') });
  if (top === 'battery') {
    A('meter', 'Multímetro', { pri: !defs.some((d) => d.evidence.rest) && defs.length > 0 });
    A('battest', 'Testador de bateria');
    if (inst && inst.links.pos === 'out' && inst.links.neg === 'out' || !inst) A('clean', 'Limpar polos e terminais');
    if (inst && inst.item === 'orig' && inst.cond < 40) A('charge', 'Recarregar bateria');
    if (circuit().running) A('meter', 'Medir carga (motor ligado)');
  }
  if (top.startsWith('wheel_')) {
    A('lift', 'Elevador');
    if (inst && inst.children.tire) A('tread', 'Medir sulco', { pri: defs.length > 0 && !defs.some((d) => d.evidence.tread) });
    if (inst && inst.children.tire) A('pressure', 'Medir pressão');
    if (!inst) A('station', 'Estação de pneus', { arg: 'tires', pri: true });
    const svc = Object.values(st.services).find((s) => s.slot.startsWith(top) && s.installed && !s.tested);
    if (inst && allChecked(inst) && car.lift.h <= 0.05) A('roll', 'Ensaio de rolagem', { pri: !!svc });
  }
  if (top.startsWith('headlight_')) { A('lights', ws.lights ? 'Apagar faróis' : 'Acender faróis'); A('beam', 'Comparar facho'); }
  if (top === 'radiator') { A('drain', 'Drenar na bandeja'); A('presstest', 'Teste de estanqueidade'); if (car.fluids.temp > 50) A('cool', 'Aguardar esfriar'); if (inst && allChecked(inst) && car.fluids.coolant < 85) A('fill', 'Completar e sangrar', { pri: true }); }
  if (top === 'engine') { A('dipstick', 'Conferir óleo (vareta)'); }
  if (sd(top) && !child || child) {
    if (inst && !child && DEFS[inst.def].links.length && allOut(inst)) { const r = canRemove(inst, ctx); A('remove', 'Remover peça', { pri: !r.block && !r.why.length, off: r.block || r.why[0] }); }
    if (inst && child && DEFS[inst.def].links.length && allOut(inst)) A('remove', 'Remover peça', { pri: true });
    if (!inst) A('install', 'Instalar peça', { pri: true });
    if (inst && top.startsWith('door_') && !child) A('isolate', ws.isolate ? 'Restaurar vista' : 'Isolar');
  }
  if (defs.some((d) => !serviceOf(d.id) && (d.known || d.evidence.inspect || Object.keys(d.evidence).length))) A('decide', 'Decidir intervenção', { pri: true });
  for (const svc of svcOpen) {
    if (svc.type === 'revision') { A('revision', 'Abrir a revisão', { arg: svc.id, pri: true }); continue; }
    if (svc.kind === 'paint' || (svc.kind === 'recover' && ['dent', 'scratch', 'faded'].includes(svc.type))) A('station', 'Ir à cabine branca', { arg: 'paint' });
    if (svc.kind === 'polish') A('polish', 'Recuperar lente', { pri: !svc.workDone });
    if (svc.kind === 'recover' && svc.type === 'hanging') A('refix', 'Refixar com presilhas novas', { arg: svc.id, pri: !svc.workDone });
    if (svc.kind === 'recover' && svc.type === 'oil') A('oilchange', 'Trocar óleo e filtro', { arg: svc.id, pri: !svc.workDone });
    if (svc.kind === 'recover' && svc.type === 'pads') A('brakejob', 'Trocar pastilhas e lonas', { arg: svc.id, pri: !svc.workDone });
    if (svc.kind === 'adjust' && svc.type === 'beam') A('aim', 'Regular facho', { pri: !svc.workDone });
    if (svc.kind === 'adjust' && svc.type === 'toe') A('toe', 'Alinhador', { pri: !svc.workDone });
    if (svc.installed && !(top.startsWith('wheel_'))) A('test', svc.tested ? 'Repetir teste' : 'Testar serviço', { arg: svc.id, pri: !svc.tested || svc.lastQ < 100 });
  }
  if (sd(top) || child) A('shop', 'Ver peça na loja');
  return out;
}
const sd = (top) => SLOTS[top];

// ---------- aba Guia: ficha com etapa atual fixada no alto
function guideTab(path) {
  const card = guideFor(path);
  if (!card) return `<p class="obs">Sem ficha específica. Abra o guia (G) para buscar por sintoma, peça, sistema ou fundamento.</p>`;
  const cur = currentStep(card);
  const assist = S().assist;
  let h = `<div class="row"><span class="chip ${card.label === 'astra' ? 'lab-a' : card.label === 'principio' ? 'lab-p' : 'lab-s'}">${card.label === 'astra' ? 'Específico do Astra' : card.label === 'principio' ? 'Princípio de oficina' : 'Simulação'}</span><span class="dim mono" style="font-size:.72rem">${esc(card.id)}</span></div><h3 style="margin-top:6px">${esc(card.title)}</h3>`;
  if (cur >= 0 && card.steps[cur]) h += `<div class="callout cy"><div class="lbl">Etapa atual</div>${esc(card.steps[cur].t)}${assist === 'guiada' && card.steps[cur].why ? `<br><span class="dim">Motivo: ${esc(card.steps[cur].why)}</span>` : ''}${assist !== 'independente' && card.steps[cur].tool ? `<br><span class="dim">Ferramenta: ${esc(card.steps[cur].tool)}</span>` : ''}</div>`;
  if (assist === 'independente') h += `<p class="dim" style="font-size:.82rem">Assistência independente: instrumentos, documentação e histórico. Sem indicação antecipada da causa.</p>`;
  h += card.steps.map((s, i) => `<div class="step ${i < cur || (cur < 0) ? 'done' : ''} ${i === cur ? 'cur' : ''}"><span class="sn">${String(i + 1).padStart(2, '0')}</span><p>${esc(s.t)}</p></div>`).join('');
  if (assist === 'orientada') h += `<div class="acts"><button class="btn sm" data-act="hint" data-arg="${card.id}">Dica (${Math.min(3, (G.ws.hints?.[card.id] || 0) + 1)}/3)</button></div>${G.ws.hints?.[card.id] ? `<p class="why" style="color:var(--cyan)">${esc(card.hints?.[Math.min(2, G.ws.hints[card.id] - 1)] || '')}</p>` : ''}`;
  h += `<div class="acts"><button class="btn sm" data-act="showcar" data-arg="${esc(path)}">Mostrar no Astra</button><button class="btn sm" data-act="guide" data-arg="${card.id}">Abrir ficha completa</button>${card.practice ? `<button class="btn sm" data-act="practice" data-arg="${card.practice}">Praticar</button>` : ''}</div>`;
  return h;
}
function measuresTab(path) {
  const st = S(), top = path.split('/')[0];
  const list = st.measures.filter((m) => m.slot && (m.slot === path || m.slot.split('/')[0] === top)).slice(-30).reverse();
  if (!list.length) return `<p class="obs">Nenhuma leitura registrada nesta peça. Meça com o instrumento adequado: a ficha guarda valor, unidade, posição e condição.</p>`;
  return `<table class="t"><tr><th>Leitura</th><th class="n">Valor</th><th>Condição</th></tr>${list.map((m) => `<tr><td>${esc(m.label)}</td><td class="n">${esc(m.txt)}</td><td>${esc(m.cond || '')}<br><span class="dim mono" style="font-size:.7rem">${fmt(m.km, 1)} km</span></td></tr>`).join('')}</table>`;
}
function liftPanel() {
  const car = S().car, n = ['fl', 'fr', 'rl', 'rr'].filter((k) => car.lift.pads[k]).length;
  return `<div class="side-b"><h3>Elevador</h3><p class="obs">Posicione os quatro apoios nos pontos aprovados da ficha (marcadores âmbar sob as soleiras), eleve e trave. O acesso inferior fica bloqueado sem travas.</p>
    <div class="score"><span>Apoios posicionados</span><b class="mono">${n}/4</b><span>Altura</span><b class="mono">${fmt(car.lift.h, 2)} m</b><span>Travas</span><b class="mono ${car.lift.locked ? 'ok' : 'warn'}">${car.lift.locked ? 'travado' : 'livre'}</b></div>
    <div class="acts">
      <button class="btn sm ${n === 4 && car.lift.h < 0.1 ? 'primary' : ''}" data-act="liftUp" data-arg="0.45">Elevar à altura de roda</button>
      <button class="btn sm" data-act="liftUp" data-arg="1.5">Elevar à altura inferior</button>
      <button class="btn sm ${car.lift.h > 0.05 && !car.lift.locked ? 'primary' : ''}" data-act="liftLock">Travar</button>
      <button class="btn sm" data-act="liftDown">Destravar e descer</button>
      <button class="btn sm" data-act="liftPadsOff">Recolher apoios</button>
      <button class="btn sm" data-act="mode-off">Concluir</button>
    </div></div>`;
}

// ---------- dicas de contexto (assistência guiada/orientada)
function hintText(pre) {
  const st = S(), ws = G.ws;
  if (ws.mode === 'meter') return 'Multímetro: escolha a função, ligue os cabos nos bornes e toque dois pontos âmbar. Use "Partida" para medir sob carga.';
  if (!st.flags.keyTried) return 'O guincho deixou o Astra. Gire a <b>Chave</b> no rodapé para ver o que acontece.';
  if (ws.sel && !ws.tool && st.assist === 'guiada') { const l = ws.sel.link && linkDef(instOf(ws.sel.path) || { def: 'door' }, ws.sel.link); if (l?.fit) return `Escolha a ferramenta em <b>Ferramentas (T)</b>: ${esc(Object.values(TOOL).find((t) => t.fit === l.fit)?.name || '')}.`; }
  if (!ws.sel && pre.total && st.assist === 'guiada') return `Há <b>${pre.total}</b> pendência(s). Clique numa linha do painel para ir até a peça.`;
  return '';
}

// ---------- cliques
async function onClick(e) {
  const a = e.target.closest('[data-act]'); if (!a || !hud.contains(a)) return;
  e.stopPropagation();
  try { await act(a.dataset.act, a.dataset.arg, a.dataset.op); } catch (err) { console.error(err); toast('Erro: ' + err.message, 'bad'); }
}

export async function act(name, arg, op) {
  const st = S(), ws = G.ws, car = st.car;
  const sel = ws.sel?.path;
  G.audio.play('click');
  switch (name) {
    case 'pause': return G.ui.pause();
    case 'tab': P.tab = arg; return refresh();
    case 'cam': ws.sel = null; ws.mode = null; ws.cam.go(arg); G.ui.stationOpened?.(arg); return refresh();
    case 'tutorial': return G.ui.tutorial?.();
    case 'station': ws.goStation(arg); return;
    case 'goto': if (arg === 'lift') { ws.goStation('wheel_FR'); ws.setMode('lift'); return; } if (arg === 'fluids') return ws.goStation('fluids'); if (arg === 'key') return G.ui.keyTest(); return ws.select(arg);
    case 'showcar': return ws.select(arg);
    case 'tools': return G.ui.tools();
    case 'tool-off': ws.tool = null; ws.bit = null; return refresh();
    case 'stock': return G.ui.stock();
    case 'shop': return G.ui.shop(typeof arg === 'string' && arg ? arg : sel);
    case 'guide': return G.ui.guide(arg || (sel ? guideFor(sel)?.id : null));
    case 'prep': return G.ui.prep();
    case 'sheet-open': return G.ui.sheet();
    case 'sheet': P.collapsed = !P.collapsed; return refresh();
    case 'back': if (!ws.back()) ws.overview(); return;
    case 'hint-x': P.hintHidden = hintText(prexit()); return refresh();
    case 'key': return G.ui.keyTest();
    case 'exit': return G.ui.preExit();
    case 'hint': { ws.hints = ws.hints || {}; ws.hints[arg] = Math.min(3, (ws.hints[arg] || 0) + 1); const svc = Object.values(st.services).find((s) => !s.tested); if (svc) svc.hints++; return refresh(); }
    case 'practice': return G.ui.practice(arg);
    case 'link': return ws.selectLink(arg);
    case 'op': return doOp(sel, arg, op);
    case 'isolate': ws.isolate = !ws.isolate; return refresh();
    case 'door': { const top = arg.split('/')[0]; ws.setDoor(top, !isOpen(top)); G.audio.play(isOpen(top) ? 'doorOpen' : 'doorClose'); return refresh(); }
    case 'closeTest': return closeTest(arg);
    case 'hood': car.hoodOpen = !car.hoodOpen; G.audio.play('latch'); if (car.hoodOpen && ws.cam.stName === 'front') ws.cam.go('engine'); save('capô'); return refresh();
    case 'gate': car.gateOpen = !car.gateOpen; G.audio.play('latch'); save('tampa'); return refresh();
    case 'support': return support(arg);
    case 'gaps': return measureGaps(arg);
    case 'align': return G.ui.align(arg);
    case 'inspect': return inspect(arg);
    case 'decide': return decide(arg);
    case 'remove': return removeAct(arg);
    case 'install': return installAct(arg);
    case 'test': return testService(arg);
    case 'meter': if (!needTool('multimetro')) return; ws.setMode('meter'); G.ui.meterOpen?.(); return;
    case 'battest': return G.ui.batTest();
    case 'clean': return cleanTerminals();
    case 'charge': return G.ui.charge();
    case 'lift': ws.goStation(arg && arg.startsWith('wheel') ? arg : 'wheel_FR'); ws.setMode('lift'); return;
    case 'liftUp': return liftUp(+arg);
    case 'liftLock': if (car.lift.h > 0.05) { car.lift.locked = true; G.audio.play('liftLock'); save('elevador'); } return refresh();
    case 'liftDown': car.lift.locked = false; car.lift.h = 0; save('elevador'); return refresh();
    case 'liftPadsOff': if (car.lift.h > 0.05) { toast('Desça o carro antes de recolher os apoios.', 'am'); return; } car.lift.pads = {}; save('elevador'); return refresh();
    case 'mode-off': ws.setMode(null); return;
    case 'tread': return measureTread(arg);
    case 'pressure': return G.ui.pressure(arg);
    case 'roll': return G.ui.rollTest(arg);
    case 'lights': ws.lights = !ws.lights; return refresh();
    case 'beam': return compareBeam(arg);
    case 'polish': return G.ui.polish(arg);
    case 'aim': return G.ui.aim(arg);
    case 'toe': return G.ui.toe(arg);
    case 'drain': return drain();
    case 'presstest': return pressTest();
    case 'cool': car.fluids.temp = 32; toast('Tempo avançado: o motor esfriou. Confira as condições de novo.', 'am'); return refresh();
    case 'fill': return G.ui.fillCoolant();
    case 'dipstick': return dipstick();
    default: return G.ui.stationAct?.(name, arg, op);
  }
}

export function needTool(id, quiet) {
  const ws = G.ws;
  if (ws.tool === id) return true;
  if (!quiet) { G.audio.play('deny'); toast(`Escolha a ferramenta: <b>${esc(TOOL[id].name)}</b> (T).`, 'am'); if (S().assist === 'guiada') G.ui.tools(id); }
  return false;
}

// interrupção de segurança (seção 08): a câmera recua até a área relevante; sem perda de dinheiro
export function safetyStop(msg, path) {
  G.audio.play('deny'); G.audio.play('warning');
  toast('▲ ' + esc(msg), 'bad', 7000);
  if (path) { const stn = G.ws.stationFor(path); G.ws.cam.go(stn, false, { dist: (G.ws.cam.st.dist || 3) * 1.25 }); }
}

// ---------- operar um vínculo
export async function doOp(path, lid, op, ctxOverride) {
  const ws = G.ws;
  const { inst, ctx } = ctxOverride || ctxOf(path);
  if (!inst) return;
  const l = linkDef(inst, lid);
  const o = linkOps(inst, ctx, lid).find((x) => x.op === op);
  if (!o) return;
  if (o.block) return safetyStop(o.block, path);
  if (o.why.length) { G.audio.play('deny'); toast(esc(o.why[0]), 'am'); return; }
  if (op === 'replaceFx') {
    const cost = l.t === 'clip' ? 0 : 3;
    if (l.t === 'clip' && !useConsumable('presilhas')) { toast('Sem presilhas no estoque. Compre um jogo de presilhas na loja.', 'am'); return; }
    if (cost && S().credits < cost) { toast('Saldo insuficiente.', 'am'); return; }
    if (cost) (await import('../state.js')).ledger('insumo', -cost, 'fixador', 'Fixador de reposição');
    applyLinkOp(inst, ctx, lid, op); after(path, inst, l, op); return;
  }
  // ferramenta certa
  if (o.tool) {
    const want = o.tool;
    let fitOk;
    if (want === 'torque') {
      if (ws.tool !== 'torq') { needTool('torq'); return; }
      if (!ws.bit) { G.ui.tools('torq'); return; }
      fitOk = TOOL[ws.bit].fit === l.fit;
    } else {
      if (!ws.tool) { G.audio.play('deny'); toast('Escolha a ferramenta (T).', 'am'); if (S().assist === 'guiada') G.ui.tools(Object.values(TOOL).find((t) => t.fit === want)?.id); return; }
      fitOk = TOOL[ws.tool].fit === want;
    }
    if (!fitOk) {
      G.audio.play('noseat');
      const insist = await confirmDlg({ title: 'A ponta não assenta', text: 'O contato é parcial: perfil ou medida diferentes. Insistir pode marcar ou espanar o fixador.', yes: 'Insistir', no: 'Trocar ferramenta', danger: true, focusNo: true });
      if (insist) {
        if (Math.random() < 0.65) { applyLinkOp(inst, ctx, lid, 'damage'); G.audio.play('noseat'); toast(l.t === 'clip' ? 'A presilha quebrou.' : 'O fixador espanou. Troque por um de reposição.', 'bad'); after(path, inst, l, 'damage'); }
        else toast('A ponta escorrega. Nada mudou.', 'am');
      } else G.ui.tools(Object.values(TOOL).find((t) => t.fit === (want === 'torque' ? l.fit : want))?.id);
      return;
    }
  }
  const turn = ['bolt', 'nut', 'screw'].includes(l.t) && ['loosen', 'tighten', 'torque', 'slacken'].includes(op);
  if (turn) {
    G.audio.play('seat');
    const mode = op === 'torque' ? 'torque' : op === 'tighten' ? 'tighten' : 'loosen';
    const wheelBreak = inst.def === 'wheel' && op === 'loosen' && inst.links[lid] !== 'loose' && S().car.lift.h <= 0.05;
    const r = await gesture({ title: `${o.label}: ${l.name}${l.count ? ` (×${l.count})` : ''}`, sub: mode === 'torque' ? 'Ajuste o valor no torquímetro e gire até o estalo.' : mode === 'loosen' ? (wheelBreak ? 'Meia volta para quebrar o aperto com a roda no chão.' : 'Gire no sentido anti-horário.') : 'Inicie o engate à mão e gire até assentar.', mode, turns: op === 'slacken' ? 0.25 : wheelBreak ? 0.5 : (l.count ? Math.min(4, 1 + l.count * 0.5) : 2), spec: l.nm, breakaway: mode === 'loosen' && inst.links[lid] !== 'loose' });
    if (!r.ok) return;
    applyLinkOp(inst, ctx, lid, op, { nm: r.nm });
    if (op === 'torque' && Math.abs(r.nm - l.nm) > l.nm * 0.15 + 0.5) toast(`Aperto de ${r.nm} N·m registrado. A ficha pede outro valor: o teste vai apontar.`, 'am');
  } else {
    G.audio.play(op === 'disconnect' || op === 'connect' || op === 'lock2' ? 'connector' : op === 'release' ? 'clip' : 'clipIn');
    applyLinkOp(inst, ctx, lid, op);
    if (op === 'connect' && (l.locks || 1) > 1) toast('Trava primária encaixada. Feche a trava secundária para garantir a retenção.', 'am');
  }
  after(path, inst, l, op);
}

function after(path, inst, l, op) {
  const st = S(), ws = G.ws;
  if (inst.def === 'battery' && (op === 'loosen' || op === 'disconnect')) { ws.engineStop(); ws.lights = false; }
  checkServices();
  save('vínculo');
  refresh();
}

// ---------- serviços: instalação concluída paga a base; o teste paga o bônus
export function checkServices() {
  const st = S();
  for (const svc of Object.values(st.services)) {
    if (svc.basePaid) continue;
    if (installDone(svc)) {
      svc.installedAt = Date.now();
      const amt = payBase(svc, 'Instalação: ' + pathName(svc.slot));
      if (amt > 0) { G.audio.play('cash'); toast(`+${cr(amt)} · instalação concluída (${esc(pathName(svc.slot))})`, 'money'); flashMoney(); }
      else toast(`Instalação concluída: ${esc(pathName(svc.slot))}.${svc.support ? ' Itens de apoio não rendem créditos.' : svc.cap != null ? ' Dano de colisão: sem lucro por batidas.' : ''}`, '');
    }
  }
}
export function installDone(svc) {
  const st = S(), [top] = svc.slot.split('/');
  const i = instOf(top);
  if (svc.kind === 'replace') {
    if (svc.slot.endsWith('/tire')) { const t = i && i.children.tire && st.inst[i.children.tire]; return !!(i && t && t.item !== 'orig' && t.meta.pressure > 0 && allChecked(i)); }
    if (!i || i.item === 'orig' || !allChecked(i)) return false;
    if (DEFS[i.def].children) for (const cid of Object.values(i.children)) { if (!cid) return false; if (!allChecked(st.inst[cid])) return false; }
    return true;
  }
  return !!svc.workDone;
}
export function flashMoney() { const m = $('#money'); if (m) { m.classList.remove('flash'); void m.offsetWidth; m.classList.add('flash'); } }

export async function testService(svcId) {
  if (G.ws.testing) return; // um teste por vez: tocar de novo não reinicia a animação
  G.ws.testing = true;
  try { await runService(svcId); } finally { G.ws.testing = false; refresh(); }
}
async function runService(svcId) {
  const st = S(), svc = st.services[svcId]; if (!svc) return;
  if (!svc.basePaid && !installDone(svc)) { toast('Conclua a instalação ou a correção antes do teste.', 'am'); return; }
  checkServices();
  const def = st.defects[svc.defect];
  if (svc.type === 'deformed' || svc.slot.startsWith('door_')) {
    const slot = svc.slot.split('/')[0];
    G.ws.select(slot);
    await G.ws.animDoorClose(slot, doorLatches(slot) ? 'latch' : 'bounce');
    if (svc.type !== 'deformed' && svc.kind !== 'replace') svc.counter = true;
  }
  if (!svc.counter) { svc.counter = true; svc.counterNote = svc.kind === 'replace' ? 'Função testada com a peça montada.' : 'Contraprova feita na condição de uso.'; }
  const res = runTest(svc);
  const pay = payBonus(svc, res.q, 'Teste: ' + pathName(svc.slot), res.critical);
  if (!res.critical) {
    def.resolved = true; def.resolvedKm = st.car.odometer; afterResolved(def, svc);
    // a peça nova também elimina os outros danos daquele mesmo lugar
    if (svc.kind === 'replace') for (const o of Object.values(st.defects)) if (!o.resolved && o.slot === svc.slot && ['broken', 'beam', 'tab', 'dent', 'scratch', 'hanging', 'detached', 'opaque', 'leak', 'faded', 'rim', 'cut', 'worn', 'loose'].includes(o.type)) { o.resolved = true; o.resolvedKm = st.car.odometer; o.byReplace = svc.id; }
  }
  learn(svc, res);
  save('teste');
  if (pay.paid > 0) { G.audio.play('cash'); flashMoney(); } else if (res.critical) G.audio.play('deny'); else G.audio.play('approved');
  showTestResult(svc, res, pay);
  refresh();
  if (!res.critical) G.ui.checkRestored?.();
}
function afterResolved(def, svc) {
  const st = S();
  if (def.slot === 'door_FL') st.knowledge.symptoms.door_FL = '';
  if (def.type === 'opaque') { st.car.lamps[def.slot] = { ...(st.car.lamps[def.slot] || {}), opaque: 0 }; }
}
export function showTestResult(svc, res, pay) {
  const st = S();
  const rows = res.items.map((i) => `<tr><td>${esc(i.label)}<br><span class="dim" style="font-size:.78rem">${esc(i.note || '')}</span></td><td class="n">${i.pts} / ${i.max}</td></tr>`).join('');
  const total = svc.base + Math.round(4.5 * svc.base);
  openWin({
    id: 'result', title: 'Resultado do teste', crumb: pathName(svc.slot), cls: 'mid',
    body: `${res.critical ? `<div class="callout"><b>▲ Requisito crítico reprovado.</b> ${esc(res.critical)} O bônus fica suspenso até a correção.</div>` : ''}
      <table class="t"><tr><th>Critério</th><th class="n">Pontos</th></tr>${rows}<tr class="hl"><td><b>Nota Q</b></td><td class="n"><b>${res.q}</b></td></tr></table>
      <div class="grid3" style="margin-top:12px">
        <div class="card"><div class="lbl">Valor-base</div><div class="big-num">${cr(svc.base)}</div><span class="dim">${svc.basePaid ? 'pago na instalação' : 'pendente'}</span></div>
        <div class="card"><div class="lbl">Bônus deste teste</div><div class="big-num ${pay.paid ? 'ok' : ''}">+${cr(pay.paid)}</div><span class="dim">4,5 × B × Q ÷ 100 · repetir paga só a melhora</span></div>
        <div class="card"><div class="lbl">Saldo</div><div class="big-num">${cr(st.credits)}</div><span class="dim">máximo do serviço: ${cr(total)}${svc.cap != null ? ` · limite ${cr(svc.cap)}` : ''}</span></div>
      </div>
      ${res.warn?.length ? `<div class="callout am">${res.warn.map(esc).join('<br>')}</div>` : ''}
      ${res.q < 100 && !res.critical ? `<p class="dim">Corrigir a diferença permite buscar os 100 pontos sem comprar outra peça.</p>` : ''}`,
    foot: `${res.critical ? '<button class="btn" data-act="branch" data-arg="montagem">Rever montagem</button><button class="btn" data-act="branch" data-arg="medir">Medir outro trecho</button><button class="btn" data-act="branch" data-arg="hipotese">Reavaliar hipótese</button>' : ''}<button class="btn primary" data-act="close">Continuar</button>`,
    onAct: (a, el) => { if (a === 'branch') { closeWin('result'); G.ws.select(svc.slot); P.tab = el.dataset.arg === 'hipotese' ? 'guia' : el.dataset.arg === 'medir' ? 'medicoes' : 'peca'; refresh(); } },
  });
}

// ---------- ações específicas
async function closeTest(path) {
  const top = path.split('/')[0], st = S();
  if (G.ws.testing) return;
  const ok = doorLatches(top);
  G.ws.testing = true;
  try { await G.ws.animDoorClose(top, ok ? 'latch' : 'bounce'); } finally { G.ws.testing = false; }
  for (const d of defectsAt(top)) { d.evidence.close = d.evidence.close || { t: Date.now(), before: true }; d.symptomShown = true; }
  if (!ok) { st.knowledge.symptoms[top] = 'A borda raspa no paralama e o fecho volta.'; toast('A borda raspa no paralama e o fecho volta. <b>Ver peça na loja</b> ou inspecione as folgas.', 'am'); }
  else toast('Fecha e trava.', '');
  save('teste'); refresh();
}
async function support(path) {
  const top = path.split('/')[0], car = S().car;
  if (car.doorSupport === top) {
    if (!instOf(top)) { toast('A porta está no suporte. Leve-a à bancada ou instale antes de retirar o apoio.', 'am'); return; }
    const d = instOf(top); if (['hu1', 'hu2', 'hl1', 'hl2'].filter((h) => d.links[h] !== 'out').length < 2) { G.audio.play('deny'); toast('A porta ainda depende do suporte: monte as dobradiças primeiro.', 'am'); return; }
    car.doorSupport = null; G.audio.play('clunk'); save('suporte'); return refresh();
  }
  if (!needTool('suporte_porta')) return;
  if (car.doorSupport) { toast('O suporte já está em outra porta.', 'am'); return; }
  if (instOf(top) && !isOpen(top)) { G.ws.setDoor(top, true); G.audio.play('doorOpen'); }
  car.doorSupport = top; G.audio.play('clunk');
  toast('Suporte posicionado sob a porta e borda protegida.', '');
  save('suporte'); refresh();
}
function record(slot, kind, label, txt, cond, extra = {}) {
  const st = S(); st.measures.push({ t: Date.now(), km: st.car.odometer, slot, kind, label, txt, cond, ...extra });
  if (st.measures.length > 400) st.measures.splice(0, st.measures.length - 400);
}
export { record };
async function measureGaps(path) {
  if (!needTool('laminas')) return;
  const top = path.split('/')[0], st = S(), d = instOf(top);
  const opp = top.endsWith('L') ? top.slice(0, -1) + 'R' : top.slice(0, -1) + 'L';
  let rows;
  if (d.item === 'orig' && d.cond < 40) rows = [['Folga dianteira (para-lama)', '1,0 mm', '4,0 mm'], ['Folga traseira', '7,5 mm', '4,1 mm'], ['Linha da carroceria', '+4,5 mm', '0,0 mm'], ['Nivelamento frente / trás', '−3,5 / +2,0 mm', '0,0 / 0,0 mm']];
  else { const pts = alignPoints(doorAlign(top) || { x: 0, y: 0, f: 0, r: 0 }); rows = pts.map((p) => [p.name, (typeof p.val === 'number' ? fmt(p.val, 1) : p.val) + ' mm', (typeof p.ref === 'number' ? fmt(p.ref, 1) : p.ref) + ' mm']); }
  G.audio.play('tick');
  for (const r of rows) record(top, 'gap', r[0], r[1], 'comparado com ' + SLOTS[opp].name.toLowerCase());
  addEvidence(top, 'gap', rows);
  openWin({ id: 'gaps', title: 'Folgas e nivelamento', crumb: SLOTS[top].name, cls: 'mid', body: `<table class="t"><tr><th>Ponto</th><th class="n">Medido</th><th class="n">Lado oposto</th></tr>${rows.map((r) => `<tr><td>${r[0]}</td><td class="n">${r[1]}</td><td class="n">${r[2]}</td></tr>`).join('')}</table>${d.item === 'orig' && d.cond < 40 ? '<div class="callout">A chapa está vincada no reforço e as dobradiças têm folga. Uma regulagem não devolve o alinhamento: a ficha indica porta de reposição.</div>' : '<p class="dim">Lâminas de folga nos quatro pontos de comparação.</p>'}`, foot: '<button class="btn primary" data-act="close">Registrar</button>' });
  save('medição'); refresh();
}
async function measureTread(path) {
  if (!needTool('sulco')) return;
  const top = path.split('/')[0], st = S(), wi = instOf(top); const t = st.inst[wi.children.tire];
  const tr = t.meta.tread || [treadOf(t.cond), treadOf(t.cond), treadOf(t.cond)];
  const txt = tr.map((x) => fmt(x, 1)).join(' · ') + ' mm';
  record(top + '/tire', 'tread', 'Sulco (interno · centro · externo)', txt, 'carro no chão');
  G.audio.play('tick');
  addEvidence(top + '/tire', 'tread', tr);
  const opp = top.endsWith('L') ? top.slice(0, -1) + 'R' : top.slice(0, -1) + 'L';
  for (const d of Object.values(st.defects)) if (!d.resolved && d.slot === opp + '/tire') d.evidence.tread_opp = { t: Date.now(), before: true };
  const fail = t.cond < 20;
  if (fail) for (const d of defectsAt(top + '/tire')) { d.known = true; }
  const uniform = Math.max(...tr) - Math.min(...tr) < 0.5;
  toast(`Sulco ${txt}. ${fail ? '<b class="bad">Abaixo de 2,2 mm (limite de jogo): reprova.</b>' : 'Dentro do limite.'} ${uniform ? 'Desgaste uniforme.' : 'Desgaste desigual: investigue a geometria.'}`, fail ? 'bad' : '', 6000);
  save('medição'); refresh();
}
async function inspect(path) {
  const st = S(), top = path.split('/')[0];
  const defs = defectsAt(path);
  addEvidence(path, 'inspect', true);
  const vis = ['deformed', 'opaque', 'faded', 'scratch', 'dent', 'broken', 'hanging', 'crack', 'leak', 'cut', 'rim', 'beam', 'loose', 'detached', 'tab'];
  const found = defs.filter((d) => vis.includes(d.type));
  for (const d of found) { d.known = true; d.symptomShown = true; }
  G.audio.play('tick');
  if (found.length) toast('Inspeção: ' + found.map((d) => `<b>${esc(d.label)}</b>`).join('; ') + '.', 'am', 6000);
  else if (defs.length) toast('Nada visível. O sintoma pede medição com instrumento.', '', 5000);
  else toast('Inspeção sem anomalias visíveis.', '');
  save('inspeção'); refresh();
}

// decisão: regular, recuperar, limpar, substituir ou encaminhar (seção 06)
async function decide(path) {
  const st = S(), defs = defectsAt(path).filter((d) => !serviceOf(d.id));
  const d = defs[0]; if (!d) return;
  const opts = decisionOptions(d);
  openWin({
    id: 'decide', title: 'Decidir intervenção', crumb: pathName(d.slot), cls: 'mid',
    body: `<p>${d.known ? `<b>${esc(d.label)}</b>` : esc(d.symptom || 'Sintoma observado.')}</p>
      ${Object.keys(d.evidence).length ? '' : '<div class="callout am">Ainda não há evidência registrada. Decidir agora reduz a nota de diagnóstico.</div>'}
      <div class="links">${opts.map((o, i) => `<div class="link" data-act="pick" data-arg="${i}"><span class="n">${i + 1}</span><span class="nm"><b>${esc(o.label)}</b><br><span class="dim">${esc(o.desc)}</span></span></div>`).join('')}</div>`,
    onAct: async (a, el) => {
      if (a !== 'pick') return;
      const o = opts[+el.dataset.arg];
      if (!o.ok) { G.audio.play('deny'); toast(esc(o.why), 'am', 6500); return; }
      closeWin('decide');
      const svc = openService(d.id, o.kind, o.svc || {});
      d.known = true;
      if (o.kind === 'replace') toast(`Serviço aberto: ${esc(d.label)}. Base ${cr(svc.base)}. Compre a peça e faça a troca.`, '');
      else toast(`Serviço aberto: ${esc(o.label)}. Base ${cr(svc.base)}${svc.cap != null ? ` (limite de ${cr(svc.cap)} em insumos)` : ''}.`, '');
      save('decisão'); refresh();
      if (o.kind === 'replace' && o.shop !== false) G.ui.shop(d.slot);
    },
  });
}
export function decisionOptions(d) {
  const st = S(), top = d.slot.split('/')[0], col = d.cause === 'colisão';
  const kitCap = (id) => (col ? ITEM[id].price : null);
  switch (d.type) {
    case 'deformed': return [
      { label: 'Substituir a porta', kind: 'replace', ok: true, desc: 'Porta de reposição, transferindo forro, fechadura, máquina de vidro e maçaneta.' },
      { label: 'Regular dobradiças e batente', kind: 'adjust', ok: false, desc: 'Ajustar só os pontos reguláveis.', why: 'A chapa vincada no reforço não recupera o alinhamento só com regulagem. As folgas medidas confirmam.' },
      { label: 'Recuperar a chapa', kind: 'recover', ok: false, desc: 'Funilaria na própria porta.', why: 'Vinco no reforço com dobradiça deformada: a recuperação não garante vedação nem retenção. A ficha indica troca.' }];
    case 'capacity': return [
      { label: 'Substituir a bateria', kind: 'replace', ok: true, desc: 'Bateria compatível: polos na posição certa, dimensões e suporte.' },
      { label: 'Apenas recarregar', kind: 'recover', ok: false, desc: 'Carregador de bancada.', why: 'A recarga devolve tensão, mas não capacidade: a bateria reprova de novo no teste de capacidade.' },
      { label: 'Trocar o motor de partida', kind: 'replace', ok: false, desc: 'Investigar o comando e o motor de partida.', why: 'As perdas nos cabos e o comando estão normais; a tensão desaba na própria bateria. Uma peça boa pode ser excluída sem desmontar.' }];
    case 'worn': case 'cut': {
      const opp = top.endsWith('L') ? top.slice(0, -1) + 'R' : top.slice(0, -1) + 'L';
      const oppOk = st.measures.some((m) => m.kind === 'tread' && m.slot === opp + '/tire');
      return [{ label: 'Trocar o pneu (individual)', kind: 'replace', ok: oppOk || col, desc: 'Mesmo pneu do lado oposto, montado e balanceado na estação.', why: 'A troca individual só é aceita se o conjunto do eixo for aprovado: meça o pneu do outro lado.' },
        { label: 'Encaminhar para alinhamento antes', kind: 'adjust', ok: false, desc: 'Investigar geometria.', why: 'O desgaste é uniforme nas três posições: não há indício de geometria fora.' }];
    }
    case 'opaque': return [
      { label: 'Recuperar a lente', kind: 'polish', ok: true, desc: 'Proteger a pintura, lixar, polir e aplicar verniz UV (kit de 25 Cr).', svc: { base: 20 } },
      { label: 'Substituir o farol', kind: 'replace', ok: true, desc: 'Farol completo (135 Cr). Regular o facho depois.' }];
    case 'faded': case 'scratch': return [
      { label: 'Repintar na cabine branca', kind: 'paint', ok: true, desc: 'Lixar, mascarar, pintar e envernizar (kit de retoque).', svc: { base: 20, cap: kitCap('kit_retoque') } },
      { label: 'Substituir a peça', kind: 'replace', ok: !!SLOTS[top], desc: 'Peça nova em primer também precisa de pintura.', why: 'Painel fixo: a carroceria não é trocada aqui.' }];
    case 'dent': return [
      { label: 'Recuperar amassado e pintar', kind: 'recover', ok: true, desc: 'Funilaria, massa, primer e pintura (insumos).', svc: { base: 20, cap: col ? ITEM.kit_funilaria.price + ITEM.kit_retoque.price : null } },
      { label: 'Substituir a peça', kind: 'replace', ok: !!SLOTS[top] && !PLASTIC[top], desc: 'Peça nova.', why: 'Painel fixo ou de plástico: recupere no local.' }];
    case 'beam': return [{ label: 'Regular o facho', kind: 'adjust', ok: true, desc: 'Regulador de faróis: recorte e direção.', svc: { base: 20, cap: col ? 0 : null } }, { label: 'Substituir o farol', kind: 'replace', ok: true, desc: 'Farol novo e regulagem.' }];
    case 'toe': return [{ label: 'Alinhar a direção', kind: 'adjust', ok: true, desc: 'Alinhador: convergência dianteira.', svc: { base: 40, cap: col ? 0 : null } }];
    case 'hanging': return [{ label: 'Refixar com presilhas novas', kind: 'recover', ok: true, desc: 'Jogo de presilhas (10 Cr).', svc: { base: 20, cap: col ? ITEM.presilhas.price : null } }, { label: 'Substituir a capa', kind: 'replace', ok: true, desc: 'Capa nova.' }];
    case 'leak': return [{ label: 'Substituir o radiador', kind: 'replace', ok: true, desc: 'Drenar, trocar, completar e sangrar.' }];
    case 'oil': return [{ label: 'Trocar óleo e filtro', kind: 'recover', ok: true, desc: 'Kit de revisão (125 Cr).', svc: { base: 40 } }];
    case 'pads': return [{ label: 'Trocar pastilhas e lonas', kind: 'recover', ok: true, desc: 'Jogo de pastilhas e lonas (200 Cr). Banco de freios no fim.', svc: { base: 60 } }];
    default: return [{ label: 'Substituir a peça', kind: 'replace', ok: true, desc: 'Peça nova compatível.' }];
  }
}

async function removeAct(path) {
  const { inst, ctx } = ctxOf(path); if (!inst) return;
  const r = canRemove(inst, ctx);
  if (r.block) return safetyStop(r.block, path);
  if (r.why.length) { G.audio.play('deny'); toast(esc(r.why[0]), 'am'); return; }
  removePart(inst, ctx);
  G.audio.play('clunk');
  const top = path.split('/')[0];
  if (inst.def === 'door' || inst.def === 'door_rear') { inst.loc = 'bancada'; S().car.doorSupport = null; toast('Porta liberada no suporte e levada à bancada. Itens etiquetados por conjunto e posição.', ''); }
  else if (inst.def === 'wheel') { inst.loc = 'estacao'; toast('Roda na bandeja da estação de pneus. Posição e orientação registradas.', ''); }
  else toast(`${esc(DEFS[inst.def].name)} na bandeja, etiquetada por conjunto e posição.`, '');
  save('remoção'); refresh();
}
async function installAct(path) {
  const st = S();
  const cands = Object.values(st.inst).filter((i) => ['novas', 'avaliacao', 'bancada', 'estacao', 'reuso', 'bandeja'].includes(i.loc) && fits(i, path)).sort((a, b) => (a.item === 'orig') - (b.item === 'orig'));
  if (!cands.length) { toast('Nenhuma peça compatível no estoque. Veja a loja.', 'am'); G.ui.shop(path); return; }
  const pick = cands.length === 1 ? cands[0] : await new Promise((res) => openWin({ id: 'pick', title: 'Escolher peça', cls: 'narrow', body: `<div class="links">${cands.map((c, i) => `<div class="link" data-act="p" data-arg="${i}"><span class="n">${i + 1}</span><span class="nm">${esc(c.item === 'orig' ? DEFS[c.def].name + ' original (removida)' : ITEM[c.item]?.name || DEFS[c.def].name)}<br><span class="dim">${esc({ novas: 'nova, no estoque', avaliacao: 'em avaliação', bancada: 'na bancada', estacao: 'na estação de pneus', reuso: 'separada para reúso', bandeja: 'na bandeja' }[c.loc] || c.loc)}</span></span></div>`).join('')}</div>`, onAct: (a, el) => { res(cands[+el.dataset.arg]); closeWin('pick', true); }, onClose: () => res(null) }));
  if (!pick) return;
  const r = canInstall(pick, path);
  if (r.block) return safetyStop(r.block, path);
  if (r.why.length) { G.audio.play('deny'); toast(esc(r.why[0]), 'am'); return; }
  installPart(pick, path);
  const top = path.split('/')[0];
  if (pick.def === 'door' || pick.def === 'door_rear') { if (!path.includes('/')) { st.car.doors[top] = 1; st.car.align = st.car.align || {}; st.car.align[top] = { x: 0.75, y: 1.5, f: 1.0, r: 1.0 }; } }
  // abre serviço implícito se a peça responde a um defeito conhecido
  for (const d of defectsAt(path)) if (!serviceOf(d.id) && pick.item !== 'orig') openService(d.id, 'replace');
  G.audio.play('clunk');
  toast(`${esc(DEFS[pick.def].name)} apresentada no lugar. Inicie os vínculos.`, '');
  checkServices(); save('montagem'); refresh();
}
async function liftUp(h) {
  const car = S().car;
  if (!liftPadsOk()) return safetyStop('Sem apoio confirmado. O carro pode cair. Posicione os quatro apoios nos pontos indicados na ficha.', 'wheel_FR');
  if (G.ws.engine.on) return safetyStop('Motor funcionando: desligue antes de elevar.', 'engine');
  for (const d of ['door_FL', 'door_FR', 'door_RL', 'door_RR']) if (isOpen(d)) { toast('Feche as portas antes de elevar.', 'am'); return; }
  car.lift.locked = false; car.lift.h = h; refresh();
  await G.ws.waitLift();
  toast('Elevado. Trave o elevador antes de trabalhar.', 'am'); save('elevador'); refresh();
}
function cleanTerminals() {
  if (!needTool('escova')) return;
  const b = instOf('battery');
  if (b && (b.links.pos !== 'out' || b.links.neg !== 'out')) { toast('Desconecte os dois terminais para limpar.', 'am'); return; }
  S().car.batteryClean = true; G.audio.play('polish', { dur: 0.6 }); toast('Polos e terminais limpos. Contato metálico sem oxidação.', ''); save('limpeza'); refresh();
}
function compareBeam(path) {
  const st = S(), top = path.split('/')[0];
  G.ws.lights = true;
  const lp = st.car.lamps[top] || {};
  const v = lp.broken ? 0 : Math.round(100 * (1 - (lp.opaque || 0) * 0.55));
  const opp = top.endsWith('L') ? 'headlight_R' : 'headlight_L'; const lo = st.car.lamps[opp] || {}; const vo = lo.broken ? 0 : Math.round(100 * (1 - (lo.opaque || 0) * 0.55));
  record(top, 'beam', 'Facho (luxímetro, mesma distância)', `${v}% × ${vo}% do lado oposto`, 'faróis baixos ligados');
  addEvidence(top, 'beam', v);
  toast(`Facho ${SLOTS[top].name.toLowerCase()}: ${v}% · lado oposto ${vo}%. ${lp.beamOff ? 'Recorte deslocado.' : ''}`, v < 80 ? 'am' : '');
  save('medição'); refresh();
}
function drain() {
  const car = S().car;
  if (!needTool('bandeja')) return;
  if (car.fluids.temp > 50) return safetyStop('Circuito quente ou pressurizado. Aguarde esfriar.', 'radiator');
  car.fluids.coolant = 0; G.audio.play('drain'); toast('Fluido coletado na bandeja para descarte correto.', ''); save('dreno'); refresh();
}
function pressTest() {
  const st = S(), car = st.car;
  if (!needTool('testador_pressao')) return;
  if (car.fluids.temp > 50) return safetyStop('Circuito quente: o teste de estanqueidade é feito com o motor frio.', 'radiator');
  const leak = !!car.leaks.radiator && instOf('radiator')?.item === 'orig';
  record('radiator', 'pressure', 'Estanqueidade (1,2 bar, 2 min)', leak ? 'cai para 0,4 bar' : 'mantém 1,2 bar', 'motor frio');
  addEvidence('radiator', 'pressure', leak);
  toast(leak ? 'A pressão cai: gotejamento no núcleo do radiador.' : 'Pressão estável. Sem perda.', leak ? 'bad' : '');
  save('medição'); refresh();
}
function dipstick() {
  const st = S(), f = st.car.fluids;
  const lvl = f.oilLevel, q = f.oilQuality;
  record('engine', 'oil', 'Óleo (vareta)', `nível ${Math.round(lvl)} · condição ${q > 70 ? 'boa' : q > 45 ? 'escurecido' : 'degradado'}`, 'motor frio, carro nivelado');
  addEvidence('engine', 'oil_check', true);
  for (const d of Object.values(st.defects)) if (!d.resolved && d.type === 'oil') d.known = true;
  toast(`Vareta: nível ${Math.round(lvl)} (mín. 40). Óleo ${q > 70 ? 'em boa condição' : q > 45 ? 'escurecido' : '<b>degradado: troca indicada</b>'}.`, q > 45 ? '' : 'am');
  save('medição'); refresh();
}
