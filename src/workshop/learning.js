// Caderno do proprietário (seção 07): Estudado → Executado com ajuda → Executado sem dicas → Aplicado em outra falha.
// Mede saber explicar por que o defeito ocorreu e como o reparo foi comprovado; rapidez não dá pontos.
import { G } from '../ctx.js';

export const SKILLS = {
  porta: 'Carroceria: portas e regulagem',
  partida: 'Elétrica: bateria e partida',
  pneu: 'Rodagem: pneus e balanceamento',
  iluminacao: 'Iluminação: lentes e facho',
  queda: 'Elétrica: queda de tensão',
  pintura: 'Funilaria e pintura',
  reparos: 'Carroceria: reparos de colisão',
  arrefecimento: 'Arrefecimento',
  preventiva: 'Revisão preventiva',
  lubrificacao: 'Lubrificação',
  preparacao: 'Preparação: turbo e mapas',
  geometria: 'Direção e geometria',
};
export const LEVELS = ['Não iniciado', 'Estudado', 'Executado com ajuda', 'Executado sem dicas', 'Aplicado em outra falha'];

export function skillOf(svc) {
  const s = svc.slot, t = svc.type;
  if (t === 'deformed') return 'porta';
  if (t === 'capacity' || s === 'battery') return 'partida';
  if (s.includes('/tire') || t === 'worn' || t === 'cut') return 'pneu';
  if (t === 'opaque' || t === 'beam' || s.startsWith('headlight')) return 'iluminacao';
  if (t === 'faded' || t === 'scratch' || t === 'dent') return 'pintura';
  if (t === 'leak') return 'arrefecimento';
  if (t === 'oil') return 'lubrificacao';
  if (t === 'revision') return 'preventiva';
  if (t === 'prep') return 'preparacao';
  if (t === 'toe') return 'geometria';
  return 'reparos';
}
function rec(k) { const L = G.state.learning; L[k] = L[k] || { level: 0, cases: [] }; return L[k]; }
export function studied(k) { const r = rec(k); if (r.level < 1) r.level = 1; }
export function learn(svc, res, practice = false) {
  const k = skillOf(svc), r = rec(k);
  const evidenceOk = (res.ev?.pts ?? 0) >= 15, counterOk = res.items?.some((i) => /Contraprova|Ensaio|Funcionalidade/.test(i.label) && i.pts === i.max) ?? false;
  const assist = svc.assist || G.state.assist;
  r.cases.push({ t: Date.now(), cause: svc.type + ':' + svc.slot.split('/')[0], q: res.q, evidenceOk, counterOk, assist, hints: svc.hints || 0, critical: !!res.critical, practice });
  if (res.critical) return;
  if (assist === 'independente' && !(svc.hints > 0)) r.level = Math.max(r.level, 3); else r.level = Math.max(r.level, 2);
  const good = r.cases.filter((c) => c.evidenceOk && c.counterOk && !c.critical);
  if (new Set(good.map((c) => c.cause)).size >= 2) r.level = 4;
}
export function learnPractice(k, ok, cause) {
  const r = rec(k);
  r.cases.push({ t: Date.now(), cause, q: ok ? 100 : 0, evidenceOk: ok, counterOk: ok, assist: G.state.assist, practice: true });
  if (ok) r.level = Math.max(r.level, G.state.assist === 'independente' ? 3 : 2);
  const good = r.cases.filter((c) => c.evidenceOk && c.counterOk);
  if (new Set(good.map((c) => c.cause)).size >= 2 && r.level >= 2) r.level = 4;
}
