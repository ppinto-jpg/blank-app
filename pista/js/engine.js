import { DAY, MIN, HOUR, day, daysBetween, clamp, round, sum, mean, sd, median, percentile, least, most, present, slice, num, signed, hm } from './util.js?v=7';
import { DISCIPLINES, KINDS, DISTANCES, age, bmi, profileMax, markRatio, asleep, inBed, nightEnd, stageMinutes, timeline, minutes, overlaps, newWorkout, heartStats } from './model.js?v=7';

// ───────────── Corazón y carga ─────────────

const BOUNDS = [0.5, 0.6, 0.7, 0.8, 0.9, 1];
const ZONES = [['Regenerativo', 'Recuperar, entrar en calor'], ['Base aeróbica', 'Rodajes: construye el motor'], ['Tempo', 'Ritmo sostenido'], ['Umbral', 'Subir el umbral de lactato'], ['Máximo', 'Series, VO₂ máx']];

/// Fracción de la reserva cardíaca (Karvonen).
export const reserve = (hr, rest, max) => clamp((hr - rest) / Math.max(max - rest, 1), 0, 1);
export const zones = (rest, max) => ZONES.map(([name, purpose], i) => ({ id: i + 1, name, purpose, low: round(rest + BOUNDS[i] * (max - rest)), high: round(rest + BOUNDS[i + 1] * (max - rest)) - (i < 4 ? 1 : 0) }));
/// 0 = por debajo de zona 1.
export const zoneOf = (hr, rest, max) => { const r = (hr - rest) / Math.max(max - rest, 1); return BOUNDS.slice(0, 5).filter(b => r >= b).length; };
/// Minutos en cada zona (índice 0 = debajo de Z1).
export function timeInZones(points, rest, max) {
  const out = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i + 1 < points.length; i++) {
    const dt = (points[i + 1].t - points[i].t) / 1000;
    if (points[i].hr != null && dt > 0 && dt <= 330) out[zoneOf(points[i].hr, rest, max)] += dt / 60;
  }
  return out;
}
/// TRIMP de Banister por minuto, con los coeficientes por sexo.
const trimpRate = (r, sex) => sex === 'female' ? r * 0.86 * Math.exp(1.67 * r) : r * 0.64 * Math.exp(1.92 * r);
/// kcal por minuto (Keytel 2005, sin VO₂ medido).
const kcalRate = (hr, p, at) => Math.max(0, (p.sex === 'female' ? -20.4022 + 0.4472 * hr - 0.1263 * p.weightKg + 0.074 * age(p, at) : -55.0969 + 0.6309 * hr + 0.1988 * p.weightKg + 0.2017 * age(p, at)) / 4.184);
/// Gasto en reposo por minuto (Mifflin–St Jeor): se resta para contar sólo las calorías activas.
const restRate = (p, at) => (10 * p.weightKg + 6.25 * p.heightCm - 5 * age(p, at) + (p.sex === 'female' ? -161 : 5)) / 1440;
export const kcal = (w, p) => w.avgHR == null ? null : kcalRate(w.avgHR, p, w.start) * minutes(w);

export function workoutLoad(w, p, rest) {
  const mx = Math.max(profileMax(p, w.start), w.maxHR ?? 0);
  let trimp = 0, covered = 0;
  for (let i = 0; i + 1 < w.points.length; i++) {
    const dt = (w.points[i + 1].t - w.points[i].t) / MIN;
    if (w.points[i].hr == null || dt <= 0 || dt > 5.5) continue;
    trimp += trimpRate(reserve(w.points[i].hr, rest, mx), p.sex) * dt; covered += dt;
  }
  // Sin curva suficiente, usar el promedio.
  if (covered < minutes(w) * 0.6 && w.avgHR != null) trimp = trimpRate(reserve(w.avgHR, rest, mx), p.sex) * minutes(w);
  if (w.rpe == null) return trimp;
  const session = w.rpe * minutes(w) / 3.5; // esfuerzo percibido (Foster) llevado a escala TRIMP
  return trimp === 0 ? session : KINDS[w.kind].hrLow ? Math.max(trimp, session) : trimp;
}

const kFit = 1 - Math.exp(-1 / 42), kFat = 1 - Math.exp(-1 / 7);
const loadDay = (d, load, fitness, fatigue, form) => ({ day: d, load, fitness, fatigue, form, formPercent: fitness > 1 ? form / fitness * 100 : 0, ratio: fitness > 5 ? fatigue / fitness : null });

/// Fitness (42 días), fatiga (7 días) y forma: modelo de Banister.
export function loadSeries(loads) {
  // Arrancar del promedio inicial evita el falso "en alza" de las primeras semanas.
  let fit = mean(loads.slice(0, 21).map(d => d.load)) ?? 0, fat = fit;
  return loads.map(d => { const form = fit - fat; fit += (d.load - fit) * kFit; fat += (d.load - fat) * kFat; return loadDay(d.day, d.load, fit, fat, form); });
}
/// Monotonía de Foster: media / desvío de 7 días.
const monotony = v => { if (v.length !== 7) return null; const m = mean(v); return m > 5 ? Math.min(m / Math.max(sd(v), 0.01), 10) : null; };

/// Prueba combinaciones de puesta a punto y elige la que llega en forma perdiendo menos fitness.
export function taperPlan(last, typical, race, [lo, hi]) {
  const n = daysBetween(last.day, race);
  if (n < 2 || n > 84 || typical <= 5 || last.fitness <= 5) return null;
  let best = null;
  for (let length = Math.min(4, n); length <= Math.min(21, n); length++) for (const final of [0.6, 0.5, 0.4, 0.3, 0.2]) {
    let fit = last.fitness, fat = last.fatigue; const projection = [];
    for (let i = 1; i <= n; i++) {
      const into = i - (n - length), f = into <= 0 ? 1 : 1 - (1 - final) * into / length, load = i === n ? 0 : typical * f, form = fit - fat;
      fit += (load - fit) * kFit; fat += (load - fat) * kFat;
      projection.push(loadDay(day(last.day, i), load, fit, fat, form));
    }
    const r = projection.at(-1), kept = r.fitness / last.fitness, cost = Math.abs(r.formPercent - (lo + hi) / 2) / 5 + (1 - kept) * 20;
    if (!best || cost < best.cost) best = { cost, startsInDays: n - length, taperDays: length, finalLoad: final, raceForm: r.formPercent, fitnessKept: kept, projection };
  }
  return best;
}

