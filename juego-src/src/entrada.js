// Entrada: teclado/mouse (pointer lock con movimiento crudo) y táctil.
//
// Táctil, rehecho de cero (en Godot el apuntado "hacía cualquier cosa" al moverse):
//  · Cada dedo se sigue por su pointerId: el del stick y el de la mira nunca se cruzan,
//    aunque uno se levante y otro apoye en el mismo cuadro.
//  · Stick flotante: nace donde apoyás el dedo y, si te pasás del radio, el centro te sigue,
//    así cambiar de dirección es inmediato. Zona muerta y curva de respuesta suave.
//  · Mira: el giro se calcula en grados por fracción de pantalla (igual en cualquier celular),
//    con los eventos agrupados (getCoalescedEvents) para no perder movimiento entre cuadros.
//    Se aplica una sola vez por cuadro y nunca se mezcla con el movimiento del stick.
//  · El botón de fuego también sirve para apuntar arrastrando.
//  · Asistencia de mira opcional (sólo táctil): frena un poco la mira sobre un enemigo y,
//    mientras te movés, acompaña parte del desplazamiento angular del blanco.

export class Entrada {
  constructor(canvas, ajustes, capaTactil) {
    this.canvas = canvas;
    this.ajustes = ajustes;
    this.teclas = new Set();
    this.mirarAcum = [0, 0];      // radianes pendientes (yaw, pitch)
    this.mover = [0, 0];          // x derecha, y adelante (-1..1)
    this.gatillo = false;
    this.apuntar = false;
    this.apuntarToggle = false;
    this.saltar = false;
    this.agacharToggle = false;
    this.correrAuto = false;
    this.accion = false;
    this.golpe = false; this.recargar = false; this.cambiarArma = false; this.tabla = false;
    this.esTactil = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
    this.bloqueado = false;
    this.capa = capaTactil;
    this._dedos = new Map(); // pointerId -> {rol, x0, y0, x, y, cx, cy, boton}
    this._stickT = 0;
    this._ultimoMovTactil = 0;
    this._pc();
    if (this.esTactil) this._tactil();
  }

  // ---------- PC ----------
  _pc() {
    const c = this.canvas;
    addEventListener('keydown', e => {
      if (e.repeat) return;
      this.teclas.add(e.code);
      if (e.code === 'Space') this.saltar = true;
      if (e.code === 'KeyR') this.recargar = true;
      if (e.code === 'KeyQ' || e.code === 'Digit1' || e.code === 'Digit2') this.cambiarArma = e.code;
      if (e.code === 'KeyV') this.golpe = true;
      if (e.code === 'Tab') { this.tabla = true; e.preventDefault(); }
    });
    addEventListener('keyup', e => { this.teclas.delete(e.code); if (e.code === 'Tab') this.tabla = false; });
    addEventListener('blur', () => { this.teclas.clear(); this.gatillo = false; this.apuntar = false; });
    c.addEventListener('mousedown', e => {
      if (this.esTactilEvento(e)) return;
      if (!this.bloqueado) { this.pedirBloqueo(); return; }
      if (e.button === 0) this.gatillo = true;
      if (e.button === 2) this.apuntar = true;
      if (e.button === 1) this.golpe = true;
    });
    addEventListener('mouseup', e => {
      if (e.button === 0) this.gatillo = false;
      if (e.button === 2) this.apuntar = false;
    });
    c.addEventListener('contextmenu', e => e.preventDefault());
    c.addEventListener('wheel', e => { if (this.bloqueado) this.cambiarArma = 'rueda'; }, { passive: true });
    document.addEventListener('pointerlockchange', () => {
      this.bloqueado = document.pointerLockElement === c;
      if (!this.bloqueado) { this.gatillo = false; this.apuntar = false; }
      this.onBloqueo?.(this.bloqueado);
    });
    addEventListener('mousemove', e => {
      if (!this.bloqueado) return;
      const k = 0.0024 * this.ajustes.sensPC;
      this.mirarAcum[0] -= e.movementX * k;
      this.mirarAcum[1] -= e.movementY * k * (this.ajustes.invertirY ? -1 : 1);
    });
  }

  esTactilEvento(e) { return e.sourceCapabilities?.firesTouchEvents || (performance.now() - this._ultimoMovTactil < 800); }

  pedirBloqueo() {
    if (this.esTactil) return;
    const p = this.canvas.requestPointerLock?.({ unadjustedMovement: true });
    if (p && p.catch) p.catch(() => this.canvas.requestPointerLock());
  }

