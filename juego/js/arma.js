// El arma en primera persona: disparo, recarga, mira, golpes, guardia, granadas con trayectoria.
import { THREE, V, G, C, TAU, luego, azar, clamp, lerp, suave, acercar, lerpAng, dist, mas, menos, por, norm, punto, cruz, grados, ejes, posMundo } from './base.js';
import { Juego } from './ajustes.js';
import * as Armas from './armas.js';
import * as Clases from './clases.js';
import { Soldado, EN_CAMARA, GIRO_CAMARA } from './soldado.js';
import { Sonido } from './sonido.js';
import { luces, part, nube } from './efectos.js';
import { matFogonazo } from './materiales.js';
import { esHoja, COMBO, presa, avance, tajo } from './hojas.js';
import { Entrada, tecla, botones, capturado, pulsada, rueda } from './entrada.js';
const tramo = (u, a, b) => suave(a, b, u), sumar = (a, b, k = 1) => { a.x += b.x * k; a.y += b.y * k; a.z += b.z * k; }, _E = new THREE.Euler(0, 0, 0, 'YXZ');
const REV = (t) => t === 'revolver' || t === 'revolver_sil';
const COLOR_FOG = C(1, 0.75, 0.4), SIN_CARG = ['escopeta', 'recortada', 'bayoneta', 'tommy', 'uzis'];
export const casquillo = (pos, lado, grande) => part.chorro(pos, { n: 1, vida: 1.6, v: [1.6, 2.6], g: -9.8, dir: mas(lado, V(0, 0.7, 0)), abre: 16, esc: [0.9, 1.1], col: [[0.8, 0.6, 0.25, 1]], caja: grande ? [0.014, 0.014, 0.045] : [0.008, 0.008, 0.026] });
export const trazadora = (a, b, k = 1) => { const d = dist(a, b); if (d < 6) return; const u = norm(menos(b, a)), l = Math.min(d - 1, 160); part.chorro(mas(a, por(u, 1)), { n: 1, vida: l / 340, v: [340, 340], g: 0, dir: u, abre: 0, esc: [0.02 * k, 0.02 * k], col: [[1, 0.85, 0.5, 0.55], [1, 0.8, 0.4, 0.4]], suma: 1, dib: 3, estira: 0.008, hdr: 5 }); };

