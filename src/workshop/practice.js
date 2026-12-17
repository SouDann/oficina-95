// Praticar (seção 07): cópia descartável numa bancada virtual. Não gasta nem paga créditos e não altera o Astra.
// E01 (seção 17): o farol direito acende mais fraco; descobrir onde a tensão se perde. A segunda tentativa muda a causa.
import { G } from '../ctx.js';
import { openWin, closeWin, toast } from '../screens/layers.js';
import { esc, fmt, rng, clamp } from '../util.js';
import { learnPractice } from './learning.js';
import { balanceUI } from './stations.js';
import { alignPoints } from './checks.js';

export function initPractice() { G.ui.practice = practice; }
function practice(id) {
  if (id === 'E01') return e01();
  if (id === 'porta') return alignPractice();
  if (id === 'balanceamento') { const r = rng(Date.now() & 0xffff); return balanceUI(null, { meta: { imb: { i: [Math.round(r.range(15, 45)), Math.round(r.range(0, 359))], o: [Math.round(r.range(10, 35)), Math.round(r.range(0, 359))] }, weights: [] } }); }
}

// ---------- E01: queda de tensão na bancada didática
const NODES = {
  'F+': [40, 60, 'Fonte +'], 'F-': [40, 300, 'Fonte −'],
  LA: [200, 110, 'Entrada farol E'], LB: [200, 250, 'Saída farol E'],
  RS1: [330, 60, 'Fusível'], RS2: [420, 60, 'Conector alimentação'], RA: [470, 110, 'Entrada farol D'], RB: [470, 250, 'Saída farol D'],
  RR1: [420, 300, 'Conector retorno'], RR2: [330, 300, 'Terminal na massa'],
};
function potentials(v, fixed, moving) {
  const P = { 'F+': 12.6, 'F-': 0, LA: 12.4, LB: 0.1 };
  let sup = [0.05, 0.05, 0.10], ret = [0.04, 0.03, 0.03]; // F+→RS1, RS1→RS2, RS2→RA ; RB→RR1, RR1→RR2, RR2→F-
  if (!fixed) {
    if (v === 'ret') ret = [0.05, 0.05, 1.70];
    if (v === 'ali') sup = [0.05, 1.75, 0.10];
    if (v === 'int' && moving && Math.random() < 0.6) ret = [0.04, 2.4, 0.03];
  }
  P.RS1 = 12.6 - sup[0]; P.RS2 = P.RS1 - sup[1]; P.RA = P.RS2 - sup[2];
  P.RR2 = ret[2]; P.RR1 = P.RR2 + ret[1]; P.RB = P.RR1 + ret[0];
  return P;
}
function e01(variant = 'ret') {
  const S = { v: variant, red: null, black: null, active: 'red', fn: 'vdc', hyp: {}, rec: [], on: true, fixed: false, moving: false, bulbSwapped: false, isolated: false, repairedAt: null, done: false };
  const segs = { 'F+|RS1': 'fio da fonte ao fusível', 'RS1|RS2': 'conector de alimentação', 'RS2|RA': 'ramal até o farol', 'RB|RR1': 'ramal de retorno', 'RR1|RR2': 'conector de retorno', 'RR2|F-': 'terminal de massa' };
  const bad = { ret: 'RR2|F-', ali: 'RS1|RS2', int: 'RR1|RR2' };
  const read = () => {
    if (!S.on || !S.red || !S.black) return null;
    if (S.fn === 'ohm') return 'BLOQ';
    const P = potentials(S.v, S.fixed, S.moving); return P[S.red] - P[S.black];
  };
  const L = openWin({
    id: 'e01', title: 'Bancada E01 — queda de tensão', crumb: `Praticar · cópia descartável · ${S.v === 'ret' ? 'tentativa 1' : S.v === 'ali' ? 'tentativa 2' : 'tentativa 3'}`, cls: 'wide',
    body: () => {
      const P = potentials(S.v, S.fixed, S.moving), r = read();
      const bright = (vl) => clamp((vl / 12.3) ** 2, 0, 1);
      const vL = S.on ? P.LA - P.LB : 0, vR = S.on ? P.RA - P.RB : 0;
      const node = (id) => { const [x, y, n] = NODES[id]; const sel = S.red === id ? '#ff5b68' : S.black === id ? '#e8eef3' : '#f2c14e'; return `<g data-act="node" data-arg="${id}" style="cursor:pointer"><circle cx="${x}" cy="${y}" r="11" fill="${sel}" stroke="#06231e" stroke-width="2"/><text x="${x}" y="${y + 26}" fill="#93abbd" font-size="10" text-anchor="middle" font-family="JetBrains Mono">${esc(id)}</text></g>`; };
      const wire = (a, b) => `<line x1="${NODES[a][0]}" y1="${NODES[a][1]}" x2="${NODES[b][0]}" y2="${NODES[b][1]}" stroke="#5a6f80" stroke-width="4"/>`;
      const svg = `<svg viewBox="0 0 560 340" width="100%" style="max-width:640px;display:block;margin:0 auto;background:#0a141d;border-radius:8px">
        ${wire('F+', 'RS1')}${wire('RS1', 'RS2')}${wire('RS2', 'RA')}${wire('RB', 'RR1')}${wire('RR1', 'RR2')}${wire('RR2', 'F-')}<line x1="40" y1="60" x2="200" y2="110" stroke="#5a6f80" stroke-width="4"/><line x1="200" y1="250" x2="40" y2="300" stroke="#5a6f80" stroke-width="4"/>
        <rect x="18" y="160" width="44" height="60" rx="6" fill="#25303a" stroke="#3fe0c5"/><text x="40" y="195" fill="#3fe0c5" font-size="11" text-anchor="middle" font-family="JetBrains Mono">${S.on ? '12,6V' : 'OFF'}</text>
        <rect x="180" y="150" width="40" height="60" rx="8" fill="rgba(255,240,190,${bright(vL)})" stroke="#e8eef3"/><text x="200" y="230" fill="#e8eef3" font-size="10" text-anchor="middle">esquerdo</text>
        <rect x="450" y="150" width="40" height="60" rx="8" fill="rgba(255,240,190,${bright(vR)})" stroke="#e8eef3"/><text x="470" y="230" fill="#e8eef3" font-size="10" text-anchor="middle">direito</text>
        <line x1="200" y1="110" x2="200" y2="150" stroke="#5a6f80" stroke-width="4"/><line x1="200" y1="210" x2="200" y2="250" stroke="#5a6f80" stroke-width="4"/><line x1="470" y1="110" x2="470" y2="150" stroke="#5a6f80" stroke-width="4"/><line x1="470" y1="210" x2="470" y2="250" stroke="#5a6f80" stroke-width="4"/>
        ${Object.keys(NODES).map(node).join('')}</svg>`;
      const steps = [
        ['Acionar os dois faróis e registrar as hipóteses.', Object.keys(S.hyp).length >= 3],
        ['Multímetro em tensão contínua.', S.fn === 'vdc' && S.rec.length > 0],
        ['Medir alimentação, lâmpada e retorno nos dois ramos.', ['L', 'R'].every((s) => ['sup', 'lamp', 'ret'].every((k) => S.rec.some((x) => x.k === s + k)))],
        ['Localizar a perda por segmentos.', S.rec.some((x) => x.seg === bad[S.v])],
        ['Isolar, recuperar a conexão e repetir o teste.', S.done],
      ];
      return `<div class="grid2" style="grid-template-columns:minmax(0,1.6fr) minmax(0,1fr)"><div>${svg}
        <div class="row" style="margin-top:6px"><button class="btn sm ${S.active === 'red' ? 'sel' : ''}" data-act="act" data-arg="red">Ponta vermelha</button><button class="btn sm ${S.active === 'black' ? 'sel' : ''}" data-act="act" data-arg="black">Ponta preta</button><span class="sp"></span><button class="btn sm ${S.moving ? 'sel' : ''}" data-act="move">Movimentar ramal</button><button class="btn sm" data-act="power">${S.on ? 'Desligar fonte (isolar)' : 'Ligar fonte'}</button></div></div>
        <div><div class="meter" style="position:static;width:auto"><div class="lcd">${r === 'BLOQ' ? 'BLOQ' : r == null ? '— —' : fmt(r, 2)}<small>${S.fn === 'vdc' ? 'V⎓' : 'Ω'}</small></div><div class="modes"><button class="${S.fn === 'vdc' ? 'on' : ''}" data-act="fn" data-arg="vdc">V⎓</button><button class="${S.fn === 'ohm' ? 'on' : ''}" data-act="fn" data-arg="ohm">Ω</button><button data-act="rec">REG</button></div></div>
        <p class="dim" style="font-size:.8rem">Vermelha: <b>${esc(S.red || '—')}</b> · Preta: <b>${esc(S.black || '—')}</b></p>
        <div class="lbl">Hipóteses</div><div class="acts">${['lâmpada', 'alimentação', 'retorno à massa'].map((h) => `<button class="btn sm ${S.hyp[h] ? 'sel' : ''}" data-act="hyp" data-arg="${h}">${h}</button>`).join('')}</div>
        <div class="lbl">Ações</div><div class="acts"><button class="btn sm" data-act="bulb">Trocar a lâmpada direita</button><button class="btn sm" data-act="repair">Recuperar conexão (crimpar)</button></div>
        ${steps.map(([t, ok], i) => `<div class="step ${ok ? 'done' : ''}"><span class="sn">${String(i + 1).padStart(2, '0')}</span><p>${esc(t)}</p></div>`).join('')}
        </div></div>
        <table class="t" style="margin-top:8px"><tr><th>Leitura registrada</th><th class="n">Volts</th></tr>${S.rec.slice(-8).reverse().map((x) => `<tr><td>${esc(x.label)}</td><td class="n">${fmt(x.v, 2)}</td></tr>`).join('') || '<tr><td colspan="2" class="dim">Nenhuma. Ponha as pontas em dois pontos e registre (REG).</td></tr>'}</table>
        ${S.done ? `<div class="callout cy"><b>Comprovado.</b> ${S.v === 'ali' ? 'A perda estava na alimentação: o conector resistivo.' : S.v === 'int' ? 'O terminal recuado interrompia com o ramal em movimento.' : 'A lâmpada direita recuperou 1,70 V quando a perda no retorno diminuiu o mesmo valor.'} <button class="btn sm primary" data-act="next">Nova cópia: mesma queixa, outra causa</button></div>` : ''}`;
    },
    onAct: (a, e) => {
      if (a === 'node') { S[S.active] = e.dataset.arg; if (S.active === 'red' && !S.black) S.active = 'black'; G.audio.play('tick'); }
      if (a === 'act') S.active = e.dataset.arg;
      if (a === 'fn') { S.fn = e.dataset.arg; if (S.fn === 'ohm' && S.on) { G.audio.play('deny'); toast('Resistência exige o trecho desenergizado: desligue a fonte (isolar) antes.', 'bad'); S.fn = 'vdc'; } }
      if (a === 'hyp') S.hyp[e.dataset.arg] = !S.hyp[e.dataset.arg];
      if (a === 'move') S.moving = !S.moving;
      if (a === 'power') { S.on = !S.on; if (!S.on) S.isolated = true; G.audio.play('connector'); }
      if (a === 'rec') {
        const v = read(); if (v == null || v === 'BLOQ') { toast('Pontas e fonte ligadas para registrar.', 'am'); return; }
        const pair = S.red + '|' + S.black, k = { 'F+|LA': 'Lsup', 'LA|LB': 'Llamp', 'LB|F-': 'Lret', 'F+|RA': 'Rsup', 'RA|RB': 'Rlamp', 'RB|F-': 'Rret' }[pair];
        const seg = segs[pair] ? pair : null;
        S.rec.push({ k, seg, v, label: `${NODES[S.red][2]} → ${NODES[S.black][2]}${S.moving ? ' (ramal em movimento)' : ''}` }); G.audio.play('beep');
      }
      if (a === 'bulb') { S.bulbSwapped = true; G.audio.play('clunk'); toast('Lâmpada trocada. O farol direito continua fraco: a perda persiste e a troca inútil não rende nada.', 'am', 6000); }
      if (a === 'repair') {
        if (S.on) { G.audio.play('deny'); toast('Cumpra o isolamento da bancada: desligue a fonte antes de mexer na conexão.', 'bad'); return; }
        if (G.ws && G.ws.tool !== 'crimpador') { G.audio.play('deny'); toast('Escolha o crimpador (T) para recuperar o terminal pelo método da ficha.', 'am'); return; }
        if (!S.rec.some((x) => x.seg === bad[S.v]) && S.v !== 'int') { toast('Localize o trecho com maior diferença antes de reparar: verifique a hipótese.', 'am'); return; }
        S.fixed = true; S.repairedAt = S.rec.length; G.audio.play('seat'); toast('Conexão recuperada e proteções restabelecidas. Ligue a fonte e repita as medições.', '');
      }
      if (a === 'next') { closeWin('e01'); return e01(S.v === 'ret' ? 'ali' : S.v === 'ali' ? 'int' : 'ret'); }
      if (S.fixed && S.on && !S.done) {
        const after = S.rec.slice(S.repairedAt || 0);
        if (after.some((x) => x.k === 'Rlamp' && x.v > 12.2) && (S.v !== 'int' || after.some((x) => x.k === 'Rlamp' && x.label.includes('movimento')))) { S.done = true; G.audio.play('approved'); learnPractice('queda', true, 'E01:' + S.v); }
      }
      L.render();
    },
  });
}

