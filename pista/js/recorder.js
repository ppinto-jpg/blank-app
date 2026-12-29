import { heartStats, newWorkout, KINDS } from './model.js?v=6';
import { uid } from './util.js?v=6';
import { Coach } from './coach.js?v=6';

const metersBetween = (a, b) => {
  const r = Math.PI / 180, x = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(x));
};

/// Graba un entrenamiento: tiempo, pulso, GPS, vueltas y series. `draft` guarda una copia cada 20 s.
export class Recorder {
  phase = 'idle'; w = null; accuracy = null; denied = false; lapStart = 0; lapMeters = 0;
  #draft; #accumulated = 0; #resumed = 0; #fix = null; #hr = null; #watch = null; #saved = 0;
  constructor(draft = () => {}) { this.#draft = draft; }

  elapsed(now = Date.now()) { return this.#accumulated + (this.phase === 'running' ? (now - this.#resumed) / 1000 : 0); }
  coach = null;
  start(kind, now = Date.now(), coach = new Coach()) {
    this.w = newWorkout({ id: uid(), kind, source: 'app', start: now, end: now }); this.phase = 'running'; this.#accumulated = 0; this.#resumed = this.lapStart = now; this.lapMeters = 0; this.#fix = this.#hr = null; this.denied = false; this.coach = coach;
    const geo = globalThis.navigator?.geolocation; if (!KINDS[kind].gps || !geo) return;
    this.#watch = geo.watchPosition(p => this.position({ t: p.timestamp, lat: p.coords.latitude, lon: p.coords.longitude, alt: p.coords.altitude, accuracy: p.coords.accuracy }), e => { if (e.code === 1) this.denied = true; }, { enableHighAccuracy: true, maximumAge: 0 });
  }
  pause(now = Date.now()) { if (this.phase === 'running') { this.#accumulated = this.elapsed(now); this.phase = 'paused'; this.#fix = null; } }
  resume(now = Date.now()) { if (this.phase === 'paused') { this.#resumed = now; this.phase = 'running'; } }
  lap(now = Date.now()) { if (this.phase === 'running') { this.w.laps.push(now); this.lapStart = now; this.lapMeters = this.w.meters; } }

  heart(hr, now = Date.now()) {
    this.#hr = { hr, t: now }; if (this.phase !== 'running') return;
    const l = this.w.points.at(-1); if (l && now - l.t < 1000) l.hr = hr; else this.#add({ t: now, hr, ...(this.w.meters && { m: this.w.meters }) }, now);
  }
  position(p, now = Date.now()) {
    this.accuracy = p.accuracy; if (this.phase !== 'running' || p.accuracy > 25 || p.t < this.w.start || Math.abs(now - p.t) > 10000) return;
    if (this.#fix) {
      const dt = (p.t - this.#fix.t) / 1000, d = metersBetween(this.#fix, p); if (dt <= 0) return;
      if (d / dt > (this.w.kind === 'ride' ? 28 : 12.5)) return; // más de 45 km/h a pie es un salto del GPS
      if (d < 3 && dt < 5) return; // quieta: no sumar el temblor del GPS
      this.w.meters += d;
    }
    this.#fix = p; this.#add({ t: p.t, hr: this.#hr && p.t - this.#hr.t < 12000 ? this.#hr.hr : null, lat: p.lat, lon: p.lon, alt: p.alt, m: this.w.meters }, now);
  }
  #add(p, now) { this.w.points.push(p); if (now - this.#saved > 20000) { this.#saved = now; this.#draft(heartStats({ ...this.w, ...(this.coach?.results.length && { reps: this.coach.results }), end: now, active: this.elapsed(now) })); } }
  /// Ritmo de los últimos ~20 segundos, en s/km.
  get pace() {
    const p = this.w?.points.filter(x => x.m != null).slice(-60) ?? [], b = p.at(-1); if (!b || Date.now() - b.t > 15000) return null;
    const a = p.findLast(x => b.t - x.t >= 20000); return a && b.m - a.m > 15 ? (b.t - a.t) / (b.m - a.m) : null;
  }
  finish(now = Date.now()) { if (this.coach?.results.length) this.w.reps = this.coach.results; const w = heartStats({ ...this.w, active: this.elapsed(now), end: now }); this.w.points.sort((a, b) => a.t - b.t); this.discard(); return w.active >= 60 ? w : null; }
  discard() { if (this.#watch != null) navigator.geolocation.clearWatch(this.#watch); this.#watch = null; this.phase = 'idle'; this.w = null; this.accuracy = null; this.#draft(null); }
}
