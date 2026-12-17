// Loja, estoque e compatibilidade (seções 23 e 25), gaveta de ferramentas (seção 11) e ficha do carro.
import { G } from '../ctx.js';
import { CATEGORIES, ITEMS, ITEM, itemsFor, variantsFor } from '../data/catalog.js';
import { TOOLS, TOOL, FAMILIES, toolIcon } from '../data/tools.js';
import { DEFS, SLOTS } from '../data/parts.js';
import { CARDS, search } from '../data/guide.js';
import { save, instOf, newInstance } from '../state.js';
import { S, buy, returnItem, stockOf, defectsAt, serviceOf, pathName, allChecked } from '../workshop/logic.js';
import { prexit } from '../workshop/checks.js';
import { refresh, flashMoney } from '../workshop/panel.js';
import { openWin, closeWin, toast, confirmDlg, refreshWin } from './layers.js';
import { esc, cr, fmt, norm } from '../util.js';

const SH = { cat: null, q: '', path: null, focus: null };

export function initShop() { Object.assign(G.ui, { shop: openShop, stock: openStock, tools: openTools, sheet: openSheet }); }

function compatOf(it, path) {
  if (!path) return it.fits ? { k: 'ok', t: 'Aplicação Astra' } : it.kit || it.insumo ? { k: 'ok', t: 'Insumo' } : { k: '', t: 'Referência' };
  if ((it.fits || []).includes(path)) return { k: 'ok', t: 'Compatível' };
  const def = path.includes('/') ? DEFS[DEFS[SLOTS[path.split('/')[0]].def].children[path.split('/')[1]]]?.name : DEFS[SLOTS[path.split('/')[0]]?.def]?.name;
  if (it.def && DEFS[it.def]?.name === def) return { k: 'bad', t: 'Incompatível', why: it.why || 'Lado ou versão diferente.' };
  return { k: '', t: '—' };
}
export function openShop(path = null, focusItem = null) {
  if (G.ws?.testing) { toast('A loja não encobre um teste em andamento.', 'am'); return; }
  SH.path = path && (SLOTS[path.split('/')[0]] ? path : null); SH.q = ''; SH.cat = null; SH.focus = focusItem;
  openWin({
    id: 'shop', title: 'Loja', crumb: SH.path ? 'Filtrado: ' + pathName(SH.path) : 'Catálogo do Astra', cls: 'wide',
    body: shopBody, onAct: shopAct,
    onInput: (e, L) => { if (e.target.id === 'shopq') { SH.q = e.target.value; const pos = e.target.selectionStart; L.render(); const i = L.win.querySelector('#shopq'); i.focus(); i.setSelectionRange(pos, pos); } },
    focus: '#shopq',
  });
}
function shopBody() {
  const st = S();
  let items = ITEMS;
  let pre = '';
  if (SH.q) {
    const n = norm(SH.q);
    const g = search(SH.q).filter((c) => !c.fund && (c.symptoms || []).some((s) => norm(s).includes(n) || n.includes(norm(s).slice(0, 8))));
    if (g.length) pre = `<div class="callout cy"><b>Diagnóstico primeiro.</b> A busca parece um sintoma: "${esc(g[0].title)}". Comprar antes de medir pode trocar uma peça boa. <button class="btn sm" data-act="guide" data-arg="${g[0].id}">Abrir a ficha</button></div>`;
    items = items.filter((i) => norm(i.name + ' ' + (CATEGORIES.find((c) => c[0] === i.cat)?.[1] || '')).includes(n));
  } else if (SH.path) {
    const ok = itemsFor(SH.path), vars = variantsFor(SH.path);
    items = [...ok, ...vars];
    pre = `<p class="dim">Filtrado pelo Astra, pelo lado e pelo conjunto. O guia continua disponível durante a comparação. <button class="btn sm ghost" data-act="all">Ver catálogo inteiro</button></p>`;
  } else if (SH.cat) items = items.filter((i) => i.cat === SH.cat);
  const cats = `<div class="tabs">${[['', 'Todos'], ...CATEGORIES.map((c) => [c[0], c[1]])].map(([k, n]) => `<button class="tab ${(SH.cat || '') === k && !SH.path ? 'on' : ''}" data-act="cat" data-arg="${k}">${esc(n)}</button>`).join('')}</div>`;
  const rows = items.map((it) => {
    const c = compatOf(it, SH.path);
    const own = (st.consum?.[it.id] || 0) + Object.values(st.inst).filter((i) => i.item === it.id && i.loc === 'novas').length;
    return `<tr class="${SH.focus === it.id ? 'hl' : ''}"><td><b>${esc(it.name)}</b><br><span class="dim" style="font-size:.78rem">${esc(CATEGORIES.find((x) => x[0] === it.cat)[1])}${it.ref ? ' · item de referência' : ''}${own ? ` · <span class="cy">${own} no estoque</span>` : ''}</span></td><td><span class="chip ${c.k}">${esc(c.t)}</span>${c.why ? `<br><span class="dim" style="font-size:.76rem">${esc(c.why)}</span>` : ''}</td><td class="n">${cr(it.price)}</td><td class="n">${it.base ? cr(it.base) : '—'}</td><td class="right"><button class="btn sm" data-act="cmp" data-arg="${it.id}">Detalhes</button> <button class="btn sm ${c.k === 'bad' ? 'off' : 'primary'}" data-act="buy" data-arg="${it.id}">Comprar</button></td></tr>`;
  }).join('');
  return `<div class="row"><input type="search" id="shopq" placeholder="Buscar peça ou sintoma (ex.: só dá um clique)" value="${esc(SH.q)}" style="flex:1" aria-label="Buscar"><span class="mono">Saldo <b class="cy">${cr(st.credits)}</b></span></div>${pre}${SH.path || SH.q ? '' : cats}
    <table class="t" style="margin-top:8px"><tr><th>Peça</th><th>Compatibilidade</th><th class="n">Preço</th><th class="n">Base</th><th></th></tr>${rows || '<tr><td colspan="5" class="dim">Nada encontrado.</td></tr>'}</table>`;
}
async function shopAct(a, e, L) {
  const st = S();
  if (a === 'cat') { SH.cat = e.dataset.arg || null; SH.path = null; L.o.crumb = 'Catálogo do Astra'; L.render(); return; }
  if (a === 'all') { SH.path = null; L.o.crumb = 'Catálogo do Astra'; L.render(); return; }
  if (a === 'guide') { G.ui.guide(e.dataset.arg); return; }
  if (a === 'cmp' || a === 'buy') {
    const it = ITEM[e.dataset.arg]; const c = compatOf(it, SH.path);
    const vars = it.def ? ITEMS.filter((x) => x.def === it.def && x.id !== it.id) : [];
    const svcBase = it.base;
    const blockDef = SH.path ? defectsAt(SH.path).find((d) => d.sev === 'block' && !d.resolved) : Object.values(st.defects).find((d) => !d.resolved && d.sev === 'block' && (it.fits || []).includes(d.slot));
    const canAssist = st.credits < it.price && blockDef && (it.fits || []).includes(blockDef.slot) && !Object.values(st.inst).some((i) => i.item === it.id && i.loc === 'novas');
    const body = `<p><b>${esc(it.name)}</b> · ${cr(it.price)}</p>
      <dl class="kv"><dt>Aplicação</dt><dd>${it.fits?.length ? 'Astra GLS 2.0 1995, ' + esc(it.fits.map((f) => pathName(f)).join(', ')) : it.kit || it.insumo ? 'Insumo de oficina' : 'Item de referência do catálogo'}</dd>
      <dt>Código</dt><dd>${esc(it.code || 'não verificado (simulação)')}</dd><dt>Conteúdo da caixa</dt><dd>${esc(it.box || '—')}</dd>
      <dt>Saldo depois</dt><dd>${cr(st.credits - it.price)}</dd><dt>Recompensa possível</dt><dd>${svcBase ? `base ${cr(svcBase)} + bônus até ${cr(Math.round(4.5 * svcBase))} (total máx. ${cr(Math.round(5.5 * svcBase))}), se houver defeito confirmado` : 'nenhuma: insumo ou referência'}</dd></dl>
      ${c.k === 'bad' ? `<div class="callout"><b>Incompatível.</b> ${esc(c.why)}</div>` : ''}
      ${vars.length ? `<div class="lbl" style="margin-top:8px">Comparar versões</div><table class="t"><tr><th>Versão</th><th>Diferença</th></tr>${vars.map((v) => `<tr><td>${esc(v.name)}</td><td>${esc(v.why || (v.fits?.length ? 'Serve em ' + v.fits.map(pathName).join(', ') : '—'))}</td></tr>`).join('')}</table>` : ''}
      ${canAssist ? `<div class="callout cy">Sem saldo para uma pendência essencial. <b>Recuperar mobilidade</b> fornece a peça vinculada ao caso. Você ainda executa e testa tudo; itens de apoio não rendem créditos nem podem ser revendidos.</div>` : ''}`;
    const L2 = openWin({
      id: 'buy', title: 'Antes de pagar', cls: 'mid', body,
      foot: `<button class="btn" data-act="close">Cancelar</button>${canAssist ? '<button class="btn" data-act="assist">Recuperar mobilidade</button>' : ''}<button class="btn primary ${c.k === 'bad' || st.credits < it.price ? 'off' : ''}" data-act="pay">Comprar por ${cr(it.price)}</button>`,
      onAct: async (b) => {
        if (b === 'pay') {
          if (c.k === 'bad') { G.audio.play('deny'); toast('Peça incompatível: o filtro padrão exclui esta versão.', 'am'); return; }
          const r = buy(it.id); if (!r.ok) { G.audio.play('deny'); toast(r.why, 'am'); return; }
          G.audio.play('cash'); save('compra'); closeWin('buy'); toast(`Comprado: ${esc(it.name)} (${cr(it.price)}). Está em "Novas" no estoque.`, 'money'); flashMoney(); refresh(); refreshWin('shop');
        }
        if (b === 'assist') {
          const r = assistItem(it); if (!r) return;
          save('apoio'); closeWin('buy'); toast(`Apoio: ${esc(it.name)} no estoque, sem cobrança. O serviço não rende créditos.`, ''); refresh(); refreshWin('shop');
        }
      },
      onClose: () => { setTimeout(() => L.win.querySelector(`[data-act=buy][data-arg="${it.id}"]`)?.focus(), 10); },
    });
  }
}
function assistItem(it) {
  const st = S();
  if (it.def) {
    const inst = newInstance(st, it.def, { item: it.id, bare: true, loose: true, cond: 100 });
    inst.loc = 'novas'; inst.meta.price = 0; inst.meta.support = true;
    if (it.def === 'tire') inst.meta = { ...inst.meta, tread: [7.8, 7.9, 7.8], pressure: 0, fresh: true };
  } else { st.consum = st.consum || {}; st.consum[it.id] = (st.consum[it.id] || 0) + 1; }
  st.ledger.push({ id: 'op' + st.opSeq++, t: Date.now(), km: st.car.odometer, kind: 'apoio', amount: 0, ref: it.id, note: it.name + ' (apoio)' });
  for (const d of Object.values(st.defects)) if (!d.resolved && (it.fits || []).includes(d.slot)) { d.supportCase = true; const s = serviceOf(d.id); if (s) s.support = true; }
  return true;
}

