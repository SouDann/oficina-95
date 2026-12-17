// Contexto global compartilhado entre módulos.
export const G = {
  mode: 'boot',      // boot | menu | workshop | highway | report | practice
  state: null,       // partida carregada (objeto serializável)
  slot: null,        // índice do espaço local
  settings: null,
  audio: null,
  renderer: null,
  ws: null,          // controlador da oficina
  hw: null,          // controlador da rodovia
  ui: {},            // atalhos de interface
  time: 0,
  paused: false,
  hooks: [],         // funções chamadas a cada quadro
  debug: { log: [] },
};
export function onFrame(fn) { G.hooks.push(fn); return () => { const i = G.hooks.indexOf(fn); if (i >= 0) G.hooks.splice(i, 1); }; }
