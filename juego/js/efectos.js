// Efectos: partículas (humo, fuego, chispas, agua), escombros, luces dinámicas de cupo fijo, calcos y carteles.
import { THREE, V, G, C, TAU, azar, azarI, clamp, lerp, luego, animar, salida, posMundo, mas, por, norm } from './base.js';
import { Fn, attribute, vec2, vec3, vec4, float, positionGeometry, cameraViewMatrix, cameraProjectionMatrix, cos, sin, texture, varying, select, normalize, length, max, uv, mix } from 'three/tsl';
import { Juego } from './ajustes.js';
import { Sonido } from './sonido.js';
import { matArma, atlasCalcos } from './materiales.js';

// ---- luces: siempre la misma cantidad en la escena, se reparten entre los pedidos más importantes ----
class Luces {
  constructor() { this.l = []; this.ped = []; }
  armar(escena, n) { for (const q of this.l) q.removeFromParent(); this.l = []; for (let i = 0; i < n; i++) { const q = new THREE.PointLight(0xffffff, 0, 10, 1.4); q.position.set(0, -50, 0); escena.add(q); this.l.push(q); } }
  fija(nodo, o) { const h = { nodo, color: o.color, alcance: o.alcance, energia: o.energia, quitar: () => { const i = this.ped.indexOf(h); if (i >= 0) this.ped.splice(i, 1); } }; this.ped.push(h); return h; }
  // destello que se apaga solo; curva(u) opcional
  flash(pos, o) { const h = this.fija(pos.clone ? pos.clone() : pos, o), e = o.energia; animar(o.dura, (u) => { h.energia = e * (o.curva ? o.curva(u) : 1 - u); }, () => h.quitar()); return h; }
  proceso() {
    const c = G.camara ? V().setFromMatrixPosition(G.camara.matrixWorld) : V(), l = []; // ojo: matrixWorld de la cámara ya está al día
    for (const h of this.ped) { if (h.energia <= 0.01) continue; let p; if (h.nodo.isVector3) p = h.nodo; else { if (!h.nodo.parent && !h.nodo.isScene) continue; let v = true; for (let n = h.nodo; n; n = n.parent) if (!n.visible) { v = false; break; } if (!v) continue; p = posMundo(h.nodo); } const d = p.distanceTo(c); l.push({ h, p, w: h.energia * h.alcance / Math.max(1.5, d - h.alcance * 0.5) }); }
    l.sort((a, b) => b.w - a.w); for (let i = 0; i < this.l.length; i++) { const q = this.l[i], x = l[i]; if (!x) { q.intensity = 0; continue; } q.position.copy(x.p); q.color.set(x.h.color); q.distance = x.h.alcance; q.intensity = x.h.energia * Math.PI; }
  }
  limpiar() { this.ped.length = 0; }
}
export const luces = new Luces();

