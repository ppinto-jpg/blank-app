// Arma en primera persona: fusil y pistola, cadera/mira, retroceso, recarga, cambio y golpe.
// Mismos números que arma.gd de Godot.
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { Vector3, Quaternion } from '@babylonjs/core/Maths/math.vector.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import { PointLight } from '@babylonjs/core/Lights/pointLight.js';
import { add, scale, norm } from './mundo.js';

export const ARMAS = {
  fusil: { cargador: 30, cadencia: 0.1, auto: true, dano: 32, cabeza: 100, piernas: 24, patada: [9, 6, 5], subida: 0.008, tono: 1.0, vol: -2, recarga: 2.0, fov: 55, cadera: [0.15, -0.205, -0.32], mira: [0.0, -0.125, -0.2] },
  pistola: { cargador: 15, cadencia: 0.16, auto: false, dano: 27, cabeza: 85, piernas: 20, patada: [11, 10, 4], subida: 0.012, tono: 1.4, vol: -7, recarga: 1.5, fov: 64, cadera: [0.13, -0.165, -0.3], mira: [0.0, -0.072, -0.26] },
};

export class Arma {
  constructor(juego) {
    this.j = juego;
    const scene = juego.scene;
    this.soporte = new TransformNode('soporte', scene);
    this.soporte.parent = juego.camara;
    this.soporte.rotationQuaternion = Quaternion.Identity();
    this.modelos = {};
    for (const t of ['fusil', 'pistola']) {
      const r = juego.fabrica.arma(t, this.soporte);
      r.rotationQuaternion = null; r.rotation = Vector3.Zero();
      r.getChildMeshes().forEach(m => { m.renderingGroupId = 1; m.alwaysSelectAsActiveMesh = true; m.receiveShadows = false; });
      r.setEnabled(t === 'fusil');
      this.modelos[t] = r;
    }
    // Brazos en primera persona (como Godot: soldado bajo la cámara, sólo guantes, campera y brazalete)
    this.brazos = juego.fabrica.soldado([0.36, 0.78, 1.0], null, true);
    this.brazos.raiz.parent = juego.camara;
    this.brazos.raiz.position = new Vector3(0.06, -1.6, -0.02);
    this.brazos.raiz.rotation = new Vector3(0, -0.5, 0);
    this.brazos.armaIK = this.modelos.fusil; this.brazos.tipoIK = 'fusil';
    this.tipo = 'fusil';
    this.municion = { fusil: [30, 120], pistola: [15, 60] };
    this.cargador = 30; this.reserva = 120;
    this.espera = 0; this.recargando = 0; this.cambio = 0; this.golpe = 0; this.golpeHecho = false;
    this.patada = [0, 0, 0]; this.patadaV = [0, 0, 0];
    this.apuntando = false; this._ap = 0;
    this.balanceo = [0, 0];
    this.gatilloAntes = false;
    this.disparos = 0;
    this._fogonazo();
  }

