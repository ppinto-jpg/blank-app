// Joystick (Gamepad API, distribución estándar). En partida mueve, mira y dispara; en los menús la cruceta cambia de botón y A lo aprieta.
import { G, clamp } from './base.js';
import { Juego } from './ajustes.js';
import { Entrada, pulsada, soltar } from './entrada.js';
import { esHoja } from './hojas.js';
const ZONA = 0.16, eje = (v) => (Math.abs(v) < ZONA ? 0 : Math.sign(v) * (Math.abs(v) - ZONA) / (1 - ZONA)), antes = new Set(); let pal = false, gra = false, dis = false, apu = false, acc = false, rep = 0;
const paneles = () => ['#hud .final.on', '#hud .pausa.on', '#armeria.on', '#hud .clases.on', '#menu.on'].map((s) => document.querySelector(s)).find((n) => n && n.offsetParent !== null || n && getComputedStyle(n).display !== 'none');
const foco = (n, d) => { const L = [...n.querySelectorAll('button,select,input,summary')].filter((e) => !e.disabled && (e.checkVisibility ? e.checkVisibility() : e.offsetParent)), a = L.indexOf(document.activeElement); if (!L.length) return; const e = L[a < 0 ? 0 : (a + d + L.length) % L.length]; e.focus({ focusVisible: true }); e.scrollIntoView({ block: 'nearest' }); };
export function vibrar(f, ms) { if (!Juego.vibrar) return; if (Entrada.tactil) navigator.vibrate?.(ms); else if (Entrada.mando) mandoActual()?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: f, weakMagnitude: f * 0.6 }).catch(() => {}); }
const mandoActual = () => { for (const g of navigator.getGamepads?.() || []) if (g && g.connected && g.mapping === 'standard') return g; return null; };
export function pasoMando(dt) {
  const g = mandoActual(); if (!g) { if (Entrada.mando) { Entrada.mando = false; if (G.hud) G.hud._pausa = true; suelta(); } return; } const b = (i) => g.buttons[i] && (g.buttons[i].pressed || g.buttons[i].value > 0.35), nuevo = new Set(); for (let i = 0; i < 17; i++) if (b(i)) nuevo.add(i); const baja = (i) => nuevo.has(i) && !antes.has(i), [lx, ly, rx, ry] = [0, 1, 2, 3].map((i) => eje(g.axes[i] || 0));
  if (!Entrada.mando && (nuevo.size || lx || ly || rx || ry)) { Entrada.mando = true; if (G.hud) G.hud._pausa = false; document.body.classList.add('mando'); }
  if (Entrada.mando) { const n = paneles(); if (n) menu(n, baja, nuevo, ly, lx, dt); else if (G.jugador && Entrada.activa) juego(baja, nuevo, lx, ly, rx, ry, dt); }
  antes.clear(); for (const i of nuevo) antes.add(i);
}
function suelta() { const j = G.jugador; if (!j) return; if (pal) j.entrada_mover = { x: 0, y: 0 }; if (dis) j.arma.disparo_tactil = false; if (apu) j.arma.apuntar_tactil = false; if (acc) j.tactil_accion = false; j.tactil_correr = false; if (gra) j.arma.soltar_granada(); pal = dis = apu = acc = gra = false; }
function menu(n, baja, nuevo, ly, lx, dt) {
  suelta(); rep -= dt; const v = nuevo.has(13) || ly > 0.5 ? 1 : nuevo.has(12) || ly < -0.5 ? -1 : 0, h = nuevo.has(15) || lx > 0.5 ? 1 : nuevo.has(14) || lx < -0.5 ? -1 : 0, a = document.activeElement; if (!v && !h) rep = 0; else if (rep <= 0) { rep = 0.19; if (h && a && n.contains(a) && a.type === 'range') { if (h > 0) a.stepUp(); else a.stepDown(); a.dispatchEvent(new Event('input')); } else if (h && a && n.contains(a) && a.tagName === 'SELECT') { a.selectedIndex = clamp(a.selectedIndex + h, 0, a.options.length - 1); a.dispatchEvent(new Event('input')); } else foco(n, v || h); }
  if (baja(0) && a && n.contains(a)) a.click(); if (baja(1) || baja(9)) { const H = G.hud, q = n.querySelector('header .listo, .bot .listo, .seguir'); if (q) q.click(); if (H && n.classList.contains('pausa')) H._pausa = false; }
}
function juego(baja, nuevo, lx, ly, rx, ry, dt) {
  const j = G.jugador, a = j.arma, H = G.hud, hj = esHoja(a.tipo); if (baja(9)) { suelta(); if (G.expl) { G.expl.o.menu(); return; } H._pausa = true; soltar(); return; } if (lx || ly || pal) { const l = Math.max(1, Math.hypot(lx, ly)); j.entrada_mover = { x: lx / l, y: ly / l }; pal = !!(lx || ly); } if (baja(10)) j.tactil_correr = true; if (ly > -0.5) j.tactil_correr = false;
  const cu = (v) => Math.sign(v) * v * v, k = 3.4 * Juego.sensibilidad * (a.apuntando ? Juego.sens_mira : 1) * dt; if (rx || ry) j.mirar(cu(rx) * k, cu(ry) * k * 0.75);
  const nu = nuevo.has(7); if (nu || dis) a.disparo_tactil = nu; dis = nu; const na = nuevo.has(6); if (na || apu) a.apuntar_tactil = na; apu = na; if (baja(0)) j.tactil_saltar = true; if (baja(1)) { if (hj) j.esquivar(); else j.tactil_agachar = !j.tactil_agachar; }
  const nx = nuevo.has(2); if (nx || acc) j.tactil_accion = nx; acc = nx; if (G.expl) { if (baja(5)) G.expl.inspeccionar(); if (baja(3)) G.expl.accion('vista'); return; } if (baja(2) && !hj) a.recargar(); if (baja(3)) a.cambiar(a.otra_arma()); if (nuevo.has(4) && !gra) { a.preparar_granada(); gra = true; } else if (!nuevo.has(4) && gra) { a.soltar_granada(); gra = false; }
  if (baja(5)) { if (hj) j.usar_poder(0); else j.usar_habilidad(); } if (baja(11)) a.golpear(); if (baja(12)) j.cambiar_vista(); if (baja(13)) H.alternar_mapa(); if (hj && baja(14)) j.usar_poder(1); if (hj && baja(15)) j.usar_poder(2); if (!hj && baja(14)) pulsada.emitir('KeyH', {}); if (baja(8)) H._clases = !H._clases;
}