// ---------- estoque: novas, em avaliação, separadas
export function openStock() {
  openWin({
    id: 'stock', title: 'Bandeja e estoque', cls: 'wide',
    body: () => {
      const st = S();
      const novas = stockOf('novas'), aval = stockOf('avaliacao'), bancada = stockOf('bancada'), est = stockOf('estacao'), band = stockOf('bandeja'), sep = Object.values(st.inst).filter((i) => ['reuso', 'descarte'].includes(i.loc));
      const nm = (i) => `${esc(i.item !== 'orig' ? ITEM[i.item]?.name || DEFS[i.def].name : DEFS[i.def].name + ' (original)')}${i.meta.origin ? ` <span class="dim">· ${esc(pathName(i.meta.origin))}</span>` : ''}${i.meta.support ? ' <span class="chip">apoio</span>' : ''}`;
      const sec = (t, list, acts) => `<div class="card"><div class="lbl">${t} (${list.length})</div>${list.length ? `<table class="t">${list.map((i) => `<tr><td>${nm(i)}</td><td class="right">${acts(i)}</td></tr>`).join('')}</table>` : '<p class="dim">Vazio.</p>'}</div>`;
      const cons = Object.entries(st.consum || {}).filter(([, n]) => n > 0);
      return `<div class="grid2">
        ${sec('Novas', novas, (i) => (!i.flags.used && !i.meta.support ? `<button class="btn sm" data-act="ret" data-arg="${i.id}">Devolver (${cr(i.meta.price)})</button>` : ''))}
        ${sec('Em avaliação (removidas)', aval, (i) => `<button class="btn sm" data-act="reuse" data-arg="${i.id}">Reutilizável</button> <button class="btn sm" data-act="disc" data-arg="${i.id}">Descarte</button>`)}
        ${sec('Bancada e estação', [...bancada, ...est, ...band], () => '')}
        ${sec('Separadas', sep, (i) => `<span class="chip ${i.loc === 'descarte' ? 'bad' : 'ok'}">${i.loc === 'descarte' ? 'descarte' : 'reutilizável'}</span>`)}
        <div class="card"><div class="lbl">Insumos</div>${cons.length ? `<table class="t">${cons.map(([id, n]) => `<tr><td>${esc(ITEM[id].name)} × ${n}</td><td class="right"><button class="btn sm" data-act="retc" data-arg="${id}">Devolver 1</button></td></tr>`).join('')}</table>` : '<p class="dim">Nenhum.</p>'}</div>
      </div><p class="dim" style="font-size:.82rem">A compra vai para "Novas"; a remoção vai para "Em avaliação". Devolver peça nova sem uso restitui a compra uma vez.</p>`;
    },
    onAct: (a, e, L) => {
      const st = S(), i = st.inst[e.dataset.arg];
      if (a === 'ret') { if (returnItem(i)) { G.audio.play('cash'); toast('Peça devolvida. Valor restituído.', 'money'); flashMoney(); } }
      if (a === 'retc') { if (returnItem(e.dataset.arg)) { G.audio.play('cash'); flashMoney(); } }
      if (a === 'reuse') { i.loc = 'reuso'; G.audio.play('tick'); }
      if (a === 'disc') { i.loc = 'descarte'; G.audio.play('clunk'); toast('Peça separada para descarte correto.', ''); }
      save('estoque'); L.render(); refresh();
    },
  });
}

