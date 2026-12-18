// Soldados (mismo modelo y animaciones que en Godot) para bots y otros jugadores.
import { materialLineal } from './motor.js';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { AnimationGroupMask, AnimationGroupMaskMode } from '@babylonjs/core/Animations/animationGroupMask.js';
import { Vector3, Quaternion } from '@babylonjs/core/Maths/math.vector.js';

const HUESOS_BRAZOS = ['DEF-shoulder', 'DEF-upper_arm', 'DEF-forearm', 'DEF-hand', 'DEF-f_', 'DEF-thumb'];
const COLORES = {
  Pantalon: [0.32, 0.3, 0.24, 0.9], Campera: [0.27, 0.3, 0.24, 0.88], Chaleco: [0.16, 0.17, 0.15, 0.8],
  Bolsillo0: [0.16, 0.17, 0.15, 0.8], Bolsillo1: [0.16, 0.17, 0.15, 0.8], Bolsillo2: [0.16, 0.17, 0.15, 0.8], Bolsillo3: [0.16, 0.17, 0.15, 0.8],
  Pasamontanas: [0.09, 0.09, 0.1, 0.95], Guantes: [0.075, 0.075, 0.075, 0.62], Botas: [0.1, 0.09, 0.08, 0.5],
  Casco: [0.3, 0.31, 0.26, 0.72], Brazalete: null, Cinturon: [0.06, 0.06, 0.06, 0.8], Radio: [0.06, 0.06, 0.06, 0.6],
  Correa: [0.05, 0.05, 0.05, 0.8], Hebilla: [0.3, 0.31, 0.26, 0.5], Antiparras: [0.04, 0.05, 0.06, 0.06],
};

export class Fabrica {
  async cargar(scene, base) {
    this.scene = scene;
    const [sold, fusil, pistola] = await Promise.all([
      LoadAssetContainerAsync(base + 'soldado.glb', scene),
      LoadAssetContainerAsync(base + 'fusil.glb', scene),
      LoadAssetContainerAsync(base + 'pistola.glb', scene),
    ]);
    this.sold = sold; this.fusil = fusil; this.pistola = pistola;
    this._mats = {};
  }

  material(nombre, colorEquipo) {
    const clave = nombre + (colorEquipo ? colorEquipo.join() : '');
    if (this._mats[clave]) return this._mats[clave];
    let c = COLORES[nombre] || [0.3, 0.3, 0.3, 0.8];
    if (nombre === 'Brazalete' || !c) c = [...(colorEquipo || [0.85, 0.85, 0.85]), 0.75];
    if (nombre === 'Campera' && colorEquipo) c = [0.27 + (colorEquipo[0] - 0.27) * 0.12, 0.3 + (colorEquipo[1] - 0.3) * 0.12, 0.24 + (colorEquipo[2] - 0.24) * 0.12, 0.88];
    const lin = c.slice(0, 3).map(x => Math.pow(x, 2.2));
    const m = materialLineal(this.scene, 'm_' + clave, lin, c[3]);
    this._mats[clave] = m;
    return m;
  }

  arma(tipo, padre) {
    const cont = tipo === 'fusil' ? this.fusil : this.pistola;
    const inst = cont.instantiateModelsToScene(n => n, false, { doNotInstantiate: true });
    const raiz = inst.rootNodes[0];
    raiz.parent = padre;
    raiz.getChildMeshes().forEach(m => { m.isPickable = false; });
    return raiz;
  }

