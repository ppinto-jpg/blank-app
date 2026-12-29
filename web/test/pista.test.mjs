import test from 'node:test';
import assert from 'node:assert/strict';
import { packet, crc16, richFrame, ask, parse, parseEvent, isComplete, RichAssembler, parseHeartRate, rmssd } from '../js/protocol.js';
import { analyze, detectWorkouts, tcx, emptyHistory, workoutLoad } from '../js/engine.js';
import { defaultProfile, nightEnd, asleep, newWorkout } from '../js/model.js';
import { Store } from '../js/store.js';
import { Recorder } from '../js/recorder.js';
import { demoHistory } from '../js/demo.js';
import { day, MIN, HOUR, DAY, parseMark } from '../js/util.js';

const NOW = new Date(2026, 11, 28, 10).getTime(), hex = s => s.split(' ').map(x => parseInt(x, 16)), mid = day(NOW), eq = assert.deepEqual;
const memory = () => { const m = new Map(); return { m, all: async () => [...m], put: async (k, v) => m.set(k, structuredClone(v)), clear: async () => m.clear(), putAll: async e => e.forEach(([k, v]) => m.set(k, structuredClone(v))) }; };

test('tramas salientes', () => {
  eq(ask.sport(true), hex('77 01 01 00 00 00 00 00 00 00 00 00 00 00 00 79'));
  eq(ask.setTime(NOW).slice(0, 8), [1, 0x26, 0x12, 0x28, 0x10, 0, 0, 1]);
  assert.equal(crc16([...'123456789'].map(c => c.charCodeAt(0))), 0x4b37);
  eq(richFrame(0x30), [0xbc, 0x30, 0, 0, 0xff, 0xff]);
  const p = ask.hr(NOW), t = p[1] + p[2] * 256 + p[3] * 65536 + p[4] * 2 ** 24;
  assert.equal(t, Date.UTC(2026, 11, 28) / 1000, 'medianoche local codificada como UTC');
});
test('eventos en vivo', () => {
  eq(parseEvent(hex('73 12 00 00 19 00 03 84 00 00 14 00 00 00 00 39')), { type: 'totals', steps: 25, meters: 20 });
  eq(parseEvent(packet(0x69, [1, 0, 72])), { type: 'value', metric: 'hr', v: 72 });
  eq(parseEvent(packet(0x69, [1, 0, 0])), { type: 'searching', metric: 'hr' }); eq(parseEvent(packet(0x69, [6, 0, 72])), { type: 'value', metric: 'hr', v: 72 });
  eq(parseEvent(packet(0x69, [1, 2, 0])), { type: 'ended', metric: 'hr' });
  eq(parseEvent(packet(0x69, [2, 0, 70, 117, 73])), { type: 'value', metric: 'pressure', v: 117, v2: 73 });
  eq(parseEvent(packet(0x73, [7])), { type: 'sportEnded' });
  eq(parseEvent(packet(0x78, [1, 1, 0, 0x3d, 0x6f])), { type: 'value', metric: 'hr', v: 111 });
  const bad = packet(0x69, [1, 0, 72]); bad[15] ^= 1; assert.equal(parseEvent(bad), null);
});
test('historiales', () => {
  const f = [packet(21, [0, 24, 5]), packet(21, [1, 0, 0, 0, 0, 60, 61, 0, 0, 0, 0, 0, 0, 68]), packet(21, [2, 70])];
  eq(parse.hr(f, NOW).map(s => [(s.t - mid) / MIN, s.v]), [[0, 60], [5, 61], [40, 68], [45, 70]]);
  const sub = [4, ...Array(13).fill(0)]; sub[5] = 45;
  eq(parse.slots([packet(55, [0, 5, 30]), packet(55, sub)], NOW), [{ t: mid + 21 * HOUR, v: 45 }]);
  // Ayer: el 1 del primer paquete es el número de día, no una medición a las 00:00.
  eq(parse.slots([packet(57, [0, 5, 30]), packet(57, [1, 1, 60, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 52]), packet(57, [2, 53])], NOW - DAY).map(s => [(s.t - day(NOW, -1)) / MIN, s.v]), [[0, 60], [330, 52], [360, 53]]);
  eq(parse.auto([packet(22, [1, 1, 5])]), { on: true, every: 5 }); eq(parse.auto([packet(54, [1, 2])]), { on: false, every: null }); assert.equal(parse.auto([packet(22, [2, 1])]), null);
  eq(parse.slots([packet(55, [0xff])], NOW), []);
  eq(parse.steps([packet(67, [0x26, 0x12, 0x28, 34, 0, 1, 20, 0, 0x2c, 1, 0xc8, 0])]), [{ t: mid + 8.5 * HOUR, steps: 300, kcal: 20, meters: 200 }]);
  assert(isComplete([packet(67, [0x26, 0x12, 0x28, 34, 0, 1])])); assert(!isComplete([packet(21, [0, 24, 5])]));
});
test('sueño que cruza medianoche y SpO₂', () => {
  const n = parse.sleep([2, 0, 12, 0x78, 5, 20, 0, 2, 30, 3, 20, 5, 10, 1, 8, 41, 0, 101, 0, 2, 40, 4, 20], NOW);
  assert.equal(n.length, 2); assert.equal(n[0].start, mid - 40 * MIN); assert.equal(nightEnd(n[0]), mid + 20 * MIN); assert.equal(asleep(n[1]), 60); assert.equal(n[1].day, day(NOW, -1));
  eq(parse.sleep([5, 0, 1, 0, 0, 200, 0, 2], NOW), []);
  const neg = parse.sleep([1, 0, 8, 0xd8, 0xff, 20, 0, 2, 60], NOW)[0]; assert.equal(neg.start, mid - 40 * MIN, 'inicio negativo = antes de medianoche'); assert.equal(asleep(neg), 60);
  const nap = parse.sleep([2, 0, 8, 0x84, 3, 0xa2, 3, 2, 30, 0, 8, 60, 0, 240, 0, 2, 180], NOW); assert.equal(nap.length, 1); assert.equal(asleep(nap[0]), 180, 'la siesta no pisa la noche');
  const o = parse.spo2([0, 95, 99, 0, 0, 93, 97], NOW); eq(o.max.map(s => s.v), [99, 97]); eq(o.min.map(s => s.v), [95, 93]);
});
test('rearmado con basura y tramas partidas', () => {
  const a = new RichAssembler(), f = richFrame(0x2a, [0, 95, 0xbc, 99]);
  eq(a.feed([0x11, 0xbc, 1, 1, 0, 0, 0, 7, ...f.slice(0, 5)]), []);
  const r = a.feed([...f.slice(5), ...f]); assert.equal(r.length, 2); eq(r[0].body, [0, 95, 0xbc, 99]);
});
test('banda de pecho', () => {
  eq(parseHeartRate([0x10, 60, 0, 4]).rr, [1000]); assert.equal(parseHeartRate([1, 0x2c, 1]).hr, 300); assert.equal(parseHeartRate([1, 5]), null);
  assert(Math.abs(rmssd(Array.from({ length: 40 }, (_, i) => i % 2 ? 1050 : 1000)) - 50) < 0.01);
});

