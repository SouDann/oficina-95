// Modelo 3D do Astra hatch 5 portas (1ª geração): perfil baixo, quatro recortes de porta,
// tampa traseira envidraçada, vinho metálico, friso preto contínuo, maçanetas escuras e rodas claras.
// Coordenadas do carro: x para a frente, y para cima, z para a DIREITA (lado esquerdo em z < 0).
import * as THREE from 'three';
import { tex, paintTex, paintRedraw } from './textures.js';
import { clamp, lerp } from '../util.js';

export const DIM = { L: 4.02, axleF: 1.21, axleR: -1.30, wheelR: 0.29, archR: 0.36, track: 0.71, hw: 0.84 };
export const SIDE = { L: -1, R: 1 };
const WINE = '#6d1527';

// ---------- geometria auxiliar
function extrudeXY(pts, z0, z1, holes) {
  const s = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1])));
  if (holes) holes.forEach((h) => s.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(p[0], p[1])))));
  const g = new THREE.ExtrudeGeometry(s, { depth: z1 - z0, bevelEnabled: false, curveSegments: 8 });
  g.translate(0, 0, z0);
  uvBox(g, 'xy');
  return g;
}
function extrudeXZ(pts, y0, y1) { // forma em planta (x,z) extrudada em y
  const s = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], -p[1])));
  const g = new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false });
  g.rotateX(-Math.PI / 2); g.translate(0, y0, 0);
  uvBox(g, 'xz');
  return g;
}
function arcPts(cx, cy, r, a0, a1, n = 8) { const out = []; for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n); out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return out; }
// normaliza UV pela caixa do objeto no plano escolhido (para desenhar marcas na pintura)
function uvBox(g, plane) {
  g.computeBoundingBox(); const b = g.boundingBox, p = g.attributes.position, uv = g.attributes.uv;
  if (!uv) return;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const u = (x - b.min.x) / (b.max.x - b.min.x || 1);
    const v = plane === 'xy' ? (y - b.min.y) / (b.max.y - b.min.y || 1) : (z - b.min.z) / (b.max.z - b.min.z || 1);
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
}
// polígono plano inclinado (vidros laterais com tumblehome): z = s * hw(y)
const hwAt = (y) => 0.825 - clamp((y - 0.9) / 0.46, 0, 1) * 0.15;
function tiltedPoly(pts, s, inset = 0) {
  const contour = pts.map((p) => new THREE.Vector2(p[0], p[1]));
  const tris = THREE.ShapeUtils.triangulateShape(contour, []);
  const pos = [];
  for (const t of tris) for (const k of (s > 0 ? t : [t[0], t[2], t[1]])) { const p = pts[k]; pos.push(p[0], p[1], s * (hwAt(p[1]) - inset)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  return g;
}
function quad(a, b, c, d) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2));
  g.computeVertexNormals(); return g;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

// ---------- materiais
function mats() {
  const std = (o) => new THREE.MeshStandardMaterial({ flatShading: true, ...o });
  return {
    black: std({ color: 0x141618, roughness: 0.6, metalness: 0.2 }),
    trim: std({ color: 0x0f1012, roughness: 0.5, metalness: 0.1 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x1b2a33, roughness: 0.08, metalness: 0.6, transparent: true, opacity: 0.78, side: THREE.DoubleSide }),
    glassIn: new THREE.MeshStandardMaterial({ color: 0x0d1418, roughness: 0.2, metalness: 0.2, side: THREE.DoubleSide }),
    interior: std({ color: 0x23252a, roughness: 0.9 }),
    seat: std({ map: tex('seat'), roughness: 0.95 }),
    tire: std({ map: tex('tire'), roughness: 0.95 }),
    side: std({ map: tex('sidewall'), roughness: 0.9 }),
    rim: std({ map: tex('rim'), roughness: 0.3, metalness: 0.7 }),
    rimEdge: std({ color: 0xc8ccd0, roughness: 0.3, metalness: 0.8 }),
    grille: std({ map: tex('grille'), roughness: 0.6 }),
    head: new THREE.MeshStandardMaterial({ map: tex('headlight'), emissive: 0xfff4d6, emissiveIntensity: 0, roughness: 0.15, metalness: 0.3 }),
    tail: new THREE.MeshStandardMaterial({ map: tex('taillight'), emissive: 0xff2020, emissiveIntensity: 0, roughness: 0.3 }),
    plate: std({ map: tex('plate'), roughness: 0.5 }),
    engine: std({ map: tex('engine'), roughness: 0.6, metalness: 0.4 }),
    engineDark: std({ color: 0x2a2d31, roughness: 0.7, metalness: 0.3 }),
    battery: std({ map: tex('battery'), roughness: 0.7 }),
    red: std({ color: 0xc0283a, roughness: 0.5 }),
    copper: std({ color: 0xb87333, roughness: 0.4, metalness: 0.8 }),
    reflect: new THREE.MeshBasicMaterial({ color: 0xf5c542, transparent: true, opacity: 0.55 }),
    under: std({ color: 0x1a1c1f, roughness: 1 }),
    metal: std({ map: tex('metal'), roughness: 0.4, metalness: 0.6 }),
    coolant: new THREE.MeshStandardMaterial({ color: 0xd8e6ea, transparent: true, opacity: 0.85, roughness: 0.3 }),
    yellow: std({ color: 0xe0b020, roughness: 0.5 }),
  };
}

