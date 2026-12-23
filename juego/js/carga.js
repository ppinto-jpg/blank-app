// Carga de modelos y datos, con avance para la barra del menú.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
export const Modelos = {}, Datos = {};
const RAIZ = new URL('../', import.meta.url).href;
export const ruta = (r) => RAIZ + r;
export async function cargarTodo(alAvanzar = () => {}) {
  const gl = new GLTFLoader(), tareas = [
    ...['soldado', 'fusil', 'pistola', 'cabezas'].map((n) => async () => { Modelos[n] = await gl.loadAsync(ruta('modelos/' + n + '.glb')); }),
    async () => { Modelos.buque = await gl.loadAsync(ruta('modelos/buque.glb')); },
    ...[['colisiones', 'colisiones'], ['teselas', 'navegacion_teselas']].map(([k, f]) => async () => { Datos[k] = await (await fetch(ruta('datos/' + f + '.json'))).json(); }),
  ]; let n = 0;
  await Promise.all(tareas.map(async (t) => { await t(); alAvanzar(++n / tareas.length); }));
}
