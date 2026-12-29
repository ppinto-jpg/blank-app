import { mean, most, present, sum, DAY } from './util.js?v=3';

/// `form`: frescura buscada el día de la competencia (forma como % del fitness).
export const DISCIPLINES = {
  sprint: { label: 'Velocidad y vallas', form: [10, 30] }, middle: { label: 'Medio fondo', form: [8, 25] }, long: { label: 'Fondo', form: [5, 20] },
  jumps: { label: 'Saltos', form: [10, 30] }, throwing: { label: 'Lanzamientos', form: [10, 30] },
};
export const KINDS = {
  run: { label: 'Rodaje', sport: 'Running', gps: true, running: true }, track: { label: 'Series en pista', sport: 'Running', gps: true, running: true, hrLow: true },
  walk: { label: 'Caminata', sport: 'Walking', gps: true }, ride: { label: 'Bici', sport: 'Biking', gps: true }, strength: { label: 'Fuerza', sport: 'Other', hrLow: true },
  technique: { label: 'Técnica / saltos', sport: 'Other', hrLow: true }, swim: { label: 'Natación', sport: 'Swimming' }, other: { label: 'Entrenamiento', sport: 'Other' },
};
export const STAGES = { awake: 'Despierta', rem: 'REM', light: 'Liviano', deep: 'Profundo' };
export const DISTANCES = { '100 m': 100, '200 m': 200, '400 m': 400, '800 m': 800, '1500 m': 1500, '3000 m': 3000, '5000 m': 5000, '10000 m': 10000, '21,1 km': 21097.5, '100/110 m vallas': 100, '400 m vallas': 400 };
export const EVENTS = [...Object.keys(DISTANCES), 'Largo', 'Triple', 'Alto', 'Garrocha', 'Bala', 'Disco', 'Jabalina', 'Martillo'];
export const isTimed = m => m.event in DISTANCES;
/// 1 = igual a la referencia; mayor es mejor.
export const markRatio = (m, best) => isTimed(m) ? best / m.value : m.value / best;

export const defaultProfile = () => ({ name: '', sex: 'female', birth: Date.UTC(2000, 0, 1), heightCm: 165, weightKg: 58, discipline: 'middle', measuredMaxHR: null, sleepNeedHours: 8.5, tracksCycle: false });
export const age = (p, at) => Math.max(10, (at - p.birth) / (365.25 * DAY));
export const bmi = p => p.weightKg / (p.heightCm / 100) ** 2;
/// Gulati (mujeres) / Tanaka (varones) si no hay una máxima medida.
export const profileMax = (p, at) => p.measuredMaxHR ?? (p.sex === 'female' ? 206 - 0.88 * age(p, at) : 208 - 0.7 * age(p, at));

export const inBed = n => sum(n.segments, s => s.minutes);
export const stageMinutes = (n, stage) => sum(n.segments.filter(s => s.stage === stage), s => s.minutes);
export const asleep = n => inBed(n) - stageMinutes(n, 'awake');
export const nightEnd = n => n.start + inBed(n) * 6e4;
export const timeline = n => { let t = n.start; return n.segments.map(s => { const a = t; t += s.minutes * 6e4; return { start: a, end: t, stage: s.stage }; }); };

export const newWorkout = o => ({ kind: 'other', source: 'app', meters: 0, points: [], laps: [], avgHR: null, maxHR: null, rpe: null, active: (o.end - o.start) / 1000, ...o });
export const minutes = w => w.active / 60;
export const pace = w => w.meters > 200 && w.active > 60 ? w.active / (w.meters / 1000) : null;
export const heartStats = w => { const v = present(w.points.map(p => p.hr)); if (v.length) { w.avgHR = mean(v); w.maxHR = most(v); } return w; };
export const overlaps = (w, a, b) => w.start < b && w.end > a;
