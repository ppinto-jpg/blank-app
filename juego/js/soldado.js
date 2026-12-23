// El soldado: malla con huesos, mezcla de animaciones, manos que agarran el arma (IK propio) y las piezas de cada arma.
import { THREE, V, G, C, lerp, suave, clamp, acercar, animar, luego } from './base.js';
import { clone as clonar } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Modelos } from './carga.js';
import * as Armas from './armas.js';
import { SKINS, vestir } from './skins.js';
import { matArma, matSoldado, matHoja, matHalo, matFogonazo, matLente } from './materiales.js';
import { luces } from './efectos.js';

const BRAZOS = ['DEF-shoulder', 'DEF-upper_arm', 'DEF-forearm', 'DEF-hand', 'DEF-f_', 'DEF-thumb'];
export const EN_CAMARA = V(0.06, -1.6, -0.02), GIRO_CAMARA = -0.5, EN_PECHO = V(0.13, -0.06, 0.3);
export const hueso = (n) => n.replace('.', '_');
export const AGARRE = {
  fusil: { der: V(0.035, -0.07, 0.115), izq: V(-0.03, -0.045, -0.27), R: [V(-0.28, 0.24, -0.93), V(-1, 0, 0.1)], L: [V(0.45, 0.12, -0.88), V(0.25, 0.97, 0)] },
  // a dos manos: la derecha empuña y la izquierda la abraza por delante y por abajo
  pistola: { der: V(0.03, -0.07, 0.1), izq: V(-0.05, -0.115, 0.052), R: [V(-0.2, 0.25, -0.95), V(-1, 0, 0.1)], L: [V(0.35, 0.25, -0.9), V(0.7, 0.7, 0.3)] },
  uzis: { der: V(0.03, -0.07, 0.1), izq: V(-0.31, -0.07, 0.1), R: [V(-0.2, 0.25, -0.95), V(-1, 0, 0.1)], L: [V(0.2, 0.25, -0.95), V(1, 0, 0.1)] },
  sable: { der: V(0.02, 0.035, 0.085), izq: V(-0.02, 0.035, -0.035), R: [V(-0.28, -0.93, -0.24), V(-1, 0.1, 0)], L: [V(0.28, -0.93, -0.24), V(1, 0.1, 0)] },
};

// ---- geometrías con color, metal, rugosidad y brillo por vértice (un solo material para todas las armas) ----
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
function pintar(g, mat) {
  if (g.index) g = g.toNonIndexed(); else g = g.clone(); const n = g.attributes.position.count, c = new Float32Array(n * 3), m = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { c[i * 3] = mat.c.r; c[i * 3 + 1] = mat.c.g; c[i * 3 + 2] = mat.c.b; m[i * 3] = mat.m; m[i * 3 + 1] = mat.r; m[i * 3 + 2] = mat.b; }
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('mrb', new THREE.BufferAttribute(m, 3)); return g;
}
export const pm = (c, m, r, b = 0) => ({ c, m, r, b });
export const pintarPieza = (g, mat, pos = V(), rot = V()) => pintar(g, mat).applyMatrix4(new THREE.Matrix4().compose(pos, new THREE.Quaternion().setFromEuler(new THREE.Euler(rot.x, rot.y, rot.z, 'YXZ')), V(1, 1, 1)));
const malla = (g, mat, sombra = true) => { const n = new THREE.Mesh(g, mat); n.castShadow = sombra; n.receiveShadow = true; return n; };
// Junta los hijos de un nodo de armas en una sola malla
// En primera persona el visor se afina: era un tubo grueso y tapaba el blanco.
function afinar(g) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i) - 0.125, z = p.getZ(i), r = Math.hypot(x, y); if (z < -0.0625 || z > 0.003 || r > 0.0245 || r < 0.001) continue; const k = (r < 0.0157 ? r * 1.34 : lerp(0.021, 0.0245, (r - 0.0157) / 0.0088)) / r; p.setXYZ(i, x * k, y * k + 0.125, -0.03 + (z + 0.03) * 0.4); } }
function fundir(nodo, primera) {
  const l = [], lentes = []; nodo.updateMatrixWorld(true); const inv = nodo.matrixWorld.clone().invert();
  nodo.traverse((o) => { if (!o.isMesh) return; const k = o.material, g = o.geometry.clone().applyMatrix4(_m4.multiplyMatrices(inv, o.matrixWorld)); if (primera && k.name === 'PuntoRojo') return; if (primera && nodo.name === 'Fusil' && ['Anodizado', 'Lente'].includes(k.name)) afinar(g); if (k.name === 'Lente') lentes.push(g); else l.push(pintar(g, pm(k.color, k.metalness, k.roughness, k.emissiveIntensity > 1 ? k.emissiveIntensity : 0))); });
  const r = malla(mergeGeometries(l), matArma()); r.name = nodo.name; if (lentes.length) { const q = lentes.map((g) => pintar(g, pm(C(0.05, 0.08, 0.06), 0, 0.05))); const n = malla(mergeGeometries(q), matLente(), false); n.name = 'Lente'; r.add(n); }
  return r;
}
const _bases = {};
function base(nombre, primera = false) {
  const cl = nombre + (primera ? 1 : ''); if (!_bases[cl]) {
    const src = Modelos[nombre].scene.clone(true), r = new THREE.Group(); src.updateMatrixWorld(true);
    const raiz = src.getObjectByName(nombre[0].toUpperCase() + nombre.slice(1)) || src, propio = new THREE.Group(); propio.name = raiz.name; for (const h of raiz.children.slice()) if (h.isMesh && !['Boca', 'Cargador', 'Corredera', 'ManoIzq', 'Mira'].includes(h.name)) propio.add(h); if (propio.children.length) r.add(fundir(propio, primera));
    for (const h of raiz.children.slice()) { let n; if (h.isMesh || h.children.some((x) => x.isMesh)) { const p = h.position.clone(), q = h.quaternion.clone(); h.position.set(0, 0, 0); h.quaternion.identity(); h.updateMatrixWorld(true); n = fundir(h, primera); n.position.copy(p); n.quaternion.copy(q); } else { n = new THREE.Object3D(); n.position.copy(h.position); } n.name = h.name; r.add(n); }
    _bases[cl] = r;
  }
  return _bases[cl].clone(true);
}

