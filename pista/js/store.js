import { day, uid, DAY } from './util.js?v=3';
import { defaultProfile, overlaps } from './model.js?v=3';
import { emptyHistory } from './engine.js?v=3';

export const SERIES = ['hr', 'stress', 'hrv', 'spo2', 'spo2min', 'steps'];
const LISTS = ['nights', 'workouts', 'checkIns', 'marks', 'spots', 'ignored'];

/// Clave → valor en IndexedDB.
export function openDB(name = 'pista') {
  return new Promise((ok, no) => {
    const r = indexedDB.open(name, 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onerror = () => no(r.error);
    r.onsuccess = () => {
      const run = (mode, f) => new Promise((ok2, no2) => { const t = r.result.transaction('kv', mode), q = f(t.objectStore('kv')); t.oncomplete = () => ok2(q?.result); t.onerror = t.onabort = () => no2(t.error); });
      ok({
        all: async () => { const [k, v] = await Promise.all([run('readonly', s => s.getAllKeys()), run('readonly', s => s.getAll())]); return k.map((x, i) => [x, v[i]]); },
        put: (k, v) => run('readwrite', s => s.put(v, k)), clear: () => run('readwrite', s => s.clear()),
        putAll: e => run('readwrite', s => { for (const [k, v] of e) s.put(v, k); }),
      });
    };
  });
}

/// Todo en memoria, con copia en disco. Las series se guardan en un bloque por día.
export class Store {
  #db; #days = {}; #onError;
  data = Object.fromEntries(LISTS.map(k => [k, []])); settings = {};
  constructor(db, onError = () => {}) { this.#db = db; this.#onError = onError; for (const k of SERIES) this.#days[k] = new Map(); }
  async load() { for (const [k, v] of await this.#db?.all() ?? []) this.#restore(k, v); this.#migrate(); return this; }
  #restore(k, v) {
    const [type, d] = k.split(':');
    if (SERIES.includes(type)) this.#days[type].set(Number(d), v); else if (LISTS.includes(type)) this.data[type] = v; else if (type === 'set') this.settings[d] = v;
  }
  /// Hasta la versión 1, el estrés y la HRV se guardaban un bloque (30 min) tarde.
  #migrate() {
    if (this.settings.schema === 2) return;
    for (const k of ['stress', 'hrv']) for (const [d, list] of this.#days[k]) { const v = list.map(s => ({ ...s, t: s.t - 18e5 })).filter(s => s.t >= d); this.#days[k].set(d, v); this.#put(`${k}:${d}`, v); }
    this.set('schema', 2);
  }
  #put(k, v) { this.#db?.put(k, v).catch(this.#onError); }

  set(k, v) { this.settings[k] = v; this.#put(`set:${k}`, v); }
  get profile() { return { ...defaultProfile(), ...this.settings.profile }; }
  saveSeries(kind, samples) {
    const by = Map.groupBy ? Map.groupBy(samples, s => day(s.t)) : samples.reduce((m, s) => m.set(day(s.t), [...m.get(day(s.t)) ?? [], s]), new Map());
    for (const [d, list] of by) {
      const m = new Map((this.#days[kind].get(d) ?? []).map(s => [s.t, s])); for (const s of list) m.set(s.t, s);
      const merged = [...m.values()].sort((a, b) => a.t - b.t); this.#days[kind].set(d, merged); this.#put(`${kind}:${d}`, merged);
    }
  }
  series(kind, from = 0) { return [...this.#days[kind]].filter(([d]) => d >= from).sort((a, b) => a[0] - b[0]).flatMap(([, s]) => s); }
  get lastSample() { const d = [...this.#days.hr.keys()]; return d.length ? this.#days.hr.get(Math.max(...d)).at(-1)?.t : null; }

  /// Agrega o reemplaza por `key`, y mantiene el orden.
  upsert(list, item, key = 'id', order = 'start') {
    if (key === 'id') item.id ??= uid();
    this.data[list] = [...this.data[list].filter(x => x[key] !== item[key]), item].sort((a, b) => a[order] - b[order]); this.#put(list, this.data[list]); return item;
  }
  saveNight(n) { this.upsert('nights', n, 'day', 'day'); }
  saveWorkout(w) { return this.upsert('workouts', w); }
  remove(list, id) { this.data[list] = this.data[list].filter(x => x.id !== id); this.#put(list, this.data[list]); }
  /// Borra y recuerda el tramo, para no volver a detectarlo.
  deleteWorkout(w) { this.remove('workouts', w.id); this.data.ignored = [...this.data.ignored, [w.start, w.end]]; this.#put('ignored', this.data.ignored); }

  /// Si el teléfono se bloqueó en medio de un entrenamiento, completa el pulso con lo que guardó la pulsera.
  fillGaps() {
    const hr = this.series('hr', Date.now() - 9 * DAY);
    for (const w of this.data.workouts.filter(w => w.source === 'app' && w.end > Date.now() - 8 * DAY)) {
      const beats = [w.start, ...w.points.filter(p => p.hr != null).map(p => p.t), w.end], extra = [];
      for (let i = 0; i + 1 < beats.length; i++) if (beats[i + 1] - beats[i] > 9e4) extra.push(...hr.filter(s => s.t > beats[i] + 3e4 && s.t < beats[i + 1] - 3e4).map(s => ({ t: s.t, hr: s.v, band: true })));
      if (!extra.length) continue;
      const points = [...w.points, ...extra].sort((a, b) => a.t - b.t), v = points.filter(p => p.hr != null).map(p => p.hr);
      this.saveWorkout({ ...w, points, filled: true, avgHR: v.reduce((a, b) => a + b) / v.length, maxHR: Math.max(...v) });
    }
  }
  overlapping(a, b) { return this.data.workouts.some(w => overlaps(w, a, b)); }

  history(now = Date.now(), days = 150) {
    const from = day(now, -days), h = emptyHistory(this.profile, now), within = (list, k) => this.data[list].filter(x => x[k] >= from);
    for (const k of SERIES) h[k] = this.series(k, from);
    return Object.assign(h, { nights: within('nights', 'day'), workouts: within('workouts', 'start').filter(w => !w.pending), checkIns: within('checkIns', 'day'), marks: this.data.marks, competition: this.settings.competition ?? null });
  }

  // ── Copia de seguridad ──
  backup() { return JSON.stringify({ app: 'pista', version: 1, at: Date.now(), series: Object.fromEntries(SERIES.map(k => [k, [...this.#days[k]]])), lists: this.data, settings: this.settings }); }
  async restore(text) {
    let b; try { b = JSON.parse(text); } catch { throw new Error('El archivo no es una copia de Pista.'); }
    if (b?.app !== 'pista' || b.version !== 1 || !b.series || !b.lists) throw new Error('El archivo no es una copia de Pista.');
    const e = [...SERIES.flatMap(k => (b.series[k] ?? []).map(([d, v]) => [`${k}:${d}`, v])), ...LISTS.map(k => [k, b.lists[k] ?? []]), ...Object.entries(b.settings ?? {}).map(([k, v]) => [`set:${k}`, v])];
    await this.#db?.clear(); await this.#db?.putAll(e);
    for (const k of SERIES) this.#days[k].clear(); this.settings = {}; for (const [k, v] of e) this.#restore(k, v); this.#migrate();
  }
}