// ---- partículas ----
const MAXP = 2600, CAMPOS = 7;
class Particulas {
  constructor() { this.l = []; this.emisores = new Set(); this.box = []; }
  armar(escena) {
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
    const mk = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAXP * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; };
    this.aP = mk(4); this.aC = mk(4); this.aE = mk(4); g.setAttribute('pPos', this.aP); g.setAttribute('pCol', this.aC); g.setAttribute('pEst', this.aE); g.instanceCount = 0;
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }); m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor; m.premultipliedAlpha = true;
    const P = attribute('pPos', 'vec4'), E = attribute('pEst', 'vec4'), Q = positionGeometry.xy;
    // pEst: xyz = estiramiento en el mundo (chispas); w = giro + 10*dibujo
    m.vertexNode = Fn(() => {
      const c = cameraViewMatrix.mul(vec4(P.xyz, 1)).toVar(), e = cameraViewMatrix.mul(vec4(E.xyz, 0)).toVar(), le = length(e.xyz), a = E.w.mod(10), s = P.w;
      const gir = vec2(Q.x.mul(cos(a)).sub(Q.y.mul(sin(a))), Q.x.mul(sin(a)).add(Q.y.mul(cos(a)))).mul(s), d = normalize(e.xy.add(vec2(0.00001, 0))), est = d.mul(Q.y).mul(length(e.xy).add(s)).add(vec2(d.y.negate(), d.x).mul(Q.x).mul(s));
      return cameraProjectionMatrix.mul(c.add(vec4(select(le.greaterThan(0.001), est, gir), 0, 0)));
    })();
    const col = varying(attribute('pCol', 'vec4')), til = varying(E.w.div(10).floor());
    const u = uv(), t = texture(atlasHumo(), vec2(u.x.add(til.mod(2)), u.y.add(til.div(2).floor())).mul(0.5));
    m.colorNode = vec4(col.rgb.mul(t.a).mul(mix(float(1), t.r, 0.75)), col.a.mul(t.a)); m.toneMapped = true;
    this.m = new THREE.Mesh(g, m); this.m.frustumCulled = false; this.m.renderOrder = 20; escena.add(this.m);
    this.cajas = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardNodeMaterial({ roughness: 0.9 }), 500); this.cajas.count = 0; this.cajas.frustumCulled = false; this.cajas.castShadow = true; this.cajas.receiveShadow = true; this.cajas.setColorAt(0, C(1, 1, 1)); this.cajas.instanceMatrix.setUsage(THREE.DynamicDrawUsage); escena.add(this.cajas);
  }
  // o: n, vida, v:[min,max], g, dir, abre (grados), freno, esc:[min,max], crece:[...], col:[[r,g,b,a],...], suma, dib, estira, caja:[x,y,z], rebote
  chorro(pos, o) {
    const k = 1, n = Math.max(1, Math.round(o.n * k)), dir = o.dir ? norm(o.dir) : V(0, 1, 0), t = Math.abs(dir.y) < 0.95 ? V(0, 1, 0) : V(1, 0, 0), a = norm(V().crossVectors(dir, t)), b = V().crossVectors(dir, a), cosA = Math.cos((o.abre ?? 180) * Math.PI / 180);
    let piso = -99; if (o.caja && G.mundo) { const h = G.mundo.rayo(pos, V(pos.x, pos.y - 6, pos.z), 1); if (h) piso = h.position.y; }
    const luz = o.suma || o.propia ? 1 : G.luzEn ? G.luzEn(pos) : 1;
    for (let i = 0; i < n; i++) {
      const c = lerp(cosA, 1, Math.random()), s = Math.sqrt(1 - c * c), f = Math.random() * TAU, v = azar(o.v[0], o.v[1]), d = V(dir.x * c + (a.x * Math.cos(f) + b.x * Math.sin(f)) * s, dir.y * c + (a.y * Math.cos(f) + b.y * Math.sin(f)) * s, dir.z * c + (a.z * Math.cos(f) + b.z * Math.sin(f)) * s);
      const p = { o, p: V(pos.x, pos.y, pos.z), v: por(d, v), t: -(1 - (o.explosivo ?? 1)) * Math.random() * o.vida, vida: o.vida * azar(0.85, 1.1), e: azar(o.esc[0], o.esc[1]), r: Math.random() * TAU, w: azar(-1.5, 1.5) * (o.giro ?? 1), freno: (o.freno || 0) * azar(1, 1.6), luz, dib: o.dib ?? azarI(3), piso };
      if (o.radio) p.p.add(V(azar(-1, 1) * o.radio, azar(-1, 1) * (o.radioY ?? o.radio), azar(-1, 1) * o.radio));
      if (o.caja) { if (this.box.length >= 500) this.box.shift(); p.e3 = V(Math.random() * 9, Math.random() * 9, Math.random() * 9); this.box.push(p); } else { if (this.l.length >= MAXP) this.l.shift(); this.l.push(p); }
    }
  }
  emisor(donde, o) { const h = { donde, o, ac: 0, activo: true, ritmo: o.ritmo, dir: null, quitar: () => this.emisores.delete(h) }; this.emisores.add(h); return h; }
  proceso(dt) {
    const cam = G.camara; if (!cam || !this.m) return; const cp = V().setFromMatrixPosition(cam.matrixWorld), fr = V(-cam.matrixWorld.elements[8], -cam.matrixWorld.elements[9], -cam.matrixWorld.elements[10]);
    for (const h of this.emisores) { if (!h.activo) continue; const p = h.donde.isVector3 ? h.donde : posMundo(h.donde), d = p.distanceTo(cp); if (d > 90) continue; h.ac += dt * h.ritmo * (d > 35 ? 0.4 : 1) * CAL(); const n = Math.floor(h.ac); if (n > 0) { h.ac -= n; this.chorro(p, { ...h.o, n, dir: h.dir || h.o.dir }); } }
    const mover = (p) => { p.t += dt; if (p.t < 0) return true; if (p.t >= p.vida) return false; const o = p.o; p.v.y += o.g * dt; if (o.gx) p.v.x += o.gx * dt; if (p.freno) { const l = p.v.length(); if (l > 0) p.v.multiplyScalar(Math.max(0, l - p.freno * dt) / l); } p.p.addScaledVector(p.v, dt); return true; };
    let w = 0; for (const p of this.l) if (mover(p)) { p.z = (p.p.x - cp.x) * fr.x + (p.p.y - cp.y) * fr.y + (p.p.z - cp.z) * fr.z; this.l[w++] = p; } this.l.length = w; this.l.sort((a, b) => b.z - a.z);
    const A = this.aP.array, K = this.aC.array, E = this.aE.array; let i = 0;
    for (const p of this.l) {
      if (p.t < 0 || p.z < 0.05) continue; const o = p.o, u = p.t / p.vida, cs = o.col, x = u * (cs.length - 1), j = Math.min(cs.length - 2, Math.floor(x)), f = x - j, a = cs[j], b = cs[j + 1] || a, cr = o.crece || [1, 1], y = u * (cr.length - 1), q = Math.min(cr.length - 2, Math.floor(y)), al = lerp(a[3], b[3], f) * Math.min(1, (p.z - 0.05) * 1.6), L = p.luz * (o.hdr || 1), k = i * 4;
      A[k] = p.p.x; A[k + 1] = p.p.y; A[k + 2] = p.p.z; A[k + 3] = p.e * lerp(cr[q], cr[q + 1], y - q) * (o.tam || 1); const R = lerp(a[0], b[0], f), Gg = lerp(a[1], b[1], f), B = lerp(a[2], b[2], f); K[k] = R * R * al * L; K[k + 1] = Gg * Gg * al * L; K[k + 2] = B * B * al * L; K[k + 3] = o.suma ? 0 : al;
      if (o.estira) { E[k] = p.v.x * o.estira; E[k + 1] = p.v.y * o.estira; E[k + 2] = p.v.z * o.estira; } else E[k] = E[k + 1] = E[k + 2] = 0; E[k + 3] = ((p.r + p.w * p.t + 50) % TAU) + 10 * p.dib; i++;
    }
    const g = this.m.geometry; g.instanceCount = i; this.m.visible = i > 0; for (const a of [this.aP, this.aC, this.aE]) { a.clearUpdateRanges(); a.addUpdateRange(0, i * 4); a.needsUpdate = true; }
    // escombros
    w = 0; const M = new THREE.Matrix4(), Qq = new THREE.Quaternion(), Eu = new THREE.Euler(), Cc = new THREE.Color();
    for (const p of this.box) if (mover(p)) { if (p.p.y < p.piso + 0.02 && p.v.y < 0) { p.p.y = p.piso + 0.02; if (p.v.y < -1) { p.v.y *= -0.3; p.v.x *= 0.5; p.v.z *= 0.5; } else { p.v.set(0, 0, 0); p.quieto = true; } } this.box[w] = p; const o = p.o, u = p.t / p.vida, s = p.e * (u > 0.85 ? (1 - u) / 0.15 : 1), rr = p.quieto ? 0 : p.t; Eu.set(p.e3.x + rr * 6, p.e3.y + rr * 4, p.e3.z); M.compose(p.p, Qq.setFromEuler(Eu), V(o.caja[0] * s, o.caja[1] * s, o.caja[2] * s)); this.cajas.setMatrixAt(w, M); const c = o.col[0]; this.cajas.setColorAt(w, Cc.setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace)); w++; }
    this.box.length = w; this.cajas.count = w; this.cajas.visible = w > 0; if (w) { this.cajas.instanceMatrix.needsUpdate = true; this.cajas.instanceColor.needsUpdate = true; }
  }
  limpiar() { this.l.length = 0; this.box.length = 0; this.emisores.clear(); }
}
export const part = new Particulas();
export const CAL = () => ({ baja: 0.4, media: 0.7 }[Juego.calidad] ?? 1);

