// Saída e retorno (seções 34, 37 e 38): o portão sobe e a câmera passa para a traseira; na volta,
// a prancha descarrega o Astra e o laudo compara dois enquadramentos idênticos, antes e depois.
import * as THREE from 'three';
import { G } from '../ctx.js';
import { Highway, snapshotWear, configName } from './highway.js';
import { buildHUD, clearHUD, refresh } from '../workshop/panel.js';
import { syncBench } from '../workshop/stations.js';
import { prexit } from '../workshop/checks.js';
import { save, instOf } from '../state.js';
import { SLOTS, PANEL_NAMES } from '../data/parts.js';
import { openWin, closeWin, fade, toast, caption } from '../screens/layers.js';
import { esc, fmt, cr, easeInOut, lerp, nextFrame } from '../util.js';

export function initTrip() { Object.assign(G.ui, { depart, backToWorkshop, resumeTrip, report: openReport, checkRestored }); G.debug.Highway = Highway; }

async function depart() {
  const st = G.state, ws = G.ws;
  if (!prexit().ok) { toast('Ainda há pendências na pré-saída.', 'am'); return; }
  ws.engineStop(); ws.sel = null; ws.mode = null;
  const before = await G.renderer.snapshot(ws.env.scene, G.photoCam, 400, 225);
  clearHUD(); G.mode = 'cutscene';
  ws.cam.go('gate', false, { target: [4, 1, 0], az: Math.PI - 0.12, el: 9, dist: 6.5, dur: 0.9 });
  G.audio.play('gate'); G.audio.engine(true); G.audio.engineSet(900, 0.1);
  const gate = ws.env.gate; const t0 = performance.now();
  while (true) { const k = Math.min(1, (performance.now() - t0) / 1200); gate.position.y = lerp(1.8, 5.2, easeInOut(k)); ws.update(1 / 60); if (k >= 1) break; await nextFrame(); }
  await fade(true);
  gate.position.y = 1.8;
  G.hw = G.hw || new Highway();
  st.lastSessionLedger = st.lastSessionLedger || 0;
  G.hw.start(null);
  G.hw.trip.before = before; G.hw.trip.sessionCosts = st.ledger.slice(st.lastSessionLedger).map((o) => ({ kind: o.kind, amount: o.amount, note: o.note }));
  G.hw.trip.config = configName();
  save('partida');
  await fade(false);
}
async function resumeTrip() {
  const st = G.state; G.hw = G.hw || new Highway();
  clearHUD();
  G.hw.start(st.trip);
  toast(`Viagem retomada em ${fmt(st.trip.dist || 0, 1)} km.`, '');
}
async function backToWorkshop(rep, towed) {
  const st = G.state, ws = G.ws, env = ws.env, car = env.car;
  G.mode = 'cutscene';
  G.renderer.use(env.scene, ws.cam.cam);
  ws.engineStop(); st.car.doors = {}; st.car.hoodOpen = false; st.car.gateOpen = false; st.car.lift = { pads: {}, h: 0, locked: false };
  car.root.position.set(0, 0, 0); car.root.rotation.set(0, 0, 0);
  if (towed) {
    // 5–7 s: descarregamento, apoio no piso e aproximação do primeiro dano
    const tow = env.tow; tow.visible = true; tow.position.set(6.4, 0, 0); tow.userData.bed.rotation.z = 0.14;
    car.root.position.set(3.8, 1.0, 0); car.root.rotation.z = 0.14;
    env.gate.position.y = 5.2;
    ws.cam.go('gate', true, { target: [2.2, 0.8, 0], az: -0.75, el: 12, dist: 7.4 });
    await fade(false);
    let skip = false; const btn = document.createElement('button'); btn.className = 'btn'; btn.textContent = 'Pular cena'; btn.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:40'; btn.onclick = () => { skip = true; }; document.body.appendChild(btn);
    const T = async (dur, fn) => { const t0 = performance.now(); while (!skip) { const k = Math.min(1, (performance.now() - t0) / 1000 / dur); fn(easeInOut(k)); ws.update(1 / 60); if (k >= 1) break; await nextFrame(); } };
    await T(1.4, (k) => { car.root.position.x = lerp(3.8, 0, k); car.root.position.y = lerp(1.0, 0, Math.min(1, k * 1.5)); car.root.rotation.z = lerp(0.14, 0, Math.min(1, k * 1.6)); });
    G.audio.play('platform');
    await T(0.9, (k) => { tow.position.x = lerp(6.4, 16, k); });
    btn.remove(); tow.visible = false; car.root.position.set(0, 0, 0); car.root.rotation.set(0, 0, 0); env.gate.position.y = 1.8;
  } else {
    ws.cam.go('overview', true); await fade(false);
  }
  ws.update(1 / 60); await nextFrame();
  rep.after = await G.renderer.snapshot(env.scene, G.photoCam, 400, 225);
  st.lastSessionLedger = st.ledger.length;
  G.mode = 'workshop';
  buildHUD(); syncBench(); refresh();
  save('retorno');
  openReport();
}