// painel pintado: cada um com sua textura (marcas de batida e desbotamento)
function paintMat(seed) {
  const map = paintTex(seed, WINE);
  return new THREE.MeshStandardMaterial({ map, roughness: 0.4, metalness: 0.3, flatShading: true });
}

// ---------- montagem do carro
export function buildAstra(opts = {}) {
  const M = mats();
  const root = new THREE.Group(); root.name = 'astra';
  const body = new THREE.Group(); root.add(body); // carroceria (sobe no elevador)
  const parts = {}, anchors = {}, panels = {};
  const tag = (o, slot) => { o.traverse((c) => { c.userData.slot = slot; }); return o; };
  const add = (parent, geo, mat, slot, name) => { const m = new THREE.Mesh(geo, mat); m.name = name || ''; if (slot) m.userData.slot = slot; parent.add(m); return m; };
  const panel = (id, seed) => { const mt = paintMat(seed); panels[id] = { mat: mt, marks: [], fade: 0 }; return mt; };

  // estrutura: assoalho, soleiras, painel frontal, interior
  add(body, box(3.7, 0.1, 1.56), M.under, null).position.set(-0.05, 0.24, 0);
  for (const s of [-1, 1]) add(body, box(1.92, 0.09, 0.12), M.black, null).position.set(-0.07, 0.27, s * 0.77);
  const inner = new THREE.Group(); body.add(inner);
  add(inner, box(2.6, 0.06, 1.5), M.interior).position.set(-0.45, 0.33, 0);
  for (const sz of [-0.36, 0.36]) {
    const st = add(inner, box(0.5, 0.12, 0.46), M.seat); st.position.set(-0.12, 0.48, sz);
    const bk = add(inner, box(0.12, 0.62, 0.46), M.seat); bk.position.set(-0.38, 0.82, sz); bk.rotation.z = 0.18;
  }
  add(inner, box(0.45, 0.12, 1.36), M.seat).position.set(-0.95, 0.48, 0);
  const rb = add(inner, box(0.12, 0.58, 1.36), M.seat); rb.position.set(-1.2, 0.8, 0); rb.rotation.z = 0.2;
  add(inner, box(0.42, 0.22, 1.5), M.interior).position.set(0.6, 0.86, 0);
  const sw = add(inner, new THREE.TorusGeometry(0.17, 0.025, 6, 12), M.black); sw.position.set(0.35, 0.93, -0.36); sw.rotation.y = Math.PI / 2; sw.rotation.x = 0.35;
  add(inner, box(0.9, 0.05, 1.5), M.interior).position.set(-1.6, 0.6, 0); // tampa do porta-malas

  // ---- frente: paralamas
  const fenderPts = (side) => [[0.80, 0.33], [0.84, 0.33], ...arcPts(DIM.axleF, 0.29, DIM.archR, Math.PI, 0, 10), [1.58, 0.33], [1.80, 0.36], [1.85, 0.56], [1.87, 0.70], [0.87, 0.885], [0.80, 0.885]];
  for (const [sl, s] of [['fender_L', -1], ['fender_R', 1]]) {
    const g = new THREE.Group(); g.name = sl; body.add(g);
    const z0 = s > 0 ? 0.6 : -0.84, z1 = s > 0 ? 0.84 : -0.6;
    add(g, extrudeXY(fenderPts(s), z0, z1), panel(sl, s > 0 ? 3 : 4), sl);
    add(g, box(0.9, 0.06, 0.012), M.trim, sl).position.set(1.25, 0.52, s * 0.846); // friso
    { const rf = add(g, box(0.86, 0.012, 0.004), M.reflect, sl); rf.position.set(1.28, 0.775, s * 0.843); rf.rotation.z = 0.08; }
    // caixa de roda
    add(g, new THREE.CylinderGeometry(0.36, 0.36, 0.22, 10, 1, true, 0, Math.PI), M.under, sl).position.set(DIM.axleF, 0.29, s * 0.72);
    g.children[g.children.length - 1].rotation.set(Math.PI / 2, 0, Math.PI / 2);
    parts[sl] = g;
  }
  // cofre do motor (visível com o capô aberto)
  const bay = new THREE.Group(); bay.name = 'bay'; body.add(bay);
  add(bay, box(1.0, 0.04, 1.2), M.under).position.set(1.3, 0.36, 0);
  add(bay, box(0.06, 0.5, 1.2), M.under).position.set(0.88, 0.62, 0); // corta-fogo
  const eng = new THREE.Group(); eng.name = 'engine'; bay.add(eng); tag(eng, 'engine');
  add(eng, box(0.46, 0.36, 0.56), M.engine, 'engine').position.set(1.22, 0.56, 0.06);
  add(eng, box(0.42, 0.05, 0.5), M.engineDark, 'engine').position.set(1.22, 0.765, 0.06);
  for (let i = 0; i < 4; i++) add(eng, new THREE.CylinderGeometry(0.025, 0.025, 0.04, 6), M.red, 'engine').position.set(1.16, 0.79, -0.14 + i * 0.13);
  add(eng, box(0.16, 0.12, 0.3), M.black, 'engine').position.set(1.15, 0.7, 0.48); // caixa do filtro de ar
  const alt = add(eng, new THREE.CylinderGeometry(0.06, 0.06, 0.1, 8), M.metal, 'engine'); alt.position.set(1.42, 0.62, 0.32); alt.rotation.z = Math.PI / 2;
  const dip = add(eng, new THREE.CylinderGeometry(0.014, 0.014, 0.05, 6), M.yellow, 'engine'); dip.position.set(1.02, 0.79, -0.2); dip.name = 'dipstick';
  // radiador e ventoinha
  const rad = new THREE.Group(); rad.name = 'radiator'; bay.add(rad); tag(rad, 'radiator');
  add(rad, box(0.05, 0.3, 1.1), M.engineDark, 'radiator').position.set(1.72, 0.52, 0);
  const fan = add(rad, new THREE.CylinderGeometry(0.15, 0.15, 0.03, 10), M.black, 'radiator'); fan.position.set(1.66, 0.52, -0.18); fan.name = 'fan'; fan.rotation.z = Math.PI / 2;
  add(rad, box(0.12, 0.1, 0.08), M.coolant, 'radiator').position.set(1.3, 0.72, 0.55); // reservatório
  parts.radiator = rad;
  // bateria (lado esquerdo do cofre)
  const bat = new THREE.Group(); bat.name = 'battery'; bat.position.set(1.48, 0.58, -0.5); bay.add(bat);
  add(bat, box(0.24, 0.19, 0.17), M.battery, 'battery');
  const posPost = add(bat, new THREE.CylinderGeometry(0.018, 0.02, 0.035, 8), M.red, 'battery'); posPost.position.set(0.07, 0.11, 0.05);
  const negPost = add(bat, new THREE.CylinderGeometry(0.018, 0.02, 0.035, 8), M.black, 'battery'); negPost.position.set(-0.07, 0.11, 0.05);
  add(bat, box(0.02, 0.02, 0.2), M.metal, 'battery').position.set(0, 0.1, -0.04); // barra de fixação
  parts.battery = bat; tag(bat, 'battery');
  // cabos
  const cabPos = add(bay, box(0.03, 0.03, 0.35), M.red, 'battery'); cabPos.position.set(1.4, 0.66, -0.3); cabPos.rotation.y = 0.4;
  const cabNeg = add(bay, box(0.03, 0.03, 0.25), M.black, 'battery'); cabNeg.position.set(1.36, 0.67, -0.6); cabNeg.rotation.y = -0.5;
  anchors.batteryCables = [cabPos, cabNeg];
  // painel frontal e grade
  add(body, box(0.06, 0.13, 0.72), M.grille, 'grille').position.set(1.885, 0.635, 0);
  parts.grille = body.children[body.children.length - 1];
  for (const [sl, s] of [['headlight_L', -1], ['headlight_R', 1]]) {
    const g = new THREE.Group(); g.name = sl; g.position.set(1.875, 0.636, s * 0.57); body.add(g);
    add(g, box(0.09, 0.13, 0.4), M.black, sl);
    const lens = add(g, box(0.012, 0.116, 0.38), M.head.clone(), sl); lens.position.x = 0.047; lens.name = 'lens';
    parts[sl] = g;
  }
  // capô (articulado no corta-fogo)
  const hood = new THREE.Group(); hood.name = 'hood'; hood.position.set(0.87, 0.893, 0); body.add(hood);
  const hp = [[0, 0.008], [1.01, -0.178], [1.01, -0.205], [0, -0.022]];
  add(hood, extrudeXY(hp, -0.81, 0.81), panel('hood', 7), 'hood');
  parts.hood = hood;
  // para-choques
  const bumpF = new THREE.Group(); bumpF.name = 'bumper_F'; body.add(bumpF);
  add(bumpF, extrudeXZ([[1.78, -0.85], [1.96, -0.85], [2.025, -0.7], [2.025, 0.7], [1.96, 0.85], [1.78, 0.85]], 0.22, 0.565), panel('bumper_F', 11), 'bumper_F');
  add(bumpF, box(0.02, 0.06, 1.3), M.trim, 'bumper_F').position.set(2.028, 0.4, 0);
  add(bumpF, box(0.012, 0.11, 0.36), M.plate, 'bumper_F').position.set(2.03, 0.29, 0);
  parts.bumper_F = bumpF;

  // ---- portas (4): painel inferior grosso + moldura e vidro inclinados
  const doorFrontPts = [[0.80, 0.30], [-0.29, 0.30], [-0.29, 0.925], [0.80, 0.905]];
  const doorFrontWin = [[0.77, 0.915], [0.12, 1.325], [-0.27, 1.33], [-0.27, 0.928]];
  const rearArc = arcPts(DIM.axleR, 0.29, DIM.archR, 0.12, 0.95, 5);
  const doorRearPts = [[-0.31, 0.30], [-0.935, 0.30], ...rearArc, [-1.075, 0.59], [-1.075, 0.948], [-0.31, 0.928]];
  const doorRearWin = [[-0.31, 0.93], [-0.31, 1.33], [-0.93, 1.318], [-1.06, 0.95]];
  const mkDoor = (sl, s, front) => {
    const hingeX = front ? 0.80 : -0.31;
    const pivot = new THREE.Group(); pivot.name = sl; pivot.position.set(hingeX, 0, s * 0.84); body.add(pivot);
    const inner = new THREE.Group(); inner.position.set(-hingeX, 0, -s * 0.84); pivot.add(inner);
    const pts = front ? doorFrontPts : doorRearPts;
    const z0 = s > 0 ? 0.70 : -0.84, z1 = s > 0 ? 0.84 : -0.70;
    add(inner, extrudeXY(pts, z0, z1), panel(sl, (front ? 20 : 30) + (s > 0 ? 1 : 0)), sl, 'skin');
    const xs = front ? [0.78, -0.28] : [-0.32, -1.06];
    // forro interno (lado de dentro)
    const trim = add(inner, box(Math.abs(xs[0] - xs[1]) - 0.06, 0.5, 0.02), M.interior, sl, 'trimPanel'); trim.position.set((xs[0] + xs[1]) / 2, 0.62, s * 0.695);
    const armrest = add(inner, box(0.3, 0.05, 0.05), M.seat, sl, 'trimPanel'); armrest.position.set((xs[0] + xs[1]) / 2 - 0.05, 0.66, s * 0.67);
    const frame = add(inner, tiltedPoly(front ? doorFrontWin : doorRearWin, s, -0.004), M.trim, sl); frame.scale.set(1, 1, 1);
    const glass = add(inner, tiltedPoly((front ? doorFrontWin : doorRearWin).map((p, i) => [p[0] + (i === 0 || i === 3 ? (front ? -0.03 : 0.0) : 0), p[1] + (i === 1 || i === 2 ? -0.025 : 0.0)]), s, -0.008), M.glass, sl, 'glass');
    glass.userData.glass = true;
    // friso, maçaneta e reflexo
    add(inner, box(Math.abs(xs[0] - xs[1]), 0.06, 0.012), M.trim, sl).position.set((xs[0] + xs[1]) / 2, 0.52, s * 0.846);
    add(inner, box(0.11, 0.025, 0.02), M.trim, sl, 'handle').position.set(xs[1] + (front ? 0.14 : 0.12), 0.8, s * 0.85);
    const rf = add(inner, box(Math.abs(xs[0] - xs[1]) - 0.02, 0.012, 0.004), M.reflect, sl, 'reflex'); rf.position.set((xs[0] + xs[1]) / 2, 0.79, s * 0.843); rf.rotation.z = 0.02;
    if (front) { // retrovisor
      const mir = new THREE.Group(); mir.name = 'mirror_' + (s > 0 ? 'R' : 'L'); mir.position.set(0.62, 0.99, s * 0.86); pivot.children[0].add(mir);
      add(mir, box(0.1, 0.09, 0.16), M.trim, mir.name).position.set(0, 0, s * 0.08);
      add(mir, box(0.005, 0.07, 0.12), M.glassIn, mir.name).position.set(-0.052, 0, s * 0.08);
      parts[mir.name] = mir;
    }
    parts[sl] = pivot; anchors[sl + '_inner'] = inner;
  };
  mkDoor('door_FL', -1, true); mkDoor('door_FR', 1, true); mkDoor('door_RL', -1, false); mkDoor('door_RR', 1, false);
  // abertura escura da porta (vista com a porta aberta)
  for (const s of [-1, 1]) add(body, extrudeXY(doorFrontPts, s > 0 ? 0.6 : -0.62, s > 0 ? 0.62 : -0.6), M.interior).position.set(0, 0, 0);

  // ---- traseira: laterais (quarter), tampa, lanternas, para-choque
  const quarterPts = [[-1.075, 0.948], [-1.075, 0.59], ...arcPts(DIM.axleR, 0.29, DIM.archR, 0.98, Math.PI, 10), [-1.66, 0.33], [-1.80, 0.33], [-1.80, 0.565], [-1.95, 0.58], [-1.985, 0.80], [-1.955, 0.975], [-1.56, 0.975]];
  for (const [sl, s] of [['quarter_L', -1], ['quarter_R', 1]]) {
    const g = new THREE.Group(); g.name = sl; body.add(g);
    add(g, extrudeXY(quarterPts, s > 0 ? 0.6 : -0.84, s > 0 ? 0.84 : -0.6), panel(sl, s > 0 ? 41 : 42), sl);
    add(g, box(0.72, 0.06, 0.012), M.trim, sl).position.set(-1.43, 0.52, s * 0.846);
    add(g, box(0.4, 0.012, 0.004), M.reflect, sl).position.set(-1.3, 0.8, s * 0.843);
    const arch = add(g, new THREE.CylinderGeometry(0.36, 0.36, 0.22, 10, 1, true, 0, Math.PI), M.under, sl); arch.position.set(DIM.axleR, 0.29, s * 0.72); arch.rotation.set(Math.PI / 2, 0, Math.PI / 2);
    // vidro fixo e coluna traseira na cor da carroceria
    add(g, tiltedPoly([[-1.1, 0.955], [-1.0, 1.30], [-1.3, 1.30], [-1.55, 0.98]], s, -0.006), M.glass, sl);
    add(g, tiltedPoly([[-1.56, 0.975], [-1.3, 1.30], [-1.41, 1.345], [-1.92, 0.985]], s, -0.004), panels[sl].mat, sl);
    add(g, tiltedPoly([[-1.06, 0.95], [-0.93, 1.318], [-1.0, 1.3], [-1.1, 0.955]], s, -0.002), M.trim, sl);
    parts[sl] = g;
  }
  // teto, colunas A e B, para-brisa
  const roofW0 = hwAt(1.36);
  add(body, extrudeXZ([[0.12, -roofW0], [-1.41, -roofW0], [-1.41, roofW0], [0.12, roofW0]], 1.34, 1.375), panel('roof', 51), 'roof');
  const ws = quad([0.86, 0.905, hwAt(0.905) - 0.02], [0.86, 0.905, -(hwAt(0.905) - 0.02)], [0.12, 1.355, -(roofW0 - 0.02)], [0.12, 1.355, roofW0 - 0.02]);
  add(body, ws, M.glass, 'windshield').name = 'windshield';
  for (const s of [-1, 1]) {
    add(body, quad([0.86, 0.905, s * hwAt(0.905)], [0.86, 0.905, s * (hwAt(0.905) - 0.05)], [0.12, 1.36, s * (roofW0 - 0.04)], [0.12, 1.36, s * roofW0]), panels.roof.mat, 'roof');
    add(body, tiltedPoly([[-0.27, 0.928], [-0.27, 1.335], [-0.31, 1.335], [-0.31, 0.928]], s, -0.003), M.trim, 'roof'); // coluna B
  }
  // tampa traseira (articulada no teto)
  const gate = new THREE.Group(); gate.name = 'tailgate'; gate.position.set(-1.41, 1.355, 0); body.add(gate);
  const gw = hwAt(1.2) - 0.04;
  add(gate, quad([0, -0.005, -roofW0 + 0.03], [0, -0.005, roofW0 - 0.03], [-0.5, -0.36, gw], [-0.5, -0.36, -gw]), M.glass, 'tailgate');
  add(gate, extrudeXY([[-0.5, -0.36], [-0.53, -0.38], [-0.6, -0.78], [-0.575, -0.78], [-0.51, -0.37]], -0.66, 0.66), panel('tailgate', 61), 'tailgate');
  add(gate, box(0.02, 0.1, 0.36), M.plate, 'tailgate').position.set(-0.6, -0.62, 0);
  add(gate, box(0.03, 0.03, 1.2), panels.tailgate.mat, 'tailgate').position.set(-0.02, -0.01, 0);
  parts.tailgate = gate;
  for (const [sl, s] of [['taillight_L', -1], ['taillight_R', 1]]) {
    const g = new THREE.Group(); g.name = sl; g.position.set(-1.975, 0.77, s * 0.745); body.add(g);
    add(g, box(0.04, 0.3, 0.17), M.tail.clone(), sl).name = 'lens';
    parts[sl] = g;
  }
  const bumpR = new THREE.Group(); bumpR.name = 'bumper_R'; body.add(bumpR);
  add(bumpR, extrudeXZ([[-1.78, -0.85], [-1.97, -0.85], [-2.035, -0.7], [-2.035, 0.7], [-1.97, 0.85], [-1.78, 0.85]], 0.22, 0.58), panel('bumper_R', 71), 'bumper_R');
  add(bumpR, box(0.02, 0.06, 1.3), M.trim, 'bumper_R').position.set(-2.04, 0.42, 0);
  const exh = add(bumpR, new THREE.CylinderGeometry(0.03, 0.03, 0.2, 8), M.metal, 'exhaust'); exh.position.set(-1.95, 0.22, 0.45); exh.rotation.z = Math.PI / 2;
  parts.exhaust = exh; parts.bumper_R = bumpR;

  // ---- rodas
  const wheels = {};
  for (const [sl, x, s] of [['wheel_FL', DIM.axleF, -1], ['wheel_FR', DIM.axleF, 1], ['wheel_RL', DIM.axleR, -1], ['wheel_RR', DIM.axleR, 1]]) {
    const steer = new THREE.Group(); steer.name = sl; steer.position.set(x, DIM.wheelR, s * DIM.track); body.add(steer);
    const spin = new THREE.Group(); steer.add(spin);
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(DIM.wheelR, DIM.wheelR, 0.175, 18, 1, true), M.tire); tire.rotation.x = Math.PI / 2; spin.add(tire);
    for (const f of [-1, 1]) { const sideM = new THREE.Mesh(new THREE.CircleGeometry(DIM.wheelR, 18), M.side); sideM.position.z = f * 0.0875; if (f < 0) sideM.rotation.y = Math.PI; spin.add(sideM); }
    const rim = new THREE.Mesh(new THREE.CircleGeometry(0.19, 16), M.rim); rim.position.z = s * 0.0885; if (s < 0) rim.rotation.y = Math.PI; spin.add(rim);
    const lugs = [];
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; const lg = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.02, 6), M.metal); lg.rotation.x = Math.PI / 2; lg.position.set(Math.cos(a) * 0.05, Math.sin(a) * 0.05, s * 0.095); spin.add(lg); lugs.push(lg); }
    tag(steer, sl);
    wheels[sl] = { steer, spin, lugs, tire };
    parts[sl] = steer;
  }

  // sombra simples
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.0), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.005; root.add(shadow);

  body.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });

  const car = { root, body, parts, anchors, panels, wheels, M, shadow, doorAngle: {}, hoodAngle: 0, gateAngle: 0, lift: 0, lights: 0, brake: 0, steer: 0, spin: 0 };
  car.redrawPanel = (id) => { const p = panels[id]; if (p) paintRedraw(p.mat.map, p.marks, p.fade); };
  return car;
}

