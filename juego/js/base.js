// Cosas comunes: vectores, azar, tiempo de juego, avisos entre módulos y el contexto global G.
import * as THREE from 'three/webgpu';
export { THREE };
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const C = (r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace);
export const css = (c) => (c.isColor ? '#' + c.getHexString() : c);
export const mas = (a, b) => V(a.x + b.x, a.y + b.y, a.z + b.z);
export const menos = (a, b) => V(a.x - b.x, a.y - b.y, a.z - b.z);
export const por = (a, k) => V(a.x * k, a.y * k, a.z * k);
export const norm = (a) => { const l = Math.hypot(a.x, a.y, a.z) || 1; return V(a.x / l, a.y / l, a.z / l); };
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export const distH = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const punto = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
export const cruz = (a, b) => V(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
export const mezclaV = (a, b, t) => V(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
export const ARRIBA = Object.freeze(V(0, 1, 0));
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const suave = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
export const acercar = (a, b, d) => (Math.abs(b - a) <= d ? b : a + Math.sign(b - a) * d);
export const lerpAng = (a, b, t) => { let d = (b - a) % (Math.PI * 2); d = ((2 * d) % (Math.PI * 2)) - d; return a + d * t; };
export const TAU = Math.PI * 2;
export const azar = (a, b) => a + Math.random() * (b - a);
export const azarI = (n) => Math.floor(Math.random() * n);
export const grados = (g) => g * Math.PI / 180;

export const G = { t: 0, escena: null, camara: null, jugador: null, partida: null, dano: null, hud: null, red: null, mundo: null, nav: null, entes: new Set(), fps: 60,
  tactil: typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0) && matchMedia('(pointer: coarse)').matches };

// Señales al estilo Godot: s = senal(); s.con(fn); s.emitir(...)
export const senal = () => { const l = []; return { con: (f) => l.push(f), sin: (f) => { const i = l.indexOf(f); if (i >= 0) l.splice(i, 1); }, emitir: (...a) => { for (const f of l.slice()) f(...a); }, vaciar: () => { l.length = 0; } }; };

// Relojes y animaciones atados al tiempo del juego (se pausan y se limpian con la partida).
const _luego = [], _anim = [];
export const luego = (s, fn) => { const o = { t: G.t + s, fn }; _luego.push(o); return o; };
export const animar = (dura, fn, fin) => { const o = { t0: G.t, dura, fn, fin }; _anim.push(o); fn(0); return o; };
export const salida = (u) => 1 - (1 - u) * (1 - u);
export function pasoRelojes() {
  for (let i = _luego.length - 1; i >= 0; i--) if (_luego[i] && G.t >= _luego[i].t) { const o = _luego.splice(i, 1)[0]; o.fn(); }
  for (let i = _anim.length - 1; i >= 0; i--) {
    const o = _anim[i]; if (!o) continue; const u = Math.min(1, (G.t - o.t0) / o.dura);
    if (o.fn(u) === false || u >= 1) { _anim.splice(_anim.indexOf(o), 1); if (o.fin) o.fin(); }
  }
}
export const limpiarRelojes = () => { _luego.length = 0; _anim.length = 0; };
// Ejes de un nodo en el mundo
export const ejes = (n) => { n.updateWorldMatrix(true, false); const e = n.matrixWorld.elements; return { x: norm(V(e[0], e[1], e[2])), y: norm(V(e[4], e[5], e[6])), z: norm(V(e[8], e[9], e[10])) }; };
export const frenteDe = (n) => { const z = ejes(n).z; return V(-z.x, -z.y, -z.z); };
export const posMundo = (n) => { n.updateWorldMatrix(true, false); return V().setFromMatrixPosition(n.matrixWorld); };
