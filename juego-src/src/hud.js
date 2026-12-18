// HUD en DOM: mira, vida, munición, marcador, aviso de bajas, golpe acertado, daño direccional y controles táctiles.
import { MODOS, EQUIPOS } from './partida.js';

const css = (c) => `rgb(${c.map(x => Math.round(x * 255)).join(',')})`;

export class Hud {
  constructor(juego, raiz, tactil) {
    this.j = juego;
    raiz.innerHTML = `
      <div id="mira"><i></i><i></i><i></i><i></i><b></b></div>
      <div id="hit"></div>
      <div id="danio"></div>
      <div id="dolor"></div>
      <div id="marcador"></div>
      <div id="bajas"></div>
      <div id="vida"><div><span></span></div><em>100</em></div>
      <div id="muni"><strong>30</strong><small>/ 120</small><span>FUSIL</span></div>
      <div id="aviso"></div><div id="accion" hidden></div>
      <div id="tabla" hidden></div>
      <div id="muerte" hidden><h2></h2><p></p><button id="reap">⚡ Reaparecer ya</button></div>
      <div id="fin" hidden><h1></h1><div class="t"></div><button id="otra">Jugar otra</button><button id="salir">Menú</button></div>
      <div id="fps"></div>`;
    this.r = raiz;
    this.e = id => raiz.querySelector('#' + id);
    this.bajasLista = [];
    this.danios = [];
    if (tactil) this._tactil(tactil);
    this.e('reap').addEventListener('pointerdown', ev => { ev.stopPropagation(); this.j.quiereReaparecer = true; });
    this.e('otra').addEventListener('click', () => this.j.reiniciar());
    this.e('salir').addEventListener('click', () => this.j.salir());
  }

  _tactil(capa) {
    const B = [
      ['fuego', 'FUEGO', 'big'], ['apuntar', 'MIRA', ''], ['saltar', 'SALTO', ''], ['agachar', 'AGACH', ''],
      ['recargar', 'RECAR', 's'], ['arma', 'ARMA', 's'], ['golpe', 'GOLPE', 's'], ['accion', 'E', 's'], ['tabla', 'TABLA', 'xs'], ['menu', 'MENÚ', 'xs'],
    ];
    capa.innerHTML = `<div id="stick" hidden><div></div></div>` + B.map(([b, t, c]) => `<button data-b="${b}" class="tb ${c}">${t}</button>`).join('');
    this.stick = capa.querySelector('#stick');
    const ubicar = () => {
      const W = innerWidth, H = innerHeight, r = Math.min(W, H) * 0.085;
      const pos = {
        fuego: [W - r * 2.2, H - r * 2.6, r * 1.25], apuntar: [W - r * 4.9, H - r * 1.6, r * 0.85], saltar: [W - r * 1.5, H - r * 5.4, r * 0.85],
        agachar: [W - r * 4.2, H - r * 4.3, r * 0.8], recargar: [W - r * 6.6, H - r * 3.0, r * 0.7], arma: [W - r * 6.9, H - r * 5.2, r * 0.65],
        golpe: [W - r * 4.4, H - r * 6.4, r * 0.65], accion: [W - r * 7.6, H - r * 1.2, r * 0.65], tabla: [W - r * 1.0, r * 1.0, r * 0.55], menu: [r * 1.0, r * 1.0, r * 0.55],
      };
      for (const [b, [x, y, rr]] of Object.entries(pos)) {
        const el = capa.querySelector(`[data-b="${b}"]`);
        Object.assign(el.style, { left: `${x - rr}px`, top: `${y - rr}px`, width: `${rr * 2}px`, height: `${rr * 2}px`, fontSize: `${Math.max(10, Math.min(22, rr * 0.42))}px` });
      }
    };
    ubicar(); addEventListener('resize', ubicar);
    this.j.entrada.onStick = d => {
      if (!d) { this.stick.hidden = true; return; }
      const R = Math.min(innerWidth, innerHeight) * 0.11;
      this.stick.hidden = false;
      Object.assign(this.stick.style, { left: `${d.cx - R}px`, top: `${d.cy - R}px`, width: `${R * 2}px`, height: `${R * 2}px` });
      const m = this.j.entrada.mover;
      this.stick.firstChild.style.transform = `translate(${m[0] * R * 0.6}px, ${-m[1] * R * 0.6}px)`;
    };
  }

  impacto(cabeza, mato) {
    const h = this.e('hit');
    h.className = ''; void h.offsetWidth;
    h.className = mato ? 'mato' : (cabeza ? 'cabeza' : 'on');
  }