export class Arma extends THREE.Group {
  constructor(jugador) {
    super(); this.jugador = jugador; this.apuntando = this.bloqueando = false; this.balanceo = { x: 0, y: 0 }; this.cadencia = 0.1; this.espera = 0; this.cargador = 30; this.reserva = 120; this.recargando = 0; this.patada = V(); this._pv = V(); this._apuntar = 0; this.tipo = 'fusil'; this.disparos_hechos = 0; this.armas = ['fusil', 'pistola']; this.municion = {}; this.primaria = 'fusil'; this.granadas = { frag: 2 }; this.tipo_granada = 'frag'; this.telescopica = false;
    this._gt = 0; this._rt = 2; this._cambio = 0; this._ga = false; this._golpe = 0; this._golpe_h = false; this._corte = 0; this._corte_h = false; this._guardia = 0; this._combo = 0; this._rafaga = 0; this._temblor = 0; this._tambor = 0; this._zumbido = null; this.preparando = ''; this._tecG = false; this.cae_prevista = null; this.disparo_tactil = this.apuntar_tactil = false;
    this.brazos = new Soldado({ primera: true }); this.brazos.position.copy(EN_CAMARA); this.brazos.rotation.y = GIRO_CAMARA; jugador.camara.add(this.brazos); this.soporte = this.brazos.soporte; this.fog = new THREE.Sprite(matFogonazo()); this.fog.visible = false; this.fog.position.z = -0.06; this.luz = null; this._mb = V(); this._cb = V();
    this._aplicar(); pulsada.con((c) => { if (!jugador.vivo) return; if (c === 'KeyQ') this.cambiar(this.otra_arma()); if (c === 'KeyH') this.ciclar_granada(); }); rueda.con(() => { if (jugador.vivo) this.cambiar(this.otra_arma()); });
  }
  dw() { return Armas.d(this.tipo); }
  _aplicar() {
    const d = this.dw(), b = this.brazos; this.cadencia = d.cadencia; this.cadera = d.cadera; this.mira = d.mira; this.RECARGA = d.recarga; b.usar(this.tipo === 'uzis' ? 'uzis' : ['fusil', 'sable'].includes(d.agarre) ? d.agarre : 'pistola'); b.variante(this.tipo); this._mb.copy(b.obj_izq.position); this._cb.copy(b.cargador.position); b.traverse((n) => { if (n.isMesh) { n.castShadow = false; n.frustumCulled = false; } });
    const boca = b.boca(); boca.add(this.fog); if (this.luz) this.luz.quitar(); this.luz = luces.fija(this.fog, { color: COLOR_FOG, alcance: 4, energia: 0 }); if (this._zumbido) { this._zumbido.parar(); this._zumbido = null; } if (b.escudo_nodo) b.escudo_nodo.visible = this.tipo === 'escudo'; if (d.especial === 'sable') this._zumbido = Sonido.bucle('sable_zumbido', this, -16);
  }
  cambiar(n) {
    if (n === this.tipo || !this.armas.includes(n) || this._cambio > 0 || this.recargando > 0) return; this.municion[this.tipo] = [this.cargador, this.reserva]; this._cambio = Juego.tiene('manos') ? 0.26 : 0.5; const s = (this._cn = (this._cn || 0) + 1);
    luego(this._cambio * 0.44, () => { if (s !== this._cn || !this.municion[n]) return; this.tipo = n; [this.cargador, this.reserva] = this.municion[n]; this._aplicar(); Sonido.reproducir(this.dw().especial === 'sable' ? 'sable_golpe' : 'recarga', posMundo(this), -12, 1.6); });
  }
  equipar(clase) {
    const d = Clases.dato(clase), bolsa = Juego.tiene('bolsa'); this._cn = (this._cn || 0) + 1; this._ci = -1; this.brazos.aspecto(d.skin); this.armas = [...d.armas]; this.primaria = this.armas[0]; this.granadas = { ...d.granadas }; this.tipo_granada = this._primer(); this.municion = {}; for (const a of this.armas) { const q = Armas.d(a); this.municion[a] = [q.cargador, Math.floor(q.reserva * (bolsa ? 1.5 : 1))]; } if (bolsa) for (const g in this.granadas) this.granadas[g]++;
    this.recargando = this._cambio = this._corte = this._golpe = 0; this._rafaga = 0; this.brazos.cargador.position.copy(this._cb); this.brazos.obj_izq.position.copy(this._mb); this.tipo = this.primaria; [this.cargador, this.reserva] = this.municion[this.tipo]; this._aplicar();
  }
  _primer() { for (const g of Clases.GRANADAS) if ((this.granadas[g] || 0) > 0) return g; return 'frag'; }
  total_granadas() { return Object.values(this.granadas).reduce((a, b) => a + b, 0); }
  ciclar_granada() { const l = Clases.GRANADAS, i = l.indexOf(this.tipo_granada); for (let k = 1; k <= l.length; k++) { const g = l[(i + k) % l.length]; if ((this.granadas[g] || 0) > 0) { this.tipo_granada = g; return; } } }
  reponer() { this.municion[this.tipo] = [this.cargador, this.reserva]; for (const a in this.municion) this.municion[a][1] = Math.max(this.municion[a][1], Armas.d(a).reserva); this.reserva = this.municion[this.tipo][1]; const g = 'frag' in this.granadas ? 'frag' : this.tipo_granada; this.granadas[g] = Math.min((this.granadas[g] || 0) + 1, 8); }
  otra_arma() { return this.armas[(this.armas.indexOf(this.tipo) + 1) % this.armas.length]; }
  // ---- granada con trayectoria: se mantiene apretado para apuntar y se suelta para tirar ----
  preparar_granada(g = '') { if (this.preparando || this._gt > 0 || !this.jugador.vivo) return; if (g) this.tipo_granada = g; if (!((this.granadas[this.tipo_granada] || 0) > 0)) this.tipo_granada = this._primer(); if ((this.granadas[this.tipo_granada] || 0) > 0) this.preparando = this.tipo_granada; }
  soltar_granada() { if (!this.preparando) return; this.tipo_granada = this.preparando; this.preparando = ''; if (this._traza) this._traza.visible = false; this.lanzar_granada(); }
  _tiro() { const e = ejes(this.jugador.camara), o = this.jugador.ojo(), f = por(e.z, -1); return [mas(mas(o, por(f, 0.45)), mas(por(e.y, -0.12), por(e.x, 0.12))), mas(mas(por(f, 15), V(0, 3.2, 0)), por(this.jugador.vel, 0.6))]; }
  _dibujar_traza() {
    if (!this._traza) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(260 * 3), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(260 * 4), 4)); this._traza = new THREE.LineSegments(g, new THREE.LineBasicNodeMaterial({ vertexColors: true, transparent: true, depthTest: false, depthWrite: false, fog: false })); this._traza.frustumCulled = false; this._traza.renderOrder = 40; }
    if (this._traza.parent !== G.escena) G.escena.add(this._traza); this._traza.visible = true; let [p, v] = this._tiro(), cae = null, n = V(0, 1, 0); const paso = 1 / 30, pts = [p];
    for (let i = 0; i < 90; i++) { const nv = por(mas(v, V(0, -9.8 * paso, 0)), 1 - 0.25 * paso), np = mas(p, por(mas(v, nv), 0.5 * paso)), h = G.mundo.rayo(p, np, 9); if (h) { cae = h.position; n = h.normal; pts.push(cae); break; } p = np; v = nv; pts.push(p); }
    const P = this._traza.geometry.attributes.position, K = this._traza.geometry.attributes.color; let i = 0; const seg = (a, b, r, g, bb, al) => { for (const q of [a, b]) { P.setXYZ(i, q.x, q.y, q.z); K.setXYZW(i, r, g, bb, al); i++; } };
    for (let k = 0; k < pts.length - 1; k += 2) seg(pts[k], pts[k + 1], 1, 1, 1, clamp(1 - k / pts.length * 0.5, 0.4, 1) * 0.9); this.cae_prevista = cae;
    if (cae) { const u = norm(cruz(n, Math.abs(n.y) > 0.9 ? V(0, 0, -1) : V(0, 1, 0))), w = cruz(n, u), R = this.preparando === 'frag' ? 7 : 6; for (const [r, c] of [[0.35, [1, 0.7, 0.08, 0.95]], [R, [1, 0.07, 0.03, 0.35]]]) for (let k = 0; k < 32; k++) { const f = (a) => mas(mas(cae, por(n, 0.03)), por(mas(por(u, Math.cos(a)), por(w, Math.sin(a))), r)); seg(f(TAU * k / 32), f(TAU * (k + 1) / 32), ...c); } }
    this._traza.geometry.setDrawRange(0, i); P.needsUpdate = K.needsUpdate = true;
  }
  lanzar_granada() {
    const j = this.jugador; if (this._gt > 0 || this._cambio > 0 || this.recargando > 0 || !j.vivo) return; if (!((this.granadas[this.tipo_granada] || 0) > 0)) { this.tipo_granada = this._primer(); if (!((this.granadas[this.tipo_granada] || 0) > 0)) return; } const g = this.tipo_granada; this.granadas[g]--; if (this.granadas[g] <= 0) this.tipo_granada = this._primer(); this._gt = 0.9; this._cambio = 0.5; const [o, v] = this._tiro(), P = j.partida; if (!P) return; j.desproteger(); P.lanzar_granada(o, v, j.cid, !P.espejo, g); if (P.espejo && P.red) P.red.pedir_granada(o, v, g);
  }
  golpear() { if (this._golpe > 0 || this._cambio > 0 || Armas.esMano(this.tipo)) return; this._golpe = 0.55; this._golpe_h = false; }
  factor_bloqueo(desde) { const e = this.dw().especial, a = menos(desde, this.jugador.ojo()); a.y = 0; if (a.length() < 0.01) return 1; const f = this.jugador.frente(); f.y = 0; const d = punto(norm(f), norm(a)); if (e === 'escudo') { if (this.bloqueando && d > 0.05) return 0.05; if (d > 0.3) return 0.4; } else if (this.bloqueando && d > 0.25) { if (e === 'sable') return 0.2; if (e === 'guantes') return 0.5; } return 1; }

  proceso(dt) {
    const j = this.jugador, d = this.dw(), esp = d.especial, mano = Armas.esMano(this.tipo), cam = j.camara, b = this.brazos; dt = Math.min(dt, 0.05); this.espera = Math.max(-dt, this.espera - dt); /* lo que sobró del cuadro se descuenta del tiro siguiente: la cadencia no depende de los cuadros por segundo */ const b2 = botones.has(2) && capturado(); if (b2 && !this._b2 && Juego.alternar && !mano) this._apuntado = !this._apuntado; this._b2 = b2; if (!Juego.alternar || mano || !j.vivo || this.recargando > 0 || j.corriendo) this._apuntado = false; const der = ((Juego.alternar && !mano ? this._apuntado : b2) || this.apuntar_tactil) && j.vivo;
    this.bloqueando = der && mano && ['sable', 'guantes', 'escudo'].includes(esp) && this._corte <= 0 && (esp !== 'sable' || (!j.aguante.roto && !j.aturdido() && !j.sin_hoja)); this.apuntando = der && !mano && this.recargando <= 0 && this._golpe <= 0; this._apuntar = acercar(this._apuntar, this.apuntando ? 1 : 0, dt * 6); const k = suave(0, 1, this._apuntar), fov = lerp(Juego.campo_vision, d.fov, k); if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    this._gt = Math.max(0, this._gt - dt); if (this.preparando && j.vivo) this._dibujar_traza(); else { this.preparando = ''; if (this._traza) this._traza.visible = false; }
    this.telescopica = !!(d.telescopica || d.visor) && k > 0.85 && this._cambio <= 0; b.visible = !this.telescopica && j.vivo && !j.tercera; if (esp === 'sable' && b.partes[b.variante_actual]) b.partes[b.variante_actual].visible = !j.sin_hoja; if (this.telescopica && d.telescopica && !tecla('ShiftLeft')) { j.rebote.x += Math.sin(G.t * 0.9) * 0.0009 * dt * 60; j.rebote.y += Math.sin(G.t * 1.3) * 0.0007 * dt * 60; }
    for (const e of ['x', 'y', 'z']) { this._pv[e] += (-this.patada[e] * 180 - this._pv[e] * 18) * dt; this.patada[e] += this._pv[e] * dt; }
    // el arma se queda un poco atrás al girar y se levanta al correr
    const gy = clamp((j.rotation.y - (this._gy ?? j.rotation.y)) / Math.max(dt, 0.001), -6, 6), gx = clamp((j.cabeza.rotation.x - (this._gx ?? 0)) / Math.max(dt, 0.001), -6, 6); this._gy = j.rotation.y; this._gx = j.cabeza.rotation.x; this._iy = lerp(this._iy || 0, gy, Math.min(1, dt * 9)); this._ix = lerp(this._ix || 0, gx, Math.min(1, dt * 9)); this._co = lerp(this._co || 0, j.corriendo && !mano && this.recargando <= 0 && this.espera <= 0 ? 1 : 0, Math.min(1, dt * 8));
    const pa = this.patada, q = 1 - k * 0.92, pos = mas(this.cadera.clone().lerp(this.mira, k), V(this.balanceo.x * q + this._iy * 0.004 * q, this.balanceo.y * q + this._ix * 0.003 * q + pa.y * 0.01 - this._co * 0.03, pa.x * 0.05)), rot = mas(V(pa.y * 0.05 - this._co * 0.16, this._co * 0.5 + this._iy * 0.008 * q, pa.z * 0.04 + this._co * 0.12), d.rot_base || V()), t = G.t; pos.y += Math.sin(t * 1.6) * 0.0025 * (1 - k * 0.7); pos.x += Math.sin(t * 0.8) * 0.0015 * (1 - k * 0.7);
    if (mano) this._pose_mano(dt, der, esp, pos, rot, cam);
    else if (this.recargando > 0 && d.por_cartucho) { this.recargando -= dt; const a = Math.sin(clamp(1 - this.recargando / this._rt, 0, 1) * Math.PI); sumar(pos, V(-0.02, 0.03, 0.02), a); sumar(rot, V(0.18, 0.1, 0.45), a); if (this.recargando <= 0) { this.recargando = 0; if (this.reserva > 0 && this.cargador < d.cargador) { this.cargador++; this.reserva--; Sonido.reproducir('recarga', posMundo(this), -10, 1.9); } if (this.reserva > 0 && this.cargador < d.cargador && !botones.has(0)) this.recargando = this._rt; } }
    else if (this.recargando > 0) {
      this.recargando -= dt; const u = 1 - this.recargando / this._rt; if (esp === 'bayoneta') { const a = tramo(u, 0, 0.15) - tramo(u, 0.85, 1); sumar(pos, V(-0.1, 0.05, 0.1), a); sumar(rot, V(1.1 + 0.05 * Math.sin(u * TAU * 3), 0.2, 0.3), a); } else if (['cohete', 'ballesta', 'revolver', 'revolver_sil', 'tommy'].includes(this.tipo)) { const a = tramo(u, 0, 0.2) - tramo(u, 0.8, 1); sumar(pos, V(0, -0.08, 0.05), a); sumar(rot, V(-0.4, 0.3, 0.4), a); if (REV(this.tipo)) this._tambor += dt * 4; } else { const r = this._recarga(u); sumar(pos, r[0]); sumar(rot, r[1]); }
      if (this.recargando <= 0) { this.recargando = 0; const n = Math.min(d.cargador - this.cargador, this.reserva); this.cargador += n; this.reserva -= n; b.cargador.position.copy(this._cb); b.cargador.visible = !SIN_CARG.includes(this.tipo) && !mano; b.obj_izq.position.copy(this._mb); }
    }
    if (this._cambio > 0) { this._cambio -= dt; const c = Math.sin(clamp(this._cambio / 0.5, 0, 1) * Math.PI); sumar(pos, V(0, -0.22, 0.05), c); sumar(rot, V(-0.6, 0, 0.3), c); }
    if (this._golpe > 0) { this._golpe -= dt; const g = 1 - this._golpe / 0.55, ida = g < 0.45 ? Math.sin(clamp(g / 0.45, 0, 1) * Math.PI * 0.5) : 1 - (g - 0.45) / 0.55; if (esp === 'bayoneta') sumar(pos, V(-0.08, 0.04, -0.45), ida); else { sumar(pos, V(-0.12, 0.05, -0.2), ida); sumar(rot, V(0.2, 0.9, 0.5), ida); } if (g > 0.3 && !this._golpe_h) { this._golpe_h = true; this._impacto_golpe(); } }
    if (this._temblor > 0) { this._temblor -= dt; const x = this._temblor ** 2, r = () => azar(-1, 1); sumar(pos, V(r(), r(), r()), 0.012 * x); sumar(rot, V(r(), r(), r()), 0.03 * x); }
    if (['cerrojo', 'francotirador'].includes(this.tipo) && this.espera > 0.25 && !this.telescopica) { const a = Math.sin(clamp((this.cadencia - this.espera) / (this.cadencia - 0.25), 0, 1) * Math.PI); sumar(pos, V(0, -0.03, 0.03), a); rot.z += 0.35 * a; }
    if (this.tipo === 'pistola') { const c = b.pistola.getObjectByName('Corredera'); if (c) { c.userData.z ??= c.position.z; c.position.z = c.userData.z + clamp((this.espera - this.cadencia + 0.07) / 0.07, 0, 1) * 0.022; } } if (REV(this.tipo)) { const c = b.partes[this.tipo].getObjectByName('Tambor'); if (c) { this._tb = lerpAng(this._tb || 0, this._tambor, Math.min(1, dt * 14)); c.rotation.set(Math.PI / 2, 0, 0); c.rotateY(this._tb); } }
    // la pieza se ubica respecto de la cámara; los brazos la siguen con IK
    b.updateMatrix(); const M = new THREE.Matrix4().compose(pos, new THREE.Quaternion().setFromEuler(_E.set(rot.x, rot.y, rot.z)), V(1, 1, 1)).premultiply(b.matrix.clone().invert()); M.decompose(this.soporte.position, this.soporte.quaternion, this.soporte.scale); if (b.hoja) b.hoja.scale.x = 1 + Math.sin(t * 40) * 0.08;
    this._gatillo(d, esp, mano, dt); const f = this.espera > this.cadencia - 0.035 && !mano && d.proyectil !== 'plasma' && this.disparos_hechos > 0; this.fog.visible = f && b.visible; if (this.luz) this.luz.energia = f ? (d.ruido > 0 ? 2.5 : 0.4) : 0; if (f) { this.fog.material.rotation = Math.random() * TAU; this.fog.scale.setScalar(0.16 * azar(0.8, 1.25) * (esp === 'bayoneta' ? 2.2 : 1)); }
    if (this.brazos.visible) this.brazos.proceso(dt);
  }
  _pose_mano(dt, der, esp, pos, rot, cam) {
    const b = this.brazos; this._guardia = acercar(this._guardia, der && this._corte <= 0 ? 1 : 0, dt * (this._corte > 0 ? 14 : 7)); const g = suave(0, 1, this._guardia); if (esp === 'sable') { sumar(pos, V(-0.13, 0.16, 0.04), g); sumar(rot, V(-0.8, 1.2, 0.3), g); } else if (esp === 'guantes') { sumar(pos, V(-0.08, 0.12, 0.08), g); rot.x += 0.5 * g; }
    else if (esp === 'escudo' && b.escudo_nodo) { const e = b.escudo_nodo; if (e.parent !== cam) { cam.add(e); e.scale.setScalar(0.85); e.rotation.order = 'YXZ'; } e.visible = this.jugador.vivo && !this.jugador.tercera; const l = (this._lev = clamp((this._lev || 0) + (this.bloqueando ? dt * 6 : -dt * 6), 0, 1)), go = this._corte > 0 ? Math.sin(clamp(1 - this._corte / Math.max(0.2, this.cadencia), 0, 1) * Math.PI) : 0; e.position.set(-0.42, -0.5, -0.62).lerp(V(-0.06, -0.33, -0.58), l); sumar(e.position, V(0.1, 0.05, -0.3), go); e.rotation.set(0, lerp(0.55, 0.05, l), lerp(0.1, 0, l)); }
    if (this._corte <= 0) return; this._corte -= dt; const u = 1 - this._corte / Math.max(0.2, this._dc || this.cadencia), la = this._combo % 2 === 0 ? 1 : -1, ida = Math.sin(clamp(u, 0, 1) * Math.PI), ba = lerp(-1, 1, tramo(u, 0.1, 0.6)) * la;
    if (esp === 'sable') { sumar(pos, V(-0.1 * ba, 0.06 * ida, -0.14 * ida)); sumar(rot, V(-1.3 * ida, 0.75 * ba, 0.45 * ba)); } else if (esp === 'cuchillo') { sumar(pos, V(-0.12 * ba, 0.04 * ida, -0.12 * ida)); sumar(rot, V(-0.5 * ida, 0.9 * ba, 0.9 * ba + 0.6 * ida)); } else if (esp === 'guantes') sumar(pos, V(-0.05 * la - (la < 0 ? 0.12 : 0), 0.06, -0.32), ida); else if (esp === 'escudo') sumar(pos, V(0.1, 0, -0.35), ida);
    if (u > 0.4 && !this._corte_h) { this._corte_h = true; this._impacto_mano(); }
  }
  _gatillo(d, esp, mano, dt) {
    const j = this.jugador, ga = ((botones.has(0) && capturado()) || this.disparo_tactil) && !j.aturdido() && j.vivo && !j.quieto, ap = (ga && !this._ga) || (Entrada.clic && j.vivo && !j.quieto && !j.aturdido()), ok = d.auto || !this._ga; this._ga = ga; Entrada.clic = false;
    this._pide = ap ? 0.2 : Math.max(0, (this._pide || 0) - dt); // un toque hecho durante la espera, o más corto que un cuadro, no se pierde: sale apenas el arma puede
    if (j.vivo && !j.quieto) { if (tecla('Digit1')) this.cambiar(this.armas[0]); if (tecla('Digit2') && this.armas.length > 1) this.cambiar(this.armas[1]); if (tecla('Digit3') && this.armas.length > 2) this.cambiar(this.armas[2]); const g = tecla('KeyG', 'Digit4'); if (g && !this._tecG) this.preparar_granada(); else if (!g && this._tecG) this.soltar_granada(); this._tecG = g; if (tecla('KeyV') || botones.has(1)) this.golpear(); }
    if (!j.vivo) { this._rafaga = 0; return; } if (mano) { if (ga && (ok || esp === 'guantes' || esp === 'sable') && this.espera <= 0 && this._cambio <= 0 && (!this.bloqueando || ['sable', 'guantes'].includes(esp))) this._golpe_mano(); return; }
    if (ga && this.recargando > 0 && this.cargador > 0 && d.por_cartucho) this.recargando = 0;
    if (this._rafaga > 0 && this.espera <= 0 && this.cargador > 0) { this._rafaga--; const s = Math.min(0, this.espera); this._disparar(); if (this._rafaga > 0) this.espera = (d.entre_rafaga ?? 0.065) + s; }
    else if ((d.auto ? ga : this._pide > 0) && this.espera <= 0 && this.recargando <= 0 && this._cambio <= 0 && this._golpe <= 0) { this._pide = 0; if (this.cargador > 0) { const s = Math.min(0, this.espera); this._disparar(); if (d.rafaga) { this._rafaga = d.rafaga - 1; this.espera = (d.entre_rafaga ?? 0.065) + s; } } else this.recargar(); } if (tecla('KeyR') && !j.quieto) this.recargar();
  }
  // tajo: sigue el combo si es seguido, gasta aguante y se tira hacia el enemigo más a mano
  _tajar() {
    const j = this.jugador, P = j.partida; if (!P || j.aguante.roto || j.sin_hoja || j._lanza) return; this._ci = G.t - (this._cf || -9) < 0.75 ? (this._ci + 1) % 4 : 0; const c = COMBO[this._ci]; j.aguante.gastar(c.gasto); this.espera = c.dura + Math.min(0, this.espera); this._corte = this._dc = c.dura; this._cf = G.t + c.dura; this._corte_h = false; this._combo++; this.disparos_hechos++; j.desproteger(); if (j.persona) j.persona.golpe_visual(this._ci);
    const m = presa(P, j.cid, j.ojo(), j.frente()), a = avance(P, m, j.pecho(), c.dura); if (m !== -1) j._gira = { c: m, t: c.dura * 0.5 }; if (a) j._lanza = a; Sonido.reproducir('sable_golpe', j.pecho(), -4, this._ci === 3 ? 0.75 : azar(0.95, 1.15));
  }
  _golpe_mano() { if (esHoja(this.tipo)) return this._tajar(); this.disparos_hechos++; if (this.jugador.persona) this.jugador.persona.golpe_visual(); this._dc = 0; this.espera = this.cadencia + Math.min(0, this.espera); this._corte = Math.max(0.2, this.cadencia); this._corte_h = false; this._combo++; this.jugador.desproteger(); const e = this.dw().especial, p = posMundo(this); if (e === 'sable') Sonido.reproducir('sable_golpe', p, -4, azar(0.9, 1.15)); else if (e === 'escudo') Sonido.reproducir('escudo', p, -8, 0.8); else Sonido.reproducir('punetazo', p, -14, 1.3); }
  _impacto_mano() {
    const j = this.jugador, P = j.partida; if (!P) return; if (esHoja(this.tipo)) { tajo(P, j.cid, j.pecho(), j.frente(), Math.max(0, this._ci)); return; } const d = this.dw(), e = d.especial, o = j.ojo(), f = j.frente(), al = d.alcance_golpe; let m = -1, md = 1e9; for (const c of P.enemigos_de(j.cid)) { const t = P.pecho_de(c), a = menos(t, o), L = a.length(); if (L > al || punto(f, norm(a)) < (e === 'sable' ? 0.35 : 0.55) || G.mundo.rayo(o, t, 1)) continue; if (L < md) { md = L; m = c; } }
    if (m === -1) { const h = G.mundo.rayo(o, mas(o, por(f, al)), 1); if (h) { Sonido.reproducir(e === 'sable' ? 'sable_choque' : 'impacto_chapa', h.position, e === 'sable' ? -8 : -4, e === 'sable' ? 1.3 : 0.7); if (G.dano) G.dano.impacto(h, d.golpe * 0.5, f, true, e); } return; }
    const t = P.pecho_de(m), n = P.p.get(m).nodo, esp = punto(por(ejes(n).z, -1), norm(menos(t, o))) > 0.3; let q = d.golpe; if (e === 'cuchillo' && esp) q = 150; if (e === 'guantes' && this._combo % 4 === 0) q *= 1.8; P.danar(m, q, j.cid, t, false); if (G.dano && e !== 'escudo' && e !== 'guantes') G.dano.sangre(t, f, false, q);
    if (e === 'escudo') { P.aturdir(m, 1.8); P.empujar(m, mas(por(f, 7), V(0, 2, 0))); Sonido.reproducir('escudo', t, 2, 0.9); } else if (e === 'sable') Sonido.reproducir('sable_choque', t, -2, 0.8); else Sonido.reproducir(e === 'guantes' ? 'punetazo' : 'impacto_cuerpo', t, 0, 0.9);
  }
  _impacto_golpe() {
    const j = this.jugador, P = j.partida; if (!P) return; const ba = this.dw().especial === 'bayoneta', o = j.ojo(), f = j.frente(), al = ba ? this.dw().alcance_golpe : 2.3; j.desproteger();
    for (const c of P.enemigos_de(j.cid)) { const t = P.pecho_de(c), a = menos(t, o), u = norm(a); if (a.length() > al || punto(f, u) < 0.55) continue; const n = P.p.get(c).nodo, es = punto(por(ejes(n).z, -1), u) > 0.3, q = ba ? 500 : 55; P.danar(c, es ? Math.max(q, 150) : q, j.cid, t, false); if (G.dano && ba) G.dano.sangre(t, f, false, 80); Sonido.reproducir('impacto_cuerpo', t, 0, 0.8); return; }
    const h = G.mundo.rayo(o, mas(o, por(f, 1.8)), 1); if (h) Sonido.reproducir('impacto_chapa', h.position, -4, 0.7);
  }
  recargar() { const d = this.dw(); if (Armas.esMano(this.tipo) || this.recargando > 0 || this.cargador >= d.cargador || this.reserva <= 0 || this._cambio > 0) return; this._rt = this.RECARGA * (this.jugador.adrenalina > 0 ? 0.5 : 1) * (Juego.tiene('manos') ? 0.65 : 1); this.recargando = this._rt; Sonido.reproducir('recarga', posMundo(this), -4, ['bayoneta', 'tommy'].includes(this.tipo) ? 0.7 : 1); }
  _disparar() {
    const j = this.jugador; if (!j.vivo) return; j.desproteger(); const d = this.dw(), b = this.brazos, cam = j.camara, P = j.partida, D = G.dano; this.espera = this.cadencia + Math.min(0, this.espera); this.cargador--; if (this.tipo === 'uzis') { b.uzi_izq = !b.uzi_izq; b.boca().add(this.fog); } this.disparos_hechos++;
    const pulso = Juego.tiene('pulso'), k = (this.apuntando ? 0.45 : 1) * (pulso ? 0.55 : 1), pd = d.patada; sumar(this._pv, V(pd.x, pd.y, azar(-pd.z, pd.z)), k); j.mirar_x = Math.min(j.mirar_x + d.subida * (this.apuntando ? 0.6 : 1), grados(88)); j.mirar_y += azar(-0.003, 0.003);
    j.updateMatrixWorld(true); const e = ejes(cam), o = j.ojo(), F = j.frente(), mov = Math.hypot(j.vel.x, j.vel.z); let ab = this.apuntando ? 0 : d.abre_cadera ?? 0.012; ab += mov * (this.apuntando ? 0.002 : 0.004) * (d.telescopica ? 2.5 : 1); if (pulso) ab *= 0.6; const desv = (a) => norm(mas(F, mas(por(e.x, azar(-a, a)), por(e.y, azar(-a, a)))));
    Sonido.reproducir(d.sonido, o, d.vol, d.tono); if (P && (d.ruido > 0 || P.caza)) P.ruido_disparo(j.cid, o, d.ruido); if (d.ruido >= 3) { j.sacudir(0.5); if (P) P.estampido(o, j.cid); } if (j.tercera && j.persona) { j.persona.uzi_izq = b.uzi_izq; j.persona.disparo_visual(); } const boca = posMundo((j.tercera && j.persona ? j.persona : b).boca()); if (d.especial === 'bayoneta') { this._temblor = 1; nube(boca, F, 1); } if (REV(this.tipo)) this._tambor += Math.PI / 3;
    if (!d.proyectil) { if (d.especial !== 'bayoneta') part.chorro(boca, { n: 2, vida: 0.7, v: [0.5, 2], g: 0.6, freno: 2, dir: F, abre: 25, esc: [0.08, 0.16], crece: [0.5, 2.4], col: [[0.75, 0.75, 0.75, 0.16], [0.7, 0.7, 0.7, 0]] }); if (!['revolver', 'revolver_sil', 'bayoneta', 'recortada'].includes(this.tipo) && !this.telescopica) casquillo(mas(mas(o, por(F, 0.35)), mas(por(e.x, this.apuntando ? 0.05 : 0.16), por(e.y, -0.12))), por(e.x, 1), !!d.telescopica); }
    if (d.proyectil) { let u = desv(ab); const s = d.proyectil !== 'cohete' ? boca : mas(o, por(u, 0.6)), h = G.mundo.rayo(o, mas(o, por(u, 200)), 3, [j.cuerpo]), t = h ? h.position : mas(o, por(u, 200)); if (dist(s, t) > 1) u = norm(menos(t, s)); if (P) P.disparar_proyectil(d.proyectil, s, u, j.cid, this.tipo); return; }
    const gol = new Map(), penetra = Math.max(d.penetra || 0, Juego.tiene('acero') ? 4 : 0);
    for (let i = 0; i < (d.perdigones || 1); i++) {
      const u = desv(ab + (d.abre || 0) * (this.apuntando ? 0.75 : 1)), ya = [j.cuerpo]; let de = o, fa = 1, fin = mas(o, por(u, 300));
      for (let ps = 0; ps < (penetra > 0 ? penetra : 3); ps++) {
        const h = G.mundo.rayo(de, mas(de, por(u, 300)), 3, ya); if (!h) break; fin = h.position; const n = h.ent;
        if (n && n.cid !== undefined && P) {
          const al = h.position.y - n.position.y, ag = !!n.agachado, ca = al > (ag ? 1.05 : 1.47), pi = al < (ag ? 0.45 : 0.85), L = dist(o, h.position); let q = (ca ? d.cabeza : pi ? d.piernas : d.dano) * fa; if (d.alcance !== undefined) q *= clamp(1 - (L - d.alcance) / 16, 0.12, 1); else if (L > d.alcance_caida) q *= clamp(1 - (L - d.alcance_caida) / (d.alcance_caida * 2), 0.6, 1);
          const g = gol.get(n.cid) || [0, h.position, false]; g[0] += q; g[2] = g[2] || ca; gol.set(n.cid, g); if (D && i < 3) D.sangre(h.position, u, ca, d.dano * (ca ? 2 : 1)); if (penetra === 0) break; ya.push(h.cuerpo); de = h.position; fa *= 0.8;
        } else { if (D) D.impacto(h, d.dano * fa, u, i < 4); if (i === 0 && ps === 0) Sonido.reproducir('impacto_chapa', h.position, -6); if (!D || !D.atraviesa(h, penetra > 0 ? 0.37 : 0.17)) break; de = mas(h.position, por(u, 0.25)); fa *= penetra > 0 ? 0.8 : 0.55; }
      }
      if (i < 3 && d.ruido > 0) trazadora(boca, fin);
    }
    for (const [c, g] of gol) { P.danar(c, g[0], j.cid, g[1], g[2]); Sonido.reproducir('impacto_cuerpo', g[1], -2); }
  }
  _recarga(u) {
    const c = this.brazos.cargador, m = this.brazos.obj_izq, B = this._cb, M = this._mb, ab = V(0, -0.12, 0.02), fu = V(0, -0.32, 0.06), inc = tramo(u, 0, 0.15) - tramo(u, 0.82, 1), off = por(V(-0.03, 0.035, 0.02), inc), rot = por(V(0.12, 0.08, 0.55), inc);
    if (u < 0.18) m.position.lerpVectors(M, mas(B, ab), tramo(u, 0.05, 0.18)); else if (u < 0.36) { c.position.lerpVectors(B, mas(B, fu), tramo(u, 0.2, 0.36)); m.position.copy(mas(c.position, ab)); } else if (u < 0.52) { const a = tramo(u, 0.36, 0.44) - tramo(u, 0.44, 0.52); c.visible = u > 0.44; m.position.copy(mas(mas(mas(B, fu), ab), por(V(-0.1, -0.25, 0.1), a))); c.position.copy(mas(B, fu)); }
    else if (u < 0.68) { c.visible = true; c.position.lerpVectors(mas(B, fu), B, tramo(u, 0.52, 0.66)); m.position.copy(mas(c.position, ab)); } else if (u < 0.74) { const a = tramo(u, 0.68, 0.71) - tramo(u, 0.71, 0.74); c.position.copy(B); m.position.copy(mas(mas(B, ab), V(0, -0.03 * (1 - a), 0))); rot.x += a * 0.05; } else m.position.lerpVectors(mas(B, ab), M, tramo(u, 0.74, 0.9));
    return [off, rot];
  }
}