// ───────────── VO₂ máx ─────────────

const vCost = v => -4.6 + 0.182258 * v + 0.000104 * v * v; // v en m/min
const vFraction = t => 0.8 + 0.1894393 * Math.exp(-0.012778 * t) + 0.2989558 * Math.exp(-0.1932605 * t);
/// Daniels–Gilbert.
export const vdot = (m, s) => vCost(m / (s / 60)) / vFraction(s / 60);
export function predict(target, m) {
  let lo = m / 12, hi = m;
  for (let i = 0; i < 60; i++) { const x = (lo + hi) / 2; if (vdot(m, x) > target) lo = x; else hi = x; }
  return (lo + hi) / 2;
}
const vPace = (v, f) => 60000 / ((-0.182258 + Math.sqrt(0.182258 ** 2 + 4 * 0.000104 * (4.6 + v * f))) / (2 * 0.000104));
const trainingPaces = v => [['Suave', 'Rodajes y regenerativo', 0.74, 0.62], ['Umbral', 'Continuo 20–40 min o cruceros', 0.89, 0.86], ['Intervalos', 'Series de 3–5 min', 1, 0.96], ['Repeticiones', '200–400 m con pausa completa', 1.1, 1.05]]
  .map(([name, use, a, b]) => ({ name, use, fast: vPace(v, a), slow: vPace(v, b) }));

const isTestRun = w => w.kind === 'run' && w.active >= 720 && w.meters >= 1500;
/// Costo de correr en llano (ACSM) sobre % de reserva cardíaca.
function vo2FromRun(w, rest, max) {
  if (!isTestRun(w)) return null;
  // Sacar los primeros 4 minutos: el pulso todavía está subiendo.
  const body = w.points.filter(p => p.t - w.start >= 4 * MIN && p.hr != null && p.m != null);
  let v = w.meters / minutes(w), hr = w.avgHR;
  if (body.length > 20) { const a = body[0], b = body.at(-1); if (b.t - a.t > 8 * MIN) { v = (b.m - a.m) / ((b.t - a.t) / MIN); hr = mean(body.map(p => p.hr)); } }
  if (hr == null || v < 110 || v > 400) return null;
  const r = reserve(hr, rest, max), est = 0.2 * v / r + 3.5;
  return r >= 0.55 && r <= 0.97 && est >= 20 && est <= 90 ? est : null;
}
/// Metros por latido por encima del reposo: sube cuando corrés más rápido al mismo pulso.
const efficiency = (w, rest) => isTestRun(w) && w.avgHR != null && w.avgHR > rest + 30 ? w.meters / minutes(w) / (w.avgHR - rest) : null;

/// Tablas del Cooper Institute.
function vo2Category(v, p, now) {
  const f = [[36.1, 39.5, 43.9, 49.6], [34.4, 37.8, 42.4, 47.4], [33.0, 36.3, 39.7, 45.3], [30.1, 33.0, 36.7, 41.1], [27.5, 30.0, 33.0, 37.8]];
  const m = [[41.7, 45.4, 51.1, 55.4], [40.5, 44.0, 48.3, 54.0], [38.5, 42.4, 46.4, 52.5], [35.6, 39.2, 43.4, 48.9], [32.3, 35.5, 39.5, 45.7]];
  const row = Math.floor(clamp((age(p, now) - 20) / 10, 0, 4));
  return ['Bajo', 'Aceptable', 'Bueno', 'Excelente', 'Superior'][(p.sex === 'female' ? f : m)[row].filter(x => v >= x).length];
}
function estimateVO2(p, rest, workouts, marks, weeklyActive, now) {
  const parts = [], mx = Math.max(profileMax(p, now), 1);
  const races = marks.filter(m => now >= m.date && now - m.date < 120 * DAY && (DISTANCES[m.event] ?? 0) >= 1500).map(m => ({ m, v: vdot(DISTANCES[m.event], m.value) })).sort((a, b) => b.v - a.v);
  if (races.length && races[0].v >= 20 && races[0].v <= 90) parts.push({ method: 'Marca en carrera', detail: `${races[0].m.event}, tablas de Daniels`, value: races[0].v, weight: 4 });
  if (rest != null) {
    const runs = present(workouts.filter(w => now >= w.start && now - w.start < 42 * DAY).map(w => vo2FromRun(w, rest, mx)));
    if (runs.length) parts.push({ method: 'Ritmo vs. pulso', detail: `${runs.length} rodaje${runs.length === 1 ? '' : 's'} en 6 semanas`, value: median(runs), weight: runs.length >= 3 ? 3 : 1.5 });
    parts.push({ method: 'FC máx / reposo', detail: 'Fórmula de Uth', value: clamp(15.3 * mx / rest, 20, 80), weight: 1 });
  }
  // Jackson et al. 1990: actividad (0–7), edad, IMC y sexo.
  const j = 56.363 + 1.921 * clamp(weeklyActive / 180 * 5 + 1, 0, 7) - 0.381 * age(p, now) - 0.754 * bmi(p) + (p.sex === 'male' ? 10.987 : 0);
  parts.push({ method: 'Perfil y actividad', detail: 'Edad, sexo, peso, altura (Jackson)', value: clamp(j, 15, 80), weight: 1 });
  const tw = sum(parts, x => x.weight), v = sum(parts, x => x.value * x.weight) / tw;
  const margin = Math.max(Math.sqrt(sum(parts, x => x.weight * (x.value - v) ** 2) / tw), tw >= 5 ? 2 : 4);
  return { value: v, low: v - margin, high: v + margin, category: vo2Category(v, p, now), parts, isPersonal: tw >= 3 };
}

// ───────────── Sueño ─────────────

