// Menu e fluxo de telas (seção 04), configurações (seção 41), dados e navegador (seção 42), arquivo do Astra (seção 38).
import { G } from '../ctx.js';
import { DEFAULTS, KEY_LABELS, saveSettings, applySettings, resetGroup, keyConflicts } from '../settings.js';
import { slotMeta, hasSlot, lastSlot, load, deleteSlot, exportSlot, importSlot } from '../state.js';
import { SKILLS, LEVELS } from '../workshop/learning.js';
import { openWin, closeWin, confirmDlg, toast, refreshWin } from './layers.js';
import { esc, fmt, cr, dateBR, $, store } from '../util.js';

export function showMenu() {
  const hud = $('#hud');
  const last = lastSlot();
  const meta = last != null && hasSlot(last) ? slotMeta(last) : null;
  hud.innerHTML = `<div class="menu">
    <h1 class="logo">OFICINA <em>95</em></h1>
    <p class="sub">Astra GLS 2.0 MPFI 1995 · até onde vai o seu Astra?</p>
    ${meta ? `<button class="btn primary" data-act="continue">Continuar: ${esc(meta.location === 'viagem pausada' ? 'viagem pausada' : 'oficina')} · ${cr(meta.credits)}</button><p class="resume">Espaço ${last + 1} · ${fmt(meta.km || 0, 1)} km rodados · gravado em ${esc(dateBR(meta.savedAt))}</p>` : ''}
    <button class="btn ${meta ? '' : 'primary'}" data-act="new">Novo jogo</button>
    <button class="btn" data-act="guide">Guia de Manutenção</button>
    <button class="btn" data-act="archive">Arquivo do Astra</button>
    <button class="btn" data-act="settings">Configurações</button>
    <button class="btn" data-act="credits">Créditos</button>
  </div><div class="vers">GDD 1.0 · protótipo jogável</div>`;
  hud.onclick = (e) => {
    const a = e.target.closest('[data-act]'); if (!a) return; G.audio.play('click');
    const k = a.dataset.act;
    if (k === 'continue') G.ui.startGame(last, null);
    if (k === 'new') openSlots();
    if (k === 'guide') G.ui.guide();
    if (k === 'archive') openArchive();
    if (k === 'settings') openSettings();
    if (k === 'credits') openCredits();
  };
  setTimeout(() => hud.querySelector('.btn.primary')?.focus(), 50);
}