// ---------- gaveta de ferramentas
export function openTools(suggest = null) {
  const ws = G.ws;
  openWin({
    id: 'tools', title: 'Gaveta de ferramentas', cls: 'wide', crumb: suggest && S().assist === 'guiada' ? 'Sugestão: ' + (TOOL[suggest]?.name || '') : '',
    body: () => {
      let h = '';
      if (ws.tool === 'torq') h += `<div class="callout cy"><b>Torquímetro:</b> escolha a ponta ou o soquete encaixado. <div class="acts">${TOOLS.filter((t) => t.fam === 'Fixação' && t.id !== 'torq').map((t) => `<button class="btn sm ${ws.bit === t.id ? 'sel' : ''}" data-act="bit" data-arg="${t.id}">${esc(t.size)}</button>`).join('')}</div></div>`;
      for (const f of FAMILIES) {
        const list = TOOLS.filter((t) => t.fam === f);
        h += `<div class="lbl" style="margin-top:10px">${f}</div><div class="grid3 toolgrid">${list.map((t) => {
          const on = t.ppe ? ws.ppe[t.id] : ws.tool === t.id;
          return `<button class="card" data-act="${t.ppe ? 'ppe' : 'pick'}" data-arg="${t.id}" style="text-align:left;cursor:pointer;color:var(--ink);border-color:${on ? 'var(--cyan)' : suggest === t.id ? 'var(--amber)' : 'var(--line)'}"><div class="row">${toolIcon(t.id, 32)}<div><b>${esc(t.name)}</b><br><span class="mono dim" style="font-size:.72rem">${esc(t.size)}</span></div></div><p class="dim" style="font-size:.78rem;margin:6px 0 0">${esc(t.use)}</p>${t.ppe ? `<span class="chip ${on ? 'ok' : ''}">${on ? 'em uso' : 'guardado'}</span>` : on ? '<span class="chip cy">na mão</span>' : ''}</button>`;
        }).join('')}</div>`;
      }
      return h;
    },
    onAct: (a, e, L) => {
      const id = e.dataset.arg;
      if (a === 'ppe') { ws.ppe[id] = !ws.ppe[id]; G.audio.play('tick'); L.render(); refresh(); return; }
      if (a === 'bit') { ws.bit = id; G.audio.play('seat'); closeWin('tools'); refresh(); return; }
      if (a === 'pick') {
        const t = TOOL[id];
        if (t.fit.startsWith('station:')) { closeWin('tools'); const s = t.fit.slice(8); if (s === 'tires') ws.goStation('tires'); else if (s === 'beam') G.ui.aim(ws.sel?.path?.startsWith('headlight') ? ws.sel.path : 'headlight_R'); else if (s === 'align') G.ui.toe('wheel_FL'); return; }
        if (id === 'elevador') { closeWin('tools'); ws.tool = null; ws.goStation(ws.sel?.path?.startsWith('wheel') ? ws.sel.path.split('/')[0] : 'wheel_FR'); ws.setMode('lift'); return; }
        ws.tool = id; G.audio.play('seat');
        if (id === 'torq') { L.render(); refresh(); return; }
        if (id === 'multimetro' && ws.sel?.path === 'battery') { closeWin('tools'); ws.setMode('meter'); G.ui.meterOpen(); refresh(); return; }
        if (G.settings.workshop.keepTool || true) closeWin('tools');
        refresh();
      }
    },
  });
}

