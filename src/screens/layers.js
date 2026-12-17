// Camadas de interface: janelas, diálogos de confirmação, avisos e legendas.
// Esc fecha a camada superior (seção 04). Janelas usam data-act para as ações.
import { G } from '../ctx.js';
import { $, el, esc } from '../util.js';

const stack = [];
export const layerCount = () => stack.length;
export const topLayer = () => stack[stack.length - 1] || null;
export const isLayer = (id) => stack.some((l) => l.id === id);

export function openWin(o) {
  closeWin(o.id, true);
  const root = el('div', 'scrim' + (o.clear ? ' clear' : '') + (o.dock ? ' dock-' + o.dock : ''));
  root.dataset.layer = o.id;
  const win = el('div', 'win ' + (o.cls || ''));
  win.setAttribute('role', 'dialog'); win.setAttribute('aria-label', o.title || o.id);
  root.appendChild(win);
  const L = { id: o.id, root, win, o, focusBack: document.activeElement };
  const render = () => {
    const body = typeof o.body === 'function' ? o.body() : o.body || '';
    const foot = typeof o.foot === 'function' ? o.foot() : o.foot || '';
    const keep = win.querySelector('.win-b')?.scrollTop || 0;
    win.innerHTML = `<div class="win-h">${o.crumb ? `<span class="crumb">${esc(o.crumb)}</span>` : ''}<h2>${esc(typeof o.title === 'function' ? o.title() : o.title || '')}</h2>${o.noClose ? '' : '<button class="x" data-act="close" aria-label="Fechar">✕</button>'}</div><div class="win-b">${body}</div>${foot ? `<div class="win-f">${foot}</div>` : ''}`;
    const b = win.querySelector('.win-b'); if (b) b.scrollTop = keep;
    o.after?.(win, L);
  };
  L.render = render;
  win.addEventListener('click', (e) => {
    const a = e.target.closest('[data-act]'); if (!a || !win.contains(a)) return;
    const act = a.dataset.act;
    if (act === 'close') { G.audio?.play('click'); closeWin(o.id); return; }
    o.onAct?.(act, a, L, e);
  });
  win.addEventListener('input', (e) => o.onInput?.(e, L));
  win.addEventListener('change', (e) => o.onChange?.(e, L));
  if (!o.clear) root.addEventListener('pointerdown', (e) => { if (e.target === root && !o.modal) closeWin(o.id); });
  $('#layers').appendChild(root);
  stack.push(L);
  syncDocked();
  render();
  setTimeout(() => { const f = win.querySelector(o.focus || '[autofocus], .btn.primary, .win-b button, .win-b input, .x'); f?.focus({ preventScroll: true }); }, 30);
  return L;
}
export function closeWin(id, silent) {
  const i = stack.findIndex((l) => l.id === id); if (i < 0) return false;
  const [L] = stack.splice(i, 1); L.root.remove(); syncDocked();
  if (!silent) { L.o.onClose?.(); try { L.focusBack?.focus?.({ preventScroll: true }); } catch (e) { /* ok */ } }
  return true;
}
// janelas ancoradas (multímetro, regulagem, listas de etapas): no celular o painel inferior sai da frente
function syncDocked() { document.body.classList.toggle('docked', stack.some((l) => l.o.dock)); }
export function closeTop() { const t = topLayer(); if (!t) return false; if (t.o.noEsc) return true; closeWin(t.id); return true; }
export function refreshWin(id) { const L = stack.find((l) => l.id === id); L?.render(); }
export function refreshAll() { for (const L of stack) if (!L.o.static) L.render(); }

export function confirmDlg({ title, text, yes = 'Confirmar', no = 'Cancelar', danger = false, focusNo = false }) {
  return new Promise((res) => {
    let done = false;
    const fin = (v) => { if (done) return; done = true; closeWin('confirm'); res(v); };
    openWin({
      id: 'confirm', title, cls: 'narrow', modal: true,
      body: `<p>${text}</p>`,
      foot: `<button class="btn ${focusNo ? 'primary' : ''}" data-act="no">${esc(no)}</button><button class="btn ${danger ? 'danger' : focusNo ? '' : 'primary'}" data-act="yes">${esc(yes)}</button>`,
      focus: focusNo ? '[data-act=no]' : '[data-act=yes]',
      onAct: (a) => { G.audio?.play('click'); fin(a === 'yes'); },
      onClose: () => { if (!done) { done = true; res(false); } },
    });
  });
}
export function infoDlg(title, html, btn = 'Entendi') {
  return new Promise((res) => openWin({ id: 'info', title, cls: 'narrow', body: html, foot: `<button class="btn primary" data-act="ok">${esc(btn)}</button>`, onAct: () => { closeWin('info'); res(); }, onClose: () => res() }));
}

export function toast(text, kind = '', ms = 3600) {
  const t = el('div', 'toast ' + kind, text);
  $('#toasts').appendChild(t);
  while ($('#toasts').children.length > 4) $('#toasts').firstChild.remove();
  setTimeout(() => t.remove(), ms);
  return t;
}
let lastCap = ['', 0];
export function caption(text) {
  const now = performance.now(); if (lastCap[0] === text && now - lastCap[1] < 1600) return; lastCap = [text, now];
  const c = $('#captions');
  const t = el('div', 'cap'); t.textContent = text; c.appendChild(t);
  while (c.children.length > 3) c.firstChild.remove();
  setTimeout(() => t.remove(), 2200);
}
G.ui.caption = caption;
G.ui.toast = toast;

export function fade(on) { $('#fade').classList.toggle('on', on); return new Promise((r) => setTimeout(r, on ? 380 : 50)); }