// ---------- três espaços locais
export function openSlots() {
  let assist = 'guiada', tut = true;
  const first = !store('oficina95.notice');
  openWin({
    id: 'slots', title: 'Novo jogo', crumb: 'Três espaços locais', cls: 'wide',
    body: () => `${first ? '<div class="callout am">A partida fica gravada neste navegador. Apagar os dados do site pode remover o progresso: use Configurações › Dados para exportar uma cópia.</div>' : ''}
      <div class="row" style="margin-bottom:10px"><span>Dicas:</span>${[['guiada', 'Guiada'], ['orientada', 'Orientada'], ['independente', 'Independente']].map(([k, n]) => `<button class="btn sm ${assist === k ? 'sel' : ''}" data-act="assist" data-arg="${k}">${n}</button>`).join('')}<span class="dim" style="font-size:.8rem">Pode ser trocado em qualquer etapa.</span></div>
      <div class="row" style="margin-bottom:10px"><span>Tutorial:</span><button class="btn sm ${tut ? 'sel' : ''}" data-act="tut" aria-pressed="${tut}">${tut ? '✓ Passo a passo ligado' : 'Desligado'}</button><span class="dim" style="font-size:.8rem">Mostra onde tocar em cada etapa. Recomendado na primeira partida.</span></div>
      <div class="slots">${[0, 1, 2].map((i) => { const m = hasSlot(i) ? slotMeta(i) : null; return `<div class="slot"><div class="thumb" style="${m?.thumb ? `background-image:url(${m.thumb})` : ''}">${m?.thumb ? '' : m ? 'sem miniatura' : 'vazio'}</div><div class="info"><b>Espaço ${i + 1}</b>${m ? `<span>${fmt(m.km || 0, 1)} km · recorde ${fmt(m.best || 0, 1)} km</span><span>${cr(m.credits)} · ${esc(m.location || 'oficina')}</span><span class="dim">${esc(dateBR(m.savedAt))}</span>` : '<span class="dim">Espaço vazio inicia a chegada.</span>'}</div><div class="acts">${m ? `<button class="btn sm" data-act="cont" data-arg="${i}">Continuar</button><button class="btn sm danger" data-act="new" data-arg="${i}">Substituir</button>` : `<button class="btn sm primary" data-act="new" data-arg="${i}">Começar aqui</button>`}</div></div>`; }).join('')}</div>`,
    onAct: async (a, e, L) => {
      if (a === 'assist') { assist = e.dataset.arg; L.render(); return; }
      if (a === 'tut') { tut = !tut; L.render(); return; }
      const i = +e.dataset.arg;
      if (a === 'cont') { closeWin('slots'); G.ui.startGame(i, null); }
      if (a === 'new') {
        if (hasSlot(i) && !(await confirmDlg({ title: 'Substituir o espaço ' + (i + 1) + '?', text: 'A partida gravada neste espaço será apagada. Exporte antes se quiser guardar uma cópia.', yes: 'Substituir', no: 'Cancelar', danger: true, focusNo: true }))) return;
        store('oficina95.notice', 1);
        closeWin('slots'); G.ui.startGame(i, { assist, tutorial: tut });
      }
    },
  });
}