// ---------- o laudo e a próxima volta (seção 38)
const PRIO = { block: 0, func: 1, finish: 2 };
export function openReport(fromLoad) {
  const st = G.state, rep = st.report; if (!rep) return;
  rep.seen = true; save('laudo');
  const defs = rep.newDefects.map((id) => st.defects[id]).filter(Boolean).sort((a, b) => PRIO[a.sev] - PRIO[b.sev]);
  const sev = { block: ['bad', 'impede a saída'], func: ['warn', 'funcionamento'], finish: ['', 'acabamento'] };
  const first = defs.find((d) => !d.resolved);
  const costs = (st.report.sessionCosts || G.hw?.trip?.sessionCosts || []);
  const sum = (k) => costs.filter((c) => k(c)).reduce((a, c) => a + c.amount, 0);
  openWin({
    id: 'report', title: `Laudo da viagem: ${fmt(rep.dist, 1)} km`, crumb: rep.end === 'voluntária' ? 'Volta pela saída de serviço' : `Guincho: ${rep.why}`, cls: 'wide',
    body: () => `${rep.record ? '<div class="callout cy"><b>Novo recorde de distância em uma única saída.</b></div>' : ''}
      <div class="compare" id="cmp">${rep.before ? `<img src="${rep.before}" alt="Antes da saída">` : ''}${rep.after ? `<img class="after" src="${rep.after}" alt="Depois da volta">` : ''}<div class="div" id="cmpdiv" role="slider" tabindex="0" aria-label="Divisória antes e depois" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50"></div><span class="tagl">Antes</span><span class="tagr">Depois</span></div>
      <div class="grid2" style="margin-top:12px">
        <div class="card"><div class="lbl">Linha do tempo</div><div class="tl"><div class="ev"><span class="k">0,0 km</span><span>Saída: carro aprovado. Configuração ${esc(rep.config)}.</span></div>${rep.events.map((e) => `<div class="ev ${e.kind}"><span class="k">${fmt(e.km, 1)} km</span><span>${esc(e.txt)}</span></div>`).join('')}<div class="ev"><span class="k">${fmt(rep.dist, 1)} km</span><span>${rep.end === 'voluntária' ? 'Volta solicitada. Saída de serviço até a entrada da oficina.' : 'A prancha traz o Astra com a mesma avaria.'}</span></div></div></div>
        <div class="card"><div class="lbl">Danos novos e pendências (prioridade)</div>${defs.length ? defs.map((d) => `<div class="link" data-act="go" data-arg="${esc(d.slot)}"><span class="n" style="background:${d.sev === 'block' ? 'var(--red)' : d.sev === 'func' ? 'var(--amber)' : 'var(--cyan)'}">${d.sev === 'block' ? '!' : '•'}</span><span class="nm">${esc(d.visible === false ? (d.symptom || 'Sintoma novo: investigar') : d.label)}<br><span class="dim">${esc(SLOTS[d.slot.split('/')[0]]?.name || PANEL_NAMES[d.slot] || '')} · ${sev[d.sev][1]}</span></span><span class="st">Inspecionar</span></div>`).join('') : '<p class="dim">Nenhum dano novo. Só desgaste.</p>'}
          <p class="dim" style="font-size:.78rem">O laudo não entrega o diagnóstico de defeitos internos sem medição.</p></div>
      </div>
      <div class="grid2" style="margin-top:12px">
        <div class="card"><div class="lbl">Desgaste</div><table class="t"><tr><th>Item</th><th class="n">Saída</th><th class="n">Volta</th></tr>${rep.wear.map(([n, a, b]) => `<tr><td>${esc(n)}</td><td class="n">${fmt(a, 1)}</td><td class="n ${b < a - 0.05 ? 'warn' : ''}">${fmt(b, 1)}</td></tr>`).join('')}</table></div>
        <div class="card"><div class="lbl">Linha de custos da última sessão de oficina</div><div class="score"><span>Compras e insumos</span><b class="mono bad">${cr(-sum((c) => c.amount < 0))}</b><span>Pagamentos de instalação</span><b class="mono ok">${cr(sum((c) => c.kind === 'instalação'))}</b><span>Bônus confirmados</span><b class="mono ok">${cr(sum((c) => c.kind === 'teste'))}</b><span>Saldo atual</span><b class="mono cy">${cr(st.credits)}</b></div></div>
      </div>`,
    foot: `<button class="btn" data-act="whole">Ver carro inteiro</button>${first ? `<button class="btn primary" data-act="first">Inspecionar primeiro problema</button>` : ''}`,
    onAct: (a, el) => {
      if (a === 'go') { closeWin('report'); G.ws.select(el.dataset.arg); }
      if (a === 'first') { closeWin('report'); G.ws.select(first.slot); }
      if (a === 'whole') { closeWin('report'); G.ws.overview(); }
    },
    after: (w) => {
      const c = w.querySelector('#cmp'), d = w.querySelector('#cmpdiv'), af = w.querySelector('.after'); if (!c || !d) return;
      const set = (p) => { p = Math.max(0, Math.min(100, p)); d.style.left = p + '%'; if (af) af.style.clipPath = `inset(0 0 0 ${p}%)`; d.setAttribute('aria-valuenow', Math.round(p)); };
      let drag = false; const pos = (e) => { const r = c.getBoundingClientRect(); set(((e.clientX - r.left) / r.width) * 100); };
      c.addEventListener('pointerdown', (e) => { drag = true; c.setPointerCapture(e.pointerId); pos(e); });
      c.addEventListener('pointermove', (e) => drag && pos(e)); c.addEventListener('pointerup', () => (drag = false));
      d.addEventListener('keydown', (e) => { const v = parseFloat(d.style.left) || 50; if (e.key === 'ArrowLeft') set(v - 5); if (e.key === 'ArrowRight') set(v + 5); });
    },
  });
}

