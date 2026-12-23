// El buque: malla, vidrios, piezas rompibles y boquetes.
import { THREE, G } from './base.js';
import { Modelos } from './carga.js';
import { matBuque, matVidrio, U } from './materiales.js';
export class Barco {
  constructor(escena) {
    const s = (this.nodo = Modelos.buque.scene.clone()); this.vidrios = new Map(); this.rompibles = new Map(); this.casco = null; this.mat = matBuque(); this.vid = matVidrio(); U.nBoq.value = 0;
    s.traverse((n) => { if (!n.isMesh) return; const [a, i] = n.name.split('_'); if (a === 'Vidrio') { n.material = this.vid; n.castShadow = false; n.receiveShadow = true; n.renderOrder = 1; this.vidrios.set(+i, n); } else { n.material = this.mat; n.castShadow = n.receiveShadow = true; if (a === 'Rompible') this.rompibles.set(+i, n); else { this.casco = n; } } n.matrixAutoUpdate = false; n.updateMatrix(); });
    this.casco.frustumCulled = false; escena.add(s);
  }
  boquete(c, s, i) { U.boq.array[i * 2].set(c.x, c.y, c.z, 0); U.boq.array[i * 2 + 1].set(s.x, s.y, s.z, 0); U.nBoq.value = i + 1; const m = (this.roto ||= matBuque(true)); this.casco.material = m; for (const n of this.rompibles.values()) n.material = m; }
  // como nuevo para la próxima partida
  reparar() { U.nBoq.value = 0; for (const n of [this.casco, ...this.rompibles.values()]) { n.material = this.mat; n.visible = true; } for (const n of this.vidrios.values()) n.visible = true; }
}