  _fogonazo() {
    const scene = this.j.scene;
    const tex = new DynamicTexture('fog', 64, scene, false);
    const cx = tex.getContext(); const img = cx.createImageData(64, 64);
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
      const px = (x - 32) / 32, py = (y - 32) / 32, r = Math.hypot(px, py);
      const rayos = Math.pow(Math.max(0, 1 - Math.abs(px * py) * 12), 3) * Math.max(0, 1 - r);
      const a = Math.min(1, Math.max(rayos, 1 - r * 2.2, 0));
      const i = (y * 64 + x) * 4; img.data[i] = 255; img.data[i + 1] = 210; img.data[i + 2] = 120; img.data[i + 3] = a * 255;
    }
    cx.putImageData(img, 0, 0); tex.update(); tex.hasAlpha = true;
    const m = new StandardMaterial('fogm', scene);
    m.diffuseTexture = tex; m.emissiveColor = new Color3(1, 0.85, 0.55); m.disableLighting = true;
    m.useAlphaFromDiffuseTexture = true; m.alphaMode = 1; m.backFaceCulling = false;
    this.fogonazo = MeshBuilder.CreatePlane('fogonazo', { size: 0.16 }, scene);
    this.fogonazo.material = m; this.fogonazo.renderingGroupId = 1; this.fogonazo.isPickable = false;
    this.fogonazo.billboardMode = 7;
    this.fogonazo.setEnabled(false);
    this.luz = new PointLight('luzFog', Vector3.Zero(), scene);
    this.luz.diffuse = new Color3(1, 0.75, 0.4); this.luz.range = 4; this.luz.intensity = 0;
    this._ponerFogonazo();
  }

  _ponerFogonazo() {
    const boca = this.modelos[this.tipo].getChildTransformNodes(false).find(n => n.name === 'Boca') || this.modelos[this.tipo];
    this.fogonazo.parent = boca; this.fogonazo.position = new Vector3(0, 0, -0.06);
    this.luz.parent = boca;
  }

  get datos() { return ARMAS[this.tipo]; }

  cambiar(nuevo) {
    if (!nuevo || nuevo === this.tipo || this.cambio > 0 || this.recargando > 0) return;
    this.municion[this.tipo] = [this.cargador, this.reserva];
    this.cambio = 0.5;
    this._cambiarA = nuevo; this._cambioHecho = false;
    this.j.sonido.reproducir('recarga', null, -16, 1.6);
  }

  recargar() {
    if (this.recargando > 0 || this.cargador >= this.datos.cargador || this.reserva <= 0 || this.cambio > 0) return;
    this.recargando = this.datos.recarga;
    this.j.sonido.reproducir('recarga', null, -4);
  }

  golpear() {
    if (this.golpe > 0 || this.cambio > 0) return;
    this.golpe = 0.55; this.golpeHecho = false;
  }

  reiniciar() {
    this.municion = { fusil: [30, Math.max(120, this.municion.fusil[1])], pistola: [15, Math.max(60, this.municion.pistola[1])] };
    this.cargador = this.municion[this.tipo][0]; this.reserva = this.municion[this.tipo][1];
    this.recargando = 0; this.cambio = 0; this.golpe = 0;
  }

  actualizar(dt, e, jugador) {
    this.espera = Math.max(0, this.espera - dt);
    this.apuntando = e.apuntar && this.recargando <= 0 && jugador.vivo;
    this._ap += Math.sign((this.apuntando ? 1 : 0) - this._ap) * Math.min(Math.abs((this.apuntando ? 1 : 0) - this._ap), dt * 6);
    const k = this._ap * this._ap * (3 - 2 * this._ap);
    this.factorFov = k;
    // Resorte de la patada
    for (let i = 0; i < 3; i++) { this.patadaV[i] += (-this.patada[i] * 180 - this.patadaV[i] * 18) * dt; this.patada[i] += this.patadaV[i] * dt; }
    const d = this.datos;
    let pos = d.cadera.map((v, i) => v + (d.mira[i] - v) * k);
    pos = [pos[0] + this.balanceo[0] * (1 - k * 0.8), pos[1] + this.balanceo[1] * (1 - k * 0.8) + this.patada[1] * 0.01, pos[2] + this.patada[0] * 0.05];
    let rot = [this.patada[1] * 0.05, 0, this.patada[2] * 0.04];
    const t = performance.now() / 1000;
    pos[1] += Math.sin(t * 1.6) * 0.0025 * (1 - k * 0.7);
    pos[0] += Math.sin(t * 0.8) * 0.0015 * (1 - k * 0.7);
    if (this.recargando > 0) {
      this.recargando -= dt;
      const u = 1 - this.recargando / d.recarga;
      const inc = tramo(u, 0, 0.15) - tramo(u, 0.82, 1);
      pos = add(pos, [-0.03 * inc, 0.035 * inc - Math.sin(Math.min(1, u) * Math.PI) * 0.04, 0.02 * inc]);
      rot = add(rot, [0.12 * inc, 0.08 * inc, 0.55 * inc]);
      const carg = this._cargador();
      if (carg) { const a = tramo(u, 0.2, 0.36) - tramo(u, 0.52, 0.66); carg.position.y = (carg._y0 ?? (carg._y0 = carg.position.y)) - 0.32 * a; carg.setEnabled(!(u > 0.36 && u < 0.44)); }
      if (this.recargando <= 0) {
        const n = Math.min(d.cargador - this.cargador, this.reserva);
        this.cargador += n; this.reserva -= n;
        if (carg) { carg.position.y = carg._y0; carg.setEnabled(true); }
      }
    }
    if (this.cambio > 0) {
      this.cambio -= dt;
      if (!this._cambioHecho && this.cambio < 0.28) {
        this._cambioHecho = true;
        this.modelos[this.tipo].setEnabled(false);
        this.tipo = this._cambiarA;
        this.modelos[this.tipo].setEnabled(true);
        this.brazos.armaIK = this.modelos[this.tipo]; this.brazos.tipoIK = this.tipo;
        [this.cargador, this.reserva] = this.municion[this.tipo];
        this._ponerFogonazo();
      }
      const c = Math.sin(Math.min(1, Math.max(0, this.cambio / 0.5)) * Math.PI);
      pos = add(pos, [0, -0.22 * c, 0.05 * c]); rot = add(rot, [-0.6 * c, 0, 0.3 * c]);
    }
    if (this.golpe > 0) {
      this.golpe -= dt;
      const g = 1 - this.golpe / 0.55;
      const ida = g < 0.45 ? Math.sin(Math.min(1, g / 0.45) * Math.PI * 0.5) : 1 - (g - 0.45) / 0.55;
      pos = add(pos, [-0.12 * ida, 0.05 * ida, -0.2 * ida]); rot = add(rot, [0.2 * ida, 0.9 * ida, 0.5 * ida]);
      if (g > 0.3 && !this.golpeHecho) { this.golpeHecho = true; this.j.partida.golpeJugador(); }
    }
    if (this.tipo === 'pistola') {
      const cor = this.modelos.pistola.getChildTransformNodes(false).find(n => n.name === 'Corredera');
      if (cor) { cor._z0 ??= cor.position.z; cor.position.z = cor._z0 + Math.min(1, Math.max(0, (this.espera - d.cadencia + 0.07) / 0.07)) * 0.022; }
    }
    this.soporte.position.set(pos[0], pos[1], pos[2]);
    Quaternion.FromEulerAnglesToRef(rot[0], rot[1], rot[2], this.soporte.rotationQuaternion);

    // Gatillo
    const gat = e.gatillo && jugador.vivo;
    const semi = d.auto || !this.gatilloAntes;
    this.gatilloAntes = gat;
    if (gat && semi && this.espera <= 0 && this.recargando <= 0 && this.cambio <= 0 && this.golpe <= 0) {
      if (this.cargador > 0) this._disparar(jugador); else this.recargar();
    }
    const f = this.espera > d.cadencia - 0.035;
    this.fogonazo.setEnabled(f);
    this.luz.intensity = f ? 2.5 : 0;
    if (f) { this.fogonazo.rotation.z = Math.random() * 6.28; this.fogonazo.scaling.setAll(0.8 + Math.random() * 0.45); }
  }

  _cargador() {
    const m = this.modelos[this.tipo];
    return m._carg ?? (m._carg = m.getChildTransformNodes(false).find(n => n.name === 'Cargador') || m.getChildMeshes(false).find(n => n.name.startsWith('Cargador')) || null);
  }

  _disparar(jugador) {
    const d = this.datos;
    this.espera = d.cadencia; this.cargador--; this.disparos++;
    const k = this.apuntando ? 0.45 : 1;
    this.patadaV[0] += d.patada[0] * k; this.patadaV[1] += d.patada[1] * k; this.patadaV[2] += (Math.random() * 2 - 1) * d.patada[2] * k;
    jugador.pitch = Math.min(jugador.pitch + d.subida * (this.apuntando ? 0.6 : 1), 88 * Math.PI / 180);
    jugador.yaw += (Math.random() * 2 - 1) * 0.003;
    const o = jugador.ojos();
    const f = jugador.frente();
    const der = jugador.derecha(), arr = jugador.arriba();
    const abre = this.apuntando ? 0 : 0.012;
    const dir = norm(add(f, add(scale(der, (Math.random() * 2 - 1) * abre), scale(arr, (Math.random() * 2 - 1) * abre))));
    this.j.partida.disparoJugador(o, dir, d);
    this.j.sonido.reproducir('fusil_disparo', null, d.vol, d.tono);
  }
}

function tramo(u, a, b) { const x = Math.min(1, Math.max(0, (u - a) / (b - a))); return x * x * (3 - 2 * x); }