// ---- armado de las variantes ----
class Constr {
  constructor(primera) { this.l = []; this.r = new THREE.Group(); this.primera = primera; }
  pieza(g, mat, pos, rot = V(), nombre = '') {
    _m4.compose(pos, _q.setFromEuler(_e.set(rot.x, rot.y, rot.z, 'YXZ')), V(1, 1, 1));
    if (!nombre) { this.l.push(pintar(g, mat).applyMatrix4(_m4)); return null; }
    const n = malla(pintar(g, mat), matArma(), !this.primera); n.name = nombre; n.position.copy(pos); n.rotation.set(rot.x, rot.y, rot.z, 'YXZ'); this.r.add(n); return n;
  }
  caja(t, mat, pos, rot, nombre) { const m = Math.min(t.x, t.y, t.z), g = m > 0.012 ? new RoundedBoxGeometry(t.x, t.y, t.z, 1, Math.min(0.006, m * 0.2)) : new THREE.BoxGeometry(t.x, t.y, t.z); return this.pieza(g, mat, pos, rot, nombre); }
  tubo(radio, largo, mat, centro, radio2 = -1, rot = V(Math.PI / 2, 0, 0), nombre = '') { return this.pieza(new THREE.CylinderGeometry(radio, radio2 < 0 ? radio : radio2, largo, 18), mat, centro, rot, nombre); }
  boca(pos, nombre = 'Boca2') { const b = new THREE.Object3D(); b.name = nombre; b.position.copy(pos); this.r.add(b); }
  fin() { if (this.l.length) { const n = malla(mergeGeometries(this.l), matArma(), !this.primera); n.name = 'Cuerpo'; this.r.add(n); } return this.r; }
}
const NEGRO = pm(C(0.06, 0.06, 0.065), 0.65, 0.4), ACERO = pm(C(0.55, 0.56, 0.58), 0.9, 0.25), MADERA = pm(C(0.38, 0.2, 0.09), 0, 0.55), OLIVA = pm(C(0.25, 0.29, 0.17), 0.1, 0.7), LATON = pm(C(0.75, 0.6, 0.25), 0.9, 0.3);
function construir(v, primera, enPistola) {
  const k = new Constr(primera), X90 = V(Math.PI / 2, 0, 0), Z90 = V(0, 0, Math.PI / 2), O = V(), negro = NEGRO, acero = ACERO, madera = MADERA, oliva = OLIVA, laton = LATON, ag = AGARRE[enPistola ? 'pistola' : 'fusil'], mano = ag.der, S = [-1, 1];
  switch (v) {
    case 'escopeta': k.caja(V(0.052, 0.05, 0.17), madera, V(0, 0.012, -0.36)); k.tubo(0.016, 0.36, negro, V(0, 0.022, -0.47)); k.tubo(0.02, 0.2, negro, V(0, 0.062, -0.6)); break;
    case 'recortada': k.tubo(0.019, 0.42, negro, V(-0.02, 0.06, -0.42)); k.tubo(0.019, 0.42, negro, V(0.02, 0.06, -0.42)); k.caja(V(0.07, 0.05, 0.2), madera, V(0, 0.02, -0.3)); k.boca(V(0, 0.06, -0.64)); break;
    case 'francotirador': case 'cerrojo': case 'tirador': case 'semi': {
      if (v === 'semi' && primera) break; // en primera persona usa el visor abierto del fusil
      const largo = v === 'cerrojo' ? 0.32 : 0.24;
      k.tubo(0.024, largo, negro, V(0, 0.168, -0.06)); k.tubo(0.032, 0.06, negro, V(0, 0.168, -0.06 - largo * 0.6), 0.026); k.tubo(0.03, 0.05, negro, V(0, 0.168, -0.06 + largo * 0.55), 0.027);
      k.tubo(0.011, 0.03, negro, V(0, 0.196, -0.06), -1, O); k.tubo(0.011, 0.03, negro, V(0.028, 0.168, -0.06), -1, Z90);
      k.caja(V(0.02, 0.05, 0.02), negro, V(0, 0.14, -0.12)); k.caja(V(0.02, 0.05, 0.02), negro, V(0, 0.14, 0.01));
      if (v !== 'semi') { k.tubo(0.012, 0.3, negro, V(0, 0.062, -0.83), 0.013); k.tubo(0.018, 0.05, negro, V(0, 0.062, -0.98)); k.caja(V(0.05, 0.03, 0.18), v === 'cerrojo' ? madera : oliva, V(0, 0.07, 0.24)); k.boca(V(0, 0.062, -1.01)); }
      break; }
    case 'subfusil': case 'silenciado': k.caja(V(0.03, 0.2, 0.035), negro, V(0, -0.12, -0.18)); if (v === 'silenciado') { k.tubo(0.026, 0.24, negro, V(0, 0.062, -0.8)); k.boca(V(0, 0.062, -0.93)); } break;
    case 'ametralladora': case 'pesada': {
      const gr = v === 'pesada'; k.caja(V(0.12, 0.12, 0.14), oliva, V(0.07, -0.06, -0.14)); k.tubo(gr ? 0.026 : 0.02, 0.4, negro, V(0, 0.062, -0.85));
      for (const s of S) k.tubo(0.008, 0.3, negro, V(0.07 * s, -0.08, -0.6), -1, V(0.6, 0, 0.35 * s)); if (gr) k.tubo(0.035, 0.22, negro, V(0, 0.062, -0.55)); k.boca(V(0, 0.062, -1.06)); break; }
    case 'tommy': k.tubo(0.085, 0.05, negro, V(0, -0.07, -0.22), -1, Z90); k.caja(V(0.045, 0.06, 0.16), madera, V(0, 0, -0.4)); k.caja(V(0.05, 0.05, 0.2), madera, V(0, 0.03, 0.22)); break;
    case 'famas':
      if (primera) { for (const s of S) k.caja(V(0.008, 0.02, 0.26), negro, V(0.05 * s, 0.085, -0.12)); break; }
      k.caja(V(0.02, 0.04, 0.3), negro, V(0, 0.19, -0.12)); k.caja(V(0.025, 0.06, 0.02), negro, V(0, 0.16, -0.26)); break;
    case 'blaster': k.caja(V(0.075, 0.09, 0.42), pm(C(0.85, 0.86, 0.88), 0.2, 0.4), V(0, 0.02, -0.22)); k.tubo(0.022, 0.3, negro, V(0, 0.062, -0.55)); k.tubo(0.012, 0.02, pm(C(1, 0.2, 0.15), 0, 0.3, 4), V(0, 0.062, -0.71)); k.boca(V(0, 0.062, -0.72)); break;
    case 'cohete': {
      const verde = pm(C(0.28, 0.33, 0.2), 0.2, 0.6); k.tubo(0.075, 1.15, verde, V(0, 0.12, -0.25)); k.tubo(0.09, 0.14, negro, V(0, 0.12, -0.84), 0.075); k.tubo(0.085, 0.1, negro, V(0, 0.12, 0.35), 0.075);
      k.caja(V(0.03, 0.12, 0.05), negro, V(0, -0.02, 0.1)); k.caja(V(0.03, 0.12, 0.05), negro, V(0, -0.02, -0.3));
      for (const s of S) { k.caja(V(0.006, 0.09, 0.03), negro, V(-0.135 + 0.048 * s, 0.17, -0.2)); k.caja(V(0.1, 0.006, 0.03), negro, V(-0.135, 0.17 + 0.045 * s, -0.2)); k.caja(V(0.018, 0.002, 0.002), laton, V(-0.135 + 0.032 * s, 0.17, -0.2)); }
      k.caja(V(0.002, 0.02, 0.002), laton, V(-0.135, 0.138, -0.2)); k.caja(V(0.05, 0.02, 0.03), negro, V(-0.09, 0.125, -0.2));
      k.pieza(new THREE.CylinderGeometry(0, 0.06, 0.14, 18), pm(C(0.35, 0.36, 0.3), 0.4, 0.5), V(0, 0.12, -0.96), V(-Math.PI / 2, 0, 0), 'Ojiva'); k.boca(V(0, 0.12, -1)); break; }
    case 'ballesta':
      k.caja(V(0.05, 0.06, 0.7), madera, V(0, 0.02, -0.2)); for (const s of S) k.caja(V(0.32, 0.025, 0.03), negro, V(0.16 * s, 0.05, -0.5), V(0, 0.35 * s, 0));
      k.caja(V(0.56, 0.006, 0.006), pm(C(0.85, 0.85, 0.8), 0, 0.8), V(0, 0.055, -0.28)); k.tubo(0.006, 0.45, pm(C(0.5, 0.35, 0.2), 0, 0.6), V(0, 0.08, -0.4), -1, X90, 'Virote'); k.tubo(0.004, 0.09, pm(C(0.95, 0.12, 0.08), 0, 0.4, 2), V(0, 0.08, -0.66), 0.018);
      k.caja(V(0.05, 0.08, 0.16), madera, V(0, -0.03, 0.18)); for (const s of S) k.caja(V(0.004, 0.03, 0.006), negro, V(0.012 * s, 0.115, -0.1)); k.caja(V(0.026, 0.03, 0.006), negro, V(0, 0.09, -0.1)); k.caja(V(0.004, 0.05, 0.006), laton, V(0, 0.1, -0.54)); k.boca(V(0, 0.08, -0.65)); break;
    case 'bayoneta': {
      const hierro = pm(C(0.2, 0.2, 0.22), 0.7, 0.4); k.tubo(0.015, 1.25, hierro, V(0, 0.062, -0.78)); k.caja(V(0.046, 0.045, 1), madera, V(0, 0.03, -0.62)); k.caja(V(0.05, 0.07, 0.26), madera, V(0, 0.02, -0.02)); k.caja(V(0.044, 0.1, 0.3), madera, V(0, -0.03, 0.22), V(-0.22, 0, 0));
      k.caja(V(0.012, 0.05, 0.1), acero, V(0.03, 0.04, -0.06)); k.caja(V(0.012, 0.045, 0.016), acero, V(0.036, 0.08, -0.02), V(-0.5, 0, 0)); for (const z of [-0.45, -0.85, -1.08]) k.caja(V(0.05, 0.052, 0.022), laton, V(0, 0.036, z));
      for (const s of S) k.caja(V(0.006, 0.02, 0.008), hierro, V(0.0085 * s, 0.1, -0.2)); k.caja(V(0.023, 0.014, 0.012), hierro, V(0, 0.083, -0.2)); k.caja(V(0.0045, 0.032, 0.01), laton, V(0, 0.091, -1.34)); k.caja(V(0.008, 0.03, 0.42), acero, V(0, 0.02, -1.56), O, 'Hoja_bayoneta'); k.boca(V(0, 0.062, -1.42)); break; }
    case 'revolver_sil': k.tubo(0.02, 0.2, negro, V(0, 0.05, -0.43)); k.tubo(0.0215, 0.012, acero, V(0, 0.05, -0.335)); // sigue con el revólver
    // eslint-disable-next-line no-fallthrough
    case 'revolver':
      k.tubo(0.032, 0.05, acero, V(0, 0.035, -0.06), -1, X90, 'Tambor'); k.tubo(0.011, 0.24, acero, V(0, 0.05, -0.22)); k.caja(V(0.012, 0.03, 0.2), acero, V(0, 0.068, -0.2)); k.caja(V(0.022, 0.08, 0.04), madera, V(0, -0.04, 0.05), V(0.3, 0, 0)); k.caja(V(0.004, 0.018, 0.012), laton, V(0, 0.091, -0.29)); k.boca(V(0, 0.05, v === 'revolver' ? -0.35 : -0.54)); break;
    case 'uzis':
      for (const x of [0, -0.28]) {
        k.caja(V(0.042, 0.062, 0.27), negro, V(x, 0.05, -0.05)); k.caja(V(0.034, 0.012, 0.2), acero, V(x, 0.086, -0.05)); k.tubo(0.012, 0.07, acero, V(x, 0.052, -0.215)); k.caja(V(0.034, 0.12, 0.046), negro, V(x, -0.035, 0.06), V(0.12, 0, 0)); k.caja(V(0.022, 0.13, 0.03), acero, V(x, -0.135, 0.073), V(0.12, 0, 0));
        k.caja(V(0.012, 0.012, 0.07), negro, V(x, -0.004, 0)); k.caja(V(0.012, 0.045, 0.01), negro, V(x, 0.018, -0.035)); k.caja(V(0.004, 0.018, 0.008), laton, V(x, 0.099, -0.16)); for (const s of S) k.caja(V(0.006, 0.018, 0.008), negro, V(x + 0.011 * s, 0.099, 0.06));
      }
      k.boca(V(0, 0.052, -0.25)); k.boca(V(-0.28, 0.052, -0.25), 'BocaIzq'); break;
    case 'cuchillo': k.caja(V(0.025, 0.11, 0.03), negro, mano.clone()); k.caja(V(0.05, 0.012, 0.04), negro, mano.clone().add(V(0, 0.062, -0.012))); k.caja(V(0.005, 0.034, 0.2), acero, mano.clone().add(V(0, 0.15, -0.06)), V(1.05, 0, 0)); k.caja(V(0.004, 0.024, 0.05), acero, mano.clone().add(V(0, 0.247, -0.105)), V(0.85, 0, 0)); k.caja(V(0.007, 0.008, 0.17), negro, mano.clone().add(V(0, 0.15, -0.055)), V(1.05, 0, 0)); break;
    // hojas de luz, de diseño propio: la de faro es recta, ancha y dorada, con guarda de farol; la de niebla es curva y violeta, con guarda de media luna
    case 'hoja_faro': case 'hoja_niebla': {
      const col = Armas.d(v).color, faro = v === 'hoja_faro', metal = faro ? pm(C(0.78, 0.6, 0.28), 0.95, 0.28) : pm(C(0.3, 0.29, 0.34), 0.9, 0.3), cu = pm(faro ? C(0.1, 0.16, 0.28) : C(0.16, 0.06, 0.18), 0, 0.7), m = new Constr(primera), mango = m.r; mango.name = 'Mango'; mango.rotation.x = -Math.PI / 2;
      m.tubo(0.017, 0.25, cu, V(0, -0.015, 0), -1, O); for (let i = 0; i < 5; i++) m.tubo(0.0195, 0.008, metal, V(0, -0.115 + i * 0.05, 0), -1, O); m.pieza(new THREE.SphereGeometry(0.026, 16, 12), metal, V(0, -0.155, 0));
      if (faro) { for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; m.tubo(0.0045, 0.085, metal, V(Math.cos(a) * 0.034, 0.165, Math.sin(a) * 0.034), -1, O); } m.tubo(0.042, 0.012, metal, V(0, 0.122, 0), -1, O); m.tubo(0.044, 0.012, metal, V(0, 0.208, 0), 0.03, O); m.pieza(new THREE.SphereGeometry(0.022, 14, 10), pm(col, 0, 0.3, 4), V(0, 0.165, 0)); }
      else { const t = new THREE.TorusGeometry(0.062, 0.009, 8, 26, Math.PI); m.pieza(t, metal, V(0, 0.2, 0), V(Math.PI, 0, 0)); m.tubo(0.022, 0.05, metal, V(0, 0.135, 0), 0.016, O); } m.fin(); k.r.add(mango);
      const hoja = (g, x, z, mat, nombre) => { g = g.clone().scale(x, 1, z); g.translate(0, 0.7, 0); if (!faro) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) - 0.2; p.setX(i, p.getX(i) + 0.17 * y * y); } } const n = new THREE.Mesh(g, mat); n.name = nombre; mango.add(n); }; const fi = new THREE.CylinderGeometry(faro ? 0.014 : 0.004, 0.018, 0.98, 12, 14);
      hoja(fi, faro ? 1.7 : 1.25, 0.55, matHoja(col), 'Hoja'); hoja(fi, faro ? 3 : 2.5, 1.7, matHalo(col), 'Halo'); const luz = new THREE.Object3D(); luz.position.y = 0.6; luz.name = 'LuzSable'; luz.userData.luz = { color: col, alcance: 3.5, energia: 1.4 }; mango.add(luz); break; }
    case 'guantes': { const rojo = pm(C(0.75, 0.06, 0.05), 0, 0.45), g = new THREE.SphereGeometry(0.075, 24, 16); k.pieza(g, rojo, mano.clone().add(V(0, 0.02, -0.03))); k.pieza(g, rojo, ag.izq.clone().add(V(enPistola ? -0.05 : 0, 0.02, -0.03))); break; }
    case 'escudo': {
      const e = new Constr(primera), rojo = pm(C(0.55, 0.06, 0.05), 0, 0.6); e.r.name = 'Escudo'; e.r.position.copy(ag.izq).add(enPistola ? V(-0.22, 0.05, -0.3) : V(-0.05, 0.1, 0)); e.r.rotation.y = enPistola ? 0.25 : Math.PI / 2;
      for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.16; e.caja(V(0.14, 1.05, 0.03), rojo, V(Math.sin(a) * 0.42, 0, -0.42 + Math.cos(a) * 0.42), V(0, -a, 0)); }
      e.caja(V(0.72, 0.03, 0.06), laton, V(0, 0.51, 0.02)); e.caja(V(0.72, 0.03, 0.06), laton, V(0, -0.51, 0.02)); const um = new THREE.SphereGeometry(0.09, 20, 14); um.scale(1, 0.5, 1); e.pieza(um, laton, V(0, 0, 0.02)); e.caja(V(0.02, 0.9, 0.02), laton, V()); k.r.add(e.fin()); break; }
  }
  return k.fin();
}
const _variantes = {};
export function piezasDe(v, primera, enPistola) { const c = v + primera + enPistola; return (_variantes[c] || (_variantes[c] = construir(v, primera, enPistola))).clone(true); }
// Arma suelta completa (para el piso y el menú): cuerpo + piezas de la variante
export function armaSuelta(v) { const o = new THREE.Group(), f = base('fusil'); o.add(f); aplicarVariante(v, f, null, f, {}, false); return o; }
const SIN_BASE = ['cohete', 'ballesta', 'bayoneta', 'uzis'], SIN_CARGADOR = ['escopeta', 'recortada', 'bayoneta', 'tommy'];
function aplicarVariante(v, fusil, pistola, padre, partes, primera) {
  if (!partes[v]) { const r = piezasDe(v, primera, padre === pistola); padre.add(r); partes[v] = r; }
  for (const k in partes) partes[k].visible = k === v;
  const oculta = Armas.esMano(v) || Armas.d(v).agarre === 'sable' || SIN_BASE.includes(v);
  for (const b of [fusil, pistola]) if (b) for (const m of b.children) if (m.isMesh) m.visible = !oculta;
  const c = fusil.getObjectByName('Cargador'); if (c && !oculta) c.visible = !SIN_CARGADOR.includes(v);
}

