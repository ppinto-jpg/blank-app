// Menú principal: modo, clase, ventajas, sala online y ajustes. Atrás se ve el buque en vivo.
import { Juego, MODOS, DIFICULTAD } from './ajustes.js';
import * as Clases from './clases.js';
import * as Armas from './armas.js';
import { panelVentajas } from './ventajas_ui.js';
import { progreso, nivel_de, esc } from './hud.js';
const $ = (i) => document.getElementById(i);
export class Menu {
  constructor(o) {
    this.o = o; const n = (this.n = $('menu')); $('nombre').value = Juego.nombre; $('codigo').value = Juego.sala;
    $('modos').innerHTML = Object.entries(MODOS).map(([k, m]) => `<button type="button" data-k="${k}">${m.nombre}</button>`).join(''); $('clases').innerHTML = Clases.LISTA.map((k) => `<button type="button" data-k="${k}">${Clases.dato(k).nombre}</button>`).join('');
    for (const b of $('modos').children) b.onclick = () => this.modo(b.dataset.k); for (const b of $('clases').children) { b.onclick = () => this.clase(b.dataset.k); b.onmouseenter = () => this.descClase(b.dataset.k); } $('clases').onmouseleave = () => this.descClase(Juego.clase); $('dificultad').innerHTML = Object.entries(DIFICULTAD).map(([k, d]) => `<option value="${k}">${d.nombre}</option>`).join('');
    const c = { dificultad: 'dificultad', bots: 'bots', sens: 'sensibilidad', fov: 'campo_vision', calidad: 'calidad' }; for (const i in c) { const e = $(i); e.value = Juego[c[i]]; e.oninput = () => { Juego[c[i]] = e.type === 'range' ? +e.value : e.value; this.valores(); Juego.guardar(); }; } $('nombre').oninput = () => { Juego.nombre = $('nombre').value.trim() || 'Marinero'; Juego.guardar(); }; panelVentajas($('ventajas'));
    for (const b of n.querySelectorAll('.embarcar')) b.onclick = () => { Juego.red = ''; this.va(); }; $('recorrer').onclick = () => { Juego.guardar(); this.o.recorrer(); }; $('crear').onclick = () => { if (!['todos', 'equipos'].includes(Juego.modo)) this.modo('todos'); Juego.red = 'anfitrion'; Juego.sala = ''; this.va(); }; $('unirme').onclick = () => { const k = $('codigo').value.trim().toLowerCase(); if (!k) { $('estado').textContent = 'Poné el código de la sala.'; $('codigo').focus(); return; } Juego.red = 'invitado'; Juego.sala = k; this.va(); }; $('codigo').onkeydown = (e) => { if (e.key === 'Enter') $('unirme').click(); };
    if (Juego.sala) $('estado').textContent = `Te invitaron a la sala «${Juego.sala}». Poné tu nombre y tocá Unirme.`; this.valores();
  }
  va() { Juego.guardar(); this.o.jugar(); }
  valores() { $('botsV').textContent = Juego.bots; $('sensV').textContent = '×' + Juego.sensibilidad.toFixed(2); $('fovV').textContent = Juego.campo_vision + '°'; }
  modo(k) { Juego.modo = k; for (const b of $('modos').children) b.setAttribute('aria-pressed', b.dataset.k === k); $('modoD').textContent = MODOS[k].desc; Juego.guardar(); }
  clase(k) { Juego.clase = k; for (const b of $('clases').children) b.setAttribute('aria-pressed', b.dataset.k === k); this.descClase(k); Juego.guardar(); }
  descClase(k) { const d = Clases.dato(k); $('claseD').innerHTML = `<b>${d.nombre}</b> ${esc(d.desc)} <i>${d.armas.map((a) => Armas.d(a).nombre).join(' y ')}</i>`; }
  mostrar() { this.n.classList.add('on'); this.modo(Juego.modo); this.clase(Juego.clase); const p = progreso(), [n, x, q] = nivel_de(p.xp); $('nivel').innerHTML = p.partidas ? `<b>Nivel ${n}</b><span class="xp"><i style="width:${x / q * 100}%"></i></span>${p.partidas} ${p.partidas === 1 ? 'partida' : 'partidas'}, mejor racha ${p.mejor_racha}` : ''; }
  ocultar() { this.n.classList.remove('on'); }
}
