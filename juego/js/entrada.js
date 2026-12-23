// Teclado y mouse. Las teclas se leen por posición física (code), así sirve cualquier distribución.
import { senal, G } from './base.js';
export const teclas = new Set(), botones = new Set(), pulsada = senal(), soltada = senal(), raton = senal(), rueda = senal();
export const Entrada = { activa: false, lienzo: null };
export const tecla = (...c) => c.some((k) => teclas.has(k));
export const capturado = () => Entrada.libre || !!document.pointerLockElement;
export function capturar() { const l = Entrada.lienzo; if (l && l.requestPointerLock && !capturado()) { try { const p = l.requestPointerLock({ unadjustedMovement: true }); if (p && p.catch) p.catch(() => { try { const q = l.requestPointerLock(); if (q && q.catch) q.catch(() => {}); } catch { /* sin mouse */ } }); } catch { /* sin mouse */ } } }
export const soltar = () => { if (capturado()) document.exitPointerLock(); teclas.clear(); botones.clear(); };
const escribiendo = (e) => /INPUT|TEXTAREA|SELECT/.test(e.target.tagName || '');
export function iniciarEntrada(lienzo) {
  Entrada.lienzo = lienzo;
  addEventListener('keydown', (e) => { if (escribiendo(e)) return; if (Entrada.activa && ['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Quote', 'Slash', 'F1'].includes(e.code)) e.preventDefault(); if (Entrada.activa && e.ctrlKey && !e.metaKey && ['KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyE', 'KeyR'].includes(e.code)) e.preventDefault(); if (e.repeat) return; teclas.add(e.code); if (Entrada.activa) pulsada.emitir(e.code, e); });
  addEventListener('keyup', (e) => { teclas.delete(e.code); if (Entrada.activa) soltada.emitir(e.code, e); });
  addEventListener('blur', () => { teclas.clear(); botones.clear(); });
  addEventListener('mousemove', (e) => { if (Entrada.activa && capturado() && Math.abs(e.movementX) < 400 && Math.abs(e.movementY) < 400) raton.emitir(e.movementX, e.movementY); });
  lienzo.addEventListener('mousedown', (e) => { if (!Entrada.activa) return; e.preventDefault(); /* que el navegador no arranque un arrastre ni el desplazamiento del botón del medio */ if (!capturado()) { if (!Entrada.tactil && !Entrada.libre) { if (Entrada.mando && G.hud) G.hud._pausa = false; Entrada.mando = false; capturar(); } return; } botones.add(e.button); if (e.button === 0) Entrada.clic = true; });
  addEventListener('mouseup', (e) => botones.delete(e.button)); addEventListener('contextmenu', (e) => { if (Entrada.activa) e.preventDefault(); });
  addEventListener('wheel', (e) => { if (Entrada.activa && capturado()) rueda.emitir(Math.sign(e.deltaY)); }, { passive: true });
}
