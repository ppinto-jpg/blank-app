// Marcas de bala, trazadoras e impactos en cuerpos.
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import { Vector3, Quaternion } from '@babylonjs/core/Maths/math.vector.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';

export class Efectos {
  constructor(scene) {
    this.scene = scene;
    const tex = new DynamicTexture('marca', 32, scene, false);
    const cx = tex.getContext(); const img = cx.createImageData(32, 32);
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
      const r = Math.hypot(x - 16, y - 16) / 16, a = r < 1 ? Math.min(1, Math.max(0, 1.3 - r * 1.3)) * (0.75 + Math.random() * 0.25) : 0;
      const i = (y * 32 + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = 10; img.data[i + 3] = a * 255;
    }
    cx.putImageData(img, 0, 0); tex.update(); tex.hasAlpha = true;
    const m = new StandardMaterial('marcaM', scene);
    m.diffuseTexture = tex; m.useAlphaFromDiffuseTexture = true; m.specularColor = Color3.Black();
    m.zOffset = -2; m.backFaceCulling = false;
    this.base = MeshBuilder.CreatePlane('marcaBase', { size: 0.05 }, scene);
    this.base.material = m; this.base.isPickable = false; this.base.setEnabled(false);
    this.marcas = [];
    const tm = new StandardMaterial('traz', scene);
    tm.emissiveColor = new Color3(1, 0.85, 0.5); tm.disableLighting = true; tm.alpha = 0.55;
    this.matTraz = tm;
    this.trazas = [];
    const sm = new StandardMaterial('sangre', scene);
    sm.emissiveColor = new Color3(0.45, 0.05, 0.04); sm.disableLighting = true; sm.alpha = 0.8;
    this.matSangre = sm;
    this.chispas = [];
    scene.onBeforeRenderObservable.add(() => this._tick(scene.getEngine().getDeltaTime() / 1000));
  }

  marca(p, n) {
    const m = this.base.createInstance('m');
    m.isPickable = false;
    const s = 0.8 + Math.random() * 0.4;
    m.scaling.setAll(s);
    m.position.set(p[0] + n[0] * 0.004, p[1] + n[1] * 0.004, p[2] + n[2] * 0.004);
    // el plano mira hacia -Z local en RH: alinear su normal con n
    const nz = new Vector3(n[0], n[1], n[2]);
    const arriba = Math.abs(n[1]) < 0.95 ? Vector3.Up() : Vector3.Forward(true);
    const x = Vector3.Cross(arriba, nz).normalize(), y = Vector3.Cross(nz, x);
    m.rotationQuaternion = Quaternion.FromLookDirectionRH(nz.scale(-1), y);
    this.marcas.push(m);
    if (this.marcas.length > 120) this.marcas.shift().dispose();
  }

  trazadora(a, b, propia = false) {
    const pts = [new Vector3(...a), new Vector3(...b)];
    const l = MeshBuilder.CreateTube('t', { path: pts, radius: propia ? 0.008 : 0.012, tessellation: 4, cap: 0 }, this.scene);
    l.material = this.matTraz; l.isPickable = false;
    this.trazas.push({ m: l, t: 0.06 });
  }

  sangre(p) {
    for (let i = 0; i < 6; i++) {
      const s = MeshBuilder.CreateBox('s', { size: 0.03 }, this.scene);
      s.material = this.matSangre; s.isPickable = false;
      s.position.set(...p);
      this.chispas.push({ m: s, v: [(Math.random() - 0.5) * 3, Math.random() * 2, (Math.random() - 0.5) * 3], t: 0.35 });
    }
  }

  _tick(dt) {
    for (let i = this.trazas.length - 1; i >= 0; i--) { const t = this.trazas[i]; t.t -= dt; if (t.t <= 0) { t.m.dispose(); this.trazas.splice(i, 1); } }
    for (let i = this.chispas.length - 1; i >= 0; i--) {
      const c = this.chispas[i]; c.t -= dt; c.v[1] -= 9 * dt;
      c.m.position.addInPlaceFromFloats(c.v[0] * dt, c.v[1] * dt, c.v[2] * dt);
      if (c.t <= 0) { c.m.dispose(); this.chispas.splice(i, 1); }
    }
  }
}