// ---- animación ----
let _clips = null;
function clips() {
  if (_clips) return _clips; _clips = {};
  const br = (t) => BRAZOS.some((h) => t.name.startsWith(h)), nom = (n) => Modelos.soldado.animations.find((a) => a.name === n);
  for (const n of ['Idle', 'Walk', 'Jog_Fwd', 'Sprint', 'Crouch_Idle', 'Crouch_Fwd', 'Jump']) { const a = nom(n).clone(); a.tracks = a.tracks.filter((t) => !br(t) && !t.name.endsWith('.scale')); _clips[n] = a; }
  const p = nom('Pistol_Idle').clone(); p.tracks = p.tracks.filter((t) => br(t) && !t.name.endsWith('.scale')); _clips.brazos = p; const d = nom('Death01').clone(); d.tracks = d.tracks.filter((t) => !t.name.endsWith('.scale')); _clips.Death01 = d; return _clips;
}
const _a = V(), _b = V(), _c = V(), _d = V(), _n = V(), _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _M = new THREE.Matrix4(), _M2 = new THREE.Matrix4();
// posturas de esgrima: lugar de las manos respecto del pecho y hacia dónde apunta la hoja (x derecha, y arriba, -z adelante)
const pose = (x, y, z, a, b, c) => [V(x, y, z), new THREE.Quaternion().setFromUnitVectors(V(0, 0, -1), V(a, b, c).normalize())], DURA = [0.38, 0.38, 0.42, 0.62];
const POSE = { quieto: pose(0.17, -0.22, -0.33, -0.12, 0.78, -0.6), guardia: pose(0.12, -0.04, -0.4, -0.62, 0.76, -0.18) };
const TAJOS = [[pose(0.32, 0.2, -0.22, 0.55, 0.75, 0.2), pose(0.06, 0.02, -0.5, 0, 0.15, -1), pose(-0.2, -0.2, -0.32, -0.85, -0.35, -0.4)], [pose(-0.16, 0.04, -0.32, -0.9, 0.3, 0), pose(0.05, 0, -0.5, 0, 0.05, -1), pose(0.32, -0.06, -0.3, 0.92, 0, -0.2)], [pose(0.28, -0.3, -0.27, 0.65, -0.65, -0.25), pose(0.1, 0, -0.5, 0.1, 0, -1), pose(-0.12, 0.24, -0.35, -0.45, 0.85, -0.2)], [pose(0.07, 0.36, -0.2, 0, 0.85, 0.45), pose(0.04, 0.12, -0.5, 0, 0.4, -0.9), pose(0.02, -0.28, -0.42, 0, -0.5, -0.86)]];
const LEJOS = [9, 24]; // metros a los que baja el detalle

