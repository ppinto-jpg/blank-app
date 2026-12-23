// Controles táctiles al estilo de los shooters de celular: palanca flotante a la izquierda (empujando arriba se traba
// la carrera), disparo a la derecha y otro para el pulgar izquierdo. Desde cualquier botón se puede arrastrar para mirar.
import { Entrada } from './entrada.js';
import { G, TAU, clamp } from './base.js';
import { Juego } from './ajustes.js';
import * as Armas from './armas.js';
import * as Clases from './clases.js';
import { esHoja } from './hojas.js';
const SENS = [0.6, 0.8, 1, 1.25, 1.5, 1.8], B = 'rgba(255,255,255,.92)', bl = (a) => `rgba(255,255,255,${a})`;
export class Tactil {
  constructor(o) {
    this.o = o; const c = (this.c = document.createElement('canvas')); c.id = 'tactil'; document.body.append(c); this.x = c.getContext('2d'); this.bot = new Map(); this.ult = new Map(); this.pal = -1; this.mira = -1; this.po = { x: 0, y: 0 }; this.trab = false; this._t = 0; this._sucio = true;
    const ev = (n, f) => c.addEventListener(n, (e) => { e.preventDefault(); f(e); }, { passive: false }); ev('pointerdown', (e) => this._baja(e)); ev('pointermove', (e) => { for (const q of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) this._mueve(q, e.pointerId); }); ev('pointerup', (e) => this._sube(e.pointerId)); ev('pointercancel', (e) => this._sube(e.pointerId)); this._fuera = () => this.soltarTodo(); addEventListener('blur', this._fuera); document.addEventListener('visibilitychange', this._fuera); addEventListener('orientationchange', this._fuera);
  }
  r() { const w = innerWidth, h = innerHeight; return Math.min(w, h) * 0.085 * clamp(w / Math.max(h, 1) / 1.78, 0.72, 1); }
  zonas() {
    const w = innerWidth, h = innerHeight, r = this.r(), m = Math.max(r * 0.55, 16), mb = Math.max(r * 0.8, 22) + h * 0.05, cx = w - m - w * 0.015, cy = h - mb, q = (a, b, k) => [cx + a * r, cy + b * r, r * k], mx = 18 + Math.min(h * 0.56, 345), z = { disparar: q(-2.5, -2.3, 1.15), apuntar: q(-0.8, -4.5, 0.82), saltar: q(-0.25, -2.6, 0.7), agachar: q(-0.45, -0.6, 0.68), recargar: q(-4.5, -0.8, 0.58), golpe: q(-4.9, -2.4, 0.55), habil: q(-4.4, -4, 0.55), accion: q(-6.2, -1.2, 0.62), fuego2: [mx + r * 0.75, 8 + r * 3.3, r * 0.75], arma: [w * 0.5, h - mb - r * 0.2, r * 0.62], menu: [mx + r * 0.6, 8 + r * 0.55, r * 0.5], clases: [mx + r * 0.6, 8 + r * 1.85, r * 0.5], tabla: [w * 0.5 + r * 4.4, m + r * 0.55, r * 0.5], sens: [w * 0.5 + r * 3.1, m + r * 0.55, r * 0.5] };
    z.vista = [w * 0.5 + r * 1.8, m + r * 0.55, r * 0.5]; if (!G.expl && esHoja(G.jugador.arma.tipo)) { z.p1 = z.habil; z.p2 = z.golpe; z.p3 = z.recargar; z.esquivar = z.agachar; for (const k of ['p1', 'p2', 'p3']) z[k][2] = r * 0.76; for (const k of ['habil', 'golpe', 'recargar', 'agachar']) delete z[k]; }
    const L = [[-2.7, -4.7], [-1.3, -6.1], [-3, -6.2], [-4.5, -5.6]]; let i = 0; for (const g of Clases.GRANADAS) if (g in G.jugador.arma.granadas && i < 4) z['gr_' + g] = q(...L[i++], 0.55); if (G.partida.caza) delete z.clases; if (G.expl) for (const k in z) if (!['saltar', 'agachar', 'accion', 'habil', 'sens', 'menu'].includes(k)) delete z[k]; return z;
  }
  _en(x, y) { const z = this.zonas(); let m = '', md = 1e9; for (const k in z) { const [a, b, r] = z[k]; if (k === 'arma') { if (Math.abs(x - a) < r * 5.2 && Math.abs(y - b) < r * 1.25) return k; continue; } const d = Math.hypot(x - a, y - b); if (d <= r && d < md) { m = k; md = d; } } return m; }
  _fuego() { for (const b of this.bot.values()) if (b === 'disparar' || b === 'fuego2') return true; return false; }
  _panel() { return (G.expl && (G.expl.ext || G.expl.abierto)) || !G.jugador.vivo || G.hud._clases || G.hud._pausa || G.partida.terminada; }
  _baja(e) {
    const j = G.jugador, i = e.pointerId, x = e.clientX, y = e.clientY; this._sube(i); try { this.c.setPointerCapture(i); } catch { /* evento sintético */ } this.ult.set(i, [x, y]); const b = this._en(x, y), M = G.hud.e.mapa.getBoundingClientRect(); this._sucio = true;
    if (!b && x > M.left && x < M.right && y > M.top && y < M.bottom) { if (G.expl) G.expl.accion('carta'); else G.hud.alternar_mapa(); return; } if (this._panel() && !['menu', 'clases', 'tabla'].includes(b)) return;
    if (b) { this.bot.set(i, b); this._apretar(b, true); } else if (x < innerWidth * 0.45 && y > innerHeight * 0.22) { const r = this.r(), h = innerHeight; this.pal = i; this.po = { x: clamp(x, r * 1.4, innerWidth * 0.45), y: clamp(y, h * 0.22, h - r * 1.5 - h * 0.04) }; j.entrada_mover = { x: 0, y: 0 }; } else this.mira = i;
  }
  _mueve(e, i) {
    const j = G.jugador, x = e.clientX, y = e.clientY; if (!this.ult.has(i)) return;
    if (i === this.pal) { this.ult.set(i, [x, y]); const R = this.r() * 1.45; let dx = (x - this.po.x) / R, dy = (y - this.po.y) / R; if (dy < -1.55 && Math.abs(dx) < 0.8) this.trab = true; else if (dy > -0.4) this.trab = false; let l = Math.hypot(dx, dy); if (l > 1.3) { this.po = { x: x - dx / l * R * 1.3, y: y - dy / l * R * 1.3 }; dx *= 1.3 / l; dy *= 1.3 / l; l = 1.3; } const k = l > 1 ? 1 / l : 1; j.entrada_mover = this.trab ? { x: 0, y: -1 } : { x: dx * k, y: dy * k }; j.tactil_correr = this.trab; this._sucio = true; return; }
    if (i !== this.mira && !this.bot.has(i)) return; const [ax, ay] = this.ult.get(i), dx = x - ax, dy = y - ay; this.ult.set(i, [x, y]);
// el dedo que dispara sigue disparando y apuntando hasta que se levanta, aunque se vaya lejos del botón
    if (Math.hypot(dx, dy) > innerWidth * 0.2) return; const k = 3.2 / Math.max(1, innerWidth) * Juego.sensibilidad * (j.arma.apuntando ? Juego.sens_mira : 1); j.mirar(dx * k, dy * k);
  }
  _sube(i) { this.ult.delete(i); const b = this.bot.get(i); if (b) { this.bot.delete(i); this._apretar(b, false); } if (i === this.pal) { this.pal = -1; this.trab = false; const j = G.jugador; j.tactil_correr = false; j.entrada_mover = { x: 0, y: 0 }; } if (i === this.mira) this.mira = -1; this._sucio = true; }
  soltarTodo() { for (const i of [...this.ult.keys()]) this._sube(i); }
  _apretar(b, on) {
    const j = G.jugador, a = j.arma, h = G.hud; if (on && Juego.vibrar && b !== 'disparar' && b !== 'fuego2') navigator.vibrate?.(8); if (b === 'disparar' || b === 'fuego2') { a.disparo_tactil = on || this._fuego(); if (on) Entrada.clic = true; } else if (b === 'accion') j.tactil_accion = on; else if (b === 'tabla') h.mostrar_tabla = on; else if (b.startsWith('gr_')) { if (on && a.granadas[b.slice(3)] > 0) a.preparar_granada(b.slice(3)); else if (!on) a.soltar_granada(); }
    else if (on) ({ vista: () => j.cambiar_vista(), p1: () => j.usar_poder(0), p2: () => j.usar_poder(1), p3: () => j.usar_poder(2), esquivar: () => j.esquivar(), apuntar: () => { a.apuntar_tactil = !a.apuntar_tactil; }, saltar: () => { j.tactil_saltar = true; }, agachar: () => { j.tactil_agachar = !j.tactil_agachar; }, recargar: () => a.recargar(), arma: () => a.cambiar(a.otra_arma()), clases: () => { h._clases = !h._clases; }, habil: () => (G.expl ? G.expl.inspeccionar() : j.usar_habilidad()), golpe: () => a.golpear(), menu: () => { if (G.expl) G.expl.o.menu(); else h._pausa = !h._pausa; }, sens: () => { Juego.sensibilidad = SENS.find((v) => v > Juego.sensibilidad + 0.01) || SENS[0]; Juego.guardar(); } })[b]?.();
  }
  proceso(dt) { this.c.style.display = G.expl && G.expl.ext ? 'none' : ''; G.jugador.arma.disparo_tactil = this._fuego(); this._t -= dt; if (this._t <= 0 || this._sucio) { this._t = 0.2; this._sucio = false; this._dibujar(); } }
  // ---- dibujo ----
  _dibujar() {
    const c = this.c, k = Math.min(devicePixelRatio || 1, 2), w = innerWidth, h = innerHeight, x = this.x, j = G.jugador, a = j.arma, z = this.zonas(), r0 = this.r(), pa = this._panel(); if (c.width !== Math.round(w * k) || c.height !== Math.round(h * k)) { c.width = Math.round(w * k); c.height = Math.round(h * k); } x.setTransform(k, 0, 0, k, 0, 0); x.clearRect(0, 0, w, h); x.lineCap = 'round'; x.textAlign = 'center'; x.textBaseline = 'middle'; if (G.partida.terminada) return;
    const ci = (p, q, r, f) => { x.fillStyle = f; x.beginPath(); x.arc(p, q, r, 0, TAU); x.fill(); }, ar = (p, q, r, a0, a1, s, g) => { x.strokeStyle = s; x.lineWidth = g; x.beginPath(); x.arc(p, q, r, a0, a1); x.stroke(); }, li = (s, g, ...l) => { x.strokeStyle = s; x.lineWidth = g; x.beginPath(); for (let i = 0; i < l.length; i += 2) if (i) x.lineTo(l[i], l[i + 1]); else x.moveTo(l[i], l[i + 1]); x.stroke(); }, po = (f, ...l) => { x.fillStyle = f; x.beginPath(); for (let i = 0; i < l.length; i += 2) x.lineTo(l[i], l[i + 1]); x.fill(); }, tx = (p, q, t, s, f = B) => { x.font = `600 ${s}px "Barlow Condensed",sans-serif`; x.fillStyle = f; x.fillText(t, p, q); }, fl = (p, q, t, d, f) => li(f, Math.max(2, t * 0.35), p - t, q - d * t * 0.2, p, q + d * t * 0.8, p + t, q - d * t * 0.2);
    if (this.pal === -1 && !pa) { const m = Math.max(r0 * 0.55, 16), p = m + r0 * 2.6, q = h - m - r0 * 3.6; ci(p, q, r0 * 1.45, bl(0.06)); ar(p, q, r0 * 1.45, 0, TAU, bl(0.22), 2); ci(p, q, r0 * 0.55, bl(0.18)); }
    const on = new Set(this.bot.values()); for (const n in z) {
      if (pa && !['menu', 'clases', 'tabla'].includes(n)) continue; const [p, q, r] = z[n], u = r * 0.42; if (n === 'arma') { this._tarjeta(p, q, r, a, { ci, li, po, tx }); continue; } const o = on.has(n), f = n === 'disparar' || n === 'fuego2'; ci(p, q, r, f ? `rgba(140,26,20,${o ? 0.7 : 0.38})` : `rgba(13,20,31,${o ? 0.75 : 0.42})`); ar(p, q, r, 0, TAU, bl(o ? 0.9 : 0.45), n === 'disparar' ? 3 : 2); if (n.startsWith('gr_')) { this._granada(n.slice(3), p, q, r, a.granadas[n.slice(3)] || 0, { ci, ar, li, po, tx }); continue; }
      if (/^p[123]$/.test(n)) { const s = Clases.PODERES[a.tipo][n[1] - 1], t = Math.ceil(j.esperas[s.id] || 0); if (t) tx(p, q, String(t), r * 0.8, bl(0.5)); else tx(p, q, s.nombre.split(' ').pop(), r * 0.52); continue; }
      switch (n) {
        case 'esquivar': tx(p, q, 'ESQUIVE', r * 0.42); break; case 'vista': tx(p, q, j.tercera ? '3.ª' : '1.ª', r * 0.6); break;
        case 'disparar': case 'fuego2': if (Armas.esMano(a.tipo)) { tx(p, q, 'GOLPE', r * 0.4); break; } x.fillStyle = B; x.fillRect(p - u * 0.35, q - u * 0.35, u * 0.7, u * 1.3); po(B, p - u * 0.35, q - u * 0.35, p, q - u * 1.1, p + u * 0.35, q - u * 0.35); x.fillRect(p - u * 0.45, q + u * 0.95, u * 0.9, u * 0.25); break;
        case 'apuntar': if (['sable', 'guantes', 'escudo'].includes(a.dw().especial)) { tx(p, q, 'BLOQ', r * 0.45); break; } ar(p, q, u * 1.1, 0, TAU, a.apuntar_tactil ? '#ffcc4d' : B, 2.5); for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) li(B, 2, p + dx * u * 0.35, q + dy * u * 0.35, p + dx * u * 1.45, q + dy * u * 1.45); break;
        case 'saltar': fl(p, q + u * 0.2, u, -1, B); fl(p, q - u * 0.5, u * 0.7, -1, bl(0.6)); break; case 'agachar': fl(p, q - u * 0.2, u, 1, j.tactil_agachar ? '#ffcc4d' : B); li(B, 2.5, p - u, q + u * 0.9, p + u, q + u * 0.9); break;
        case 'recargar': { ar(p, q, u, -2.4, 2, B, 2.5); const e = p + Math.cos(2) * u, g = q + Math.sin(2) * u; po(B, e - u * 0.45, g, e + u * 0.35, g - u * 0.1, e, g - u * 0.5); break; } case 'golpe': li(B, 4, p - u, q + u, p + u * 0.7, q - u * 0.7); li(B, 3, p - u * 0.7, q + u * 0.2, p - u * 0.2, q + u * 0.7); break;
        case 'habil': { const l = []; for (let i = 0; i < 10; i++) { const t = -Math.PI / 2 + i * TAU / 10, s = i % 2 ? u * 0.45 : u * 1.05; l.push(p + Math.cos(t) * s, q + Math.sin(t) * s); } po(j.habilidad_espera > 0 ? bl(0.3) : B, ...l); break; } case 'accion': tx(p, q, 'E', r * 0.8); break;
        case 'menu': for (const y of [-0.7, 0, 0.7]) li(B, 2.5, p - u, q + y * u, p + u, q + y * u); break; case 'tabla': for (const y of [-0.77, 0, 0.77]) { ci(p - u * 0.8, q + y * u, 2.5, B); li(B, 2, p - u * 0.45, q + y * u, p + u, q + y * u); } break; case 'clases': tx(p, q, 'CLASE', r * 0.5); break; case 'sens': tx(p, q, '×' + +Juego.sensibilidad.toFixed(2), r * 0.55);
      }
    }
    if (this.pal !== -1) { const R = r0 * 1.45, { x: p, y: q } = this.po, m = j.entrada_mover; ci(p, q, R, bl(0.1)); ar(p, q, R, 0, TAU, bl(0.35), 2); ci(p + m.x * R, q + m.y * R, R * 0.4, bl(0.45)); ci(p, q - R * 1.75, r0 * 0.42, `rgba(255,191,51,${this.trab ? 0.85 : 0.25})`); fl(p, q - R * 1.75, r0 * 0.25, -1, bl(0.95)); }
  }
  _tarjeta(p, q, r, a, { ci, li, po, tx }) {
    const w = r * 4.6, h = r * 1.5, s = clamp(r * 0.5, 12, 22), x = this.x; (a.armas.length > 2 ? [a.tipo, a.otra_arma()] : a.armas).forEach((n, i) => { const ac = n === a.tipo, c = p + (i ? 1 : -1) * (w / 2 + r * 0.12); x.fillStyle = `rgba(13,20,31,${ac ? 0.7 : 0.45})`; x.fillRect(c - w / 2, q - h / 2, w, h); x.strokeStyle = ac ? 'rgba(255,219,102,.95)' : bl(0.4); x.lineWidth = ac ? 3 : 2; x.strokeRect(c - w / 2, q - h / 2, w, h); tx(c, q - h * 0.18, Armas.d(n).nombre.toUpperCase().slice(0, 16), s, bl(ac ? 1 : 0.7)); if (ac) tx(c, q + h * 0.22, Armas.esMano(n) ? '∞' : `${a.cargador} / ${a.reserva}`, s * 0.95, '#ffdb66'); else tx(c, q + h * 0.22, 'TOCÁ PARA CAMBIAR', s * 0.75, '#bfe6ff'); });
    if (a.armas.length > 1) { const u = r * 0.32; ci(p, q, r * 0.42, 'rgba(13,20,31,.9)'); for (const d of [1, -1]) { const y = q - d * u * 0.35; li('#fff', 2.5, p - d * u, y, p + d * u, y); po('#fff', p + d * (u + 5), y, p + d * (u - 3), y - 6, p + d * (u - 3), y + 6); } }
  }
  _granada(g, p, q, r, n, { ci, ar, li, tx }) {
    const x = this.x, u = r / 17; x.save(); x.globalAlpha = n > 0 ? 1 : 0.3;
    if (g === 'frag') { x.fillStyle = '#597338'; x.beginPath(); x.ellipse(p, q + 2 * u, 7.5 * u, 9 * u, 0, 0, TAU); x.fill(); x.fillStyle = '#999'; x.fillRect(p - 3 * u, q - 10 * u, 6 * u, 4 * u); } else if (g === 'flash') { for (let i = 0; i < 8; i++) { const t = TAU * i / 8; li('#ffe64d', 1.8 * u, p + Math.cos(t) * 8 * u, q + Math.sin(t) * 8 * u, p + Math.cos(t) * 14 * u, q + Math.sin(t) * 14 * u); } x.fillStyle = '#d9d9e0'; x.fillRect(p - 4.5 * u, q - 8 * u, 9 * u, 16 * u); } else if (g === 'concusion') { ci(p, q, 6 * u, '#4d80d9'); for (let k = 0; k < 2; k++) for (const o of [0, Math.PI]) ar(p, q, (9 + k * 4) * u, o - 0.9, o + 0.9, `rgba(153,204,255,${0.9 - k * 0.3})`, 1.6 * u); } else { x.fillStyle = '#ccb880'; x.fillRect(p - 9 * u, q - 6 * u, 18 * u, 12 * u); ci(p + 5 * u, q - 3 * u, 2 * u, '#ff261a'); }
    x.restore(); const t = clamp(r * 0.5, 10, 22); ci(p + r * 0.6, q + r * 0.7, t * 0.65, 'rgba(13,20,31,.9)'); tx(p + r * 0.6, q + r * 0.7, String(n), t);
  }
  cerrar() { this.c.remove(); removeEventListener('blur', this._fuera); document.removeEventListener('visibilitychange', this._fuera); removeEventListener('orientationchange', this._fuera); }
}