// Atlas 2x2: tres bocanadas de humo con relieve y un punto suave (dibujo 3) para chispas y destellos
let _at = null;
export function atlasHumo() {
  if (_at) return _at; const N = 256, d = new Uint8Array(N * N * 4), S = 64, r = Array.from({ length: S * S }, Math.random), rd = (x, y) => r[((y & 63) << 6) | (x & 63)], no = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return lerp(lerp(rd(i, j), rd(i + 1, j), a), lerp(rd(i, j + 1), rd(i + 1, j + 1), a), b); }, fb = (x, y) => no(x, y) * 0.5 + no(x * 2.1, y * 2.1) * 0.27 + no(x * 4.3, y * 4.3) * 0.15 + no(x * 9, y * 9) * 0.08;
  for (let k = 0; k < 4; k++) for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
    const u = (x - 63.5) / 64, v = (y - 63.5) / 64, R = Math.hypot(u, v), i = ((y + (k >> 1) * 128) * N + x + (k & 1) * 128) * 4; let a, c = 1;
    if (k === 3) a = Math.max(0, 1 - R) ** 2.2; else { const f = fb(u * 2.6 + k * 17 + 20, v * 2.6 + k * 9 + 20), g = fb(u * 2.6 + k * 17 + 20.25, v * 2.6 + k * 9 + 19.7); a = clamp((1.02 - R) * 1.5 - (0.62 - f) * 2.4, 0, 1) * clamp((1 - R) * 4, 0, 1); a = a * a * (3 - 2 * a); c = clamp(0.72 + (f - g) * 2.4 + v * 0.16, 0.25, 1); }
    d[i] = d[i + 1] = d[i + 2] = c * 255; d[i + 3] = a * 255;
  }
  _at = new THREE.DataTexture(d, N, N); _at.magFilter = THREE.LinearFilter; _at.minFilter = THREE.LinearMipmapLinearFilter; _at.generateMipmaps = true; _at.needsUpdate = true; return _at;
}