// ---------- prática de regulagem de porta (sem tocar no carro principal)
function alignPractice() {
  const r = rng(Date.now() & 0xffff);
  const a = { x: Math.round(r.range(-1.5, 1.5) * 4) / 4, y: Math.round(r.range(-2.5, 2.5) * 4) / 4, f: Math.round(r.range(-1.5, 1.5) * 4) / 4, r: Math.round(r.range(-1.5, 1.5) * 4) / 4 };
  const L = openWin({
    id: 'alignp', title: 'Praticar: regulagem de porta', crumb: 'Bancada virtual · não altera o Astra', cls: 'mid',
    body: () => { const pts = alignPoints(a), sum = pts.reduce((x, p) => x + p.pts, 0); return `<table class="t"><tr><th>Ponto</th><th class="n">Medido</th><th class="n">Pontos</th></tr>${pts.map((p) => `<tr><td>${p.id} · ${esc(p.name)}</td><td class="n">${typeof p.val === 'number' ? fmt(p.val, 2) : esc(p.val)} mm</td><td class="n">${p.pts}/10</td></tr>`).join('')}<tr class="hl"><td colspan="2"><b>Alinhamento</b></td><td class="n"><b>${sum}/40</b></td></tr></table>
      <div class="acts"><button class="btn sm" data-act="x-">◀ frente</button><button class="btn sm" data-act="x+">trás ▶</button><button class="btn sm" data-act="y+">▲ subir</button><button class="btn sm" data-act="y-">▼ descer</button><button class="btn sm" data-act="f-">entrar (frente)</button><button class="btn sm" data-act="f+">sair (frente)</button><button class="btn sm" data-act="r-">batente: entrar</button><button class="btn sm" data-act="r+">batente: sair</button></div>${sum === 40 ? '<div class="callout cy">Quatro pontos em 10. A mesma leitura vale no carro.</div>' : ''}`; },
    onAct: (k) => { const m = { 'x-': ['x', -0.25], 'x+': ['x', 0.25], 'y+': ['y', -0.25], 'y-': ['y', 0.25], 'f-': ['f', -0.25], 'f+': ['f', 0.25], 'r-': ['r', -0.25], 'r+': ['r', 0.25] }[k]; if (!m) return; a[m[0]] = Math.round((a[m[0]] + m[1]) * 100) / 100; G.audio.play('tick'); if (alignPoints(a).reduce((x, p) => x + p.pts, 0) === 40) learnPractice('porta', true, 'alinhamento'); L.render(); },
  });
}