  // ---------- Táctil ----------
  _tactil() {
    const capa = this.capa;
    capa.style.touchAction = 'none';
    const abajo = e => {
      if (e.pointerType === 'mouse') return;
      this._ultimoMovTactil = performance.now();
      e.preventDefault();
      capa.setPointerCapture?.(e.pointerId);
      const boton = e.target.closest?.('[data-b]')?.dataset.b || null;
      const W = innerWidth;
      let rol;
      if (boton) rol = boton === 'fuego' ? 'fuego' : 'boton';
      else if (e.clientX < W * 0.42 && ![...this._dedos.values()].some(d => d.rol === 'stick')) rol = 'stick';
      else if (![...this._dedos.values()].some(d => d.rol === 'mira')) rol = 'mira';
      else rol = 'nada';
      const d = { rol, boton, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, cx: e.clientX, cy: e.clientY };
      this._dedos.set(e.pointerId, d);
      if (rol === 'fuego') this.gatillo = true;
      if (rol === 'boton') this._boton(boton, true);
      if (rol === 'stick') this.onStick?.(d);
      if (boton) e.target.closest('[data-b]').classList.add('on');
    };
    const mueve = e => {
      const d = this._dedos.get(e.pointerId);
      if (!d) return;
      this._ultimoMovTactil = performance.now();
      e.preventDefault();
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : null;
      const lista = evs && evs.length ? evs : [e];
      if (d.rol === 'mira' || d.rol === 'fuego') {
        const ref = Math.min(innerWidth, innerHeight);
        // 1.0 de sensibilidad: arrastrar la altura de la pantalla gira ~150°
        const k = (150 * Math.PI / 180) / ref * this.ajustes.sensTactil;
        for (const c of lista) {
          const dx = c.clientX - d.x, dy = c.clientY - d.y;
          d.x = c.clientX; d.y = c.clientY;
          this.mirarAcum[0] -= dx * k;
          this.mirarAcum[1] -= dy * k * (this.ajustes.invertirY ? -1 : 1);
        }
      } else if (d.rol === 'stick') {
        const c = lista[lista.length - 1];
        d.x = c.clientX; d.y = c.clientY;
        const R = Math.min(innerWidth, innerHeight) * 0.11;
        let vx = d.x - d.cx, vy = d.y - d.cy;
        const L = Math.hypot(vx, vy);
        if (L > R) { // el centro sigue al dedo
          d.cx += vx * (1 - R / L); d.cy += vy * (1 - R / L);
          vx = d.x - d.cx; vy = d.y - d.cy;
        }
        this._fijarStick(vx / R, vy / R);
        this.onStick?.(d);
      }
    };
    const arriba = e => {
      const d = this._dedos.get(e.pointerId);
      if (!d) return;
      this._dedos.delete(e.pointerId);
      if (d.rol === 'fuego') this.gatillo = false;
      if (d.rol === 'boton') this._boton(d.boton, false);
      if (d.rol === 'stick') { this.mover = [0, 0]; this.correrAuto = false; this._stickT = 0; this.onStick?.(null); }
      if (d.boton) capa.querySelector(`[data-b="${d.boton}"]`)?.classList.remove('on');
    };
    capa.addEventListener('pointerdown', abajo, { passive: false });
    capa.addEventListener('pointermove', mueve, { passive: false });
    capa.addEventListener('pointerup', arriba);
    capa.addEventListener('pointercancel', arriba);
    capa.addEventListener('lostpointercapture', arriba);
  }

  _fijarStick(x, y) {
    let L = Math.hypot(x, y);
    const muerta = 0.12;
    if (L < muerta) { this.mover = [0, 0]; return; }
    const m = Math.min(1, (L - muerta) / (1 - muerta));
    const curva = Math.pow(m, 1.25);
    this.mover = [x / L * curva, -y / L * curva];
    // Correr automático: stick a fondo hacia adelante un ratito.
    this._stickFondo = m > 0.95 && -y / L > 0.8;
  }

  _boton(b, on) {
    switch (b) {
      case 'apuntar': if (on) this.apuntarToggle = !this.apuntarToggle; break;
      case 'saltar': if (on) this.saltar = true; break;
      case 'agachar': if (on) this.agacharToggle = !this.agacharToggle; break;
      case 'recargar': if (on) this.recargar = true; break;
      case 'arma': if (on) this.cambiarArma = 'tactil'; break;
      case 'golpe': if (on) this.golpe = true; break;
      case 'accion': this.accion = on; break;
      case 'tabla': this.tabla = on; break;
      case 'menu': if (on) this.onMenu?.(); break;
    }
  }

  // Llamar una vez por cuadro.
  leer(dt) {
    let mx = this.mover[0], my = this.mover[1];
    const t = this.teclas;
    if (mx === 0 && my === 0) {
      mx = (t.has('KeyD') ? 1 : 0) - (t.has('KeyA') ? 1 : 0);
      my = (t.has('KeyW') ? 1 : 0) - (t.has('KeyS') ? 1 : 0);
      const L = Math.hypot(mx, my);
      if (L > 1) { mx /= L; my /= L; }
    }
    if (this._stickFondo) { this._stickT += dt; if (this._stickT > 0.35) this.correrAuto = true; }
    else { this._stickT = 0; this.correrAuto = false; }
    const corre = (t.has('ShiftLeft') || t.has('ShiftRight') || this.correrAuto) && my > 0.5;
    const agacha = t.has('ControlLeft') || t.has('KeyC') || this.agacharToggle;
    const mirar = this.mirarAcum.slice();
    this.mirarAcum[0] = 0; this.mirarAcum[1] = 0;
    const r = {
      mover: [mx, my], corre, agacha, mirar,
      gatillo: this.gatillo, apuntar: this.apuntar || this.apuntarToggle,
      saltar: this.saltar, recargar: this.recargar, cambiar: this.cambiarArma, golpe: this.golpe,
      accion: this.accion || t.has('KeyE'), tabla: this.tabla,
    };
    this.saltar = false; this.recargar = false; this.cambiarArma = false; this.golpe = false;
    return r;
  }

  stickActivo() { for (const d of this._dedos.values()) if (d.rol === 'stick') return d; return null; }
}
