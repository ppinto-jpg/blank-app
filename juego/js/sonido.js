// Sonido 3D con WebAudio: un bus "mundo" con filtro (sordera), eco de ambientes cerrados y tapado por mamparos.
import { V, G, azar, azarI, clamp, lerp, posMundo } from './base.js';
import { ruta } from './carga.js';
import { Juego } from './ajustes.js';
const NOMBRES = 'ballesta bip blaster bomba casco chorro cohete concusion empuje escudo explosion_1 explosion_2 explosion_3 flash fuego fusil_disparo_1 fusil_disparo_2 fusil_disparo_3 fusil_disparo_4 fusil_disparo_5 fusil_disparo_6 fusil_disparo_7 fusil_disparo_8 fusil_disparo_9 fusil_disparo_10 grieta impacto_chapa_1 impacto_chapa_2 impacto_chapa_3 impacto_cuerpo latido madera martillo mosquete paso_1 paso_2 paso_3 paso_4 paso_5 paso_6 paso_7 paso_8 paso_agua_1 paso_agua_2 paso_agua_3 paso_metal_1 paso_metal_2 paso_metal_3 paso_metal_4 pitido punetazo rayos recarga revolver sable_choque sable_golpe sable_zumbido vidrio_1 vidrio_2 vidrio_3'.split(' ');
const db = (x) => 10 ** (x / 20), MAX = 48;
class Audio_ {
  constructor() { this.buf = {}; this.voces = 0; this.sordo = 0; this.sordoMax = 1; this.bucles = new Set(); this.volumen = 1; this.eco = 0; this.quieto = false; }
  iniciar() {
    this.volumen = Juego.volumen; if (this.c) return; const c = (this.c = new (window.AudioContext || window.webkitAudioContext)()); this.maestro = c.createGain(); const comp = c.createDynamicsCompressor(); comp.threshold.value = -10; comp.ratio.value = 6; this.maestro.connect(comp).connect(c.destination);
    this.filtro = c.createBiquadFilter(); this.filtro.type = 'lowpass'; this.filtro.frequency.value = 20000; this.mundo = c.createGain(); this.mundo.connect(this.filtro).connect(this.maestro);
    // eco de casco de acero: respuesta fabricada
    const n = c.sampleRate * 1.6 | 0, ir = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); let y = 0; for (let i = 0; i < n; i++) { const u = i / n; y += (Math.random() * 2 - 1 - y) * (0.75 - 0.55 * u); d[i] = y * Math.exp(-5.2 * u) * (1 + 0.5 * Math.sin(i * 0.021) * Math.exp(-9 * u)); } }
    const rev = c.createConvolver(); rev.buffer = ir; this.ecoG = c.createGain(); this.ecoG.gain.value = 0; this.mundo.connect(this.ecoG).connect(rev).connect(this.filtro);
    this._fondo(c); const andar = () => { if (c.state !== 'running') c.resume(); }; for (const e of ['pointerdown', 'keydown', 'touchend']) addEventListener(e, andar, true);
    this.listo = Promise.all(NOMBRES.map(async (x) => { try { this.buf[x] = await c.decodeAudioData(await (await fetch(ruta('sonidos/' + x + '.mp3'))).arrayBuffer()); } catch (e) { console.warn('sonido', x, e.message); } }));
  }
  // mar, viento y máquinas: ruido filtrado que respira, sin archivos
  _fondo(c) {
    const n = c.sampleRate * 6, b = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); let y = 0; for (let i = 0; i < n; i++) { y = y * 0.985 + (Math.random() * 2 - 1) * 0.12; d[i] = y; } const m = c.sampleRate / 2; for (let i = 0; i < m; i++) { const u = i / m; d[i] = d[i] * u + d[n - m + i] * (1 - u); } }
    const F = (this.fondo = {}), capa = (k, tipo, fr, q, tono, vr, prof) => { const f = c.createBufferSource(), w = c.createBiquadFilter(), g = c.createGain(), o = c.createOscillator(), a = c.createGain(), v = c.createGain(); f.buffer = b; f.loop = true; f.loopEnd = 5.5; f.playbackRate.value = tono; w.type = tipo; w.frequency.value = fr; w.Q.value = q; o.frequency.value = vr; a.gain.value = prof; v.gain.value = 1 - prof; o.connect(a).connect(v.gain); g.gain.value = 0; f.connect(w).connect(v).connect(g).connect(this.mundo); f.start(); o.start(); F[k] = g; };
    capa('mar', 'lowpass', 520, 0.4, 1, 0.11, 0.35); capa('viento', 'bandpass', 900, 0.8, 1.6, 0.07, 0.45); capa('casco', 'lowpass', 95, 1.5, 0.5, 0.23, 0.12);
    const g = (F.motor = c.createGain()); g.gain.value = 0; g.connect(this.mundo); for (const [fr, v] of [[31, 0.5], [46.5, 0.32], [62.4, 0.24], [93, 0.1]]) { const o = c.createOscillator(), a = c.createGain(); o.type = 'triangle'; o.frequency.value = fr; a.gain.value = v; o.connect(a).connect(g); o.start(); }
  }
  // cielo: 0 encerrado, 1 al aire libre; maquina: 0 lejos, 1 en la sala de máquinas
  entorno(cielo, maquina) { if (!this.fondo) return; const t = this.c.currentTime, p = (k, v) => this.fondo[k].gain.setTargetAtTime(v, t, 0.6); p('mar', 0.04 + 0.26 * cielo); p('viento', 0.2 * cielo); p('casco', 0.1 * (1 - cielo)); p('motor', 0.004 + 0.04 * maquina); }
  pausar(v) { if (v === this.quieto) return; this.quieto = v; if (this.c) this.mundo.gain.setTargetAtTime(v ? 0 : 1, this.c.currentTime, 0.05); }
  // cierre de partida: tres notas que suben si ganaste y bajan si no
  cierre(gano) { if (!this.c || this.c.state !== 'running') return; const c = this.c, L = gano ? [220, 277.2, 329.6, 440] : [220, 207.7, 164.8]; L.forEach((f, i) => { const t = c.currentTime + i * 0.2, g = c.createGain(); g.connect(this.maestro); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.13, t + 0.03); g.gain.exponentialRampToValueAtTime(0.001, t + (i === L.length - 1 ? 1.8 : 0.7)); for (const m of [1, 2.003, 0.5]) { const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = f * m; o.connect(g); o.start(t); o.stop(t + 2); } }); }
  // sirena de alarma general: dos tonos que se alternan, por los parlantes del buque
  sirena(v) {
    if (this._sir) { const s = this._sir; this._sir = null; s.g.gain.setTargetAtTime(0, this.c.currentTime, 0.15); setTimeout(() => { for (const o of s.o) o.stop(); s.g.disconnect(); }, 900); } if (!v || !this.c) return; const c = this.c, g = c.createGain(), f = c.createBiquadFilter(), lfo = c.createOscillator(), a = c.createGain(), O = [lfo];
    lfo.type = 'square'; lfo.frequency.value = 0.8; a.gain.value = 95; lfo.connect(a); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.7; for (const [m, k] of [[1, 0.6], [2.01, 0.25]]) { const o = c.createOscillator(), h = c.createGain(); o.type = 'sawtooth'; o.frequency.value = 520 * m; h.gain.value = k; a.connect(o.frequency); o.connect(h).connect(f); O.push(o); } g.gain.value = 0; g.gain.setTargetAtTime(0.075, c.currentTime, 0.1); f.connect(g).connect(this.mundo); for (const o of O) o.start(); this._sir = { g, o: O };
  }
  _elegir(n) { let k = 0; while (this.buf[n + '_' + (k + 1)]) k++; return k ? this.buf[n + '_' + (1 + azarI(k))] : this.buf[n]; }
  _pan(pos, ref, max) { const p = this.c.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = ref; p.maxDistance = max; p.rolloffFactor = 1; this._ubicar(p, pos); return p; }
  _ubicar(p, pos) { if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z; } else p.setPosition(pos.x, pos.y, pos.z); }
  reproducir(nombre, pos, vol = 0, tono = 1) {
    if (!this.c || this.c.state !== 'running') return; const s = this._elegir(nombre); if (!s || !pos) return; const o = this.oyente, d = o ? Math.hypot(o.x - pos.x, o.y - pos.y, o.z - pos.z) : 0;
    if (d > 160 || (this.voces >= MAX && (d > 12 || this.voces > MAX * 1.5))) return;
    const ref = vol > -10 ? 8 : 3; if (vol < -6 && d > 45) return; const c = this.c, f = c.createBufferSource(), g = c.createGain(), l = c.createBiquadFilter(); f.buffer = s; f.playbackRate.value = tono * azar(0.96, 1.04); g.gain.value = db(vol);
    let corte = 18000 - Math.min(12000, d * 110); if (G.mundo && o && d > 1.5 && G.mundo.rayo(o, pos, 1)) { corte = Math.min(corte, 1500); g.gain.value *= 0.62; } l.type = 'lowpass'; l.frequency.value = corte;
    f.connect(g).connect(l).connect(this._pan(pos, ref, 160)).connect(this.mundo); this.voces++; f.onended = () => { this.voces--; l.disconnect(); }; f.start(this.c.currentTime + Math.min(0.35, d / 340));
  }
  disparo(pos) { this.reproducir('fusil_disparo', pos, -2); }
  oido(nombre, vol = 0, tono = 1) { if (!this.c || this.c.state !== 'running') return null; const s = this._elegir(nombre); if (!s) return null; const f = this.c.createBufferSource(), g = this.c.createGain(); f.buffer = s; f.playbackRate.value = tono; g.gain.value = db(vol); f.connect(g).connect(this.maestro); f.start(); return { parar: () => { try { f.stop(); } catch { /* ya paró */ } }, g }; }
  // sonido continuo pegado a un nodo (o a una posición fija)
  bucle(nombre, nodo, vol = -12) {
    const h = { nodo, vol, tono: 1, nombre, f: null, parar: () => { this.bucles.delete(h); if (h.f) { try { h.f.stop(); } catch { /* ya paró */ } h.g.disconnect(); h.f = null; } } }; this.bucles.add(h); return h;
  }
  _arrancar(h) { const s = this.buf[h.nombre]; if (!s) return; const c = this.c; h.f = c.createBufferSource(); h.f.buffer = s; h.f.loop = true; h.g = c.createGain(); h.p = this._pan(V(), 2, 30); h.f.connect(h.p).connect(h.g).connect(this.mundo); h.f.start(0, Math.random() * s.duration); }
  ensordecer(s) { this.sordo = Math.max(this.sordo, s); this.sordoMax = Math.max(this.sordo, 0.1); }
  ambiente(eco) { this.eco = eco; }
  proceso(dt) {
    if (!this.c) return; const cam = G.camara; if (cam) { const e = cam.matrixWorld.elements, L = this.c.listener; this.oyente = V(e[12], e[13], e[14]); if (L.positionX) { L.positionX.value = e[12]; L.positionY.value = e[13]; L.positionZ.value = e[14]; L.forwardX.value = -e[8]; L.forwardY.value = -e[9]; L.forwardZ.value = -e[10]; L.upX.value = e[4]; L.upY.value = e[5]; L.upZ.value = e[6]; } else { L.setPosition(e[12], e[13], e[14]); L.setOrientation(-e[8], -e[9], -e[10], e[4], e[5], e[6]); } }
    let k = 0; if (this.sordo > 0) { this.sordo -= dt; k = clamp(this.sordo / Math.min(this.sordoMax, 3), 0, 1); }
    this.filtro.frequency.value = lerp(20000, 300, k); this.mundo.gain.value = db(-10 * k); this.maestro.gain.value = this.volumen; this.ecoG.gain.value += (this.eco - this.ecoG.gain.value) * Math.min(1, dt * 3);
    if (this.c.state !== 'running' || !this.oyente) return;
    for (const h of this.bucles) { const p = h.nodo.isVector3 ? h.nodo : posMundo(h.nodo), d = p.distanceTo(this.oyente); if (d > 30 || (h.nodo.visible === false)) { if (h.f) { try { h.f.stop(); } catch { /* ya paró */ } h.g.disconnect(); h.f = null; } continue; } if (!h.f) { this._arrancar(h); if (!h.f) continue; } this._ubicar(h.p, p); h.g.gain.value = db(h.vol) * clamp((30 - d) / 5, 0, 1); h.f.playbackRate.value = h.tono; }
  }
  limpiar() { this.sirena(false); for (const h of [...this.bucles]) h.parar(); this.sordo = 0; this.eco = 0; }
}
export const Sonido = new Audio_();