// ---------- configurações
const GROUPS = [['video', 'Vídeo'], ['audio', 'Áudio'], ['camera', 'Câmera'], ['workshop', 'Oficina'], ['driving', 'Condução'], ['access', 'Acessibilidade'], ['keys', 'Teclas'], ['data', 'Dados']];
export function openSettings(tab = 'video') {
  let T = tab, pendingKey = null, keysDraft = { ...G.settings.keys }, exportTxt = '';
  const s = () => G.settings;
  const rng = (g, k, min, max, step, lab, fmtv = (v) => v) => `<div class="field"><label for="s-${g}-${k}">${lab}: <b class="mono">${fmtv(s()[g][k])}</b></label><input type="range" id="s-${g}-${k}" min="${min}" max="${max}" step="${step}" value="${s()[g][k]}" data-g="${g}" data-k="${k}"></div>`;
  const chk = (g, k, lab) => `<label class="row" style="margin:6px 0"><input type="checkbox" id="s-${g}-${k}" data-g="${g}" data-k="${k}" ${s()[g][k] ? 'checked' : ''}> ${lab}</label>`;
  const sel = (g, k, lab, opts) => `<div class="field"><label for="s-${g}-${k}">${lab}</label><select id="s-${g}-${k}" data-g="${g}" data-k="${k}">${opts.map(([v, n]) => `<option value="${v}" ${String(s()[g][k]) === String(v) ? 'selected' : ''}>${n}</option>`).join('')}</select></div>`;
  const pct = (v) => Math.round(v * 100) + '%';
  const body = () => {
    let h = `<div class="tabs">${GROUPS.map(([k, n]) => `<button class="tab ${T === k ? 'on' : ''}" data-act="tab" data-arg="${k}">${n}</button>`).join('')}</div>`;
    if (T === 'video') h += rng('video', 'pixel', 1, 6, 1, 'Tamanho do pixel', (v) => v + '×') + chk('video', 'shadows', 'Sombras') + chk('video', 'reflections', 'Reflexos') + chk('video', 'particles', 'Partículas') + sel('video', 'fps', 'Limite de quadros por segundo', [[60, '60'], [30, '30']]) + chk('video', 'light', 'Modo leve (30 qps, pixel maior, sem sombras)') + `<button class="btn sm" data-act="fs">Tela cheia</button><p class="dim" style="font-size:.8rem">A prévia aparece ao fundo, com o Astra. Fontes, valores e números ficam sempre na resolução da tela.</p>`;
    if (T === 'audio') h += ['master:Geral', 'engine:Motor', 'tools:Ferramentas', 'ambient:Ambiente', 'music:Música', 'alerts:Alertas'].map((x) => { const [k, n] = x.split(':'); return rng('audio', k, 0, 1, 0.05, n, pct); }).join('') + chk('audio', 'captions', 'Legendas de eventos sonoros') + `<div class="acts"><button class="btn sm" data-act="snd" data-arg="ratchet">Ouvir catraca</button><button class="btn sm" data-act="snd" data-arg="relay">Ouvir clique do relé</button><button class="btn sm" data-act="snd" data-arg="doorScrape">Ouvir porta raspando</button><button class="btn sm" data-act="snd" data-arg="crashMetal">Ouvir batida</button></div>`;
    if (T === 'camera') h += rng('camera', 'sens', 0.3, 2.5, 0.1, 'Sensibilidade') + chk('camera', 'invertY', 'Inverter eixo vertical') + rng('camera', 'zoom', 0.3, 2.5, 0.1, 'Velocidade de aproximação') + chk('camera', 'instant', 'Transições instantâneas') + rng('camera', 'shake', 0, 1, 0.1, 'Intensidade de vibração', pct) + rng('camera', 'fov', 55, 90, 1, 'Campo de visão na direção', (v) => v + '°');
    if (T === 'workshop') h += sel('workshop', 'assist', 'Assistência', [['guiada', 'Guiada: nomes, motivo, ferramenta sugerida'], ['orientada', 'Orientada: sintoma, objetivo e dicas em três níveis'], ['independente', 'Independente: instrumentos e documentação']]) + sel('workshop', 'rotate', 'Giro de fixadores', [['arrasto', 'Arrastar em arco'], ['botao', 'Segurar botão']]) + chk('workshop', 'keepTool', 'Manter a ferramenta na mão') + chk('workshop', 'fixProbe', 'Fixar a ponta vermelha e mover a preta');
    if (T === 'driving') h += sel('driving', 'gearbox', 'Câmbio', [['auto', 'Assistido'], ['manual', 'Manual (Q reduz, E sobe)']]) + rng('driving', 'steer', 0.4, 2, 0.1, 'Sensibilidade da direção') + sel('driving', 'cam', 'Câmera padrão', [['perseguicao', 'Perseguição'], ['painel', 'Painel']]) + sel('driving', 'touch', 'Botões de toque na rodovia', [['auto', 'Automático (tela de toque)'], ['on', 'Sempre'], ['off', 'Nunca']]) + rng('driving', 'practiceTraffic', 0.3, 1.5, 0.1, 'Intensidade do tráfego em prática', pct) + '<p class="dim" style="font-size:.8rem">O recorde principal usa o tráfego padrão.</p>';
    if (T === 'access') h += rng('access', 'text', 100, 175, 5, 'Tamanho do texto', (v) => v + '%') + chk('access', 'contrast', 'Alto contraste') + chk('access', 'patterns', 'Padrões além da cor (✓ ! ▲)') + chk('access', 'reduceMotion', 'Menos movimento') + chk('access', 'noFlash', 'Sem flashes') + chk('access', 'bigTargets', 'Áreas de clique ampliadas');
    if (T === 'keys') { const conf = keyConflicts(keysDraft); h += `<table class="t"><tr><th>Ação</th><th>Tecla</th><th></th></tr>${Object.entries(KEY_LABELS).map(([k, n]) => `<tr><td>${n}</td><td><kbd>${esc((pendingKey === k ? '…' : keysDraft[k]).toUpperCase())}</kbd></td><td class="right"><button class="btn sm" data-act="rekey" data-arg="${k}">${pendingKey === k ? 'Pressione uma tecla' : 'Alterar'}</button></td></tr>`).join('')}</table>${conf.length ? `<p class="why bad">Conflito: ${conf.map((c) => `${KEY_LABELS[c[0]]} e ${KEY_LABELS[c[1]]} usam ${c[2].toUpperCase()}`).join('; ')}. Resolva antes de salvar.</p>` : ''}<div class="acts"><button class="btn sm primary ${conf.length ? 'off' : ''}" data-act="savekeys">Salvar teclas</button></div><p class="dim" style="font-size:.8rem">Tab percorre os elementos, Enter confirma, Esc recua ou pausa. Na rodovia, as setas controlam o carro.</p>`; }
    if (T === 'data') h += `<p>Partidas gravadas neste navegador. Exportar gera um texto para copiar e continuar em outro computador.</p><table class="t">${[0, 1, 2].map((i) => { const m = hasSlot(i) ? slotMeta(i) : null; return `<tr><td>Espaço ${i + 1}</td><td>${m ? `${fmt(m.km || 0, 1)} km · ${cr(m.credits)} · ${esc(dateBR(m.savedAt))}` : '<span class="dim">vazio</span>'}</td><td class="right">${m ? `<button class="btn sm" data-act="exp" data-arg="${i}">Exportar</button> <button class="btn sm danger" data-act="del" data-arg="${i}">Excluir</button>` : ''} <button class="btn sm" data-act="imp" data-arg="${i}">Importar</button></td></tr>`; }).join('')}</table>
      ${exportTxt ? `<div class="field" style="margin-top:10px"><label for="exptxt">Cópia da partida</label><textarea id="exptxt" readonly>${esc(exportTxt)}</textarea><div class="acts"><button class="btn sm primary" data-act="copy">Copiar</button></div></div>` : ''}
      <div class="field" style="margin-top:10px"><label for="imptxt">Importar: cole o texto exportado ou escolha um arquivo</label><textarea id="imptxt" placeholder='{"jogo":"oficina95",...}'></textarea><input type="file" id="impfile" accept=".json,.txt,application/json"></div>`;
    if (T !== 'data' && T !== 'keys') h += `<div class="sep"></div><button class="btn sm" data-act="reset">Restaurar padrões de ${GROUPS.find((g) => g[0] === T)[1].toLowerCase()}</button>`;
    return h;
  };
  const L = openWin({
    id: 'settings', title: 'Configurações', cls: 'mid', clear: true, body,
    onAct: async (a, e) => {
      if (a === 'tab') { T = e.dataset.arg; L.render(); return; }
      if (a === 'reset') { resetGroup(T); L.render(); return; }
      if (a === 'snd') { G.audio.play(e.dataset.arg); return; }
      if (a === 'fs') { try { await document.documentElement.requestFullscreen(); } catch (er) { toast('Tela cheia indisponível neste navegador.', 'am'); } return; }
      if (a === 'rekey') { pendingKey = e.dataset.arg; L.render(); return; }
      if (a === 'savekeys') { if (keyConflicts(keysDraft).length) return; G.settings.keys = { ...keysDraft }; saveSettings(); toast('Teclas salvas.', ''); return; }
      if (a === 'exp') { exportTxt = exportSlot(+e.dataset.arg) || ''; L.render(); return; }
      if (a === 'copy') { try { await navigator.clipboard.writeText(exportTxt); toast('Copiado.', ''); } catch (er) { const t = L.win.querySelector('#exptxt'); t.select(); toast('Selecione e copie o texto (Ctrl+C).', 'am'); } return; }
      if (a === 'del') { const i = +e.dataset.arg; if (await confirmDlg({ title: `Excluir o espaço ${i + 1}?`, text: 'Esta partida será removida deste navegador. A exclusão não pode ser desfeita.', yes: 'Excluir', no: 'Manter', danger: true, focusNo: true })) { deleteSlot(i); toast('Espaço excluído.', ''); L.render(); } return; }
      if (a === 'imp') {
        const i = +e.dataset.arg; const txt = L.win.querySelector('#imptxt').value.trim();
        if (!txt) { toast('Cole o texto exportado ou escolha um arquivo primeiro.', 'am'); return; }
        if (hasSlot(i) && !(await confirmDlg({ title: 'Substituir o espaço ' + (i + 1) + '?', text: 'A partida importada vai ocupar este espaço.', yes: 'Importar', no: 'Cancelar', danger: true, focusNo: true }))) return;
        const err = importSlot(i, txt); if (err) toast(esc(err), 'bad'); else { toast('Partida importada no espaço ' + (i + 1) + '.', ''); L.render(); }
      }
    },
    onInput: (e) => { const el = e.target; if (!el.dataset.g) return; const v = el.type === 'checkbox' ? el.checked : el.type === 'range' ? +el.value : el.value; G.settings[el.dataset.g][el.dataset.k] = isNaN(+v) || typeof v === 'boolean' ? v : +v; saveSettings(); applySettings(); const lab = L.win.querySelector(`label[for="${el.id}"] b`); if (lab && el.type === 'range') lab.textContent = el.dataset.g === 'audio' || el.dataset.k === 'shake' || el.dataset.k === 'practiceTraffic' ? Math.round(v * 100) + '%' : el.dataset.k === 'text' ? v + '%' : el.dataset.k === 'pixel' ? v + '×' : el.dataset.k === 'fov' ? v + '°' : v; if (el.dataset.k === 'assist' && G.state) G.state.assist = v; },
    onChange: (e) => { if (e.target.id === 'impfile' && e.target.files[0]) { const r = new FileReader(); r.onload = () => { L.win.querySelector('#imptxt').value = r.result; }; r.readAsText(e.target.files[0]); } else if (e.target.tagName === 'SELECT' || e.target.type === 'checkbox') L.o.onInput(e); },
  });
  const onKey = (e) => {
    if (!pendingKey) return; if (!document.body.contains(L.win)) { window.removeEventListener('keydown', onKey, true); return; }
    e.preventDefault(); e.stopPropagation();
    if (e.key === 'Escape') { pendingKey = null; L.render(); return; }
    if (e.key.length === 1) { keysDraft[pendingKey] = e.key.toLowerCase(); pendingKey = null; L.render(); }
  };
  window.addEventListener('keydown', onKey, true);
}

