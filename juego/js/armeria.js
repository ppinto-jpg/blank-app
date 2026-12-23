// Armería: cada clase guarda su equipo (armas, granadas, habilidad), sus tres ventajas y su aspecto.
import { THREE, V, G, C } from './base.js';
import { Juego } from './ajustes.js';
import * as Clases from './clases.js';
import * as Armas from './armas.js';
import { RANURAS, VENTAJAS, icono } from './ventajas_ui.js';
import { SKINS, LISTA_SKINS, PROPIAS } from './skins.js';
import { Soldado } from './soldado.js';
import { esc } from './hud.js';
import { filas, etiquetas, corto } from './estadisticas.js';
const PEST = [['principal', 'Arma principal'], ['secundaria', 'Arma secundaria'], ['letal', 'Granada'], ['tactica', 'Táctica'], ['hab', 'Habilidad'], ['ventajas', 'Ventajas'], ['skin', 'Aspecto']];
const GRUPO = [['Fusiles', ['fusil', 'famas', 'semi', 'blaster']], ['Subfusiles', ['subfusil', 'silenciado', 'uzis', 'tommy']], ['Ametralladoras', ['ametralladora', 'pesada']], ['Escopetas', ['escopeta', 'recortada']], ['De un tiro', ['francotirador', 'cerrojo', 'bayoneta', 'revolver']], ['Explosivas', ['cohete', 'ballesta']], ['Cuerpo a cuerpo', ['hoja_faro', 'hoja_niebla', 'escudo', 'guantes', 'cuchillo']], ['Pistolas', ['pistola']]];
const signo = (n) => (n > 0 ? '+' : '−') + Math.abs(n);
export function porteTexto(a) { const p = Clases.PORTE[a] || {}, l = []; if (p.vida) l.push(`${signo(p.vida)} vida`); if (p.vel) l.push(`${signo(Math.round((p.vel - 1) * 100))} % velocidad`); if (p.pared) l.push('salta paredes'); if (p.regen) l.push('se cura solo'); if (p.l) l.push(`+${p.l} ${p.l > 1 ? 'granadas' : 'granada'}`); if (p.t) l.push(`+${p.t} tácticas`); return l.join(', '); }
export class Armeria {
  constructor() {
    this.pest = 'principal'; this.n = document.createElement('div'); this.n.id = 'armeria'; this.n.innerHTML = '<div class="hoja"><header><h1>Tus clases</h1><button type="button" class="principal listo">Listo</button></header><div class="cuatro" role="group" aria-label="Clase"></div><p class="nota cd"></p><div class="cuerpo"><div class="ranuras" role="group" aria-label="Equipo"></div><div class="der"><div class="ficha" aria-live="polite" hidden></div><div class="opc"></div></div></div></div>'; document.body.append(this.n);
    this.q = (s) => this.n.querySelector(s); this.q('.listo').onclick = () => this.cerrar(); this.n.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); this.cerrar(); } });
  }
  abrir(alCerrar) { this.alCerrar = alCerrar; this.n.classList.add('on'); this.pintar(); this.q('.cuatro button[aria-pressed=true]')?.focus(); }
  get abierta() { return this.n.classList.contains('on'); }
  cerrar() { if (!this.abierta) return; this.n.classList.remove('on'); Juego.guardar(); this.alCerrar?.(); }
  // qué dice cada ranura
  valor(k, e = Juego.mio) { return k === 'principal' || k === 'secundaria' ? Armas.d(e[k]).nombre : k === 'letal' || k === 'tactica' ? Clases.NOMBRE_GRANADA[e[k]] : k === 'hab' ? (Clases.dato(Clases.codigo(e)).sable ? 'Poderes de la hoja' : Clases.HABILIDADES[e.hab].nombre) : k === 'skin' ? SKINS[e.skin].nombre : e.ventajas.map((v) => VENTAJAS[v]?.[0]).join(', '); }
  pintar() {
    const e = Juego.mio, d = Clases.dato(Clases.codigo(e)), c = this.q('.cuatro'), f = document.activeElement?.dataset?.f; c.innerHTML = Clases.LISTA.map((k) => `<button type="button" data-f="c-${k}" data-k="${k}" aria-pressed="${k === Juego.elegida}">${Clases.BASES[k].nombre}</button>`).join(''); for (const b of c.children) b.onclick = () => { Juego.elegir(b.dataset.k); this.antes = null; this.pintar(); };
    this.q('.cd').innerHTML = `${esc(d.desc)} <b>${d.vida}</b> de vida, <b>${d.blindaje}</b> de blindaje, velocidad <b>×${d.vel.toFixed(2).replace(".", ",")}</b>${d.pared ? ', salta paredes' : ''}.`;
    const r = this.q('.ranuras'); r.innerHTML = PEST.map(([k, t]) => `<button type="button" data-f="r-${k}" data-k="${k}" aria-pressed="${k === this.pest}"><span>${t}</span><b>${this.valor(k)}</b></button>`).join(''); for (const b of r.children) b.onclick = () => { this.pest = b.dataset.k; this.antes = null; this.pintar(); const o = this.q('.opc'), e = o.querySelector('[aria-pressed=true]'); o.scrollTop = e && this.pest !== 'ventajas' ? Math.max(0, e.offsetTop - o.offsetTop - 60) : 0; };
    const o = this.q('.opc'), y = o.scrollTop; o.innerHTML = this.opciones(e, d); o.scrollTop = y; for (const b of o.querySelectorAll('button')) b.onclick = () => { if (this.pest === 'ventajas') e.ventajas[RANURAS.findIndex((q) => q[2].includes(b.dataset.k))] = b.dataset.k; else { if (this.pest === 'principal' || this.pest === 'secundaria') this.antes = e[this.pest] === b.dataset.k ? this.antes : e[this.pest]; Juego.poner(this.pest, b.dataset.k); } Juego.guardar(); this.pintar(); };
    this._fichaDe(e[this.pest], this.antes); for (const b of o.querySelectorAll('.op[data-k]')) { b.onpointerenter = (v) => { if (v.pointerType === 'mouse') this._fichaDe(b.dataset.k, e[this.pest]); }; b.onfocus = () => { if (b.matches(':focus-visible')) this._fichaDe(b.dataset.k, e[this.pest]); }; } o.onpointerleave = () => this._fichaDe(e[this.pest], this.antes);
    if (f) this.n.querySelector(`[data-f="${f}"]`)?.focus({ preventScroll: true }); this.alCambiar?.();
  }
  // ficha del arma; si se le pasa otra, marca en qué gana y en qué pierde contra esa
  _fichaDe(a, otra) {
    const n = this.q('.ficha'), arma = this.pest === 'principal' || this.pest === 'secundaria'; n.hidden = !arma; if (!arma) return; const O = otra && otra !== a ? new Map(filas(otra).map((f) => [f[0], f[1]])) : null, po = this.pest === 'principal' ? porteTexto(a) : '';
    n.innerHTML = `<p><b>${Armas.d(a).nombre}</b><span>${etiquetas(a).join(' · ')}${po ? ` · <em>${po}</em>` : ''}</span>${O ? `<small>comparada con ${Armas.d(otra).nombre}</small>` : ''}</p>` + filas(a).map(([t, v, x, b, mas]) => { let m = ''; if (O && O.has(t)) { const q = O.get(t); if (Math.abs(v - q) > 0.02 * Math.max(Math.abs(q), 0.01)) { const g = v > q === !!mas; m = `<u class="${g ? 'mejor' : 'peor'}" title="${g ? 'Mejor' : 'Peor'}">${g ? '▲' : '▼'}</u>`; } } return `<div><span>${t}</span><b>${x}${m}</b><i style="--v:${b.toFixed(2)}"></i></div>`; }).join('');
  }
  opciones(e, d) {
    const k = this.pest, bt = (id, t, s, x = '', cl = '') => `<button type="button" class="op ${cl}" data-f="o-${id}" data-k="${id}" aria-pressed="${k === 'ventajas' ? e.ventajas.includes(id) : e[k] === id}">${x}<span class="tx"><b>${t}</b><small>${s}</small></span></button>`;
    if (k === 'principal' || k === 'secundaria') { const l = (k === 'principal' ? Clases.PRINCIPALES : Clases.SECUNDARIAS).filter((a) => k === 'principal' || a !== e.principal); return GRUPO.map(([t, as]) => { const m = as.filter((a) => l.includes(a)); return m.length ? `<h3>${t}</h3>${m.map((a) => bt(a, Armas.d(a).nombre, corto(a)) ).join('')}` : ''; }).join(''); }
    if (k === 'letal' || k === 'tactica') return (k === 'letal' ? Clases.LETALES : Clases.TACTICAS).map((g) => bt(g, `${Clases.NOMBRE_GRANADA[g]} ×${d.granadas[e[k]]}`, Clases.DESC_GRANADA[g])).join('');
    if (k === 'hab') return d.sable ? '<p class="nota">Con la hoja como arma principal, las teclas F, X y Z usan sus tres poderes. La habilidad vuelve al elegir otra arma.</p>' + this.poderes(e.principal) : Object.entries(Clases.HABILIDADES).map(([id, h]) => bt(id, h.nombre, `${h.desc} Se recarga en ${h.espera} s.`)).join('');
    if (k === 'ventajas') return RANURAS.map(([t, c, l]) => `<h3>${t}</h3>${l.map((id) => bt(id, VENTAJAS[id][0], VENTAJAS[id][1], icono(id), 'ven')).join('')}`).join('');
    const as = (l) => l.map((id) => bt(id, SKINS[id].nombre, SKINS[id].desc)).join(''); return `<h3>Del juego</h3>${as(LISTA_SKINS.filter((x) => !PROPIAS.includes(x)))}${PROPIAS.length ? `<h3>Agregados</h3>${as(PROPIAS)}` : ''}` + '<p class="nota">El aspecto no cambia ni la vida ni las armas. El brazalete lleva el color de tu equipo.</p>';
  }
  poderes(a) { return Clases.PODERES[a].map((p) => `<div class="op fijo"><span class="tx"><b>${p.tecla} · ${p.nombre}</b><small>${p.desc} Se recarga en ${p.espera} s.</small></span></div>`).join(''); }
}
// el personaje con su arma, parado delante de la cámara del menú
export class Maniqui {
  constructor() { this.g = new THREE.Group(); this.luz = new THREE.PointLight(0xfff0dd, 9, 7, 2); this.luz.position.set(-1.1, 2.3, 1.7); this.giro = 0.35; this._c = V(); }
  poner(cod) {
    if (cod === this.cod) return; this.cod = cod; const d = Clases.dato(cod); if (this.s) this.s.liberar(); const s = (this.s = new Soldado({ color: C(0.36, 0.78, 1) })); s.aspecto(d.skin); s.variante(d.primaria === 'revolver' ? 'fusil' : d.primaria); s.rotation.y = Math.PI; this.g.add(s, this.luz);
  }
  proceso(dt, visible) {
    const c = G.camara; if (!visible || !this.s) { this.g.removeFromParent(); return; } if (this.g.parent !== G.escena) G.escena.add(this.g); const ang = innerWidth / innerHeight; this.g.visible = ang > 1.15; if (!this.g.visible) return;
    const D = 3.1, an = Math.tan((c.fov * Math.PI) / 360) * D * c.aspect; c.updateMatrixWorld(); this._c.set(an * 0.62, -1.02, -D).applyMatrix4(c.matrixWorld); this.g.position.copy(this._c); this.g.quaternion.copy(c.quaternion); this.giro += dt * 0.35; this.s.rotation.y = Math.PI + Math.sin(this.giro) * 0.7; this.g.updateMatrixWorld(true); this.s.proceso(dt);
  }
  liberar() { if (this.s) this.s.liberar(); this.s = null; this.cod = ''; this.g.removeFromParent(); }
}