function sleepReport(n, h, previous, need, nightHRV, hrvZ) {
  const end = nightEnd(n), inside = s => slice(s, n.start, end), v = s => s.map(x => x.v);
  const hr = inside(h.hr), hrv = inside(h.hrv), spo2 = inside(h.spo2min.length ? h.spo2min : h.spo2), stress = inside(h.stress), line = timeline(n);
  const slept = asleep(n), bed = Math.max(inBed(n), 1), efficiency = slept / bed;
  const wakes = line.filter(s => s.stage === 'awake' && s.start > n.start && s.end < end);
  const deepPct = stageMinutes(n, 'deep') / Math.max(slept, 1), remPct = stageMinutes(n, 'rem') / Math.max(slept, 1);
  const first = stage => { const s = line.find(x => x.stage === stage); return s ? Math.floor((s.start - n.start) / MIN) : null; };
  // Un ciclo termina en cada bloque REM; bloques a menos de 40 min son el mismo.
  let cycles = 0, lastREM = null;
  for (const s of line) if (s.stage === 'rem') { if (lastREM == null || s.start - lastREM > 40 * MIN) cycles++; lastREM = s.end; }
  const half = n.start + bed * MIN / 2, deepEarly = sum(line.filter(s => s.stage === 'deep'), s => Math.max(0, Math.min(s.end, half) - s.start) / MIN);
  const window = [...previous.slice(-13), n], mids = window.map(x => (x.start + inBed(x) * MIN / 2 - x.day) / MIN);
  const irregularity = mids.length >= 5 ? sd(mids) : null;
  // Deuda con olvido: la noche pasada pesa más que la de hace dos semanas.
  let debt = 0;
  for (const x of window) debt = Math.max(0, debt * 0.8 + (x.day === n.day ? need : h.profile.sleepNeedHours * 60) - asleep(x));
  const avgHR = mean(v(hr)), awake = median(v(slice(h.hr, n.start - 10 * HOUR, n.start))); // mediana: un entrenamiento a la tarde no infla el descenso
  const factors = [], f = (name, value, k, maxPoints) => factors.push({ name, value, points: maxPoints * k, maxPoints });
  f('Duración', hm(slept), clamp((slept / need - 0.5) / 0.5, 0, 1), 35);
  f('Profundo', `${Math.floor(deepPct * 100)} %`, clamp(deepPct / 0.16, 0, 1), 15);
  f('REM', `${Math.floor(remPct * 100)} %`, clamp(remPct / 0.2, 0, 1), 15);
  f('Continuidad', `${wakes.length} despertares`, clamp((efficiency - 0.7) / 0.23, 0, 1) * (wakes.length > 5 ? 0.8 : 1), 15);
  if (irregularity != null) f('Regularidad', `±${Math.floor(irregularity)} min`, clamp((100 - irregularity) / 75, 0, 1), 10);
  if (hrvZ != null && nightHRV != null) f('Recuperación', `HRV ${Math.floor(nightHRV)} ms`, clamp(0.7 + hrvZ * 0.3, 0, 1), 10);
  return {
    night: n, score: round(sum(factors, x => x.points) / sum(factors, x => x.maxPoints) * 100), factors, needMinutes: need, debtMinutes: debt, efficiency,
    awakenings: wakes.length, longestAwake: most(wakes.map(s => (s.end - s.start) / MIN)) ?? 0, minutesToDeep: first('deep'), minutesToREM: first('rem'), cycles,
    deepFirstHalf: stageMinutes(n, 'deep') > 0 ? deepEarly / stageMinutes(n, 'deep') : null, irregularity, hr, avgHR, minHR: hr.length ? hr.reduce((a, b) => b.v < a.v ? b : a) : null,
    dip: avgHR != null && awake != null ? (1 - avgHR / awake) * 100 : null, hrv, avgHRV: nightHRV, minSpo2: least(v(spo2)), avgStress: mean(v(stress)),
  };
}

export const STRESS = ['Relajada', 'Normal', 'Medio', 'Alto'];
export const stressBand = v => v < 30 ? 0 : v < 60 ? 1 : v < 80 ? 2 : 3;

/// Batería corporal: se carga durmiendo y en calma, se gasta con esfuerzo, estrés y horas despierta.
/// Sin mediciones no se mueve ni se dibuja, y no aparece hasta haber visto una noche (antes dependería del valor inicial).
function bodyBattery(h, from, to, hrvZ, rest, maxHR) {
  let level = 60, slept = 0, iHR = 0, iS = 0; const out = [], nights = h.nights.map(n => ({ n, end: nightEnd(n), line: timeline(n) }));
  for (let t = from; t <= to; t += 5 * MIN) {
    while (iHR < h.hr.length && h.hr[iHR].t <= t) iHR++;
    while (iS < h.stress.length && h.stress[iS].t <= t) iS++;
    const hr = iHR > 0 && t - h.hr[iHR - 1].t < 15 * MIN ? h.hr[iHR - 1].v : null, stress = iS > 0 && t - h.stress[iS - 1].t < HOUR ? h.stress[iS - 1].v : null;
    const night = nights.findLast(x => x.n.start <= t && t < x.end), stage = night?.line.find(s => t >= s.start && t < s.end)?.stage;
    // Si el sueño de esa noche no llegó, el pulso de reposo en horario nocturno cuenta como sueño liviano.
    const hour = new Date(t).getHours(), of = day(t, hour >= 21 ? 1 : 0), guess = !night && (hour >= 21 || hour < 9) && hr != null && hr <= rest + 8 && !nights.some(x => x.n.day === of);
    if (hr == null && stress == null && !stage) continue;
    let d;
    if (guess) { slept++; d = 0.75 * (1 - (level / 100) ** 5); }
    else if (stage && stage !== 'awake') { slept++;
      const quality = clamp(1 + 0.15 * (hrvZ(night.n.day) ?? 0) - 0.008 * Math.max(0, (stress ?? 25) - 25), 0.5, 1.25);
      d = (stage === 'deep' ? 1.35 : stage === 'rem' ? 0.95 : 0.75) * quality * (1 - (level / 100) ** 5); // cuesta más llegar a 100
    } else {
      d = -0.2;
      if (stress != null) { d -= Math.max(0, stress - 30) / 100 * 0.45; if (stress < 25) d += 0.15; }
      if (hr != null) { const r = reserve(hr, rest, maxHR); if (r > 0.3) d -= r * r * 2.6; }
    }
    level = clamp(level + d, 5, 100); if (slept >= 36) out.push({ t, v: level });
  }
  return out;
}

// ───────────── Análisis ─────────────

export const STATUS = {
  calibrating: ['Calibrando', 'Hacen falta unas 3 semanas de datos para conocer tu baseline. Hasta entonces, tomalo como orientativo.'],
  sick: ['Cuidate', 'Tu cuerpo muestra señales de estar peleando contra algo. Hoy el rendimiento no es prioridad.'],
  overreached: ['Sobrecargada', 'La fatiga está muy por encima de tu fitness. Si no descargás, el rendimiento cae.'],
  peaking: ['En pico', 'Conservás casi todo tu fitness y ya soltaste la fatiga. Es la ventana para competir o testear.'],
  fresh: ['Fresca', 'Estás descansada, pero el fitness o las señales de recuperación todavía no acompañan un pico.'],
  building: ['Construyendo', 'Tu fitness viene subiendo. Es normal sentirse cargada: el pico llega al descargar.'],
  maintaining: ['Estable', 'Estás en tu nivel habitual. Para subir hace falta más estímulo; para un pico, una descarga.'],
  detraining: ['Perdiendo forma', 'Hay mucha frescura pero el fitness cae. Conviene retomar carga de a poco.'],
};
export const ILLNESS = { unknown: 'Todavía sin baseline', none: 'Sin señales raras', watch: 'Algo cambió: prestá atención', alert: 'Podrías estar por enfermarte' };

