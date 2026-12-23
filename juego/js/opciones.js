// Ajustes compartidos por el menú y la pausa. Cada cambio se aplica y se guarda al instante.
import { Juego } from './ajustes.js';
import { Sonido } from './sonido.js';
import { G } from './base.js';
import { Entrada } from './entrada.js';
const PCT = (v) => Math.round(v * 100) + ' %', LISTA = [
  { k: 'volumen', t: 'Volumen', r: [0, 1, 0.05], f: PCT }, { k: 'sensibilidad', t: 'Sensibilidad', r: [0.3, 3, 0.05], f: (v) => '×' + v.toFixed(2) }, { k: 'sens_mira', t: 'Al apuntar', r: [0.2, 1, 0.05], f: PCT }, { k: 'campo_vision', t: 'Campo de visión', r: [65, 100, 1], f: (v) => v + '°' },
  { k: 'calidad', t: 'Calidad gráfica', o: { alta: 'Alta', media: 'Media', baja: 'Baja (equipos viejos)' }, menu: true },
  { k: 'invertir', t: 'Invertir eje vertical' }, { k: 'alternar', t: 'Apuntar con un clic, sin mantener', no: 'tactil' }, { k: 'vibrar', t: 'Vibración', solo: 'tactil' },
];
export function ponerOpciones(n, menu) {
  const L = LISTA.filter((q) => (menu || !q.menu) && !(q.no && Entrada[q.no]) && !(q.solo && !Entrada[q.solo] && !Entrada.mando)); n.innerHTML = L.map((q) => q.r ? `<label class="campo">${q.t} <output></output><input type="range" data-k="${q.k}" min="${q.r[0]}" max="${q.r[1]}" step="${q.r[2]}"></label>` : q.o ? `<label class="campo">${q.t}<select data-k="${q.k}">${Object.entries(q.o).map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>` : `<label class="si"><input type="checkbox" data-k="${q.k}">${q.t}</label>`).join('') + (document.fullscreenEnabled ? '<button type="button" class="completa">Pantalla completa</button>' : '');
  for (const q of L) { const e = n.querySelector(`[data-k=${q.k}]`), ver = () => { if (q.f) e.parentNode.querySelector('output').textContent = q.f(Juego[q.k]); }; if (q.r || q.o) e.value = Juego[q.k]; else e.checked = Juego[q.k]; ver(); e.oninput = () => { Juego[q.k] = q.r ? +e.value : q.o ? e.value : e.checked; ver(); if (q.k === 'volumen') { Sonido.volumen = Juego.volumen; Sonido.maestro?.gain.setTargetAtTime(Juego.volumen, Sonido.c.currentTime, 0.02); } if (q.k === 'campo_vision' && G.camara && !menu) { G.camara.fov = Juego.campo_vision; G.camara.updateProjectionMatrix(); } Juego.guardar(); }; if (q.k === 'volumen') e.onchange = () => Sonido.oido('bip', -14, 1.6); }
  const f = n.querySelector('.completa'); if (f) f.onclick = () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); };
}