  soldado(colorEquipo, sombras) {
    const inst = this.sold.instantiateModelsToScene(n => n, false, { doNotInstantiate: true });
    const raiz = new TransformNode('soldado', this.scene);
    const modelo = inst.rootNodes[0];
    modelo.parent = raiz;
    modelo.rotation = new Vector3(0, Math.PI, 0);
    modelo.rotationQuaternion = null;
    const mallas = modelo.getChildMeshes();
    for (const m of mallas) {
      m.isPickable = false;
      const n = m.name.replace(/_primitive\d+$/, '');
      m.material = this.material(n, colorEquipo);
      sombras?.addShadowCaster?.(m, false);
      m.alwaysSelectAsActiveMesh = false;
    }
    const grupos = {};
    for (const g of inst.animationGroups) { g.stop(); grupos[g.name] = g; }
    const nodos = modelo.getChildTransformNodes(false);
    const porNombre = Object.fromEntries(nodos.map(n => [n.name, n]));
    const brazos = nodos.filter(n => HUESOS_BRAZOS.some(h => n.name.startsWith(h))).map(n => n.name);
    const maskSin = new AnimationGroupMask(brazos, AnimationGroupMaskMode.Exclude);
    const maskCon = new AnimationGroupMask(brazos, AnimationGroupMaskMode.Include);
    const locom = ['Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Crouch_Idle_Loop', 'Crouch_Fwd_Loop', 'Jump_Loop'];
    for (const n of locom) if (grupos[n]) { grupos[n].mask = maskSin; grupos[n].start(true, 1); grupos[n].setWeightForAllAnimatables(0); grupos[n].weight = 0; }
    const brazosG = grupos['Pistol_Idle_Loop'];
    if (brazosG) { brazosG.mask = maskCon; brazosG.start(true, 1); brazosG.weight = 1; }
    // Arma en la mano derecha
    const mano = porNombre['DEF-hand.R'];
    const sostén = new TransformNode('sosten', this.scene);
    sostén.parent = mano;
    sostén.position = new Vector3(-0.02, 0.09, 0.03);
    sostén.rotationQuaternion = Quaternion.FromEulerAngles(-Math.PI / 2, 0, Math.PI);
    const fusil = this.arma('fusil', sostén);
    fusil.getChildMeshes().forEach(m => sombras?.addShadowCaster?.(m, false));
    return new Soldado(raiz, modelo, grupos, porNombre, fusil, mallas, inst);
  }
}

export class Soldado {
  constructor(raiz, modelo, grupos, huesos, fusil, mallas, inst) {
    Object.assign(this, { raiz, modelo, grupos, huesos, fusil, mallas, inst });
    this.velocidad = 0; this.agachado = false; this.enElAire = false; this.muerto = false;
    this._pesos = {};
    this._ag = 0;
    this.inclinacion = 0;
  }
  actualizar(dt) {
    if (this.muerto) return;
    const v = this.velocidad;
    const puntos = [['Idle_Loop', 0], ['Walk_Loop', 1.7], ['Jog_Fwd_Loop', 4.2], ['Sprint_Loop', 7]];
    const w = {};
    for (let i = 0; i < puntos.length; i++) w[puntos[i][0]] = 0;
    const vv = Math.min(7, Math.max(0, v));
    for (let i = 0; i < puntos.length - 1; i++) {
      const [a, va] = puntos[i], [b, vb] = puntos[i + 1];
      if (vv >= va && vv <= vb) { const t = (vv - va) / (vb - va); w[a] = 1 - t; w[b] = t; break; }
    }
    this._ag += ((this.agachado ? 1 : 0) - this._ag) * Math.min(1, dt * 8);
    const ca = Math.min(1, v / 2.6);
    const pie = 1 - this._ag;
    for (const k in w) w[k] *= pie;
    w['Crouch_Idle_Loop'] = this._ag * (1 - ca);
    w['Crouch_Fwd_Loop'] = this._ag * ca;
    const aire = this.enElAire ? 1 : 0;
    for (const k in w) w[k] *= 1 - aire;
    w['Jump_Loop'] = aire;
    for (const [k, peso] of Object.entries(w)) {
      const g = this.grupos[k];
      if (!g) continue;
      const anterior = this._pesos[k] ?? 0;
      const nuevo = anterior + (peso - anterior) * Math.min(1, dt * 10);
      this._pesos[k] = nuevo;
      g.weight = nuevo;
    }
    // Inclinar el torso hacia donde apunta
    const torso = this.huesos['DEF-spine.003'];
    if (torso) { /* la inclinación se resuelve con la pose de brazos; se deja para la v2 */ }
  }
  morir() {
    this.muerto = true;
    for (const g of Object.values(this.grupos)) { g.weight = 0; }
    const d = this.grupos['Death01'];
    if (d) { d.mask = null; d.start(false, 1); d.weight = 1; }
  }
  revivir() {
    this.muerto = false;
    const d = this.grupos['Death01'];
    if (d) { d.stop(); d.weight = 0; }
    const b = this.grupos['Pistol_Idle_Loop'];
    if (b) b.weight = 1;
    this._pesos = {};
  }
  disparoVisual() { this._fogonazo = 0.05; }
  set visible(v) { this.mallas.forEach(m => m.setEnabled(v)); this.fusil.setEnabled(v); }
  dispose() { this.raiz.dispose(false, true); this.inst.animationGroups.forEach(g => g.dispose()); this.inst.skeletons.forEach(s => s.dispose()); }
}