export const emptyHistory = (profile, now) => ({ profile, now, hr: [], stress: [], hrv: [], spo2: [], spo2min: [], steps: [], nights: [], workouts: [], checkIns: [], marks: [], competition: null, bandBattery: null });

export function analyze(h) {
  const { profile, now } = h, target = DISCIPLINES[profile.discipline].form;
  // Un máximo real registrado en un entrenamiento manda sobre la fórmula (salvo que lo haya fijado a mano).
  const formula = profileMax(profile, now), maxHR = profile.measuredMaxHR != null ? formula : Math.max(formula, most(present(h.workouts.map(w => w.maxHR)).filter(x => x <= 215)) ?? 0);
  const nightByDay = new Map(h.nights.map(n => [n.day, n])), checkByDay = new Map(h.checkIns.map(c => [day(c.day), c])), vals = s => s.map(x => x.v);

  const vitals = d => {
    const next = day(d, 1), hr = slice(h.hr, d, next), n = nightByDay.get(d);
    const m = { day: d, restingHR: null, nightHR: null, hrv: null, nightStress: null, stress: mean(vals(slice(h.stress, d, next))), spo2: null, spo2Low: null, steps: 0, meters: 0, activeKcal: 0, activeMinutes: 0, asleepMinutes: null, awakeMinutes: null, load: 0, hasData: hr.length > 24 };
    if (n) {
      const e = nightEnd(n), night = vals(slice(h.hr, n.start, e));
      m.nightHR = mean(night);
      // Reposo = media hora más baja durmiendo.
      if (night.length >= 12) m.restingHR = least(night.slice(0, -5).map((_, i) => mean(night.slice(i, i + 6))));
      m.hrv = mean(vals(slice(h.hrv, n.start, e))); m.nightStress = mean(vals(slice(h.stress, n.start, e)));
      const ox = vals(slice(h.spo2, n.start, e)), low = vals(slice(h.spo2min, n.start, e));
      m.spo2 = mean(ox); m.spo2Low = least(low.length ? low : ox); m.asleepMinutes = asleep(n); m.awakeMinutes = stageMinutes(n, 'awake');
    }
    if (m.restingHR == null && hr.length >= 60) m.restingHR = percentile(vals(hr), 0.05);
    m.hrv ??= mean(vals(slice(h.hrv, d + HOUR, d + 6 * HOUR)));
    for (const s of slice(h.steps, d, next)) { m.steps += s.steps; m.meters += s.meters; }
    return m;
  };
  const first = least(present([h.hr[0]?.t, h.steps[0]?.t, h.nights[0]?.day, least(h.workouts.map(w => w.start))])) ?? now;
  const days = [];
  for (let i = clamp(daysBetween(first, now), 0, 365); i >= 0; i--) days.push(vitals(day(now, -i)));
  const rest = median(present(days.slice(-14).map(d => d.restingHR))), restOr = rest ?? 60;
  for (const d of days) {
    const b = day(d.day, 1), ws = h.workouts.filter(w => w.start >= d.day && w.start < b);
    for (const w of ws) { d.load += workoutLoad(w, profile, restOr); d.activeKcal += Math.max(0, (kcal(w, profile) ?? 0) - restRate(profile, w.start) * minutes(w)); d.activeMinutes += minutes(w); }
    // Actividad intensa que no quedó dentro de ningún entrenamiento también cansa.
    for (const s of slice(h.hr, d.day, b)) {
      const r = reserve(s.v, restOr, maxHR);
      if (r >= 0.45 && !ws.some(w => w.start <= s.t && s.t <= w.end)) { d.load += trimpRate(r, profile.sex) * 5; d.activeKcal += Math.max(0, kcalRate(s.v, profile, d.day) - restRate(profile, d.day)) * 5; d.activeMinutes += 5; }
    }
  }
  const load = loadSeries(days), I = days.length - 1, today = days[I];

  /// Comparación con tu propio promedio de las 4 semanas previas.
  const deviation = (i, key, floor, log = false) => {
    const v = days[i][key]; if (v == null) return null;
    const base = present(days.slice(Math.max(0, i - 28), i).map(d => d[key])); if (base.length < 7) return null;
    const f = x => log ? Math.log(Math.max(x, 1)) : x, b = base.map(f), m = mean(b);
    return { value: v, baseline: log ? Math.exp(m) : m, z: clamp((f(v) - m) / Math.max(sd(b), floor), -5, 5) };
  };
  const rhr = i => deviation(i, 'restingHR', 1.5), hrv = i => deviation(i, 'hrv', 0.07, true);

  function cycle() {
    if (!profile.tracksCycle) return null;
    const starts = h.checkIns.filter(c => c.periodStart).map(c => c.day).sort((a, b) => a - b); if (!starts.length) return null;
    const gaps = starts.slice(1).map((s, i) => daysBetween(starts[i], s)).filter(g => g >= 15 && g <= 90);
    const len = gaps.length ? round(median(gaps)) : null, d = daysBetween(starts.at(-1), now) + 1, l = len ?? 28;
    const phase = d > l + 7 ? null : d <= 5 ? 'Menstruación' : d < l - 15 ? 'Folicular' : d <= l - 12 ? 'Ventana ovulatoria (estimada)' : 'Lútea';
    return { day: d, typicalLength: len, phase, isLateLuteal: phase === 'Lútea' };
  }

  /// Puntaje de enfermedad de un día, sin mirar los vecinos.
  function illnessRaw(i, luteal) {
    let s = 0; const signs = []; if (i < 0) return [0, signs];
    const add = (d, sign, weight, from, text) => { if (!d) return; const e = d.z * sign - from; if (e > 0) { s += weight * Math.min(e, 3); signs.push(text(num(d.value), num(d.baseline))); } };
    const shift = luteal ? 0.7 : 0; // en fase lútea el pulso sube y la HRV baja sin estar enferma
    // Reposo y pulso nocturno miden casi lo mismo: cuenta sólo el más desviado.
    const a = rhr(i), b = deviation(i, 'nightHR', 2);
    add((b?.z ?? -9) > (a?.z ?? -9) ? b : a, 1, 1.3, 1 + shift, (v, n) => `Pulso nocturno ${v} (tu normal: ${n})`);
    add(hrv(i), -1, 1, 1 + shift, (v, n) => `HRV ${v} ms (tu normal: ${n})`);
    add(deviation(i, 'nightStress', 4), 1, 0.7, 1.2, (v, n) => `Estrés durmiendo ${v} (normal: ${n})`);
    add(deviation(i, 'spo2', 0.8), -1, 0.9, 1.2, (v, n) => `SpO₂ nocturna ${v} % (normal: ${n} %)`);
    add(deviation(i, 'awakeMinutes', 12), 1, 0.4, 1.2, v => `${v} min despierta en la noche`);
    return [s, signs];
  }
  function illness(i, luteal) {
    const check = checkByDay.get(days[i].day), context = [];
    if (!rhr(i) && !hrv(i)) return { level: check?.symptoms ? 'watch' : 'unknown', score: 0, signs: check?.symptoms ? ['Anotaste síntomas'] : [], context };
    let [s, signs] = illnessRaw(i, luteal); const physiological = signs.length, [prev] = illnessRaw(i - 1, luteal);
    if (s >= 1 && prev >= 1.5) { s += Math.min(prev, 3) * 0.4; signs.push('Es el segundo día seguido'); }
    if (check?.symptoms) { s += 2; signs.push('Anotaste síntomas'); }
    // Otras explicaciones posibles de las mismas señales.
    if (i > 0 && load[i - 1].fitness > 5 && days[i - 1].load > 1.8 * load[i - 1].fitness) { s *= 0.65; context.push('Ayer entrenaste mucho más de lo habitual: puede ser sólo fatiga.'); }
    if (check?.alcohol) { s *= 0.6; context.push('Anotaste alcohol: sube el pulso y baja la HRV.'); }
    if (luteal) context.push('Estás en fase lútea: ya descontamos el cambio esperable.');
    // Una sola métrica rara suele ser ruido del sensor.
    return { level: s >= 3.2 && (physiological >= 2 || check?.symptoms) ? 'alert' : s >= 1.6 ? 'watch' : 'none', score: s, signs, context };
  }

  const weighted = c => sum(c, x => x.score * x.weight) / sum(c, x => x.weight);
  function readiness(i, sleepScore, ill) {
    const c = [], z = v => clamp(72 + 16 * v, 0, 100), a = hrv(i), b = rhr(i), k = checkByDay.get(days[i].day);
    if (a) c.push({ name: 'HRV', detail: `${num(a.value)} ms · normal ${num(a.baseline)}`, score: z(Math.min(a.z, 1.5)), weight: 30 });
    if (b) c.push({ name: 'Pulso en reposo', detail: `${num(b.value)} · normal ${num(b.baseline)}`, score: z(-b.z), weight: 20 });
    if (sleepScore != null) c.push({ name: 'Sueño', detail: `${sleepScore}/100`, score: sleepScore, weight: 25 });
    if (sleepScore == null && !b) return null; // de madrugada hay HRV suelta, pero la noche todavía no terminó
    if (load[i].fitness > 5) { const f = load[i].formPercent; c.push({ name: 'Carga acumulada', detail: `Forma ${signed(f)} %`, score: clamp(75 + f * 1.1, 10, 100), weight: 15 }); }
    if (k) c.push({ name: 'Cómo te sentís', detail: `Energía ${k.energy}/5 · dolor ${k.soreness}/5`, score: clamp((k.energy + k.mood) * 10 + (5 - k.soreness) * 5, 0, 100), weight: 15 });
    const s = Math.min(weighted(c), ill === 'alert' ? 30 : ill === 'watch' ? 60 : 100);
    const [title, advice] = s >= 80 ? ['Lista para exigirte', 'Buen día para series, fuerza máxima o un test. No todos los días dan esto: aprovechalo.']
      : s >= 65 ? ['Bien', 'Podés hacer lo planificado. Si toca calidad, entrá en calor largo y ajustá por sensaciones.']
      : s >= 45 ? ['A media máquina', 'Mejor rodaje en Z2, técnica o fuerza liviana. Pasá las series fuertes a otro día.']
      : ['Recuperá', ill === 'alert' ? 'Descanso total o caminata suave, líquidos y a dormir temprano.' : 'Descanso o 20–30 min muy suaves en Z1. Hoy se mejora recuperando.'];
    return { score: round(s), title, advice, components: c };
  }

  /// Rendimiento: 50 = tu baseline de los últimos 90 días.
  function performance(i, ill) {
    const c = [], L = load[i], window = load.slice(Math.max(0, i - 89), i + 1).map(x => x.fitness), next = day(days[i].day, 1), f = L.formPercent, lim = x => clamp(x, -2.5, 2.5);
    const add = (name, detail, z, weight) => c.push({ name, detail, score: clamp(50 + 20 * z, 0, 100), weight });
    if (window.length >= 14 && L.fitness > 5) {
      const m = mean(window), off = f < target[0] ? target[0] - f : Math.max(0, f - target[1]);
      add('Fitness', `${num(L.fitness)} · 90 días ${num(m)}`, lim((L.fitness - m) / Math.max(sd(window), m * 0.08)), 25);
      add('Frescura', `${signed(f)} % · ideal ${target[0]} a ${target[1]}`, Math.max(-2.5, 1.5 - off / 10), 25);
    }
    const trend = (key, minSD) => {
      const a = present(days.slice(Math.max(0, i - 6), i + 1).map(d => d[key])), b = present(days.slice(Math.max(0, i - 66), Math.max(0, i - 6)).map(d => d[key]));
      return a.length >= 3 && b.length >= 14 ? [mean(a), mean(b), lim((mean(a) - mean(b)) / Math.max(sd(b) * 0.6, minSD))] : null;
    };
    const a = trend('hrv', 2), b = trend('restingHR', 1);
    if (a) add('HRV semanal', `${num(a[0])} ms · normal ${num(a[1])}`, a[2], 15);
    if (b) add('Reposo semanal', `${num(b[0], 1)} · normal ${num(b[1], 1)}`, -b[2], 10);
    const eff = (from, to) => present(h.workouts.filter(w => { if (w.start >= next) return false; const d = daysBetween(w.start, days[i].day); return d >= from && d < to; }).map(w => efficiency(w, restOr)));
    const recent = eff(0, 21), before = eff(21, 90);
    if (recent.length >= 2 && before.length >= 3) { const k = median(recent) / median(before) - 1; add('Eficiencia al correr', `${signed(k * 100, 1)} % de velocidad al mismo pulso`, lim(k / 0.03), 15); }
    // Marcas: la mejor de los últimos 45 días contra la mejor anterior de la misma prueba.
    const marks = h.marks.filter(m => m.date < next), ratios = [];
    for (const e of new Set(marks.map(m => m.event))) {
      const ago = m => daysBetween(m.date, days[i].day), all = marks.filter(m => m.event === e), old = all.filter(m => ago(m) > 45 && ago(m) <= 540), fresh = all.filter(m => ago(m) <= 45);
      if (!old.length || !fresh.length) continue;
      const ref = old.reduce((x, y) => markRatio(y, 1) > markRatio(x, 1) ? y : x);
      ratios.push([e, most(fresh.map(m => markRatio(m, ref.value)))]);
    }
    if (ratios.length) { const [e, r] = ratios.reduce((x, y) => y[1] > x[1] ? y : x); add('Marcas', `${e}: ${signed((r - 1) * 100, 1)} % vs. tu mejor previa`, lim(1 + (r - 1) / 0.01), 20); }
    const score = c.length ? weighted(c) : 50, best = most(window) ?? 0, past = load[Math.max(0, i - 21)].fitness;
    const status = ill === 'alert' ? 'sick' : i < 21 || c.length < 2 ? 'calibrating' : f < -35 || (f < -20 && (hrv(i)?.z ?? 0) < -1.5) ? 'overreached'
      : f >= target[0] && f <= target[1] && L.fitness >= best * 0.85 && score >= 60 ? 'peaking' : L.fitness < past * 0.88 && f > target[1] ? 'detraining'
      : L.fitness > past * 1.04 ? 'building' : f > 5 ? 'fresh' : 'maintaining';
    return { score: round(score), status, components: c };
  }
  function sleepAt(i) {
    const n = nightByDay.get(days[i].day); if (!n) return null;
    const typical = mean(days.slice(Math.max(0, i - 28), i).map(d => d.load)) ?? 0, prev = i > 0 ? days[i - 1].load : 0;
    const need = profile.sleepNeedHours * 60 + (typical > 5 ? clamp((prev / typical - 1) * 30, 0, 45) : 0);
    return sleepReport(n, h, h.nights.filter(x => x.day < n.day), need, days[i].hrv, hrv(i)?.z ?? null);
  }
  const vo2At = (i, at) => {
    const active = days.slice(Math.max(0, i - 27), i + 1).map(d => d.activeMinutes);
    return estimateVO2(profile, median(present(days.slice(Math.max(0, i - 13), i + 1).map(d => d.restingHR))), h.workouts, h.marks, sum(active) / Math.max(active.length, 7) * 7, at);
  };

  const cyc = cycle(), luteal = cyc?.isLateLuteal ?? false, ill = illness(I, luteal), sleep = sleepAt(I), vo2 = vo2At(I, now), typical = mean(days.slice(Math.max(0, I - 28), I).map(d => d.load)) ?? 0;
  const range = (a, b, k = 1) => { const o = []; for (let x = a; x <= b; x += k) o.push(x); return o; };
  const weekZones = [0, 0, 0, 0, 0, 0];
  for (const w of h.workouts) if (w.start >= day(now, -6)) timeInZones(w.points, restOr, maxHR).forEach((m, k) => { weekZones[k] += m; });
  const r = {
    now, days, today, restingHR: rest, maxHR, zones: zones(restOr, maxHR), load, sleepShown: sleep ?? (I ? sleepAt(I - 1) : null), monotony: I >= 13 ? monotony(days.slice(Math.max(0, I - 7), I).map(d => d.load)) : null, sleep,
    sleepScores: range(Math.max(0, I - 59), I).map(k => ({ t: days[k].day, v: sleepAt(k)?.score })).filter(s => s.v != null),
    battery: bodyBattery(h, day(now, -3), now, d => { const k = days.findIndex(x => x.day === d); return k >= Math.max(0, I - 4) ? hrv(k)?.z : null; }, restOr, maxHR).filter(s => s.t >= today.day),
    lastHRV: h.hrv.at(-1) ?? null, stressToday: slice(h.stress, today.day, now + MIN), readiness: readiness(I, sleep?.score, ill.level), performance: performance(I, ill.level),
    performanceTrend: range(Math.min(14, I), I).slice(-90).map(k => ({ t: days[k].day, v: performance(k).score })), vo2,
    vo2Trend: range(I % 7, I, 7).filter(k => k >= 7).map(k => ({ t: days[k].day, v: vo2At(k, day(days[k].day, 1)).value })),
    racePredictions: vo2.isPersonal ? ['1500 m', '3000 m', '5000 m', '10000 m', '21,1 km'].map(event => ({ event, seconds: predict(vo2.value, DISTANCES[event]) })) : [],
    paces: vo2.isPersonal ? trainingPaces(vo2.value) : [], illness: ill, cycle: cyc, taper: h.competition ? taperPlan(load[I], typical, h.competition.date, target) : null,
    hrvDeviation: hrv(I), rhrDeviation: rhr(I), weekZones,
  };
  r.insights = insights(r, h, target);
  return r;
}