test('escenarios completos', () => {
  const peak = analyze(demoHistory(NOW, 'peak')), build = analyze(demoHistory(NOW + 11 * HOUR, 'build')), ill = analyze(demoHistory(NOW, 'ill'));
  assert.equal(peak.performance.status, 'peaking'); assert(peak.performance.score > 60); assert(peak.vo2.value > 42 && peak.vo2.value < 65); assert(peak.readiness.score > 60);
  assert(['none', 'watch'].includes(peak.illness.level)); assert.notEqual(build.illness.level, 'alert');
  assert.equal(ill.illness.level, 'alert'); assert(ill.illness.signs.length >= 3); assert(ill.readiness.score < peak.readiness.score - 20);
});
test('sin datos o con pocos, no rompe ni inventa', () => {
  const r = analyze(emptyHistory(defaultProfile(), NOW)); assert.equal(r.readiness, null); assert.equal(r.sleep, null); assert.equal(r.illness.level, 'unknown');
  for (const d of [1, 3, 10]) { const j = JSON.stringify(analyze(demoHistory(NOW, 'peak', d))); assert(!j.includes('NaN')); }
});
test('batería corporal: no inventa lo que no se midió', () => {
  const run = f => { const h = demoHistory(NOW + 8 * HOUR, 'peak', 12); f?.(h); return analyze(h).battery; }, full = run(), at = (b, h) => b.find(s => s.t >= mid + h * HOUR)?.v;
  assert(at(full, 7) > 80, 'a la mañana, cargada'); assert(at(full, 17) < at(full, 8) - 8, 'baja durante el día'); assert(full.every(s => s.v >= 5 && s.v <= 100));
  const cut = h => { for (const k of ['hr', 'stress']) h[k] = h[k].filter(s => s.t < mid + 9 * HOUR || s.t > mid + 13 * HOUR); }, gap = run(cut);
  assert(!gap.some(s => s.t > mid + 10.1 * HOUR && s.t < mid + 13 * HOUR), 'sin mediciones no hay valor'); assert(Math.abs(at(gap, 13.1) - at(gap, 9.9)) < 2, 'ni se gasta sola');
  const noSleep = run(h => { h.nights = []; }); assert(at(noSleep, 7) > 70, 'si no llega el sueño, usa el pulso nocturno');
  assert.equal(run(h => { h.nights = []; for (const k of ['hr', 'stress']) h[k] = h[k].filter(s => s.t > mid + 9 * HOUR); }).length, 0, 'sin ninguna noche no muestra nada');
});
test('corrige lo guardado media hora tarde, una sola vez', async () => {
  const db = memory(), D = day(NOW, -1); db.m.set(`hrv:${D}`, [{ t: D, v: 1 }, { t: D + 30 * MIN, v: 60 }, { t: D + 90 * MIN, v: 55 }]); db.m.set(`hr:${D}`, [{ t: D, v: 50 }]);
  for (let i = 0; i < 2; i++) { const s = await new Store(db).load(); eq(s.series('hrv'), [{ t: D, v: 60 }, { t: D + 60 * MIN, v: 55 }]); eq(s.series('hr'), [{ t: D, v: 50 }]); }
});
test('esfuerzo percibido y marcas', () => {
  const w = newWorkout({ id: 'a', kind: 'strength', start: NOW - HOUR, end: NOW }); assert(workoutLoad({ ...w, rpe: 9 }, defaultProfile(), 52) > workoutLoad({ ...w, rpe: 3 }, defaultProfile(), 52));
  assert.equal(parseMark('4:41,2'), 281.2); assert.equal(parseMark('12,34'), 12.34); assert.equal(parseMark('hola'), null);
});