  baja(b) {
    const div = document.createElement('div');
    div.innerHTML = `<span style="color:${css(b.colA)}">${esc(b.asesino)}</span> ${b.cabeza ? '⌖' : '›'} <span style="color:${css(b.colV)}">${esc(b.victima)}</span>`;
    if (b.mia || b.yo) div.className = 'mia';
    this.e('bajas').prepend(div);
    setTimeout(() => div.remove(), 5000);
    while (this.e('bajas').children.length > 5) this.e('bajas').lastChild.remove();
    if (b.yo) { const m = this.e('muerte'); m.hidden = false; m.querySelector('h2').textContent = 'Te bajaron'; m.querySelector('p').innerHTML = `Por <b style="color:${css(b.colA)}">${esc(b.asesino)}</b>`; }
  }

  danio(desde) { this.danios.push({ p: desde, t: 1.2 }); }

  aviso(t) {
    const a = this.e('aviso');
    const d = document.createElement('div'); d.textContent = t;
    a.appendChild(d);
    setTimeout(() => d.classList.add('fuera'), 3200);
    setTimeout(() => d.remove(), 3800);
    while (a.children.length > 3) a.firstChild.remove();
  }

  sala(red) {
    const d = document.createElement('div'); d.id = 'sala';
    const actual = () => {
      d.innerHTML = red.anfitrion
        ? `Sala <b>${red.codigo}</b> · ${red.cidDe.size} conectado${red.cidDe.size === 1 ? '' : 's'}<button>${navigator.share ? 'Compartir link' : 'Copiar link'}</button>`
        : `Sala <b>${red.codigo}</b> · ${esc(red.estado)}`;
      d.querySelector('button')?.addEventListener('click', ev => {
        ev.stopPropagation();
        if (navigator.share) navigator.share({ title: 'OBT 12000 · Shooter a bordo', text: 'Sumate a mi sala', url: red.link() }).catch(() => {});
        else navigator.clipboard?.writeText(red.link()).then(() => this.aviso('Link copiado'));
      });
    };
    actual(); this.r.appendChild(d);
    this._salaT = setInterval(actual, 2000);
    if (red.anfitrion) this.aviso('Sala creada: pasá el link a tus amigos');
  }

  estadoRed(t) { this.aviso(t); }

  sacudir(k) { this._sac = Math.max(this._sac || 0, k); }

  fin(quien) {
    const f = this.e('fin'); f.hidden = false;
    f.querySelector('h1').textContent = quien === 'Empate' ? 'Empate' : `Ganó ${quien}`;
    f.querySelector('.t').innerHTML = this._tablaHTML();
    document.exitPointerLock?.();
  }

  _tablaHTML() {
    const P = this.j.partida;
    return `<table><tr><th></th><th>Bajas</th><th>Muertes</th><th>Puntos</th></tr>` + P.tabla().map(v =>
      `<tr class="${v.c === this.j.jugador.cid ? 'yo' : ''}"><td style="color:${css(P.colorDe(v.c))}">${esc(v.nombre)}</td><td>${v.bajas}</td><td>${v.muertes}</td><td>${v.puntos}</td></tr>`).join('') + `</table>`;
  }