export function openCredits() {
  openWin({ id: 'credits', title: 'Créditos', cls: 'narrow', body: `<p><b>Oficina 95</b> — jogo de oficina e rodovia a partir do Documento de Design de Jogo, versão 1.0.</p><p>Arte 3D pixelada, sons e música gerados pelo próprio jogo. Renderização com three.js.</p><div class="callout">Este jogo não é um manual de oficina homologado. Preços em créditos, tempos, torques e índices são de jogo e não são especificações do veículo real. Liberações valem para o desafio virtual; a avaliação profissional fica separada da pontuação.</div><p class="dim">Placa do jogo própria: OFC-1995.</p>` });
}

// ---------- pausa na oficina
export function openPause() {
  if (G.mode === 'highway') return G.hw?.pause();
  openWin({
    id: 'pause', title: 'Pausa', cls: 'narrow',
    body: `<div class="links">${[['resume', 'Retomar'], ['tutorial', 'Tutorial passo a passo'], ['guide', 'Guia de Manutenção'], ['archive', 'Arquivo do Astra'], ['settings', 'Configurações'], ['quit', 'Salvar e sair ao menu']].map(([k, n]) => `<button class="btn ${k === 'resume' ? 'primary' : ''}" data-act="${k}" style="width:100%;margin:3px 0">${n}</button>`).join('')}</div>`,
    onAct: (a) => { closeWin('pause'); if (a === 'tutorial') G.ui.tutorial?.(); if (a === 'guide') G.ui.guide(); if (a === 'archive') openArchive(); if (a === 'settings') openSettings(); if (a === 'quit') G.ui.quitToMenu(); },
  });
}