const session = (level, mins, steps) => { const s = mid + 7 * HOUR; return { hr: Array.from({ length: 36 }, (_, i) => ({ t: s + i * 5 * MIN, v: i >= 6 && i < 6 + mins / 5 ? level : 68 })), steps: Array.from({ length: 12 }, (_, i) => { const on = i >= 2 && i < 2 + mins / 15; return { t: s + i * 15 * MIN, steps: on ? steps : 40, kcal: 0, meters: on ? steps : 30 }; }), existing: [], profile: defaultProfile(), rest: 52, now: NOW }; };
test('detecta una corrida una sola vez', () => {
  const x = session(155, 45, 2500), w = detectWorkouts(x); assert.equal(w.length, 1); assert.equal(w[0].kind, 'run'); assert(w[0].pending); assert(Math.abs(w[0].meters - 7500) < 700);
  eq(detectWorkouts({ ...x, existing: w }), []); eq(detectWorkouts({ ...x, ignored: [[w[0].start, w[0].end]] }), []);
});
test('entrenamiento avisado por la pulsera', () => { const x = session(108, 30, 300); eq(detectWorkouts(x), []); const w = detectWorkouts({ ...x, bandEnded: [x.hr[12].t] }); assert.equal(w[0].source, 'band'); assert(!w[0].pending); });