  actualizar(dt, e) {
    const j = this.j, P = j.partida, jug = j.jugador, a = j.arma;
    const v = P.p.get(jug.cid);
    this.e('vida').querySelector('span').style.width = `${Math.max(0, v.vida)}%`;
    this.e('vida').querySelector('em').textContent = Math.max(0, Math.ceil(v.vida));
    const m = this.e('muni');
    m.querySelector('strong').textContent = a.recargando > 0 ? '··' : a.cargador;
    m.querySelector('small').textContent = `/ ${a.reserva}`;
    m.querySelector('span').textContent = a.tipo.toUpperCase();
    m.classList.toggle('bajo', a.cargador <= a.datos.cargador * 0.2);
    const mins = Math.floor(P.tiempo / 60), segs = Math.floor(P.tiempo % 60).toString().padStart(2, '0');
    const cP = css(EQUIPOS.puente.color), cQ = css(EQUIPOS.proa.color);
    let accion = '';
    if (P.modo === 'conquista') {
      const letras = P.bases.map(b => `<i style="background:${b.dueno ? css(EQUIPOS[b.dueno].color) : '#bbb'};${b.quien === 'disputa' ? 'outline:2px solid #fff' : ''}">${b.id}</i>`).join('');
      this.e('marcador').innerHTML = `<span style="color:${cP}">${P.marcador.puente}</span><span class="bases">${letras}</span><span style="color:${cQ}">${P.marcador.proa}</span><b>${mins}:${segs}</b>`;
      const yo = jug.pos, mia = P.bases.find(b => Math.hypot(yo[0] - b.pos[0], yo[2] - b.pos[2]) < 6 && Math.abs(yo[1] + 1.25 - b.pos[1]) < 3);
      if (mia && mia.prog < 1) accion = `Base ${mia.id}: ${Math.round(mia.prog * 100)}%`;
    } else if (P.modo === 'bomba') {
      const B = P.bomba, t = Math.max(0, Math.ceil(B.plantada ? B.mecha : B.tiempo));
      this.e('marcador').innerHTML = `<span style="color:${cP}">PUENTE ${P.rondas.puente}</span><b>Ronda ${P.ronda} · ${B.plantada ? '💣 ' : ''}${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}</b><span style="color:${cQ}">${P.rondas.proa} PROA</span>`;
      if (B.activa && B.quien === jug.cid && (B.prog > 0 || B.desact > 0)) accion = B.plantada ? `Desactivando… ${Math.round(B.desact * 100)}%` : `Plantando… ${Math.round(B.prog * 100)}%`;
      else if (B.activa && jug.vivo) {
        const at = v.equipo === P.atacantes;
        if (at && !B.plantada && P._sitioEn(jug.pecho()) !== -1) accion = this.j.entrada.esTactil ? 'Mantené E para plantar' : 'Mantené E para plantar';
        if (!at && B.plantada && Math.hypot(jug.pos[0] - B.pos[0], jug.pos[2] - B.pos[2]) < 2.2) accion = 'Mantené E para desactivar';
      }
    } else if (MODOS[P.modo].equipos)
      this.e('marcador').innerHTML = `<span style="color:${cP}">PUENTE ${P.marcador.puente}</span><b>${mins}:${segs}</b><span style="color:${cQ}">${P.marcador.proa} PROA</span>`;
    else {
      const mejor = P.tabla()[0];
      this.e('marcador').innerHTML = `<span>Vos ${v.bajas}</span><b>${mins}:${segs}</b><span>Líder ${mejor.bajas}</span>`;
    }
    const ac = this.e('accion'); ac.textContent = accion; ac.hidden = !accion;
    if (this._sac > 0) { this._sac = Math.max(0, this._sac - dt * 1.5); document.getElementById('lienzo').style.transform = `translate(${(Math.random() - 0.5) * 14 * this._sac}px, ${(Math.random() - 0.5) * 14 * this._sac}px)`; }
    this.e('mira').style.opacity = a.apuntando ? 0 : (jug.vivo ? 1 : 0);
    const abre = 8 + Math.hypot(jug.vel[0], jug.vel[2]) * 1.6 + a.patada[0] * 0.6;
    this.e('mira').style.setProperty('--a', `${abre}px`);
    jug.dolor = Math.max(0, jug.dolor - dt * 0.8);
    this.e('dolor').style.opacity = Math.max(jug.dolor * 0.8, v.vida < 35 ? (35 - v.vida) / 60 : 0);
    // daño direccional
    const cont = this.e('danio');
    this.danios = this.danios.filter(d => (d.t -= dt) > 0);
    cont.innerHTML = this.danios.map(d => {
      const dx = d.p[0] - jug.pos[0], dz = d.p[2] - jug.pos[2];
      const ang = Math.atan2(-dx, -dz) - jug.yaw;
      return `<i style="transform: rotate(${-ang}rad); opacity:${Math.min(1, d.t)}"></i>`;
    }).join('');
    this.e('tabla').hidden = !e.tabla;
    if (e.tabla) this.e('tabla').innerHTML = this._tablaHTML();
    if (jug.vivo) this.e('muerte').hidden = true;
    else {
      const mu = this.e('muerte');
      if (mu.hidden) { mu.hidden = false; mu.querySelector('h2').textContent = isFinite(v.reaparecerT) ? 'Te bajaron' : 'Esperando la próxima ronda'; if (!isFinite(v.reaparecerT)) mu.querySelector('p').textContent = ''; }
      const t = Math.max(0, Math.ceil(v.reaparecerT));
      const rb = this.e('muerte').querySelector('#reap');
      if (!isFinite(v.reaparecerT)) { rb.textContent = 'Esperá la próxima ronda'; } else rb.textContent = t > 0 ? `Reaparecés en ${t}… (tocá para ya)` : '⚡ Reaparecer';
    }
    const fps = this.e('fps');
    if (j.ajustes.verFps) fps.textContent = `${j.engine.getFps().toFixed(0)} fps`;
  }
}

function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
