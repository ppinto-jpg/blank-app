import { mean, round, num } from './util.js?v=6';

/// "1 minuto 12", como se dice en voz alta.
export const spoken = s => { const t = round(s), m = Math.floor(t / 60), r = t % 60; return !m ? `${r} segundos` : `${m} minuto${m > 1 ? 's' : ''}${r ? ` ${r}` : ''}`; };

/// Acompaña un entrenamiento: series con pausa, zona objetivo y avisos por kilómetro.
/// Todo se mide en segundos activos (las pausas no cuentan). `tick` devuelve qué decir en voz alta.
export class Coach {
  /// plan: { reps, by: 'm' | 's', work, rest } o null. zone: 1–5 o null.
  constructor({ plan = null, zone = null } = {}) { this.plan = plan; this.zone = zone; this.phase = plan ? 'ready' : 'free'; }
  phase; rep = 0; results = []; #since = 0; #meters = 0; #peak = null; #said = null; #km = 0; #kmAt = 0; #off = null; #warned = -Infinity;

  /// Segundos de la fase actual: los que van (repetición) o los que faltan (cuenta y pausa).
  clock(e) { const t = Math.max(0, e - this.#since); return this.phase === 'count' ? 5 - t : this.phase === 'rest' ? this.plan.rest - t : this.phase === 'work' && this.plan.by === 's' ? this.plan.work - t : t; }
  #enter(phase, e) { this.phase = phase; this.#since = e; this.#said = null; }
  #startRep(e, x) { this.rep++; this.#enter('work', e); this.#meters = x.meters ?? 0; this.#peak = x.hr ?? null; return `${this.rep === this.plan.reps && this.plan.reps > 1 ? 'Última. ' : ''}Ya`; }
  #endRep(e, x) {
    const secs = e - this.#since; this.results.push({ secs, meters: this.plan.by === 'm' ? this.plan.work : round((x.meters ?? 0) - this.#meters), hr: this.#peak, drop: null, end: e });
    if (this.rep < this.plan.reps) { this.#enter('rest', e); return `${spoken(secs)}. Pausa de ${spoken(this.plan.rest)}`; }
    this.#enter('done', e); const t = this.results.map(r => r.secs);
    return `${spoken(secs)}. Series terminadas.${this.plan.by === 'm' && t.length > 1 ? ` Promedio ${spoken(mean(t))}, mejor ${spoken(Math.min(...t))}.` : ''}`;
  }
  /// El botón grande: arranca las series, cierra una repetición o corta la pausa.
  tap(e, x = {}) {
    if (this.phase === 'ready') { this.#enter('count', e); return ['Preparada']; }
    if (this.phase === 'work') return [this.#endRep(e, x)];
    if (this.phase === 'rest' || this.phase === 'count') return [this.#startRep(e, x)];
    return [];
  }
  tick(e, x = {}) {
    const out = [], p = this.plan, t = e - this.#since;
    // Cuánto bajó el pulso al minuto de terminar cada repetición: cuanto más, mejor recuperás.
    const last = this.results.at(-1);
    if (last && last.drop == null && last.hr && x.hr && e - last.end >= Math.min(60, p.rest - 1) && e - last.end < 75 && (this.phase === 'rest' || this.phase === 'done')) last.drop = Math.max(0, last.hr - x.hr);
    if (this.phase === 'work') {
      if (x.hr) this.#peak = Math.max(this.#peak ?? 0, x.hr);
      if (p.by === 's') { const left = Math.ceil(p.work - t); if (left <= 0) out.push(this.#endRep(e, x)); else if (left <= 3 && p.work > 10 && this.#said !== left) { this.#said = left; out.push(String(left)); } }
    } else if (this.phase === 'rest' || this.phase === 'count') {
      const left = Math.ceil((this.phase === 'rest' ? p.rest : 5) - t);
      if (left <= 0) out.push(this.#startRep(e, x)); else if (left <= 3 && this.#said !== left) { this.#said = left; out.push(String(left)); } else if (left === 10 && p.rest > 20 && this.phase === 'rest' && this.#said !== 10) { this.#said = 10; out.push('10 segundos'); }
    }
    const inSeries = ['work', 'rest', 'count'].includes(this.phase);
    if (x.gps && !inSeries) { const km = Math.floor((x.meters ?? 0) / 1000); if (km > this.#km) { const secs = (e - this.#kmAt) / (km - this.#km); this.#km = km; this.#kmAt = e; out.push(`Kilómetro ${km}. ${spoken(secs)}.${x.hr ? ` Pulso ${x.hr}${x.zone ? `, zona ${x.zone}` : ''}.` : ''}`); } }
    if (this.zone && x.hr && !inSeries) {
      // Los primeros 5 minutos el pulso todavía está subiendo: sólo se avisa si se pasa.
      const side = x.zone > this.zone ? 1 : x.zone < this.zone && e > 300 ? -1 : 0;
      if (!side) this.#off = null; else { if (this.#off?.side !== side) this.#off = { side, e }; if (e - this.#off.e >= 15 && e - this.#warned >= 45) { this.#warned = e; out.push(side > 0 ? `Pulso ${x.hr}. Aflojá` : `Pulso ${x.hr}. Podés apretar`); } }
    }
    return out;
  }
}

/// Resumen de los últimos 7 días en texto, para mandar por mensaje.
export function weekText({ name, days, load, performance, workouts, marks, status, competition, hm, clock, kind, date }) {
  const km = workouts.reduce((a, w) => a + w.meters, 0) / 1000, avg = k => { const v = days.map(d => d[k]).filter(v => v != null); return v.length ? mean(v) : null; }, L = load.at(-1);
  return [`${name ? `${name} · ` : ''}semana del ${date(days[0].day)} al ${date(days.at(-1).day)}`, '',
    `Entrenamientos: ${workouts.length} · ${hm(workouts.reduce((a, w) => a + w.active / 60, 0))}${km > .2 ? ` · ${num(km, 1)} km` : ''}`,
    ...workouts.map(w => `• ${date(w.start)}: ${kind(w)}, ${hm(w.active / 60)}${w.meters > 200 ? `, ${num(w.meters / 1000, 1)} km` : ''}${w.avgHR ? `, ${num(w.avgHR)} lpm` : ''}${w.rpe ? `, esfuerzo ${w.rpe}/10` : ''}${w.reps?.length ? `\n   Series: ${w.reps.map(r => `${r.meters ? `${r.meters} m ` : ''}${clock(r.secs)}`).join(' · ')}` : ''}`), '',
    `Rendimiento: ${performance.score} (50 = tu nivel habitual) · ${status}`,
    `Fitness ${num(L.fitness)} · fatiga ${num(L.fatigue)} · forma ${num(L.formPercent)} %`,
    `Sueño: ${avg('asleepMinutes') == null ? 'sin datos' : `${hm(avg('asleepMinutes'))} por noche`} · reposo ${num(avg('restingHR'))} lpm · HRV ${num(avg('hrv'))} ms`,
    ...marks.map(m => `Marca: ${m}`), ...competition ? [competition] : [],
  ].join('\n');
}