test('guardar, recargar, copiar y restaurar', async () => {
  const db = memory(), s = await new Store(db).load(); s.saveSeries('hr', [{ t: NOW, v: 60 }, { t: NOW - DAY, v: 55 }]); s.saveSeries('hr', [{ t: NOW, v: 61 }]); s.set('account', 'x');
  const w = s.saveWorkout(newWorkout({ id: 'w', kind: 'run', start: NOW - HOUR, end: NOW })); s.saveNight({ day: mid, start: mid, segments: [{ stage: 'deep', minutes: 9 }] });
  const r = await new Store(db).load(); eq(r.series('hr').map(x => x.v), [55, 61]); assert.equal(r.lastSample, NOW); assert.equal(r.data.workouts.length, 1); assert.equal(r.settings.account, 'x');
  const other = await new Store(memory()).load(); other.saveSeries('hr', [{ t: 5, v: 99 }]); await other.restore(r.backup()); eq(other.series('hr'), r.series('hr')); eq(other.data, r.data);
  await assert.rejects(other.restore('{"a":1}')); await assert.rejects(other.restore('hola')); assert.equal(other.data.workouts.length, 1, 'una copia inválida no borra nada');
  r.deleteWorkout(w); eq(r.data.ignored, [[w.start, w.end]]); assert.equal((await new Store(db).load()).data.workouts.length, 0);
});
test('completa con la pulsera el pulso que se cortó al bloquear el teléfono', async () => {
  const s = new Store(null), a = Date.now() - HOUR, pts = Array.from({ length: 60 }, (_, i) => ({ t: a + i * 1e4, hr: 140 }));
  s.saveSeries('hr', Array.from({ length: 12 }, (_, i) => ({ t: a + i * 5 * MIN, v: 160 }))); s.saveWorkout(newWorkout({ id: 'w', kind: 'run', start: a, end: a + 40 * MIN, points: pts, avgHR: 140 }));
  s.fillGaps(); const w = s.data.workouts[0], n = w.points.length; assert(w.filled); assert(n > 63 && n < 68); assert.equal(w.maxHR, 160); s.fillGaps(); assert(s.data.workouts[0].points.length === n, 'no duplica');
});
test('grabador: pausa, saltos de GPS y vueltas', () => {
  const r = new Recorder(), p = (s, m, accuracy = 5) => r.position({ t: NOW + s * 1000, lat: -34.5 + m / 111194.9, lon: -58.4, alt: 10, accuracy }, NOW + s * 1000); r.start('run', NOW);
  for (let s = 0; s <= 100; s += 2) { r.heart(150, NOW + s * 1000); p(s, s * 4); }
  p(101, 5000); p(102, 408, 90); assert(Math.abs(r.w.meters - 400) < 1, `${r.w.meters}`);
  r.lap(NOW + 100e3); r.pause(NOW + 100e3); p(150, 600); r.resume(NOW + 200e3); p(200, 700); p(202, 708); assert(Math.abs(r.w.meters - 408) < 1, 'la pausa no suma distancia'); assert.equal(r.elapsed(NOW + 202e3), 102);
  const w = r.finish(NOW + 202e3); assert.equal(w.active, 102); assert.equal(w.avgHR, 150); assert.equal(w.laps.length, 1); assert.equal(r.phase, 'idle'); assert(w.points.every((x, i, a) => !i || x.t >= a[i - 1].t));
});
test('TCX con vueltas', () => {
  const w = newWorkout({ id: 'x', kind: 'run', start: NOW, end: NOW + 600e3, meters: 2000, laps: [NOW + 300e3], points: Array.from({ length: 61 }, (_, i) => ({ t: NOW + i * 1e4, hr: 150, lat: -34.5, lon: -58.4, m: i * 33 })) }), x = tcx(w, 120), n = k => x.split(k).length - 1;
  assert.equal(n('<Lap '), 2); assert.equal(n('<Trackpoint>'), 61); for (const k of ['Lap', 'Track', 'Trackpoint', 'Activity', 'Activities', 'TrainingCenterDatabase']) assert.equal(n(`</${k}>`), x.match(new RegExp(`<${k}[ >]`, 'g')).length, k);
});