// ---- calcos: agujeros, manchas, grietas... todos en una sola malla instanciada ----
export const CALCOS = { chapa: 0, abolladura: 1, astilla: 2, sangre: 3, grieta: 4, hollin: 5, marca: 6, tizne: 7 };
const MAXC = 700;
class Calcos {
  armar(escena) {
    const g = new THREE.PlaneGeometry(1, 1); this.a = new THREE.InstancedBufferAttribute(new Float32Array(MAXC * 2), 2); g.setAttribute('calco', this.a);
    this.m = new THREE.InstancedMesh(g, atlasCalcos(), MAXC); this.m.frustumCulled = false; this.m.receiveShadow = true; this.m.renderOrder = 2; this.libres = []; this.orden = []; const O = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = MAXC - 1; i >= 0; i--) { this.m.setMatrixAt(i, O); this.libres.push(i); } escena.add(this.m); this.O = O;
  }
  poner(tipo, pos, n, tam, giro = Math.random() * TAU, alfa = 1) {
    if (!this.m) return null; if (!this.libres.length) this.quitar(this.orden[0]); const i = this.libres.pop(), h = { i, tipo, pos: pos.clone(), n: n.clone(), tam }; this.orden.push(h);
    const z = norm(n), t = Math.abs(z.y) < 0.95 ? V(0, 1, 0) : V(1, 0, 0), x = norm(V().crossVectors(t, z)), y = V().crossVectors(z, x), c = Math.cos(giro), s = Math.sin(giro), X = por(mas(por(x, c), por(y, s)), tam), Y = por(mas(por(y, c), por(x, -s)), tam), p = mas(pos, por(z, 0.004 + (i % 7) * 0.0006));
    this.m.setMatrixAt(i, new THREE.Matrix4().makeBasis(X, Y, z).setPosition(p)); this.a.setXY(i, CALCOS[tipo], alfa); this.m.instanceMatrix.needsUpdate = true; this.a.needsUpdate = true; return h;
  }
  alfa(h, a) { if (h && h.i >= 0) { this.a.setY(h.i, a); this.a.needsUpdate = true; } }
  quitar(h) { if (!h || h.i < 0) return; this.m.setMatrixAt(h.i, this.O); this.m.instanceMatrix.needsUpdate = true; this.libres.push(h.i); h.i = -1; const k = this.orden.indexOf(h); if (k >= 0) this.orden.splice(k, 1); }
  limpiar() { for (const h of this.orden.slice()) this.quitar(h); }
}
export const calcos = new Calcos();