// ---------- ficha do carro (estado conhecido pelo jogador)
export function openSheet() {
  const st = S();
  openWin({
    id: 'sheet', title: 'Ficha do Astra', crumb: 'GLS 2.0 MPFI 1995 · placa OFC-1995', cls: 'wide',
    body: () => {
      const f = st.car.fluids, pre = prexit();
      const known = Object.values(st.defects).filter((d) => d.known || d.symptomShown);
      const lastM = st.measures.slice(-12).reverse();
      return `<div class="grid3">
        <div class="card"><div class="lbl">Rodagem</div><div class="big-num">${fmt(st.car.odometer, 1)} km</div><span class="dim">Recorde: ${fmt(st.records.best, 1)} km</span></div>
        <div class="card"><div class="lbl">Saldo</div><div class="big-num">${cr(st.credits)}</div><span class="dim">${st.ledger.length} operações registradas</span></div>
        <div class="card"><div class="lbl">Saída</div><div class="big-num ${pre.ok ? 'ok' : 'warn'}">${pre.ok ? 'liberada' : pre.total + ' pend.'}</div><span class="dim">Botão "Ir à rodovia"</span></div></div>
        <div class="grid2" style="margin-top:10px"><div class="card"><div class="lbl">Reservas (marcadores do painel)</div>
          ${[['Gasolina', f.fuel], ['Óleo (nível)', f.oilLevel], ['Arrefecimento', f.coolant], ['Temperatura', f.temp]].map(([n, v]) => `<div class="row"><span style="width:130px">${n}</span><div class="bar ${v < 15 ? 'bad' : ''}" style="flex:1"><i style="width:${Math.min(100, v)}%"></i></div><span class="mono" style="width:30px;text-align:right">${Math.round(v)}</span></div>`).join('')}</div>
        <div class="card"><div class="lbl">Defeitos e sintomas conhecidos</div>${known.length ? known.map((d) => `<p style="margin:4px 0"><span class="chip ${d.resolved ? 'ok' : d.sev === 'block' ? 'bad' : 'warn'}">${d.resolved ? 'resolvido' : d.sev === 'block' ? 'impede saída' : d.sev === 'func' ? 'funcionamento' : 'acabamento'}</span> ${esc(d.known ? d.label : d.symptom)} <span class="dim">· ${esc(d.cause)}${d.km ? ', ' + fmt(d.km, 1) + ' km' : ''}</span></p>`).join('') : '<p class="dim">Nada registrado.</p>'}</div></div>
        <div class="card" style="margin-top:10px"><div class="lbl">Últimas leituras</div>${lastM.length ? `<table class="t"><tr><th>Leitura</th><th class="n">Valor</th><th>Condição</th></tr>${lastM.map((m) => `<tr><td>${esc(m.label)}</td><td class="n">${esc(m.txt)}</td><td>${esc(m.cond || '')}</td></tr>`).join('')}</table>` : '<p class="dim">Nenhuma.</p>'}</div>
        <div class="card" style="margin-top:10px"><div class="lbl">Linha de custos</div><table class="t"><tr><th>Operação</th><th class="n">Valor</th></tr>${st.ledger.slice(-14).reverse().map((o) => `<tr><td>${esc(o.kind)} · ${esc(o.note || '')}</td><td class="n ${o.amount >= 0 ? 'ok' : 'bad'}">${o.amount >= 0 ? '+' : '−'}${cr(Math.abs(o.amount))}</td></tr>`).join('')}</table></div>`;
    },
  });
}