test('series por distancia: cuenta, repetición, pausa y recuperación', async () => {
  const { Coach } = await import('../js/coach.js'), c = new Coach({ plan: { reps: 2, by: 'm', work: 400, rest: 70 } }), said = [];
  const run = (a, b, hr) => { for (let e = a; e <= b; e++) said.push(...c.tick(e, { hr: hr(e), meters: e * 5, gps: true, zone: 3 })); };
  assert.equal(c.phase, 'ready'); c.tap(100); assert.equal(c.phase, 'count');
  run(101, 105, () => 120); assert.equal(c.phase, 'work'); assert.deepEqual(said, ['3', '2', '1', 'Ya']);
  run(106, 176, () => 180); said.push(...c.tap(177, { hr: 181 })); assert.equal(c.phase, 'rest'); assert.equal(said.at(-1), '1 minuto 12. Pausa de 1 minuto 10');
  run(178, 247, e => 181 - (e - 177) * .5); assert.equal(c.phase, 'work'); assert.equal(c.rep, 2); assert.equal(said.at(-1), 'Última. Ya');
  run(248, 316, () => 183); said.push(...c.tap(317, {})); assert.equal(c.phase, 'done'); assert.match(said.at(-1), /mejor 1 minuto 10/);
  assert.equal(c.results[0].secs, 72); assert.equal(c.results[0].hr, 180); assert.ok(c.results[0].drop >= 28 && c.results[0].drop <= 31, String(c.results[0].drop)); assert.equal(c.results[0].meters, 400);
});
test('series por tiempo cortan solas; zona y kilómetros avisan sin insistir', async () => {
  const { Coach } = await import('../js/coach.js'), c = new Coach({ plan: { reps: 3, by: 's', work: 30, rest: 15 } }); c.tap(0);
  for (let e = 1; e < 200; e++) c.tick(e, { hr: 150 }); assert.equal(c.phase, 'done'); assert.deepEqual(c.results.map(r => r.secs), [30, 30, 30]);
  const z = new Coach({ zone: 2 }), said = []; for (let e = 0; e <= 700; e++) said.push(...z.tick(e, { hr: 170, zone: 4, meters: e * 3, gps: true }));
  assert.equal(said.filter(s => /Aflojá/.test(s)).length, 16); assert.deepEqual(said.filter(s => /Kilómetro/.test(s)), ['Kilómetro 1. 5 minutos 34. Pulso 170, zona 4.', 'Kilómetro 2. 5 minutos 33. Pulso 170, zona 4.']);
});

test('después de medianoche se sigue mostrando la última noche', async () => {
  const { demoHistory } = await import('../js/demo.js'), { analyze } = await import('../js/engine.js'), now = new Date(2026, 11, 29, 2, 45).getTime(), r = analyze(demoHistory(now, 'peak'));
  assert.equal(r.sleep, null); assert.equal(r.readiness, null); assert.equal(r.sleepShown.night.day, new Date(2026, 11, 28).getTime());
});