// ───────────── Recomendaciones ─────────────

function insights(r, h, target) {
  const o = [], RANK = { good: 0, info: 1, warning: 2, alert: 3 }, add = (id, severity, title, evidence, action) => o.push({ id, severity, title, evidence, action });
  const L = r.load.at(-1), ill = r.illness.level, why = [...r.illness.signs, ...r.illness.context].join('. ') + '.';
  // Salud
  if (ill === 'alert') add('ill', 'alert', ILLNESS.alert, why, 'Hoy no entrenes fuerte. Hidratate, dormí más y fijate cómo amanecés. Con fiebre, dolor de pecho o falta de aire, consultá a un médico.');
  if (ill === 'watch') add('ill', 'warning', ILLNESS.watch, why, 'Bajá la intensidad hoy y anotá si aparecen síntomas. Si mañana sigue igual, descansá.');
  const lowOx = r.days.slice(-3).filter(d => d.spo2 != null && d.spo2 < 93).length;
  if (lowOx >= 2) add('ox', 'warning', 'Oxígeno bajo varias noches', `Promedio nocturno debajo de 93 % en ${lowOx} de las últimas 3 noches.`, 'Ajustá la pulsera (el sensor falla si está floja) o mirá si estás en altura. Si se repite, consultalo.');
  if (r.cycle?.day > 45) add('red', 'warning', 'Más de 45 días sin registrar un período', `Van ${r.cycle.day} días desde el último que anotaste.`, 'En atletas puede indicar que comés menos de lo que gastás (RED-S), con riesgo de lesiones óseas. Si no hay otra explicación, consultá a una médica deportóloga.');
  else if (r.cycle?.isLateLuteal) add('lut', 'info', 'Fase lútea', `Día ${r.cycle.day} del ciclo.`, 'Es normal ver el pulso algo más alto y la HRV más baja. Cuidá la hidratación y sumá carbohidratos si toca calidad.');
  // Carga
  if (L.ratio != null && r.load.length >= 28) {
    if (L.ratio > 1.5) add('acwr', 'alert', 'Subiste la carga demasiado rápido', `Tu semana es ${num(L.ratio, 1)} veces tu media de 6 semanas.`, 'Cortá un 30–40 % los próximos 4–5 días. Los saltos bruscos se asocian a más lesiones.');
    else if (L.ratio > 1.3) add('acwr', 'warning', 'Carga en el límite', `Fatiga/fitness en ${num(L.ratio, 2)}. Conviene quedar por debajo de 1,3.`, 'Que el próximo entrenamiento sea suave y no agregues volumen esta semana.');
  }
  if (r.monotony > 2) add('mono', 'warning', 'Todos tus días se parecen', `Monotonía ${num(r.monotony, 1)} (ideal: menos de 2).`, 'Hacé los días suaves más suaves y dejá al menos uno de descanso real.');
  const total = sum(r.weekZones.slice(1));
  if (total > 90 && r.weekZones[3] / total > 0.4) add('grey', 'info', 'Mucho tiempo en zona gris', `${Math.floor(r.weekZones[3] / total * 100)} % de la semana en Z3.`, 'Z3 cansa como fuerte y mejora como suave. Probá 80 % en Z1–Z2 y el resto en Z4–Z5.');
  // Sueño
  const s = r.sleep;
  if (s) {
    const slept = asleep(s.night), deep = stageMinutes(s.night, 'deep');
    if (s.debtMinutes > 330) add('debt', 'warning', `Deuda de sueño de ${hm(s.debtMinutes)}`, `Dormiste ${hm(slept)} y necesitabas ${hm(s.needMinutes)}.`, 'Acostate 45–60 min antes durante esta semana. Una siesta de 20–30 min también suma.');
    if (s.irregularity > 60) add('reg', 'info', 'Horarios de sueño irregulares', `Tu horario varía ±${Math.floor(s.irregularity)} min.`, 'Fijá la hora de levantarte, también el fin de semana.');
    if (deep < 0.1 * slept) add('deep', 'info', 'Poco sueño profundo', `${deep} min anoche.`, 'Evitá alcohol, comida pesada y entrenar fuerte en las 3 horas previas. Habitación fresca.');
    if (s.dip != null && s.dip < 8) add('dip', 'info', 'El pulso casi no bajó anoche', `Bajó ${num(s.dip)} % respecto del día; lo habitual es 10–20 %.`, 'Suele pasar tras cenar tarde, tomar alcohol o entrenar de noche.');
    if (s.score >= 85) add('sleepok', 'good', 'Dormiste muy bien', `Puntaje ${s.score}, ${hm(slept)}.`, 'Buen día para la sesión clave de la semana.');
  }
  const high = r.stressToday.filter(x => x.v >= 60).length;
  if (high >= 6) add('stress', 'warning', 'Día cargado', `${high} mediciones de estrés medio o alto hoy.`, 'Pará 5 minutos: inhalá 4 segundos, exhalá 6. Cuenta como carga aunque no entrenes.');
  // Rendimiento
  const P = r.performance;
  if (P.status === 'peaking') add('peak', 'good', 'Estás en pico', `Rendimiento ${P.score} (baseline 50) y forma ${signed(L.formPercent)} %.`, 'Es la ventana para competir o testear. Mantené intensidad corta y poco volumen: dura entre 1 y 2 semanas.');
  if (P.status === 'overreached') add('over', 'alert', 'Fatiga muy alta', `Forma ${signed(L.formPercent)} %.`, 'Tomá 3–5 días de descarga antes de otra sesión de calidad.');
  if (P.status === 'detraining') add('detr', 'warning', 'Estás perdiendo fitness', 'Bajó más de 12 % en 3 semanas.', 'Volvé con 3–4 estímulos por semana, subiendo cerca de 10 % semanal.');
  if (P.status === 'building' && L.ratio != null && L.ratio <= 1.3) add('build', 'good', 'Construyendo bien', `El fitness sube con una carga controlada (${num(L.ratio, 2)}).`, 'Seguí así y planificá una semana de descarga cada 3 o 4.');
  const c = h.competition, t = r.taper;
  if (c) {
    const n = daysBetween(r.now, c.date), left = `${c.name}: faltan ${n} días`;
    if (t && t.raceForm > target[1] && t.startsInDays <= 3) add('taper', 'info', left, `Ya soltaste la fatiga: si seguís descargando llegás con forma ${signed(t.raceForm)} %, más de lo ideal.`, 'No bajes más el volumen. Meté 1 o 2 estímulos cortos a ritmo de competencia y descansá el día previo.');
    else if (t && n <= 14 && L.formPercent >= target[0]) add('taper', 'good', left, `Ya estás en la frescura ideal (${signed(L.formPercent)} %).`, 'Sostené este volumen, con toques cortos a ritmo de competencia. No agregues nada nuevo.');
    else if (t) add('taper', t.startsInDays <= 1 ? 'warning' : 'info', left, `${t.startsInDays === 0 ? 'Empezá a descargar ya' : `Empezá a descargar en ${t.startsInDays} días`} para llegar con forma ${signed(t.raceForm)} % conservando ${Math.floor(t.fitnessKept * 100)} % del fitness.`, `Bajá el volumen de a poco durante ${t.taperDays} días hasta el ${Math.floor(t.finalLoad * 100)} % y mantené la intensidad.`);
    else if (n === 0 || n === 1) add('race', 'good', `${c.name} es ${n === 0 ? 'hoy' : 'mañana'}`, 'El trabajo ya está hecho.', 'Nada nuevo: misma comida, mismo calentamiento, dormir temprano.');
  }
  const d = r.hrvDeviation;
  if (d && d.z < -1.2 && (ill === 'unknown' || ill === 'none')) add('hrv', 'warning', 'HRV por debajo de tu rango', `${num(d.value)} ms; tu normal es ${num(d.baseline)}.`, 'Cambiá calidad por Z2 hoy.');
  // Datos
  const missing = r.days.slice(-8, -1).filter(x => !x.hasData).length;
  if (r.days.length > 7 && missing >= 3) add('gap', 'info', 'Faltan datos', `${missing} de los últimos 7 días casi sin mediciones.`, 'Usá la pulsera también de noche y abrí la app al menos una vez por semana: la pulsera guarda 7 días.');
  if (h.bandBattery != null && h.bandBattery <= 20) add('bat', 'info', `Pulsera con ${h.bandBattery} % de batería`, 'Podría no aguantar la noche.', 'Cargala mientras te duchás o cenás.');
  return o.sort((a, b) => RANK[b.severity] - RANK[a.severity]);
}

