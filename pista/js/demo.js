import { day, MIN, HOUR, clamp } from './util.js?v=3';
import { defaultProfile, newWorkout, heartStats, nightEnd, KINDS } from './model.js?v=3';
import { emptyHistory } from './engine.js?v=3';

/// Datos inventados pero verosímiles, para mirar la app sin pulsera. Escenarios: peak, build, ill.
export function demoHistory(now = Date.now(), scenario = 'peak', days = 110) {
  let s = 42; const rnd = () => { s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }, r = (a, b) => a + rnd() * (b - a), int = Math.floor;
  const b = new Date(now), h = emptyHistory({ ...defaultProfile(), name: 'Demo', birth: new Date(b.getFullYear() - 24, b.getMonth(), b.getDate()).getTime(), weightKg: 56, heightCm: 167, measuredMaxHR: 194 }, now);
  // L suave, M series, X suave, J tempo, V fuerza, S largo, D descanso
  const plan = { 1: ['run', 42, 0.62], 2: ['track', 58, 0.78], 3: ['run', 38, 0.6], 4: ['run', 45, 0.76], 5: ['strength', 50, 0.45], 6: ['run', 75, 0.66] };
  for (let ago = days; ago >= 0; ago--) {
    const d = day(now, -ago), prog = (days - ago) / days, taper = scenario === 'peak' && ago <= 8, sick = scenario === 'ill' && ago <= 1, rest = 51 - 3 * prog + (sick ? 8 : 0) + r(-1, 1), hrv = 58 + 9 * prog - (sick ? 24 : 0) + (taper ? 5 : 0) + r(-5, 5);
    const segments = [];
    for (let c = 0; c < 5; c++) {
      segments.push({ stage: 'light', minutes: int(r(22, 34)) }, { stage: 'deep', minutes: int([38, 28, 16, 8, 4][c] + r(0, 8)) }, { stage: 'light', minutes: int(r(14, 22)) }, { stage: 'rem', minutes: int([9, 15, 22, 28, 32][c] + r(0, 6)) });
      if (c < 4 && rnd() < (sick ? 0.95 : 0.35)) segments.push({ stage: 'awake', minutes: int(sick ? r(8, 20) : r(2, 8)) });
    }
    const n = { day: d, start: d + int((sick ? -30 : -55) + r(-22, 22)) * MIN, segments }, end = nightEnd(n); if (end <= now) h.nights.push(n);
    let win = null; const p = plan[new Date(d).getDay()];
    if (p && !sick) {
      const [kind, m0, k] = p, mins = m0 * (scenario === 'peak' ? taper ? 0.68 : 1.02 : 0.8 + 0.4 * prog) * r(0.93, 1.07), start = d + 18.25 * HOUR + r(-15, 15) * MIN, stop = start + mins * MIN;
      if (stop < now) {
        const w = newWorkout({ id: `demo${ago}`, kind, source: ago % 3 ? 'app' : 'band', start, end: stop }); let dist = 0;
        for (let t = start, i = 0; t <= stop; t += 1e4, i++) {
          const m = (t - start) / MIN, wave = kind === 'track' && m > 14 && m < mins - 8 ? int(m) % 5 < 3 ? 0.17 : -0.12 : 0, e = clamp(k + wave + r(-0.02, 0.02), 0.3, 0.98) * Math.min(1, 0.72 + m / 12), a = i / 45, q = { t, hr: int(rest + e * (194 - rest)) };
          if (KINDS[kind].running) { dist += (246 + 14 * prog) * e / 6; Object.assign(q, { m: dist, lat: -34.5705 + 0.0062 * Math.sin(a), lon: -58.4118 + 0.0085 * Math.cos(a) * (1 + 0.2 * Math.sin(3 * a)), alt: 12 }); }
          w.points.push(q);
        }
        w.meters = dist; w.rpe = { track: 8, strength: 6 }[kind] ?? (k > 0.7 ? 7 : 4); h.workouts.push(heartStats(w)); win = { start, stop, k };
      }
    }
    const next = day(d, 1);
    for (let t = d; t < next && t <= now; t += 5 * MIN) {
      const m = (t - d) / MIN, hour = m / 60, sleeping = (t >= n.start && t < end) || t >= next - 55 * MIN;
      let hr = win && t >= win.start && t <= win.stop ? rest + win.k * (194 - rest) : sleeping ? rest + 4 + 4 * Math.abs(Math.sin(hour * 1.1)) + r(-1.5, 1.5) - (hour > 3 && hour < 5 ? 3 : 0) : rest + 20 + 7 * Math.sin(hour * 0.9) + r(-4, 6);
      if (win && t > win.stop && t - win.stop < 40 * MIN) hr += 22 * (1 - (t - win.stop) / (40 * MIN));
      h.hr.push({ t, v: Math.round(hr) });
      if (m % 30 === 0) {
        h.stress.push({ t, v: Math.max(5, Math.round(sleeping ? 17 + (sick ? 16 : 0) + r(-4, 5) : 36 + 15 * Math.sin((hour - 9) / 2.4) + r(-7, 8))) });
        if (sleeping || int(hour) % 3 === 0) h.hrv.push({ t, v: Math.round(sleeping ? hrv + r(-6, 6) : hrv * 0.72 + r(-4, 4)) });
      }
      if (m % 60 === 0) { const o = (sick && sleeping ? 94.5 : 97) + r(-0.6, 1.4); h.spo2.push({ t, v: Math.round(o) }); h.spo2min.push({ t, v: Math.round(o - r(0.6, 2)) }); }
      if (m % 15 === 0 && !sleeping) { const run = win && t >= win.start && t < win.stop && win.k > 0.5, x = run ? 2450 : Math.max(0, r(-120, 320)); h.steps.push({ t, steps: int(x), kcal: int(x * 0.04), meters: int(x * (run ? 1.05 : 0.72)) }); }
    }
    h.checkIns.push({ day: d, energy: sick ? 2 : taper ? 5 : 3, soreness: taper ? 1 : 3, mood: taper ? 5 : 4, symptoms: false, alcohol: false, periodStart: false });
  }
  const mark = (ago, event, value) => h.marks.push({ id: `m${ago}${event}`, date: day(now, -ago) + 18 * HOUR, event, value });
  mark(100, '1500 m', 288.4); mark(100, '800 m', 137.8); mark(72, '1500 m', 285.9); if (scenario === 'peak') mark(9, '1500 m', 281.2);
  h.competition = { name: 'Nacional', date: day(now, scenario === 'peak' ? 6 : 24) }; h.bandBattery = 64;
  return h;
}