// ---------- a foto do portão: refeita ao recuperar todos os sistemas do projeto original
export async function checkRestored() {
  const st = G.state; if (st.flags.restored) return;
  const pending = Object.values(st.defects).filter((d) => !d.resolved);
  const initial = Object.values(st.defects).filter((d) => d.cause === 'inicial');
  if (pending.length || initial.some((d) => !d.resolved)) return;
  if (Object.values(st.car.paint).some((p) => (p.marks || []).length || p.fade > 0.05)) return;
  st.flags.restored = true;
  await new Promise((r) => setTimeout(r, 400));
  G.audio.play('doorClose'); G.audio.play('jingle');
  st.photos.restored = await G.renderer.snapshot(G.ws.env.scene, G.photoCam, 400, 225);
  save('restauração');
  openWin({ id: 'restored', title: 'Restauração completa', cls: 'mid', body: `<p>Todos os sistemas do projeto original recuperados e testados. A foto do primeiro dia foi refeita no mesmo ângulo e fica arquivada, mesmo depois de novas batidas ou modificações.</p><div class="compare" id="cmp2">${st.photos.first ? `<img src="${st.photos.first}" alt="Primeiro dia">` : ''}<img class="after" src="${st.photos.restored}" alt="Restaurado"><div class="div"></div><span class="tagl">Primeiro dia</span><span class="tagr">Hoje</span></div>`, foot: '<button class="btn primary" data-act="close">Continuar</button>' });
}
