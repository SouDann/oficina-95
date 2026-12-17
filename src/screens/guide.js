// Guia de Manutenção (seção 05): quatro caminhos de entrada (sintoma, peça, sistema, fundamentos),
// busca com sinônimos, favoritos, últimas páginas e anotações. Abre mesmo sem partida.
import { G } from '../ctx.js';
import { CARDS, CARD, search, currentStep } from '../data/guide.js';
import { SLOTS } from '../data/parts.js';
import { studied } from '../workshop/learning.js';
import { openWin, closeWin } from './layers.js';
import { esc, store } from '../util.js';

const FIELDS = [['aplicacao', '01. Aplicação'], ['problema', '02. Problema'], ['preparacao', '03. Preparação'], ['acesso', '04. Acesso'], ['desmontagem', '05. Desmontagem'], ['inspecao', '06. Inspeção'], ['decisao', '07. Decisão'], ['montagem', '08. Montagem'], ['validacao', '09. Validação'], ['registro', '10. Registro']];
const UI = { entry: 'sintoma', q: '', card: null };
const local = () => store('oficina95.guide') || { fav: [], recent: [], notes: {} };

export function initGuide() { G.ui.guide = openGuide; }
export function openGuide(cardId = null) {
  UI.card = cardId && CARD[cardId] ? cardId : UI.card; UI.q = '';
  if (cardId) openCard(cardId);
  openWin({
    id: 'guide', title: 'Guia de Manutenção', cls: 'wide', body,
    onAct: (a, e, L) => {
      const g = local();
      if (a === 'entry') { UI.entry = e.dataset.arg; UI.q = ''; }
      if (a === 'card') openCard(e.dataset.arg);
      if (a === 'fav') { const id = e.dataset.arg; g.fav = g.fav.includes(id) ? g.fav.filter((x) => x !== id) : [...g.fav, id]; store('oficina95.guide', g); }
      if (a === 'show') { closeWin('guide'); const c = CARD[e.dataset.arg]; const p = c.parts?.[0]; if (p && G.ws && G.mode === 'workshop') G.ws.select(p === 'door_FL' ? 'door_FL' : p); }
      if (a === 'practice') { closeWin('guide'); G.ui.practice(e.dataset.arg); }
      L.render();
    },
    onInput: (e, L) => {
      if (e.target.id === 'gq') { UI.q = e.target.value; const pos = e.target.selectionStart; L.render(); const i = L.win.querySelector('#gq'); i.focus(); i.setSelectionRange(pos, pos); }
      if (e.target.id === 'gnote') { const g = local(); g.notes[UI.card] = e.target.value; store('oficina95.guide', g); }
    },
    focus: UI.card ? '.gcard h2' : '#gq',
  });
}
function openCard(id) {
  UI.card = id; const g = local(); g.recent = [id, ...g.recent.filter((x) => x !== id)].slice(0, 6); store('oficina95.guide', g);
  const c = CARD[id]; if (G.state && c?.skill) studied(c.skill);
}
function body() {
  const g = local();
  const entries = [['sintoma', 'Sintoma'], ['peca', 'Peça no carro'], ['sistema', 'Sistema ou código'], ['fund', 'Fundamentos']];
  let list;
  if (UI.q) list = search(UI.q);
  else if (UI.entry === 'sintoma') list = CARDS.filter((c) => !c.fund && c.symptoms?.length);
  else if (UI.entry === 'fund') list = CARDS.filter((c) => c.fund);
  else list = CARDS.filter((c) => !c.fund);
  let idx = '';
  if (UI.entry === 'sintoma' && !UI.q) {
    idx = list.map((c) => `<h4>${esc(c.title)}</h4>${c.symptoms.slice(0, 3).map((s) => `<button data-act="card" data-arg="${c.id}" class="${UI.card === c.id ? 'on' : ''}">“${esc(s)}”</button>`).join('')}`).join('');
  } else if (UI.entry === 'peca' && !UI.q) {
    const groups = {}; for (const c of list) for (const p of c.parts || []) { const n = SLOTS[p]?.region || (p === 'engine' ? 'Cofre do motor' : 'Carroceria'); (groups[n] = groups[n] || new Set()).add(c.id); }
    idx = Object.entries(groups).map(([n, ids]) => `<h4>${esc(n)}</h4>${[...ids].map((id) => `<button data-act="card" data-arg="${id}" class="${UI.card === id ? 'on' : ''}">${esc(CARD[id].title)}</button>`).join('')}`).join('') + '<p class="dim" style="font-size:.78rem">Na oficina, selecione a peça e use a aba Guia ou a tecla G.</p>';
  } else if (UI.entry === 'sistema' && !UI.q) {
    const groups = {}; for (const c of list) (groups[c.system] = groups[c.system] || []).push(c);
    idx = Object.entries(groups).map(([n, cs]) => `<h4>${esc(n)}</h4>${cs.map((c) => `<button data-act="card" data-arg="${c.id}" class="${UI.card === c.id ? 'on' : ''}">${esc(c.id)} · ${esc(c.title)}</button>`).join('')}`).join('');
  } else idx = (list.length ? list : []).map((c) => `<button data-act="card" data-arg="${c.id}" class="${UI.card === c.id ? 'on' : ''}">${esc(c.title)}</button>`).join('') || '<p class="dim">Nada encontrado. Tente um termo popular ("só dá um clique") ou técnico ("queda de tensão").</p>';
  const favs = g.fav.length ? `<h4>Favoritos</h4>${g.fav.map((id) => CARD[id] ? `<button data-act="card" data-arg="${id}">★ ${esc(CARD[id].title)}</button>` : '').join('')}` : '';
  const recent = g.recent.length ? `<h4>Últimas páginas</h4>${g.recent.map((id) => CARD[id] ? `<button data-act="card" data-arg="${id}">${esc(CARD[id].title)}</button>` : '').join('')}` : '';
  return `<div class="row" style="margin-bottom:8px"><input type="search" id="gq" placeholder="Buscar: arranque, radiador, massa, “o motor gira mas não pega”…" value="${esc(UI.q)}" style="flex:1" aria-label="Buscar no guia"></div>
    <div class="tabs">${entries.map(([k, n]) => `<button class="tab ${UI.entry === k && !UI.q ? 'on' : ''}" data-act="entry" data-arg="${k}">${n}</button>`).join('')}</div>
    <div class="guide"><nav class="idx">${idx}${favs}${recent}</nav><article class="gcard">${UI.card ? cardHTML(CARD[UI.card], g) : '<p class="dim">Escolha uma entrada. O guia funciona como um manual de bancada: quem não sabe o que é uma bobina pode começar pelo sintoma; quem sabe pode buscar a peça diretamente. Os caminhos chegam ao mesmo procedimento.</p>'}</article></div>`;
}
function cardHTML(c, g) {
  const lab = c.label === 'astra' ? ['lab-a', 'Específico do Astra'] : c.label === 'principio' ? ['lab-p', 'Princípio de oficina'] : ['lab-s', 'Simulação'];
  const cur = G.state ? currentStep(c) : -1;
  return `<div class="row"><span class="chip ${lab[0]}">${lab[1]}</span><span class="mono dim">${esc(c.id)} · ${esc(c.system)}</span><span class="sp"></span><button class="btn sm" data-act="fav" data-arg="${c.id}">${g.fav.includes(c.id) ? '★ Favorito' : '☆ Favoritar'}</button></div>
    <h2 tabindex="-1">${esc(c.title)}</h2>
    ${c.steps?.length ? `<div class="card" style="margin:8px 0"><div class="lbl">Etapas</div><ol>${c.steps.map((s, i) => `<li class="${i === cur ? 'cy' : i < cur || cur < 0 && G.state ? '' : ''}">${i === cur ? '<b>' : ''}${esc(s.t)}${i === cur ? '</b> ← etapa atual' : ''}</li>`).join('')}</ol></div>` : ''}
    ${FIELDS.filter(([k]) => c.fields?.[k]).map(([k, n]) => `<div class="fld"><b>${n}</b><span>${esc(c.fields[k])}</span></div>`).join('')}
    <div class="acts">${c.parts?.length && G.mode === 'workshop' ? `<button class="btn sm" data-act="show" data-arg="${c.id}">Mostrar no Astra</button>` : ''}${c.practice ? `<button class="btn sm primary" data-act="practice" data-arg="${c.practice}">Praticar (cópia descartável)</button>` : ''}</div>
    <div class="field" style="margin-top:10px"><label for="gnote">Anotações (ficam no arquivo local)</label><textarea id="gnote">${esc(g.notes[c.id] || '')}</textarea></div>`;
}