// ---------- arquivo do Astra
export function openArchive() {
  const st = G.state || (lastSlot() != null ? load(lastSlot()) : null);
  openWin({
    id: 'archive', title: 'Arquivo do Astra', cls: 'wide',
    body: () => {
      if (!st) return '<p class="dim">Nenhuma partida ainda. O arquivo guarda recordes, quilometragem, serviços dominados, ensaios e fotos.</p>';
      const r = st.records, L = st.learning || {};
      const photos = st.photos || {};
      return `<div class="grid3"><div class="card"><div class="lbl">Recorde geral</div><div class="big-num">${fmt(r.best, 1)} km</div><span class="dim">em uma única saída</span></div><div class="card"><div class="lbl">Quilometragem acumulada</div><div class="big-num">${fmt(r.totalKm, 1)} km</div></div><div class="card"><div class="lbl">Marcos</div>${st.flags.restored ? '<span class="chip ok">Restauração completa</span> ' : ''}${st.flags.integrated ? '<span class="chip cy">Projeto integrado</span>' : ''}${!st.flags.restored && !st.flags.integrated ? '<span class="dim">ainda nenhum</span>' : ''}</div></div>
        ${Object.keys(r.byConfig || {}).length ? `<div class="card" style="margin-top:10px"><div class="lbl">Melhor distância por configuração</div><table class="t">${Object.entries(r.byConfig).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="n">${fmt(v, 1)} km</td></tr>`).join('')}</table></div>` : ''}
        <div class="grid2" style="margin-top:10px"><div class="card"><div class="lbl">A foto do portão</div><div class="grid2">${photos.first ? `<figure style="margin:0"><img src="${photos.first}" alt="Primeiro dia" style="width:100%;image-rendering:pixelated;border-radius:6px"><figcaption class="dim" style="font-size:.75rem">Primeiro dia</figcaption></figure>` : '<p class="dim">—</p>'}${photos.restored ? `<figure style="margin:0"><img src="${photos.restored}" alt="Restaurado" style="width:100%;image-rendering:pixelated;border-radius:6px"><figcaption class="dim" style="font-size:.75rem">Depois da restauração</figcaption></figure>` : '<p class="dim">Recupere todos os sistemas e conclua os testes de aparência e segurança para refazer a foto no mesmo ângulo.</p>'}</div></div>
        <div class="card"><div class="lbl">Caderno do proprietário</div><table class="t">${Object.entries(SKILLS).map(([k, n]) => { const lv = L[k]?.level || 0; return `<tr><td>${esc(n)}</td><td><span class="chip ${lv >= 4 ? 'ok' : lv >= 2 ? 'cy' : lv ? 'warn' : ''}">${LEVELS[lv]}</span></td></tr>`; }).join('')}</table><p class="dim" style="font-size:.78rem">O registro representa prática virtual e não certifica aptidão profissional.</p></div></div>
        <div class="card" style="margin-top:10px"><div class="lbl">Viagens</div>${st.trips.length ? `<table class="t"><tr><th>Data</th><th class="n">Distância</th><th>Fim</th><th>Configuração</th></tr>${st.trips.slice(-12).reverse().map((t) => `<tr><td>${esc(dateBR(t.t))}</td><td class="n">${fmt(t.dist, 1)} km</td><td>${esc(t.end)}</td><td>${esc(t.config)}</td></tr>`).join('')}</table>` : '<p class="dim">Nenhuma viagem ainda.</p>'}</div>
        ${(r.dyno || []).length ? `<div class="card" style="margin-top:10px"><div class="lbl">Ensaios de dinamômetro</div><table class="t"><tr><th>Ensaio</th><th class="n">Resposta</th><th class="n">Consumo</th><th class="n">Estabilidade</th></tr>${r.dyno.slice(-10).map((d) => `<tr><td>${esc(d.name)}</td><td class="n">${d.resp}</td><td class="n">${d.cons}</td><td class="n">${d.stab}</td></tr>`).join('')}</table></div>` : ''}`;
    },
  });
}