// aplica o estado visível (portas, capô, peças ausentes, danos) — chamado sempre que a partida muda
export function applyCarVisual(car, vis) {
  const P = car.parts;
  for (const sl of ['door_FL', 'door_FR', 'door_RL', 'door_RR']) {
    const d = P[sl], s = sl.endsWith('L') ? -1 : 1; if (!d) continue;
    const a = (car.doorAngle[sl] || 0);
    const sag = vis.sag?.[sl] || 0;
    d.rotation.set(sag * 0.02, s * a, 0);
    d.position.y = -sag * 0.02;
    d.visible = vis.present?.[sl] !== false;
  }
  P.hood.rotation.z = car.hoodAngle;
  P.tailgate.rotation.z = -car.gateAngle;
  for (const sl of Object.keys(vis.present || {})) {
    const o = P[sl]; if (!o) continue;
    if (!sl.startsWith('door_')) o.visible = vis.present[sl] !== false;
  }
  for (const [id, p] of Object.entries(car.panels)) {
    const st = vis.paint?.[id];
    const marks = st?.marks || [], fade = st?.fade || 0;
    const sig = JSON.stringify([marks, fade]);
    if (p.sig !== sig) { p.marks = marks; p.fade = fade; p.sig = sig; car.redrawPanel(id); }
  }
  for (const sl of ['headlight_L', 'headlight_R']) {
    const lens = car.parts[sl]?.getObjectByName('lens'); if (!lens) continue;
    const st = vis.lamp?.[sl] || {};
    const opaque = st.opaque || 0, broken = st.broken;
    lens.material.color.setRGB(1 - opaque * 0.15, 1 - opaque * 0.2, 1 - opaque * 0.45);
    lens.material.emissiveIntensity = car.lights * (broken ? 0 : 1.4 * (1 - opaque * 0.6));
    lens.material.roughness = 0.15 + opaque * 0.6;
    lens.visible = !st.missingLens;
  }
  for (const sl of ['taillight_L', 'taillight_R']) {
    const lens = car.parts[sl]?.getObjectByName('lens'); if (!lens) continue;
    const st = vis.lamp?.[sl] || {};
    lens.material.emissiveIntensity = st.broken ? 0 : car.brake * 1.6 + car.lights * 0.4;
    lens.material.color.setRGB(st.broken ? 0.4 : 1, st.broken ? 0.35 : 1, st.broken ? 0.35 : 1);
  }
  const hang = vis.hang || {};
  if (P.bumper_F) { P.bumper_F.rotation.x = 0; P.bumper_F.rotation.z = -(hang.bumper_F || 0) * 0.25; P.bumper_F.position.y = -(hang.bumper_F || 0) * 0.06; }
  if (P.bumper_R) { P.bumper_R.rotation.z = (hang.bumper_R || 0) * 0.25; P.bumper_R.position.y = -(hang.bumper_R || 0) * 0.06; }
  if (P.exhaust) P.exhaust.position.y = 0.22 - (hang.exhaust || 0) * 0.08;
  for (const [sl, w] of Object.entries(car.wheels)) {
    w.steer.visible = vis.present?.[sl] !== false;
    w.tire.visible = vis.tireOn?.[sl] !== false;
  }
  car.body.position.y = car.lift;
  car.shadow.material.opacity = 0.35 * clamp(1 - car.lift / 1.8, 0.1, 1);
}

// animação de rodas e direção (rodovia)
export function animateWheels(car, dist, steer) {
  for (const [sl, w] of Object.entries(car.wheels)) {
    w.spin.rotation.z = -dist / DIM.wheelR;
    if (sl.startsWith('wheel_F')) w.steer.rotation.y = -steer * 0.5;
  }
}
