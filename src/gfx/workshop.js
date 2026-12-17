// A oficina (seção 10): baia central de piso cinza demarcado, faixa vermelha nas paredes, elevação lateral,
// janelas altas, armários de gavetas, bancada de madeira iluminada, cabine branca, estação de pneus e portão.
// O ambiente também é um menu: cada estação pode ser clicada.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { tex } from './textures.js';
import { buildAstra } from './astra.js';

const std = (o) => new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.8, ...o });

export function buildWorkshop(renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1a232c);
  scene.fog = new THREE.Fog(0x1a232c, 18, 40);
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.35;

  const hemi = new THREE.HemisphereLight(0xdfe8f0, 0x2e2a26, 0.9); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff3e0, 1.9); sun.position.set(4, 9, -5); scene.add(sun);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 25 }); sun.shadow.bias = -0.0015;
  const fill = new THREE.DirectionalLight(0xbfd6ff, 0.6); fill.position.set(-6, 5, 6); scene.add(fill);

  const props = new THREE.Group(); scene.add(props);
  const add = (geo, mat, x, y, z, station, parent = props) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (station) m.userData.station = station; m.receiveShadow = true; parent.add(m); return m; };
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);

  // piso e baia demarcada
  const floor = add(new THREE.PlaneGeometry(20, 18), std({ map: tex('floor') }), 0, 0, 0); floor.rotation.x = -Math.PI / 2;
  const bay = add(new THREE.PlaneGeometry(6.4, 3.6), std({ map: tex('bay') }), 0, 0.003, 0); bay.rotation.x = -Math.PI / 2;
  const lineM = new THREE.MeshBasicMaterial({ color: 0xe9c43a });
  for (const [w, d, x, z] of [[6.6, 0.08, 0, -1.84], [6.6, 0.08, 0, 1.84], [0.08, 3.7, -3.28, 0], [0.08, 3.7, 3.28, 0]]) { const l = add(new THREE.PlaneGeometry(w, d), lineM, x, 0.006, z); l.rotation.x = -Math.PI / 2; }
  // rolos do dinamômetro sob o eixo dianteiro
  for (const s of [-1, 1]) for (const dx of [-0.16, 0.16]) { const r = add(new THREE.CylinderGeometry(0.12, 0.12, 0.5, 10), std({ color: 0x3a4047, metalness: 0.5 }), 1.21 + dx, -0.07, s * 0.71, 'dyno'); r.rotation.x = Math.PI / 2; }

  // paredes
  const wallM = std({ map: tex('wall') });
  const wall = (w, x, z, ry) => { const m = add(new THREE.PlaneGeometry(w, 5), wallM.clone(), x, 2.5, z); m.rotation.y = ry; m.material.map = tex('wall').clone(); m.material.map.repeat.set(w / 1.6, 1); m.material.map.needsUpdate = true; return m; };
  wall(18, -10, 0, Math.PI / 2); wall(20, 0, -9, 0); wall(20, 0, 9, Math.PI);
  wall(6.8, 10, -5.6, -Math.PI / 2); wall(6.8, 10, 5.6, -Math.PI / 2);
  add(B(0.2, 1.4, 4.4), std({ color: 0x3c4046 }), 10, 4.3, 0); // verga do portão
  // janelas altas
  const winM = new THREE.MeshStandardMaterial({ map: tex('window'), emissive: 0xcfe8f2, emissiveIntensity: 0.9, emissiveMap: tex('window') });
  for (const x of [-6, -1.5, 3, 7]) { add(new THREE.PlaneGeometry(2.4, 0.9), winM, x, 3.9, -8.98); const w2 = add(new THREE.PlaneGeometry(2.4, 0.9), winM, x, 3.9, 8.98); w2.rotation.y = Math.PI; }
  // luminárias
  const lampM = new THREE.MeshBasicMaterial({ color: 0xf4f8ff });
  for (const x of [-5, 0, 5]) for (const z of [-3.5, 3.5]) add(B(1.6, 0.06, 0.18), lampM, x, 4.7, z);

  // portão de enrolar
  const gate = add(B(0.12, 3.6, 4.4), std({ map: tex('gate'), metalness: 0.4 }), 9.95, 1.8, 0, 'gate');
  const outside = add(new THREE.PlaneGeometry(4.6, 3.8), new THREE.MeshBasicMaterial({ color: 0xdfe8ee }), 10.6, 1.9, 0); outside.rotation.y = -Math.PI / 2;

  // elevador tipo tesoura sob a baia (não encobre as laterais do carro)
  const lift = new THREE.Group(); scene.add(lift);
  const liftM = std({ color: 0x2c63b8, roughness: 0.5, metalness: 0.3 });
  const carriage = new THREE.Group(); lift.add(carriage);
  const arms = [];
  for (const s of [-1, 1]) {
    add(B(2.3, 0.03, 0.46), std({ color: 0x30353b }), -0.12, 0.016, s * 0.62, 'lift', lift);
    add(B(2.1, 0.07, 0.34), liftM, -0.12, 0.035, s * 0.62, 'lift', carriage);
    for (const k of [-1, 1]) { const a = add(B(1.7, 0.05, 0.05), std({ color: 0x9aa3ab, metalness: 0.5 }), -0.12, 0.03, s * (0.62 + k * 0.12), 'lift', lift); a.userData.k = k; arms.push(a); }
  }
  const pads = [];
  for (const [x, z] of [[0.55, -0.62], [0.55, 0.62], [-0.8, -0.62], [-0.8, 0.62]]) { const p = add(B(0.16, 0.1, 0.16), std({ color: 0x161616 }), x, 0.12, z, 'lift', carriage); p.visible = false; pads.push(p); }
  // bancada de madeira, painel de ferramentas e gaveteiros (parede esquerda)
  add(B(4.2, 0.08, 0.9), std({ map: tex('wood') }), -3, 0.92, -8.4, 'bench');
  for (const x of [-4.9, -1.1]) add(B(0.08, 0.9, 0.8), std({ color: 0x333 }), x, 0.45, -8.4, 'bench');
  add(B(1.2, 0.85, 0.8), std({ map: tex('drawers') }), -4.2, 0.45, -8.4, 'bench');
  add(B(1.2, 0.85, 0.8), std({ map: tex('drawers') }), -1.8, 0.45, -8.4, 'bench');
  add(new THREE.PlaneGeometry(4, 1.5), std({ map: tex('pegboard') }), -3, 1.9, -8.97, 'bench');
  add(B(1.4, 0.05, 0.25), new THREE.MeshBasicMaterial({ color: 0xffe2a8 }), -3, 2.6, -8.6);
  const bl = new THREE.PointLight(0xffd9a0, 6, 6, 1.6); bl.position.set(-3, 2.4, -8); scene.add(bl);
  for (const x of [-4, -2]) { add(B(0.1, 0.7, 0.1), std({ color: 0x555 }), x, 0.35, -7.2, 'bench'); add(B(0.5, 0.06, 0.3), std({ color: 0x555 }), x, 0.03, -7.2, 'bench'); }
  add(B(0.9, 1.1, 0.6), std({ map: tex('drawers') }), 1.5, 0.55, -8.5, 'tools');
  add(B(0.9, 1.1, 0.6), std({ map: tex('drawers') }), 2.5, 0.55, -8.5, 'tools');
  add(B(0.7, 0.8, 0.45), std({ color: 0xc0283a, roughness: 0.5 }), 4.8, 0.45, -7.6, 'tools');
  add(B(0.72, 0.04, 0.47), std({ color: 0x222 }), 4.8, 0.86, -7.6, 'tools');

  // estação de pneus (desmontadora e balanceadora) na parede direita
  const tireM = std({ color: 0xc0283a, roughness: 0.55 });
  add(B(0.8, 0.8, 0.9), tireM, -3.6, 0.4, 7.9, 'tires');
  add(new THREE.CylinderGeometry(0.35, 0.35, 0.06, 12), std({ map: tex('metal'), metalness: 0.6 }), -3.6, 0.83, 7.9, 'tires');
  add(B(0.12, 1.2, 0.12), tireM, -3.6, 1.2, 8.3, 'tires');
  add(B(0.7, 0.9, 0.6), std({ color: 0x2b3036 }), -1.9, 0.45, 8.1, 'tires');
  const shaft = add(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 6), std({ map: tex('metal') }), -1.9, 0.75, 7.7, 'tires'); shaft.rotation.x = Math.PI / 2;
  add(B(0.6, 0.35, 0.05), std({ color: 0x14181c, emissive: 0x1e8f80, emissiveIntensity: 0.3 }), -1.9, 1.15, 8.38, 'tires');
  for (let i = 0; i < 3; i++) add(new THREE.CylinderGeometry(0.29, 0.29, 0.17, 14), std({ map: tex('tire') }), -5.3, 0.09 + i * 0.18, 8.1, 'tires');

  // cabine branca de pintura (fundo, à direita) aberta para a baia
  const booth = new THREE.Group(); scene.add(booth);
  const boothM = std({ map: tex('booth'), roughness: 0.6 });
  add(B(3.2, 3, 0.1), boothM, -8.2, 1.5, 3.4, 'paint', booth);
  add(B(3.2, 0.1, 5.6), boothM, -8.2, 3.0, 6.2, 'paint', booth);
  const gr = add(new THREE.PlaneGeometry(3, 5.4), std({ map: tex('grate') }), -8.2, 0.01, 6.1, 'paint', booth); gr.rotation.x = -Math.PI / 2;
  const stripM = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (const z of [4.2, 5.3, 6.4, 7.5]) add(B(0.06, 2.4, 0.12), stripM, -9.9, 1.5, z, 'paint', booth);
  add(B(1.1, 0.8, 0.7), std({ color: 0x9aa3ab }), -8.6, 0.4, 7.9, 'paint', booth);
  const bstand = new THREE.Group(); bstand.position.set(-5.8, 0, 3.0); scene.add(bstand);
  add(B(0.06, 1.0, 0.06), std({ color: 0x555 }), -0.3, 0.5, 0, 'paint', bstand); add(B(0.06, 1.0, 0.06), std({ color: 0x555 }), 0.3, 0.5, 0, 'paint', bstand); add(B(0.9, 0.05, 0.4), std({ color: 0x555 }), 0, 0.02, 0, 'paint', bstand);

  // bancada de eletrônica (fonte, osciloscópio, quadro de chicote) no fundo à esquerda
  add(B(0.8, 0.08, 2.6), std({ map: tex('wood') }), -9.4, 0.92, -5.9, 'elec');
  add(B(0.7, 0.88, 0.08), std({ color: 0x333 }), -9.4, 0.45, -7.1, 'elec'); add(B(0.7, 0.88, 0.08), std({ color: 0x333 }), -9.4, 0.45, -4.7, 'elec');
  add(B(0.35, 0.22, 0.4), std({ color: 0x25303a, emissive: 0x22c4a8, emissiveIntensity: 0.35 }), -9.45, 1.08, -6.7, 'elec');
  add(B(0.35, 0.3, 0.45), std({ color: 0x2b3036, emissive: 0x3060ff, emissiveIntensity: 0.25 }), -9.45, 1.12, -6.0, 'elec');
  const board = add(new THREE.PlaneGeometry(2.2, 1.1), std({ color: 0x31363d }), -9.97, 1.9, -5.9, 'elec'); board.rotation.y = Math.PI / 2;
  const wire = std({ color: 0xc0283a }), wire2 = std({ color: 0x1f6fd1 });
  for (let i = 0; i < 4; i++) add(B(0.02, 0.02, 1.6), i % 2 ? wire2 : wire, -9.95, 1.6 + i * 0.18, -5.9, 'elec');

  // notebook de serviço sobre carrinho ao lado do cofre
  add(B(0.5, 0.8, 0.4), std({ color: 0x2b3036 }), 3.4, 0.4, 2.9, 'notebook');
  const nb = add(B(0.36, 0.22, 0.02), std({ color: 0x111, emissive: 0x3fe0c5, emissiveIntensity: 0.4 }), 3.4, 0.95, 2.82, 'notebook'); nb.rotation.x = -0.25;
  // abastecimento e fluidos junto ao portão
  add(new THREE.CylinderGeometry(0.3, 0.3, 0.9, 10), std({ color: 0x1f6fd1, roughness: 0.5 }), 7.2, 0.45, -8.1, 'fluids');
  add(new THREE.CylinderGeometry(0.3, 0.3, 0.9, 10), std({ color: 0xe0a020, roughness: 0.5 }), 7.9, 0.45, -8.1, 'fluids');
  add(B(0.5, 1.4, 0.35), std({ color: 0xc0283a }), 6.4, 0.7, -8.6, 'fluids');

  props.traverse((o) => { if (o.isMesh) o.receiveShadow = true; });

  // o Astra
  const car = buildAstra();
  scene.add(car.root);

  // prancha do guincho (chegada)
  const tow = buildTowTruck(); tow.visible = false; scene.add(tow);

  // suporte de porta (aparece quando posicionado)
  const doorStand = new THREE.Group();
  const dsm = std({ color: 0xe0a020 });
  const d1 = new THREE.Mesh(B(0.5, 0.05, 0.4), dsm); d1.position.y = 0.03; doorStand.add(d1);
  const d2 = new THREE.Mesh(B(0.06, 0.28, 0.06), dsm); d2.position.y = 0.17; doorStand.add(d2);
  const d3 = new THREE.Mesh(B(0.4, 0.04, 0.12), dsm); d3.position.y = 0.31; doorStand.add(d3);
  doorStand.visible = false; scene.add(doorStand);

  // portas e peças soltas na bancada (substituídas por representações simples)
  const benchItems = new THREE.Group(); scene.add(benchItems);

  return { scene, car, lift: { group: lift, carriage, arms, pads }, gate, tow, doorStand, benchItems, sun, props };
}