// ───────────── Detección de entrenamientos ─────────────

/// Reconstruye entrenamientos desde el historial (pulso cada 5 min, pasos cada 15).
/// El registro nativo de deportes del H59 no está documentado; esto funciona sin él.
export function detectWorkouts({ hr, steps, existing, ignored = [], profile, rest, bandEnded = [], now }) {
  const mx = profileMax(profile, now), res = s => reserve(s.v, rest, mx), found = [];
  const active = (s, relaxed) => { const r = res(s); return r >= (relaxed ? 0.35 : 0.5) || (r >= 0.33 && (steps.findLast(x => x.t <= s.t && s.t < x.t + 15 * MIN)?.steps ?? 0) >= 1200); };
  const groups = (list, relaxed) => { const out = []; for (const s of list) if (active(s, relaxed)) { const l = out.at(-1); if (l && s.t - l.at(-1).t <= 11 * MIN) l.push(s); else out.push([s]); } return out; }; // tolera un hueco
  const add = (g, source) => {
    const start = g[0].t - 150e3, end = g.at(-1).t + 150e3;
    if ([...existing, ...found].some(w => overlaps(w, start, end)) || ignored.some(([a, b]) => a < end && b > start)) return;
    /// Suma lineal de los bloques de 15 minutos que caen antes de `d`.
    const until = (d, k) => sum(steps, s => { const x = Math.max(s.t, start), y = Math.min(s.t + 15 * MIN, d); return y > x ? s[k] * (y - x) / (15 * MIN) : 0; });
    const cadence = until(end, 'steps') / ((end - start) / MIN), kind = cadence >= 105 && mean(g.map(res)) >= 0.45 ? 'run' : cadence >= 60 ? 'walk' : 'other', moves = kind !== 'other';
    found.push(heartStats(newWorkout({
      id: `d${start}`, kind, source, start, end, meters: moves ? until(end, 'meters') : 0, pending: source === 'detected',
      points: hr.filter(s => s.t >= start && s.t <= end).map(s => ({ t: s.t, hr: s.v, ...(moves && { m: until(s.t, 'meters') }) })),
    })));
  };
  // 1. Avisos de la pulsera: buscamos el tramo activo que termina ahí.
  for (const e of bandEnded) { const g = groups(hr.filter(s => s.t <= e && e - s.t < 4 * HOUR), true).at(-1); if (g && e - g.at(-1).t < 20 * MIN && g.length >= 2) add(g, 'band'); }
  // 2. Sin aviso: exigimos más y que haya terminado hace rato.
  for (const g of groups(hr, false)) if (g.at(-1).t - g[0].t >= 15 * MIN && now - g.at(-1).t >= 15 * MIN) add(g, 'detected');
  return found;
}

