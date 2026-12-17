// Dois gestos diferentes (seção 12): soltar (anti-horário, catraca, giro contínuo depois de vencer a resistência)
// e montar (iniciar o engate, assentar e aplicar o aperto da ficha com o torquímetro).
import { G } from '../ctx.js';
import { openWin, closeWin } from '../screens/layers.js';
import { esc, fmt, clamp } from '../util.js';

export function gesture(o) {
  // o: { title, sub, mode: 'loosen'|'tighten'|'torque', turns, count, spec, breakaway, onDone, onCancel }
  return new Promise((resolve) => {
    const byButton = G.settings.workshop.rotate === 'botao';
    const st = { acc: 0, need: (o.turns || 2) * 360, broke: !o.breakaway, done: false, nm: o.preset ?? Math.round(o.spec || 10), torque: 0, phase: o.mode === 'torque' ? 'set' : 'turn', last: null };
    const dir = o.mode === 'loosen' ? -1 : 1; // -1 anti-horário
    if (G.ws) G.ws.cam.lockInput = true;
    let finished = false;
    const finish = (ok) => {
      if (finished) return; finished = true;
      if (G.ws) G.ws.cam.lockInput = false;
      closeWin('gesture', true);
      clearInterval(holdT);
      resolve(ok ? { ok: true, nm: st.nm } : { ok: false });
    };
    let holdT = null;
    const svgDial = () => {
      const p = clamp(st.acc / st.need, 0, 1);
      const a = (st.acc * Math.PI) / 180 * dir - Math.PI / 2;
      const hx = 120 + Math.cos(a) * 92, hy = 120 + Math.sin(a) * 92;
      const arc = (frac) => { const e = -Math.PI / 2 + dir * frac * Math.PI * 2 * 0.999; const large = frac > 0.5 ? 1 : 0; return `M120 28 A92 92 0 ${large} ${dir > 0 ? 1 : 0} ${120 + Math.cos(e) * 92} ${120 + Math.sin(e) * 92}`; };
      const hex = [...Array(6)].map((_, i) => { const t = (i / 6) * Math.PI * 2 + (st.acc * Math.PI) / 180 * dir; return `${120 + Math.cos(t) * 26},${120 + Math.sin(t) * 26}`; }).join(' ');
      const tq = o.mode === 'torque' ? `<text x="120" y="190" text-anchor="middle" fill="#f2c14e" font-family="JetBrains Mono" font-size="20" font-weight="800">${fmt(st.torque, 0)} N·m</text>` : '';
      return `<svg class="dial" viewBox="0 0 240 240" width="240" height="240" role="img" aria-label="Dial de giro">
        <circle cx="120" cy="120" r="92" fill="none" stroke="#24435c" stroke-width="16"/>
        ${p > 0 ? `<path d="${arc(p)}" fill="none" stroke="${st.broke ? '#3fe0c5' : '#f2c14e'}" stroke-width="16" stroke-linecap="round"/>` : ''}
        <polygon points="${hex}" fill="#9aa3ab" stroke="#1d2228" stroke-width="3"/>
        <circle cx="120" cy="120" r="8" fill="#1d2228"/>
        <text x="120" y="70" text-anchor="middle" fill="#93abbd" font-family="JetBrains Mono" font-size="13">${dir < 0 ? '↺ anti-horário' : '↻ horário'}</text>
        ${tq}
        <circle cx="${hx}" cy="${hy}" r="17" fill="#3fe0c5" stroke="#06231e" stroke-width="3"/>
      </svg>`;
    };
    const body = () => {
      if (st.phase === 'set') return `<p class="sub">${esc(o.sub || '')}</p>
        <div class="torq"><button class="btn" data-act="m5">−5</button><button class="btn" data-act="m1">−1</button><output>${st.nm} N·m</output><button class="btn" data-act="p1">+1</button><button class="btn" data-act="p5">+5</button></div>
        <p class="sub">${G.state.assist === 'guiada' && o.spec ? `Valor da ficha: <b>${o.spec} N·m</b> (simulação).` : 'Consulte o valor na ficha do guia (G).'}</p>`;
      const prog = Math.min(100, Math.round((st.acc / st.need) * 100));
      return `<p class="sub">${esc(o.sub || '')}</p>
        <div id="dialHost">${svgDial()}</div>
        <div class="bar"><i style="width:${prog}%"></i></div>
        <p class="sub" id="gmsg">${st.broke ? (o.mode === 'loosen' ? 'A rosca cedeu. A catraca volta sem mover a rosca.' : o.mode === 'torque' ? 'Gire até o estalo do torquímetro.' : 'Engate iniciado. Gire até assentar.') : 'Vença a resistência inicial.'}</p>
        ${byButton ? `<div class="row" style="justify-content:center"><button class="btn big" data-hold="1">${dir < 0 ? '↺' : '↻'} Segurar para girar</button></div>` : ''}`;
    };
    const foot = () => st.phase === 'set'
      ? `<button class="btn" data-act="cancel">Cancelar</button><button class="btn primary" data-act="go">Ajustar e aplicar</button>`
      : `<button class="btn" data-act="cancel">Soltar a ferramenta</button>${st.broke && o.mode !== 'torque' && st.acc < st.need ? '<button class="btn primary" data-act="auto">Giro contínuo <span class="k">Enter</span></button>' : ''}`;
    const advance = (deg) => {
      if (finished || st.phase !== 'turn') return;
      if (Math.sign(deg) !== dir) { // catraca: o retorno não move a rosca
        if (Math.abs(deg) > 6 && !st.wrongWarn && o.mode === 'loosen' && st.acc < 10) { st.wrongWarn = true; const m = document.getElementById('gmsg'); if (m) m.textContent = 'Sentido de aperto. Para soltar, gire no sentido anti-horário.'; }
        return;
      }
      const a = Math.abs(deg);
      let gain = a;
      if (!st.broke) { gain = a * 0.35; if (st.acc + gain >= 40) { st.broke = true; G.audio.play('seat'); brokeUI(); } }
      const before = st.acc; st.acc = Math.min(st.need, st.acc + gain);
      if (Math.floor(st.acc / 30) !== Math.floor(before / 30)) G.audio.play('tick');
      if (o.mode === 'torque') {
        st.torque = Math.min(st.nm, (st.acc / st.need) * st.nm * 1.0);
        if (st.acc >= st.need) { st.torque = st.nm; G.audio.play('torque'); return finish(true); }
      }
      if (st.acc >= st.need) { G.audio.play(o.mode === 'loosen' ? 'ratchet' : 'seat', { n: 3 }); return finish(true); }
      const host = document.getElementById('dialHost'); if (host) host.innerHTML = svgDial();
      const bar = win.win.querySelector('.bar i'); if (bar) bar.style.width = Math.round((st.acc / st.need) * 100) + '%';
    };
    // atualiza só a mensagem e o rodapé: redesenhar a janela trocaria o dial no meio do arrasto
    const brokeUI = () => {
      const m = document.getElementById('gmsg'); if (m) m.textContent = o.mode === 'loosen' ? 'A rosca cedeu. A catraca volta sem mover a rosca.' : o.mode === 'torque' ? 'Gire até o estalo do torquímetro.' : 'Engate iniciado. Gire até assentar.';
      const f = win.win.querySelector('.win-f'); if (f) f.innerHTML = foot();
    };
    const win = openWin({
      static: true, id: 'gesture', title: o.title, cls: 'narrow', clear: true, modal: true, body, foot,
      onClose: () => { if (!finished) { finished = true; if (G.ws) G.ws.cam.lockInput = false; clearInterval(holdT); resolve({ ok: false }); } },
      onAct: (a) => {
        if (a === 'cancel') return finish(false);
        if (a === 'go') { st.phase = 'turn'; st.need = 70; st.broke = true; win.render(); return; }
        if (a === 'auto') { G.audio.play('ratchet', { n: 6 }); let k = 0; const t = setInterval(() => { k++; advance(dir * 45); if (k > 80 || finished) clearInterval(t); }, 30); return; }
        const d = { m5: -5, m1: -1, p1: 1, p5: 5 }[a]; if (d) { st.nm = clamp(st.nm + d, 1, 150); win.render(); }
      },
      after: (w) => {
        const host = w.querySelector('#dialHost');
        if (host) {
          let drag = false;
          const ang = (e) => { const r = host.getBoundingClientRect(); return (Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180) / Math.PI; };
          host.addEventListener('pointerdown', (e) => { drag = true; st.last = ang(e); try { host.setPointerCapture(e.pointerId); } catch (er) { /* ok */ } e.preventDefault(); });
          host.addEventListener('pointermove', (e) => { if (!drag) return; const a = ang(e); let d = a - st.last; if (d > 180) d -= 360; if (d < -180) d += 360; st.last = a; advance(d); });
          const end = () => { drag = false; };
          host.addEventListener('pointerup', end); host.addEventListener('pointercancel', end); host.addEventListener('lostpointercapture', end);
        }
        const hb = w.querySelector('[data-hold]');
        if (hb) {
          const start = () => { clearInterval(holdT); holdT = setInterval(() => advance(dir * 12), 33); };
          const stop = () => clearInterval(holdT);
          hb.addEventListener('pointerdown', start); hb.addEventListener('pointerup', stop); hb.addEventListener('pointerleave', stop);
        }
      },
    });
    win.win.classList.add('gesture-win');
    const onKey = (e) => {
      if (finished) { window.removeEventListener('keydown', onKey, true); return; }
      if (e.key === 'ArrowLeft') { advance(-15); e.preventDefault(); }
      else if (e.key === 'ArrowRight') { advance(15); e.preventDefault(); }
      else if (e.key === 'ArrowUp' && st.phase === 'set') { st.nm = clamp(st.nm + 1, 1, 150); win.render(); e.preventDefault(); }
      else if (e.key === 'ArrowDown' && st.phase === 'set') { st.nm = clamp(st.nm - 1, 1, 150); win.render(); e.preventDefault(); }
      else if (e.key === 'Enter' && st.phase === 'turn' && st.broke && o.mode !== 'torque') { e.preventDefault(); win.o.onAct('auto'); }
    };
    window.addEventListener('keydown', onKey, true);
  });
}