export class Soldado extends THREE.Group {
  constructor(o = {}) {
    super(); this.primera = !!o.primera; this.color_equipo = o.color || C(0.85, 0.85, 0.85); this.velocidad = 0; this.agachado = false; this.en_el_aire = false; this.muerto = false; this.inclinacion = 0; this._ma = 0; this._ma_aire = 0; this.huesosFuera = []; this._acum = 0;
    const m = (this.modelo = clonar(Modelos.soldado.scene)); m.rotation.y = Math.PI; this.add(m); this.hs = {}; this.mallas = {};
    m.traverse((n) => { if (n.isBone) this.hs[n.name] = n; if (n.isSkinnedMesh) this.mallas[n.name] = n; });
    for (const k in this.mallas) { const n = this.mallas[k]; n.material = matSoldado(this.color_equipo); n.frustumCulled = false; n.castShadow = !this.primera; n.receiveShadow = true; n.visible = k === (this.primera ? 'Brazos' : 'LOD0'); if (this.primera ? k !== 'Brazos' : k === 'Brazos') n.removeFromParent(); }
    this.esqueleto = Object.values(this.mallas)[0].skeleton; this.pecho = this.hs[hueso('DEF-spine.003')];
    this.mixer = new THREE.AnimationMixer(m); this.acc = {}; const cl = clips();
    for (const k in cl) { if (k === 'Death01') continue; const a = this.mixer.clipAction(cl[k]); a.play(); a.setEffectiveWeight(k === 'brazos' || k === 'Idle' ? 1 : 0); this.acc[k] = a; } this.acc.Idle.time = Math.random() * 2;
    // arma en las manos
    this.soporte = new THREE.Group(); this.add(this.soporte); this.fusil = base('fusil', this.primera); this.soporte.add(this.fusil); this.cargador = this.fusil.getObjectByName('Cargador'); this.pistola = null;
    if (this.primera) { this.pistola = base('pistola', true); this.pistola.visible = false; this.soporte.add(this.pistola); }
    this.obj_der = new THREE.Object3D(); this.obj_izq = new THREE.Object3D(); this.fusil.add(this.obj_der, this.obj_izq); this.obj_der.position.copy(AGARRE.fusil.der); this.obj_izq.position.copy(AGARRE.fusil.izq);
    this.polos = [new THREE.Object3D(), new THREE.Object3D()]; this.fusil.add(...this.polos); this.polos[0].position.copy(this.obj_der.position).add(V(0.3, -0.5, 0.1)); this.polos[1].position.copy(this.obj_izq.position).add(V(-0.4, -0.5, 0));
    this.arma_actual = 'fusil'; this.variante_actual = 'fusil'; this.partes = {}; this.hoja = null; this.escudo_nodo = null; this.uzi_izq = false; this._luz = null; if (this.primera) this.traverse((n) => { if (n.isMesh) n.castShadow = false; });
    this.palma = {}; this.localMano = {};
    for (const l of ['R', 'L']) {
      const i = this.esqueleto.bones.indexOf(this.hs['DEF-hand_' + l]), inv = this.esqueleto.boneInverses[i], p = V(0, -1, 0).transformDirection(inv), y = V(0, 1, 0); p.addScaledVector(y, -p.dot(y)).normalize();
      this.localMano[l] = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(y, p, V().crossVectors(y, p))).invert();
    }
  }
  usar(tipo) {
    if (tipo === this.arma_actual) return; if (!this.pistola && tipo === 'pistola') { this.pistola = base('pistola', false); this.pistola.visible = false; this.soporte.add(this.pistola); } this.arma_actual = tipo; const corta = tipo === 'pistola' || (this.primera && tipo === 'uzis'), n = corta ? this.pistola : this.fusil;
    this.fusil.visible = !corta; if (this.pistola) this.pistola.visible = corta; n.add(this.obj_der, this.obj_izq, ...this.polos); this.obj_der.position.copy(AGARRE[tipo].der); this.obj_izq.position.copy(AGARRE[tipo].izq);
    this.polos[0].position.copy(this.obj_der.position).add(V(0.3, -0.5, 0.1)); this.polos[1].position.copy(this.obj_izq.position).add(V(-0.4, -0.5, 0)); this.cargador = n.getObjectByName('Cargador');
  }
  _padre(v) { const g = Armas.d(v).agarre; return this.pistola && (this.primera ? ['pistola', 'mano'].includes(g) : g === 'pistola' && v !== 'uzis') ? this.pistola : this.fusil; }
  // aspecto: reemplaza el uniforme por el traje elegido, armado por nivel de detalle
  aspecto(n) { if (!SKINS[n]) n = 'tripulante'; if (n === this.skin) return; for (const k in this._ropa || {}) for (const m of this._ropa[k]) m.removeFromParent(); this.skin = n; this._ropa = {}; this._ver_ropa(); }
  _ver_ropa() {
    const niv = this.primera ? 'brazos' : this._lod && this._lod !== 'LOD0' ? 1 : 0, con = !!SKINS[this.skin]?.armar; if (con && !this._ropa[niv]) { const b = Object.values(this.mallas)[0]; this._ropa[niv] = vestir(this.skin, niv, this.color_equipo, this.esqueleto, b.bindMatrix); for (const m of this._ropa[niv]) { b.parent ? b.parent.add(m) : this.modelo.add(m); m.position.copy(b.position); m.quaternion.copy(b.quaternion); m.scale.copy(b.scale); if (this.primera) m.castShadow = false; } }
    for (const k in this._ropa || {}) for (const m of this._ropa[k]) m.visible = con && k === String(niv); for (const k in this.mallas) this.mallas[k].visible = !con && k === (this.primera ? 'Brazos' : this._lod || 'LOD0');
  }
  variante(v) {
    this.variante_actual = v; if (!this.primera) { const g = Armas.d(v).agarre; this.usar(g === 'sable' ? 'sable' : v === 'uzis' ? 'uzis' : g === 'pistola' ? 'pistola' : 'fusil'); const c = g === 'sable' ? this : this.arma_nodo(); if (this.polos[0].parent !== c) c.add(...this.polos); if (g === 'sable') { this.polos[0].position.set(0.62, 0.95, 0.12); this.polos[1].position.set(-0.6, 0.95, 0.05); } this._giro = null; }
    aplicarVariante(v, this.fusil, this.pistola, this._padre(v), this.partes, this.primera); const p = this.partes[v];
    const e = p.getObjectByName('Escudo'); if (e) this.escudo_nodo = e; this.hoja = p.getObjectByName('Hoja') || null;
    if (this._luz) { this._luz.quitar(); this._luz = null; } const l = p.getObjectByName('LuzSable'); if (l) this._luz = luces.fija(l, l.userData.luz);
  }
  boca() { const p = this.partes[this.variante_actual]; if (this.uzi_izq && this.variante_actual === 'uzis') return p.getObjectByName('BocaIzq'); return (p && p.getObjectByName('Boca2')) || this._padre(this.variante_actual).getObjectByName('Boca'); }
  arma_nodo() { return this.arma_actual === 'pistola' || (this.primera && this.arma_actual === 'uzis') ? this.pistola : this.fusil; }
  hueso(n) { return this.hs[hueso(n)]; }

  proceso(dt) {
    if (this._fog && this._fog.visible) { this._fogT -= dt; if (this._fogT <= 0) this._fog.visible = false; }
    if (this._gv > 0) this._gv -= dt;
    if (this.muerto) { this.mixer.update(dt); this._sinHuesos(); return; }
    // los que están lejos se animan menos seguido
    if (!this.primera && G.camara) {
      _a.setFromMatrixPosition(this.matrixWorld); _b.setFromMatrixPosition(G.camara.matrixWorld); const d = _a.distanceTo(_b) * (G.camara.fov / 74), n = d < LEJOS[0] ? 'LOD0' : d < LEJOS[1] ? 'LOD1' : 'LOD2';
      if (n !== this._lod) { this._lod = n; this._ver_ropa(); }
      this._acum += dt; if (this._acum < (d < 20 ? 0 : d < 45 ? 0.03 : 0.06)) return; dt = this._acum; this._acum = 0;
    }
    this._ma = acercar(this._ma, this.agachado ? 1 : 0, dt * 6); this._ma_aire = acercar(this._ma_aire, this.en_el_aire ? 1 : 0, dt * 9);
    const a = this.acc, v = clamp(this.velocidad, 0, 7), tr = (x, l, r) => clamp((x - l) / (r - l), 0, 1), p1 = tr(v, 0, 1.7), p2 = tr(v, 1.7, 4.2), p3 = tr(v, 4.2, 7), w = [1 - p1, p1 * (1 - p2), p2 * (1 - p3), p3], c = tr(this.velocidad, 0, 2.6), g = this._ma, h = 1 - this._ma_aire;
    const P = ['Idle', 'Walk', 'Jog_Fwd', 'Sprint']; for (let i = 0; i < 4; i++) a[P[i]].setEffectiveWeight(w[i] * (1 - g) * h); a.Crouch_Idle.setEffectiveWeight((1 - c) * g * h); a.Crouch_Fwd.setEffectiveWeight(c * g * h); a.Jump.setEffectiveWeight(this._ma_aire);
    // los pasos van en fase para que la mezcla no arrastre los pies
    const DU = [a.Walk, a.Jog_Fwd, a.Sprint].map((x) => x.getClip().duration), W = w[1] + w[2] + w[3]; if (W > 0) { const du = (DU[0] * w[1] + DU[1] * w[2] + DU[2] * w[3]) / W; this._fase = ((this._fase || 0) + dt / du) % 1; a.Walk.time = this._fase * DU[0]; a.Jog_Fwd.time = this._fase * DU[1]; a.Sprint.time = this._fase * DU[2]; }
    this.mixer.update(dt); this._dtp = dt; this._postura();
  }
  _postura() {
    this.updateMatrixWorld(true);
    if (!this.primera) { const p = _a.setFromMatrixPosition(this.pecho.matrixWorld); this.worldToLocal(p); if (this.arma_actual === 'sable') { if (this._tor) { this.pecho.rotateY(this._tor); this.pecho.updateMatrixWorld(true); } this._esgrima(p, this._dtp); this.soporte.updateMatrixWorld(true); this._brazo('R', this.obj_der, this.polos[0]); this._brazo('L', this.obj_izq, this.polos[1]); this._sinHuesos(); this._estela(); return; } this.soporte.position.set(p.x + EN_PECHO.x, p.y + EN_PECHO.y, p.z - EN_PECHO.z); const g = this._gv > 0 ? Math.sin((1 - this._gv / 0.32) * Math.PI) : 0; this.soporte.position.z -= g * 0.25; this.soporte.rotation.set(this.inclinacion * 0.8 - g * 0.9, g * 0.5, 0, 'YXZ'); this.soporte.updateMatrixWorld(true); }
    this._brazo('R', this.obj_der, this.polos[0]); this._brazo('L', this.obj_izq, this.polos[1]); this._sinHuesos();
  }
  // estela que deja el filo durante el tajo
  _estela() {
    const m = this.partes[this.variante_actual]?.getObjectByName('Mango'); if (!m) return; const L = (this._ras ||= []); if (this._tajo && this._tajo.t / this._tajo.d < 0.75) { L.unshift([m.localToWorld(V(0, 0.45, 0)), m.localToWorld(V(this.variante_actual === 'hoja_faro' ? 0 : 0.17, 1.17, 0))]); if (L.length > 14) L.pop(); } else L.length = Math.max(0, L.length - 2);
    if (!this._cin) { if (!L.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(480 * 3), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(480 * 3), 3)); this._cin = new THREE.Mesh(g, (Soldado._mCin ||= new THREE.MeshBasicNodeMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }))); this._cin.frustumCulled = false; }
    const c = this._cin; if (L.length < 2) { c.removeFromParent(); return; } if (c.parent !== G.escena) G.escena.add(c); const P = c.geometry.attributes.position, K = c.geometry.attributes.color, q = Armas.d(this.variante_actual).color; // curva suave entre las posiciones guardadas (Catmull-Rom), así el arco no queda con puntas
    const N = L.length, S = []; for (let i = 0; i < N - 1; i++) { const q0 = L[Math.max(0, i - 1)], q1 = L[i], q2 = L[i + 1], q3 = L[Math.min(N - 1, i + 2)]; for (let k = 0; k < 6; k++) { const t = k / 6, e = (a, b, c2, d) => 0.5 * (2 * b + (c2 - a) * t + (2 * a - 5 * b + 4 * c2 - d) * t * t + (3 * b - a - 3 * c2 + d) * t * t * t), m = (z) => V(e(q0[z].x, q1[z].x, q2[z].x, q3[z].x), e(q0[z].y, q1[z].y, q2[z].y, q3[z].y), e(q0[z].z, q1[z].z, q2[z].z, q3[z].z)); S.push([m(0), m(1)]); } } S.push(L[N - 1]);
    let n = 0; for (let i = 0; i < S.length - 1 && n < 474; i++) { const f = (1 - i / S.length) ** 2, h = (1 - (i + 1) / S.length) ** 2; for (const [p, k] of [[S[i][0], f * 0.2], [S[i][1], f], [S[i + 1][1], h], [S[i][0], f * 0.2], [S[i + 1][1], h], [S[i + 1][0], h * 0.2]]) { P.setXYZ(n, p.x, p.y, p.z); K.setXYZ(n++, q.r * k * 2.4, q.g * k * 2.4, q.b * k * 2.4); } } c.geometry.setDrawRange(0, n); P.needsUpdate = K.needsUpdate = true;
  }
  _brazo(l, obj, polo) {
    const s = this.hs['DEF-upper_arm_' + l], f = this.hs['DEF-forearm_' + l], h = this.hs['DEF-hand_' + l], S = _a.setFromMatrixPosition(s.matrixWorld), E = _b.setFromMatrixPosition(f.matrixWorld), H = _c.setFromMatrixPosition(h.matrixWorld);
    const L1 = S.distanceTo(E), L2 = E.distanceTo(H), T = V().setFromMatrixPosition(obj.matrixWorld), K = V().setFromMatrixPosition(polo.matrixWorld), u = T.clone().sub(S); let D = u.length(); u.divideScalar(D || 1); D = clamp(D, Math.abs(L1 - L2) + 0.001, L1 + L2 - 0.001);
    const k = K.sub(S); k.addScaledVector(u, -k.dot(u)).normalize(); const x = (L1 * L1 - L2 * L2 + D * D) / (2 * D), y = Math.sqrt(Math.max(0, L1 * L1 - x * x)), nE = S.clone().addScaledVector(u, x).addScaledVector(k, y), nH = S.clone().addScaledVector(u, D);
    this._apuntar(s, E.clone().sub(S), nE.clone().sub(S)); _b.setFromMatrixPosition(f.matrixWorld); _c.setFromMatrixPosition(h.matrixWorld); this._apuntar(f, _c.clone().sub(_b), nH.sub(_b));
    // orientación de la mano
    const nodo = this.arma_nodo(), A = AGARRE[this.arma_actual][l], ded = A[0].clone().transformDirection(nodo.matrixWorld), pal = A[1].clone().transformDirection(nodo.matrixWorld); pal.addScaledVector(ded, -pal.dot(ded)).normalize();
    _q1.setFromRotationMatrix(_M.makeBasis(ded, pal, V().crossVectors(ded, pal))).multiply(this.localMano[l]); f.getWorldQuaternion(_q2); h.quaternion.copy(_q2.invert().multiply(_q1)); h.updateMatrixWorld(true);
  }
  _apuntar(b, de, a) { _q1.setFromUnitVectors(de.normalize(), a.normalize()); b.parent.getWorldQuaternion(_q2); b.getWorldQuaternion(_q3); b.quaternion.copy(_q2.invert().multiply(_q1.multiply(_q3))); b.updateMatrixWorld(true); }
  _sinHuesos() { for (const b of this.huesosFuera) { b.scale.setScalar(0.001); b.updateMatrixWorld(true); } }

  morir() {
    if (this.muerto) return; if (this._cin) this._cin.removeFromParent(); this.muerto = true; this.mixer.stopAllAction(); const a = this.mixer.clipAction(clips().Death01); a.reset(); a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; a.setEffectiveWeight(1); a.play(); this.mixer.update(0);
    const s = this.soporte; if (this._luz) { this._luz.quitar(); this._luz = null; } G.escena.attach(s); const y = s.position.y; animar(0.5, (u) => { s.position.y = y - 1.2 * u * u; }); luego(8, () => s.removeFromParent());
  }
  disparo_visual() {
    if (!this._fog) { const f = (this._fog = new THREE.Sprite(matFogonazo())); f.scale.setScalar(0.22); f.position.z = -0.08; f.visible = false; }
    const b = this.boca(); if (this._fog.parent !== b) b.add(this._fog); this._fog.visible = true; this._fog.scale.setScalar(0.18 + Math.random() * 0.14); this._fogT = 0.04;
  }
  // golpe con armas de mano visto desde afuera
  golpe_visual(i) { if (this.arma_actual === 'sable') { this._ci = i ?? ((this._ci ?? -1) + 1) % 4; this._tajo = { i: this._ci, t: 0, d: DURA[this._ci] }; } else this._gv = 0.32; }
  // esgrima vista desde afuera: la mano y la hoja siguen posturas clave y el torso acompaña
  _esgrima(p, dt) {
    const S = this.soporte, T = this._tajo, k = this._giro || (this._giro = { p: POSE.quieto[0].clone(), q: POSE.quieto[1].clone() }); let gi = 0; if (T) {
      T.t += dt; const u = T.t / T.d, [a, b, c] = TAJOS[T.i], w = suave(0.18, 0.58, u); if (u >= 1) this._tajo = null; if (u < 0.18) { k.p.lerp(a[0], Math.min(1, dt * 26)); k.q.slerp(a[1], Math.min(1, dt * 26)); } else if (u < 0.7) { if (w < 0.5) { k.p.copy(a[0]).lerp(b[0], w * 2); k.q.copy(a[1]).slerp(b[1], w * 2); } else { k.p.copy(b[0]).lerp(c[0], w * 2 - 1); k.q.copy(b[1]).slerp(c[1], w * 2 - 1); } }
      gi = [0.45, -0.45, 0.35, 0.1][T.i] * (u < 0.18 ? -u / 0.18 : u < 0.6 ? lerp(-1, 1, (u - 0.18) / 0.42) : 1 - (u - 0.6) / 0.4);
    } if (!this._tajo) { const h = POSE[this.guardia ? 'guardia' : 'quieto'], q = Math.min(1, dt * (this.guardia ? 18 : 9)); k.p.lerp(h[0], q); k.q.slerp(h[1], q); }
    this._tor = lerp(this._tor || 0, gi, Math.min(1, dt * 20)); S.position.copy(p).add(k.p); S.position.y += Math.sin(this.inclinacion) * 0.25; S.quaternion.copy(k.q); if (this.sin_hoja !== this._sh) { this._sh = this.sin_hoja; this.partes[this.variante_actual].visible = !this.sin_hoja; }
  }
  liberar() { if (this._cin) { this._cin.removeFromParent(); this._cin.geometry.dispose(); this._cin = null; } if (this._luz) this._luz.quitar(); this._luz = null; this.mixer.stopAllAction(); this.soporte.removeFromParent(); this.removeFromParent(); }
}
