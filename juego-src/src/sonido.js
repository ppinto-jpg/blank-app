// Sonido 3D simple con WebAudio (mismos audios del juego de Godot, pasados a MP3 para Safari).
const GRUPOS = {
  fusil_disparo: 10, impacto_chapa: 3, paso: 8, impacto_cuerpo: 1, recarga: 1,
};

export class Sonido {
  constructor(base) {
    this.base = base;
    this.ctx = null;
    this.buffers = {};
    this.oyente = [0, 0, 0];
    this.frente = [0, 0, -1];
    this.volumen = 0.8;
  }
  async iniciar() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.salida = this.ctx.createGain();
    this.salida.gain.value = this.volumen;
    const comp = this.ctx.createDynamicsCompressor();
    this.salida.connect(comp); comp.connect(this.ctx.destination);
    const tareas = [];
    for (const [g, n] of Object.entries(GRUPOS)) {
      this.buffers[g] = [];
      for (let i = 1; i <= n; i++) {
        const nombre = n === 1 ? g : `${g}_${i}`;
        tareas.push(fetch(`${this.base}${nombre}.mp3`).then(r => r.arrayBuffer()).then(a => this.ctx.decodeAudioData(a))
          .then(b => this.buffers[g].push(b)).catch(() => {}));
      }
    }
    await Promise.all(tareas);
  }
  escuchar(pos, frente) { this.oyente = pos; this.frente = frente; }
  // db como en Godot (volume_db), tono = pitch_scale
  reproducir(grupo, pos, db = 0, tono = 1) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const l = this.buffers[grupo];
    if (!l || !l.length) return;
    const src = ctx.createBufferSource();
    src.buffer = l[Math.floor(Math.random() * l.length)];
    src.playbackRate.value = tono * (0.96 + Math.random() * 0.08);
    const g = ctx.createGain();
    let vol = Math.pow(10, db / 20);
    let nodo = g;
    if (pos) {
      const dx = pos[0] - this.oyente[0], dy = pos[1] - this.oyente[1], dz = pos[2] - this.oyente[2];
      const d = Math.hypot(dx, dy, dz);
      vol *= 1 / (1 + Math.max(0, d - 2) * 0.12);
      if (d > 0.5 && ctx.createStereoPanner) {
        const f = this.frente, der = [-f[2], 0, f[0]];
        const pan = ctx.createStereoPanner();
        pan.pan.value = Math.max(-1, Math.min(1, (dx * der[0] + dz * der[2]) / d)) * 0.8;
        g.connect(pan); nodo = pan;
      }
    }
    g.gain.value = vol;
    src.connect(g); nodo.connect(this.salida);
    src.start();
  }
}