// ───────────── Exportación ─────────────

export function tcx(w, calories) {
  const iso = t => new Date(t).toISOString().slice(0, 19) + 'Z';
  // Strava exige puntos con hora: si no hay curva, alcanza con inicio y fin.
  const pts = w.points.length >= 2 ? w.points : [{ t: w.start, m: w.meters ? 0 : null }, { t: w.end, m: w.meters || null }];
  const cuts = [w.start, ...w.laps.filter(l => l > w.start && l < w.end).sort((a, b) => a - b), w.end], single = cuts.length === 2;
  let x = `<?xml version="1.0" encoding="UTF-8"?>\n<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2">\n<Activities><Activity Sport="${KINDS[w.kind].sport}"><Id>${iso(w.start)}</Id>\n`;
  for (let i = 0; i + 1 < cuts.length; i++) {
    const [a, b] = [cuts[i], cuts[i + 1]], last = i === cuts.length - 2, part = pts.filter(p => p.t >= a && (p.t < b || (last && p.t <= b))), ms = present(part.map(p => p.m));
    const dist = single ? w.meters : Math.max(0, (ms.at(-1) ?? 0) - (pts.findLast(p => p.t < a && p.m != null)?.m ?? ms[0] ?? 0)), secs = single ? w.active : (b - a) / 1000;
    x += `<Lap StartTime="${iso(a)}"><TotalTimeSeconds>${Math.floor(secs)}</TotalTimeSeconds><DistanceMeters>${dist.toFixed(1)}</DistanceMeters><Calories>${Math.floor((calories ?? 0) * secs / Math.max(w.active, 1))}</Calories><Intensity>Active</Intensity><TriggerMethod>Manual</TriggerMethod><Track>\n`;
    for (const p of part) x += `<Trackpoint><Time>${iso(p.t)}</Time>${p.lat != null ? `<Position><LatitudeDegrees>${p.lat.toFixed(7)}</LatitudeDegrees><LongitudeDegrees>${p.lon.toFixed(7)}</LongitudeDegrees></Position>` : ''}${p.alt != null ? `<AltitudeMeters>${p.alt.toFixed(1)}</AltitudeMeters>` : ''}${p.m != null ? `<DistanceMeters>${p.m.toFixed(1)}</DistanceMeters>` : ''}${p.hr != null ? `<HeartRateBpm><Value>${round(p.hr)}</Value></HeartRateBpm>` : ''}</Trackpoint>\n`;
    x += '</Track></Lap>\n';
  }
  return x + '<Creator xsi:type="Device_t" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><Name>H59</Name></Creator></Activity></Activities></TrainingCenterDatabase>\n';
}
