// IK de dos huesos para que las manos agarren el arma (como el TwoBoneIK3D + CopyTransform de Godot).
import { Vector3, Quaternion, Matrix } from '@babylonjs/core/Maths/math.vector.js';

// Puntos de agarre (posición de la muñeca en el espacio del arma) y orientación de dedos/palma. Datos de soldado.gd.
export const AGARRE = {
  fusil: { der: [0.035, -0.07, 0.115], izq: [-0.03, -0.045, -0.27], R: [[-0.28, 0.24, -0.93], [-1, 0, 0.1]], L: [[0.45, 0.12, -0.88], [0.25, 0.97, 0]] },
  pistola: { der: [0.018, -0.07, 0.085], izq: [-0.05, -0.085, 0.07], R: [[-0.25, 0.3, -0.92], [-1, 0, 0.1]], L: [[0.75, 0.3, -0.58], [0.95, 0.25, 0]] },
};
const POLO = { R: [0.3, -0.5, 0.1], L: [-0.4, -0.5, 0] };

const _m = new Matrix(), _s = new Vector3(), _q = new Quaternion(), _t = new Vector3();

function posMundo(n) { n.computeWorldMatrix(true); return n.getAbsolutePosition().clone(); }
function rotMundo(n) { n.computeWorldMatrix(true); n.getWorldMatrix().decompose(_s, _q, _t); return _q.clone(); }
function fijarRotMundo(n, q) {
  const p = n.parent;
  let local = q;
  if (p) { const qp = rotMundo(p); local = Quaternion.Inverse(qp).multiply(q); }
  if (!n.rotationQuaternion) n.rotationQuaternion = new Quaternion();
  n.rotationQuaternion.copyFrom(local.normalize());
  n.computeWorldMatrix(true);
}
function desdeVectores(a, b) {
  const an = a.normalizeToNew(), bn = b.normalizeToNew();
  const d = Vector3.Dot(an, bn);
  if (d > 0.99999) return Quaternion.Identity();
  if (d < -0.99999) { let ax = Vector3.Cross(Vector3.Right(), an); if (ax.lengthSquared() < 1e-6) ax = Vector3.Cross(Vector3.Up(), an); return Quaternion.RotationAxis(ax.normalize(), Math.PI); }
  const ax = Vector3.Cross(an, bn).normalize();
  return Quaternion.RotationAxis(ax, Math.acos(d));
}
// Cuaternión cuyas columnas (ejes locales X, Y, Z) son a, b, c en mundo.
function deEjes(a, b, c) {
  Matrix.FromValuesToRef(a.x, a.y, a.z, 0, b.x, b.y, b.z, 0, c.x, c.y, c.z, 0, 0, 0, 0, 1, _m);
  return Quaternion.FromRotationMatrix(_m);
}

export class BrazosIK {
  constructor(huesos) {
    this.lados = {};
    for (const l of ['R', 'L']) {
      const arriba = huesos['DEF-upper_arm.' + l], ante = huesos['DEF-forearm.' + l], mano = huesos['DEF-hand.' + l];
      if (!arriba || !ante || !mano) continue;
      const L1 = Vector3.Distance(posMundo(arriba), posMundo(ante));
      const L2 = Vector3.Distance(posMundo(ante), posMundo(mano));
      // Eje de la palma en el espacio local de la mano: el "abajo" del mundo en la pose de reposo.
      const qr = rotMundo(mano);
      const abajo = new Vector3(0, -1, 0).applyRotationQuaternion(Quaternion.Inverse(qr));
      const y = new Vector3(0, 1, 0);
      const pl = abajo.subtract(y.scale(Vector3.Dot(abajo, y))).normalize();
      const qLocal = deEjes(y, pl, Vector3.Cross(y, pl));
      this.lados[l] = { arriba, ante, mano, L1, L2, qLocalInv: Quaternion.Inverse(qLocal) };
    }
  }

  // arma: nodo del modelo del arma (su espacio es el de AGARRE); tipo: 'fusil' | 'pistola'
  resolver(arma, tipo) {
    arma.computeWorldMatrix(true);
    const W = arma.getWorldMatrix();
    const qArma = rotMundo(arma);
    const g = AGARRE[tipo];
    for (const [l, clave] of [['R', 'der'], ['L', 'izq']]) {
      const s = this.lados[l]; if (!s) continue;
      const loc = g[clave];
      const T = Vector3.TransformCoordinates(new Vector3(loc[0], loc[1], loc[2]), W);
      const po = POLO[l];
      const P = Vector3.TransformCoordinates(new Vector3(loc[0] + po[0], loc[1] + po[1], loc[2] + po[2]), W);
      const S = posMundo(s.arriba);
      let d = T.subtract(S); let dl = d.length();
      const dir = d.scale(1 / Math.max(dl, 1e-6));
      dl = Math.min(Math.max(dl, Math.abs(s.L1 - s.L2) + 1e-3), s.L1 + s.L2 - 1e-3);
      let b = P.subtract(S); b = b.subtract(dir.scale(Vector3.Dot(b, dir)));
      if (b.lengthSquared() < 1e-8) b = new Vector3(0, -1, 0);
      b.normalize();
      const cosA = (s.L1 * s.L1 + dl * dl - s.L2 * s.L2) / (2 * s.L1 * dl);
      const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
      const E = S.add(dir.scale(s.L1 * cosA)).add(b.scale(s.L1 * sinA));
      // Brazo: llevar el codo a E
      const E0 = posMundo(s.ante);
      fijarRotMundo(s.arriba, desdeVectores(E0.subtract(S), E.subtract(S)).multiply(rotMundo(s.arriba)));
      // Antebrazo: llevar la muñeca al objetivo
      const E1 = posMundo(s.ante), H0 = posMundo(s.mano);
      const Tdir = S.add(dir.scale(dl)).subtract(E1);
      fijarRotMundo(s.ante, desdeVectores(H0.subtract(E1), Tdir).multiply(rotMundo(s.ante)));
      // Mano: dedos y palma según el arma
      const dedos = new Vector3(...g[l][0]).normalize().applyRotationQuaternion(qArma);
      let palma = new Vector3(...g[l][1]).normalize().applyRotationQuaternion(qArma);
      palma = palma.subtract(dedos.scale(Vector3.Dot(palma, dedos))).normalize();
      const qM = deEjes(dedos, palma, Vector3.Cross(dedos, palma));
      fijarRotMundo(s.mano, qM.multiply(s.qLocalInv));
    }
  }
}