// ---- carteles ----
export const textosVivos = new Set(); // lo que se dibujó en lienzo, para liberarlo al terminar la partida
export class Etiqueta extends THREE.Sprite {
  constructor(texto, o = {}) { const cv = document.createElement('canvas'), t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.SpriteNodeMaterial({ map: t, transparent: true, depthWrite: false, depthTest: !o.encima, fog: false, sizeAttenuation: true }); m.toneMapped = false; super(m); this.cv = cv; this.tx = t; textosVivos.add(t); this.o = { tam: 32, px: 0.005, color: '#fff', borde: 12, ...o }; this.renderOrder = 30; this.poner(texto, this.o.color); }
  poner(texto, color = this._c) { if (texto === this._t && color === this._c) return; this._t = texto; this._c = color; const F = Math.min(64, this.o.tam), c = this.cv.getContext('2d'), f = `700 ${F}px system-ui, sans-serif`, L = String(texto).split('\n'); c.font = f; const bo = this.o.borde * F / this.o.tam * 0.5 + 2, w = Math.max(2, Math.ceil(Math.max(...L.map((s) => c.measureText(s).width)) + bo * 2)), h = Math.ceil(L.length * F * 1.25 + bo * 2);
    if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; this.tx.dispose(); } c.clearRect(0, 0, w, h); c.font = f; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; L.forEach((s, i) => { const y = bo + F * 1.25 * (i + 0.5); c.strokeStyle = 'rgba(0,0,0,.85)'; c.lineWidth = bo * 1.2; c.strokeText(s, w / 2, y); c.fillStyle = color || '#fff'; c.fillText(s, w / 2, y); }); this.tx.needsUpdate = true; const k = this.o.px * this.o.tam / F; this.scale.set(w * k, h * k, 1); }
  liberar() { this.removeFromParent(); textosVivos.delete(this.tx); this.tx.dispose(); this.material.dispose(); }
}

