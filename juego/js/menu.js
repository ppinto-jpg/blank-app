// Menú principal: modo, clase, sala online y ajustes. Las armas y las ventajas viven en la armería. Atrás se ve el buque en vivo.
import { Juego, MODOS, CORTES, DIFICULTAD } from './ajustes.js';
import * as Clases from './clases.js';
import * as Armas from './armas.js';
import { SKINS } from './skins.js';
import { Armeria, Maniqui } from './armeria.js';
import { icono } from './ventajas_ui.js';
import { ponerOpciones } from './opciones.js';
import { progreso, nivel_de } from './hud.js';
const $ = (i) => document.getElementById(i);
export const tarjeta = (k) => { const e = Juego.equipo[k]; return `<b>${Clases.BASES[k].nombre}</b><span>${Armas.d(e.principal).nombre}</span><small>${SKINS[e.skin].nombre}</small><i>${e.ventajas.map((v) => icono(v)).join('')}</i>`; };
export class Menu {
  constructor(o) {
    this.o = o; const n = (this.n = $('menu')); $('nombre').value = Juego.nombre; $('codigo').value = Juego.sala; this.armeria = new Armeria(); this.maniqui = new Maniqui(); this.armeria.alCambiar = () => this.maniqui.poner(Juego.clase);
    $('modos').innerHTML = Object.entries(MODOS).map(([k, m]) => `<button type="button" data-k="${k}">${m.nombre}</button>`).join(''); for (const b of $('modos').children) b.onclick = () => this.modo(b.dataset.k); $('dificultad').innerHTML = Object.entries(DIFICULTAD).map(([k, d]) => `<option value="${k}">${d.nombre}</option>`).join('');
    ponerOpciones($('ajustes'), true); for (const i of ['dificultad', 'bots']) { const e = $(i); e.value = Juego[i]; e.oninput = () => { Juego[i === 'bots' && MODOS[Juego.modo].solo ? 'marineros' : i] = e.type === 'range' ? +e.value : e.value; this.valores(); Juego.guardar(); }; } $('nombre').oninput = () => { Juego.nombre = $('nombre').value.trim() || 'Marinero'; Juego.guardar(); };
    $('armar').onclick = () => { this.n.classList.remove('on'); this.armeria.abrir(() => { this.n.classList.add('on'); this.clases(); $('armar').focus(); }); };
    for (const b of n.querySelectorAll('.embarcar')) b.onclick = () => { Juego.red = ''; this.va(); }; $('recorrer').onclick = () => { Juego.guardar(); this.o.recorrer(); }; $('crear').onclick = () => { if (!['todos', 'equipos'].includes(Juego.modo)) this.modo('todos'); Juego.red = 'anfitrion'; Juego.sala = ''; this.va(); }; $('unirme').onclick = () => { const k = $('codigo').value.trim().toLowerCase(); if (!k) { $('estado').textContent = 'Poné el código de la sala.'; $('codigo').focus(); return; } Juego.red = 'invitado'; Juego.sala = k; this.va(); }; $('codigo').onkeydown = (e) => { if (e.key === 'Enter') $('unirme').click(); };
    if (Juego.sala) $('estado').textContent = `Te invitaron a la sala «${Juego.sala}». Poné tu nombre y tocá Unirme.`; this.valores();
  }
  va() { Juego.guardar(); this.o.jugar(); }
  valores() { const s = MODOS[Juego.modo].solo, e = $('bots'); e.max = s ? 20 : 15; e.value = $('botsV').textContent = s ? Juego.marineros : Juego.bots; }
  modo(k) { Juego.modo = k; for (const b of $('modos').children) b.setAttribute('aria-pressed', b.dataset.k === k); $('modoD').textContent = MODOS[k].desc; $('botsN').textContent = MODOS[k].solo ? 'Marineros' : 'Bots'; this.valores(); this.corte(); Juego.guardar(); }
  // cómo termina: primero el tipo y después cuánto
  corte() {
    const m = Juego.modo, l = MODOS[m].cortes, n = $('corte'); n.hidden = !l; if (!l) return; const k = Juego.corte(m), foco = document.activeElement?.dataset?.c, b = (c, on, t) => `<button type="button" data-c="${c}" aria-pressed="${on}">${t}</button>`;
    n.innerHTML = `<h3>La partida termina por</h3><div class="tipos" role="group" aria-label="Tipo de corte">${Object.keys(l).map((t) => b(t, t === k.tipo, CORTES[t].nombre)).join('')}</div><div class="tipos" role="group" aria-label="Cantidad">${l[k.tipo][1].map((v) => b(v, v === k.valor, v.toLocaleString('es-AR') + (k.tipo === 'tiempo' ? ' min' : ''))).join('')}</div><p class="nota">${CORTES[k.tipo].texto(k.valor)}</p>`;
    for (const e of n.querySelectorAll('button')) e.onclick = () => { const c = e.dataset.c; if (CORTES[c]) Juego.poner_corte(m, c); else Juego.poner_corte(m, k.tipo, +c); Juego.guardar(); this.corte(); }; if (foco) n.querySelector(`[data-c="${foco}"]`)?.focus();
  }
  clases() { const n = $('clases'); n.innerHTML = Clases.LISTA.map((k) => `<button type="button" data-k="${k}" aria-pressed="${k === Juego.elegida}">${tarjeta(k)}</button>`).join(''); for (const b of n.children) b.onclick = () => { Juego.elegir(b.dataset.k); Juego.guardar(); this.clases(); n.querySelector(`[data-k=${b.dataset.k}]`).focus(); }; this.maniqui.poner(Juego.clase); }
  mostrar() { Juego.en_caza = false; this.n.classList.add('on'); ponerOpciones($('ajustes'), true); this.modo(Juego.modo); this.clases(); const p = progreso(), [n, x, q] = nivel_de(p.xp); $('nivel').innerHTML = p.partidas ? `<b>Nivel ${n}</b><span class="xp"><i style="width:${x / q * 100}%"></i></span>${p.partidas} ${p.partidas === 1 ? 'partida' : 'partidas'}, mejor racha ${p.mejor_racha}` : ''; }
  ocultar() { this.n.classList.remove('on'); this.armeria.n.classList.remove('on'); this.maniqui.liberar(); }
  proceso(dt) { this.maniqui.proceso(dt, this.n.classList.contains('on') || this.armeria.abierta); }
}
