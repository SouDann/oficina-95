// Abertura (seção 04): logotipo curto, barra de carregamento real e botão "Entrar" para ativar o som.
// O conta-giros da capa do documento acompanha o carregamento.
import { $ } from '../util.js';

export function drawGauge(frac) {
  const svg = $('#gauge'); if (!svg) return;
  const a0 = -225, a1 = 45; // graus (0 a 10 mil rpm)
  const P = (r, deg) => [Math.cos((deg * Math.PI) / 180) * r, Math.sin((deg * Math.PI) / 180) * r];
  let s = '';
  for (let i = 0; i <= 50; i++) {
    const v = i / 50, d = a0 + (a1 - a0) * v, major = i % 5 === 0;
    const [x1, y1] = P(major ? 82 : 88, d), [x2, y2] = P(96, d);
    const col = v >= 0.9 ? '#f0506e' : v >= 0.8 ? '#f2c14e' : '#3fe0c5';
    s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-width="${major ? 4 : 2}"/>`;
    if (major) { const [tx, ty] = P(66, d); s += `<text x="${tx}" y="${ty + 4}" fill="#e8eef3" font-family="JetBrains Mono,monospace" font-size="13" font-weight="700" text-anchor="middle">${i / 5}</text>`; }
  }
  const nd = a0 + (a1 - a0) * (0.05 + frac * 0.68);
  const [nx, ny] = P(84, nd), [bx, by] = P(-14, nd);
  s += `<text x="0" y="-36" fill="#93abbd" font-family="JetBrains Mono,monospace" font-size="8" text-anchor="middle">RPM × 1.000</text>`;
  s += `<line x1="${bx}" y1="${by}" x2="${nx}" y2="${ny}" stroke="#f0506e" stroke-width="4" stroke-linecap="round"/>`;
  s += `<circle r="9" fill="#24435c"/><circle r="5" fill="none" stroke="#fff" stroke-width="2.5"/>`;
  svg.innerHTML = s;
}

export function setLoad(frac, text) {
  const f = $('#loadfill'); if (f) f.style.width = Math.round(frac * 100) + '%';
  if (text) { const t = $('#loadtxt'); if (t) t.textContent = text; }
  drawGauge(frac);
}