export function buildTowTruck(color = 0xf2b632) {
  const g = new THREE.Group();
  const m = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 0.6, ...o });
  const B = (w, h, d, mat, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); b.position.set(x, y, z); g.add(b); return b; };
  B(1.8, 1.7, 2.2, m(color), 2.6, 1.35, 0); // cabine
  B(0.5, 0.7, 2.0, m(0x1b2a33, { metalness: 0.5, roughness: 0.1 }), 3.25, 1.75, 0);
  B(6.4, 0.25, 1.4, m(0x222222), -0.4, 0.55, 0); // chassi
  const bed = new THREE.Group(); bed.position.set(1.2, 0.85, 0); g.add(bed);
  const bedM = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.12, 2.3), m(0x9aa3ab, { metalness: 0.5 })); bedM.position.set(-2.8, 0, 0); bed.add(bedM);
  for (let i = 0; i < 6; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 2.3), m(0x666)); s.position.set(-0.5 - i * 0.9, 0.07, 0); bed.add(s); }
  B(0.15, 0.9, 0.15, m(color), 1.3, 1.4, 0.9); B(0.15, 0.9, 0.15, m(color), 1.3, 1.4, -0.9);
  const stripe = B(1.82, 0.12, 2.22, m(0x111111), 2.6, 0.95, 0);
  stripe.material = m(0x111111);
  const wheels = [];
  for (const [x, z] of [[2.6, 1.0], [2.6, -1.0], [-1.6, 1.0], [-1.6, -1.0], [-2.6, 1.0], [-2.6, -1.0]]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.3, 12), m(0x161616)); w.rotation.x = Math.PI / 2; w.position.set(x, 0.45, z); g.add(w); wheels.push(w);
  }
  const beacon = B(0.5, 0.12, 0.2, new THREE.MeshBasicMaterial({ color: 0xffa000 }), 2.6, 2.27, 0);
  g.userData = { bed, wheels, beacon };
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}