// ---- explosiones y compañía ----
const matAnillo = (c) => new THREE.MeshBasicNodeMaterial({ color: c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
const _tor = new THREE.TorusGeometry(0.93, 0.07, 6, 48).rotateX(Math.PI / 2);
function anillo(pos, color, a, de, hasta, dura, rot) { const m = matAnillo(color), o = new THREE.Mesh(_tor, m); o.position.copy(pos); if (rot) o.rotation.set(Math.PI / 2, Math.random() * Math.PI, 0, 'YXZ'); G.escena.add(o); animar(dura, (u) => { const s = salida(u); o.scale.set(lerp(de[0], hasta[0], s), lerp(de[1], hasta[1], s), lerp(de[2], hasta[2], s)); m.opacity = a * (1 - u); }, () => { o.removeFromParent(); m.dispose(); }); }
const sacudir = (pos, alcance, k = 1) => { const j = G.jugador; if (j && j.sacudir) { const d = j.position.distanceTo(pos); if (d < alcance) j.sacudir(clamp((1 - d / alcance) * k, 0, 1)); } };
// frag = fogonazo naranja y esquirlas; semtex = blanca azulada con doble onda; cohete = bola grande con hongo de humo; tambor = parecida y más oscura
export function explosion(pos, tipo = 'frag') {
  const esc = { virote: 0.8, frag: 1, semtex: 1.15, cohete: 1.7, tambor: 1.6 }[tipo] ?? 1, fria = tipo === 'semtex', q = CAL();
  luces.flash(pos, { color: fria ? C(0.75, 0.88, 1) : C(1, 0.7, 0.35), alcance: 15 * esc, energia: 16 * esc, dura: 0.5 * esc });
  part.chorro(pos, { n: 1, vida: 0.26, v: [0, 0], g: 0, esc: [3.4 * esc, 3.4 * esc], crece: [0.4, 2, 2.6], col: fria ? [[0.9, 0.96, 1, 1], [0.9, 0.96, 1, 0]] : [[1, 0.88, 0.6, 1], [1, 0.7, 0.3, 0]], suma: 1, dib: 3, hdr: 6 });
  anillo(pos, fria ? C(0.7, 0.85, 1) : C(1, 0.75, 0.45), fria ? 0.7 : 0.55, [0.3, 0.12, 0.3], [6 * esc, 0.5, 6 * esc], 0.38); if (fria) anillo(pos, C(0.7, 0.85, 1), 0.7, [0.3, 0.12, 0.3], [6 * esc, 0.5, 6 * esc], 0.38, true);
  const S = (a) => a.map((x) => x * esc), fuego = fria ? [[0.95, 0.98, 1, 1], [0.45, 0.7, 1, 1], [0.16, 0.26, 0.6, 0.85], [0.08, 0.08, 0.12, 0]] : [[1, 0.93, 0.55, 1], [1, 0.55, 0.1, 1], [0.8, 0.2, 0.03, 0.9], [0.12, 0.05, 0.03, 0]];
  part.chorro(pos, { n: 30 * esc * q, vida: 3.4, v: [1.2, 4.2 * esc], g: 0.7, freno: 1.47 * esc, col: [[0.12, 0.1, 0.09, 0], [0.24, 0.22, 0.2, 0.85], [0.34, 0.33, 0.32, 0.6], [0.45, 0.45, 0.45, 0]], esc: S([2.4, 4.4]), crece: [0.45, 1.5], abre: 90, explosivo: 0.95 });
  if (esc > 1.4) part.chorro(pos, { n: 26 * q, vida: 4.2, v: [3, 7.5], g: 1.4, freno: 2.6, col: [[0.1, 0.08, 0.07, 0], [0.15, 0.13, 0.12, 0.95], [0.26, 0.25, 0.24, 0.6], [0.4, 0.4, 0.4, 0]], esc: [3, 5], crece: [0.4, 1.6], abre: 14, explosivo: 0.6 });
  part.chorro(pos, { n: 34 * esc * q, vida: 0.75 * Math.sqrt(esc), v: [1, 6 * esc], g: 2.2, freno: 2.1 * esc, col: fuego, esc: S([1.7, 3.2]), crece: [0.4, 1.35], propia: 1, hdr: 5 });
  part.chorro(pos, { n: 14 * esc * q, vida: 0.42 * esc, v: [0.5, 3 * esc], g: 1, freno: esc, col: [[1, 1, 1, 1], fuego[1], [0, 0, 0, 0]], esc: S([1.6, 2.8]), crece: [0.6, 1.2], suma: 1, hdr: 4 });
  part.chorro(pos, { n: (tipo === 'frag' ? 120 : 80) * q, vida: 1.1, v: [9, 22], g: -14, col: fria ? [[1, 1, 1, 1], [0.6, 0.85, 1, 1], [0.15, 0.25, 0.5, 1]] : [[1, 1, 0.9, 1], [1, 0.75, 0.3, 1], [0.5, 0.15, 0.03, 1]], esc: [0.6, 1.6], tam: 0.05, crece: [1, 0.2], suma: 1, dib: 3, estira: 0.022, hdr: 8 });
  part.chorro(pos, { n: 30 * esc * q, vida: 1.7, v: [4, 11 * esc], g: -11, abre: 75, col: [[0.17, 0.16, 0.15, 1]], esc: [0.5, 1.8], caja: [0.09, 0.05, 0.07] });
  Sonido.reproducir('explosion', pos, 7 + 3 * (esc - 1), fria ? azar(1.15, 1.25) : azar(0.9, 1) / Math.sqrt(esc)); if (esc > 1.4) Sonido.reproducir('explosion', pos, 2, 0.5); sacudir(pos, 25 * esc, esc);
}
export function destello(pos) { luces.flash(pos, { color: C(1, 1, 1), alcance: 22, energia: 16, dura: 0.5, curva: (u) => 1 - u * u }); part.chorro(pos, { n: 1, vida: 0.3, v: [0, 0], g: 0, esc: [5, 5], crece: [0.6, 1.4], col: [[1, 1, 1, 1], [1, 1, 1, 0]], suma: 1, dib: 3, hdr: 12 }); Sonido.reproducir('flash', pos, 10); }
export function onda(pos) { anillo(pos, C(0.6, 0.8, 1), 0.7, [1, 1, 1], [7, 3, 7], 0.45); Sonido.reproducir('concusion', pos, 8); sacudir(pos, 20); }
export function nube(pos, dir, k = 1) { part.chorro(pos, { n: 26 * k, vida: 4.5, v: [2, 7], g: 0.35, gx: 0.25, freno: 3.2, dir, abre: 22, explosivo: 0.85, esc: [0.9, 1.9], crece: [0.25, 0.8, 1.2, 1.6], col: [[0.92, 0.9, 0.86, 0.85], [0.86, 0.85, 0.83, 0.42], [0.8, 0.8, 0.8, 0]] }); }

// ---- rayos de la Fuerza y empuje ----
let _mr = null;
export function rayos(origen, blancos, dir) {
  const des = blancos.slice(); if (!des.length) for (let i = 0; i < 3; i++) des.push(mas(origen, por(norm(mas(dir, V(azar(-0.4, 0.4), azar(-0.25, 0.25), azar(-0.4, 0.4)))), azar(4, 7))));
  const P = [], K = [], seg = (a, b, w, c) => { const d = norm(V(b.x - a.x, b.y - a.y, b.z - a.z)); for (const e of [V(0, 1, 0), V(1, 0, 0)]) { const s = V().crossVectors(d, e); if (s.length() < 0.001) continue; s.normalize().multiplyScalar(w); for (const q of [[a, -1], [a, 1], [b, 1], [a, -1], [b, 1], [b, -1]]) { P.push(q[0].x + s.x * q[1], q[0].y + s.y * q[1], q[0].z + s.z * q[1]); K.push(...c); } } };
  for (const d of des) for (let r = 0; r < 2; r++) { const n = 9, L = origen.distanceTo(d); let a = origen; for (let i = 1; i <= n; i++) { const u = i / n, k = i < n ? Math.sin(u * Math.PI) * L * 0.08 : 0, b = V(lerp(origen.x, d.x, u) + azar(-1, 1) * k, lerp(origen.y, d.y, u) + azar(-1, 1) * k, lerp(origen.z, d.z, u) + azar(-1, 1) * k); seg(a, b, r ? 0.008 : 0.018, r ? [3.4, 2.6, 5] : [1.8, 2.6, 6]); seg(a, b, r ? 0.02 : 0.045, r ? [0.3, 0.2, 0.5] : [0.2, 0.3, 0.7]); a = b; } }
  _mr = _mr || new THREE.MeshBasicNodeMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); const n = new THREE.Mesh(g, _mr); n.frustumCulled = false; G.escena.add(n); luego(0.19, () => { n.removeFromParent(); g.dispose(); });
  luces.flash(mezcla(origen, des[0]), { color: C(0.6, 0.65, 1), alcance: 9, energia: 4, dura: 0.19, curva: () => 1 }); Sonido.reproducir('rayos', origen, 0, azar(0.9, 1.1));
}
const mezcla = (a, b) => V((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
export function empujeVisual(origen, dir) {
  const m = new THREE.MeshBasicNodeMaterial({ color: C(0.75, 0.85, 1), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }), n = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 0.2, 8, 24, 1, true), m); n.position.copy(mas(origen, por(dir, 4))); n.quaternion.setFromUnitVectors(V(0, 1, 0), norm(dir)); G.escena.add(n);
  animar(0.35, (u) => { n.scale.setScalar(lerp(0.2, 1, salida(Math.min(1, u * 1.4)))); m.opacity = 0.22 * (1 - u); }, () => { n.removeFromParent(); m.dispose(); n.geometry.dispose(); }); Sonido.reproducir('empuje', origen, 4);
}
