import { day, daysBetween, num, signed, hm, clock, time, date, parseMark, clamp, sum, mean, round, uid, DAY } from './util.js';
import { DISCIPLINES, KINDS, STAGES, EVENTS, isTimed, markRatio, inBed, asleep, stageMinutes, timeline, nightEnd, minutes, pace } from './model.js';
import { analyze, STATUS, ILLNESS, STRESS, stressBand, timeInZones, workoutLoad, kcal, tcx, detectWorkouts } from './engine.js';
import { Store, openDB, SERIES } from './store.js';
import { Band } from './band.js';
import { Recorder } from './recorder.js';
import { demoHistory } from './demo.js';
import { chart, hypnogram, route, enableTips, clearCharts } from './charts.js';

const $ = s => document.querySelector(s), esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const params = new URLSearchParams(location.search), demo = params.get('demo');
let store, report, tab = params.get('tab') ?? 'hoy', range = 30, metric = null, pendingEnds = [], dirty = false;

const band = new Band((event, x) => {
  if (event === 'change') { paintStatus(); paintLive(); }
  if (event === 'hr') { recorder.heart(x); paintLive(); }
  if (event === 'ready') { if (tab === 'vivo' || recorder.phase !== 'idle') band.startLive(); if (recorder.phase === 'idle') sync(); }
  if (event === 'sportEnded' && recorder.phase === 'idle') { pendingEnds.push(x); sync(); setTimeout(sync, 36e4); }
}, () => store?.settings.account || 'pista');
const recorder = new Recorder(w => store?.set('draft', w));

// ───────────── Piezas ─────────────

const card = (title, body, note = '', cls = '') => `<section class="card ${cls}">${title || note ? `<div>${title ? `<h2>${title}</h2>` : ''}${note ? `<p class="soft small">${note}</p>` : ''}</div>` : ''}${body}</section>`;
const stat = (label, value, unit = '', detail = '', act = '') => `<${act ? `button data-act="${act}"` : 'div'} class="stat"><span>${label}</span><b>${value}</b>${unit ? `<i>${unit}</i>` : ''}${detail ? `<small>${detail}</small>` : ''}</${act ? 'button' : 'div'}>`;
const zoneColor = i => i ? `color-mix(in srgb, var(--track) ${[25, 42, 60, 80, 100][i - 1]}%, var(--card))` : 'var(--lane)';
const TONE = { good: ['var(--grass)', 'M5 13l4 4L19 7'], info: ['var(--sky)', 'M12 11v6M12 7v.5'], warning: ['var(--gold)', 'M12 7v6M12 16.5v.5'], alert: ['var(--track)', 'M12 6v8M12 17.5v.5'] };
const icon = s => `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" style="fill:${TONE[s][0]}"/><path d="${TONE[s][1]}" style="fill:none;stroke:var(--card);stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round"/></svg>`;
const insight = i => `<div class="insight">${icon(i.severity)}<b>${esc(i.title)}</b><span class="soft">${esc(i.evidence)}</span><span>${esc(i.action)}</span></div>`;
const component = (c, baseline) => {
  const a = Math.min(c.score, 50), w = Math.abs(c.score - 50), fill = baseline ? `left:${a}%;width:${Math.max(w, 1.5)}%;background:var(--${c.score >= 50 ? 'grass' : 'track'})` : `left:0;width:${Math.max(c.score, 2)}%;background:var(--sky)`;
  return `<div><div class="row small"><b>${esc(c.name)}</b><span class="soft">${esc(c.detail)}</span></div><div class="bar"><i style="${fill}"></i>${baseline ? '<u></u>' : ''}</div></div>`;
};
const empty = (title, text) => card(title, `<p class="soft">${text}</p>`);
const header = (title, right = '') => `<header><h1>${title}</h1>${right}</header>`;
const zoneList = (zones, mins) => [...zones].reverse().map(z => `<div class="zone"><i style="background:${zoneColor(z.id)}"></i><div class="small"><b>Z${z.id} ${z.name}</b><div class="soft tiny">${mins ? `${z.low}–${z.high} lpm` : z.purpose}</div></div><span class="nums">${mins ? `${hm(mins[z.id])} · ${round(mins[z.id] / Math.max(sum(mins), .1) * 100)} %` : `${z.low}–${z.high}`}</span></div>`).join('');

function oval(lanes, center) {
  const w = 15, gap = 5; let s = '';
  lanes.forEach(([, v, color], i) => {
    const o = w / 2 + i * (w + gap), k = 100 - o, x = 324 - o, d = `M162 ${200 - o}H${x - k}A${k} ${k} 0 0 0 ${x - k} ${o}H${o + k}A${k} ${k} 0 0 0 ${o + k} ${200 - o}Z`;
    s += `<path d="${d}" style="fill:none;stroke:var(--lane);stroke-width:${w}"/>${v > 0 ? `<path d="${d}" pathLength="100" stroke-dasharray="${clamp(v, 0, 100)} 200" style="fill:none;stroke:${color};stroke-width:${w};stroke-linecap:round"/>` : ''}`;
  });
  return `<div class="oval"><svg viewBox="0 0 324 200" role="img" aria-label="${lanes.map(l => `${l[0]} ${l[1] ?? 'sin datos'}`).join(', ')}">${s}</svg><div>${center}</div></div><div class="keys">${lanes.map(l => `<span><i class="dot" style="background:${l[2]}"></i>${l[0]} <b class="nums">${l[1] ?? '–'}</b></span>`).join('')}</div>`;
}

// ───────────── Hoy ─────────────

const METRIC = {
  restingHR: ['Pulso en reposo', 'lpm', 'La media hora más baja mientras dormís. Baja con el fitness; sube con fatiga, calor, alcohol o enfermedad.'],
  hrv: ['HRV nocturna', 'ms', 'Variación entre latidos. Compará siempre contra vos misma: más alta que tu normal suele indicar buena recuperación.'],
  spo2: ['SpO₂ nocturna', '%', 'Oxígeno en sangre. Lo habitual es 95–100 %. Una lectura baja aislada suele ser la pulsera floja.'],
  stress: ['Estrés', '', 'Lo calcula la pulsera a partir de la HRV. Menos de 30 es calma; más de 60, activación.'],
  steps: ['Pasos', '', 'Total del día.'], activeKcal: ['Calorías activas', 'kcal', 'Estimadas con tu pulso, peso, edad y sexo durante la actividad intensa.'],
};
function viewToday() {
  if (metric) return viewMetric();
  const r = report, t = r.today, bat = r.battery.at(-1)?.v, p = store.profile, old = daysBetween(store.settings.lastSync ?? 0, Date.now()), k = store.settings.lastBackup ?? store.settings.since ?? Date.now();
  let h = header(p.name ? `Hola, ${esc(p.name)}` : 'Hoy', '<button class="button slim" data-act="settings" aria-label="Ajustes">Ajustes</button>') + '<div id="status"></div>';
  h += card('', oval([['Preparación', r.readiness?.score, 'var(--track)'], ['Sueño', r.sleep?.score, 'var(--sky)'], ['Batería', bat == null ? null : round(bat), 'var(--grass)']], `<span class="big">${r.readiness?.score ?? '–'}</span><span class="soft small">preparación</span>`)
    + (r.readiness ? `<div><p class="mid">${r.readiness.title}</p><p class="soft">${r.readiness.advice}</p></div><details><summary>De dónde sale</summary><div>${r.readiness.components.map(c => component(c)).join('')}</div></details>` : '<p class="soft">Dormí con la pulsera puesta y mañana vas a tener tu primera preparación.</p>'));
  const ill = r.illness;
  if (ill.level === 'alert' || ill.level === 'watch') h += card('', `<div class="insight">${icon(ill.level === 'alert' ? 'alert' : 'warning')}<b class="mid">${ILLNESS[ill.level]}</b><span>${ill.signs.map(esc).join('<br>')}</span><span class="soft">${ill.context.map(esc).join(' ')}</span></div><p><b>${ill.level === 'alert' ? 'Hoy no entrenes fuerte: líquidos, comida y a dormir temprano. Con fiebre, dolor de pecho o falta de aire, consultá.' : 'Bajá la intensidad hoy. Si mañana sigue igual, descansá.'}</b></p>`, '', ill.level === 'alert' ? 'alert' : 'warn');
  if (!store.data.checkIns.some(c => c.day === day(Date.now()))) h += card('', '<div class="row"><div><h2>¿Cómo amaneciste?</h2><p class="soft small">10 segundos. Afina la preparación y el aviso de enfermedad.</p></div><button class="button slim" data-act="checkin">Anotar</button></div>');
  const list = r.insights.filter(i => i.id !== 'ill'); if (list.length) h += card('Para tener en cuenta', list.map(insight).join('<hr>'));
  if (!demo && Date.now() - k > 14 * DAY && store.lastSample) h += card('', '<div class="row"><div><h2>Guardá una copia</h2><p class="soft small">Tus datos viven sólo en este teléfono.</p></div><button class="button slim" data-act="backup">Guardar</button></div>');
  h += card('Mediciones', `<div class="grid">${stat('Pulso en reposo', num(t.restingHR), 'lpm', r.rhrDeviation && `normal ${num(r.rhrDeviation.baseline)}`, 'metric:restingHR')}${stat('HRV nocturna', num(t.hrv), 'ms', r.hrvDeviation && `normal ${num(r.hrvDeviation.baseline)}`, 'metric:hrv')}${stat('SpO₂ nocturna', num(t.spo2), '%', t.spo2Low && `mínima ${num(t.spo2Low)} %`, 'metric:spo2')}${stat('Estrés', num(t.stress), '', t.stress != null && STRESS[stressBand(t.stress)], 'metric:stress')}${stat('Pasos', Math.max(t.steps, band.stepsToday ?? 0).toLocaleString('es-AR'), '', `${num(t.meters / 1000, 1)} km`, 'metric:steps')}${stat('Calorías activas', num(t.activeKcal), 'kcal', `${num(t.activeMinutes)} min intensos`, 'metric:activeKcal')}</div>`, 'Tocá una para ver la evolución.');
  if (r.battery.length > 6) h += card('Batería corporal', chart({ label: 'Batería corporal de hoy', y: [0, 100], yTicks: [0, 50, 100], height: 130, layers: [{ type: 'line', pts: r.battery, color: 'var(--grass)', fill: true }] }) + `<div class="grid three">${stat('Ahora', num(bat))}${stat('Máxima', num(Math.max(...r.battery.map(b => b.v))))}${stat('Mínima', num(Math.min(...r.battery.map(b => b.v))))}</div>`, 'Se carga durmiendo y en calma; se gasta con esfuerzo y estrés.');
  const s = r.stressToday, C = ['var(--sky)', 'var(--grass)', 'var(--gold)', 'var(--track)'];
  if (s.length) h += card('Estrés de hoy', chart({ label: 'Estrés de hoy', y: [0, 100], yTicks: [0, 30, 60, 80], height: 130, layers: [{ type: 'bars', pts: s, color: v => C[stressBand(v)], width: 5 }] }) + `<div class="keys">${STRESS.map((n, i) => `<span><i class="dot" style="background:${C[i]}"></i>${n} <b>${round(s.filter(x => stressBand(x.v) === i).length / s.length * 100)} %</b></span>`).join('')}</div>`, `Promedio ${num(mean(s.map(x => x.v)))} · un valor cada media hora`);
  if (r.cycle) h += card('Ciclo', `<div class="grid">${stat('Día', r.cycle.day)}${stat('Fase', r.cycle.phase ?? '–')}</div>`);
  return h + `<p class="soft tiny">Pista orienta tu entrenamiento. No es un dispositivo médico ni reemplaza una consulta.</p>`;
}
function viewMetric() {
  const [name, unit, help] = METRIC[metric], total = metric === 'steps' || metric === 'activeKcal', pts = report.days.slice(-range).filter(d => d[metric] != null && (!total || d[metric] > 0)).map(d => ({ t: d.day, v: d[metric] })), v = pts.map(p => p.v);
  return header(name, '<button class="button slim" data-act="back">Volver</button>') + `<div class="seg">${[7, 30, 90].map(n => `<label><input type="radio" name="range" data-act="range:${n}" ${n === range ? 'checked' : ''}><span>${n} días</span></label>`).join('')}</div>`
    + (pts.length < 2 ? empty('Todavía hay pocos datos', 'Usá la pulsera unos días, también de noche.') : card('', `<div class="grid three">${stat('Último', num(v.at(-1)), unit)}${stat('Promedio', num(mean(v)))}${stat('Rango', `${num(Math.min(...v))}–${num(Math.max(...v))}`)}</div>` + chart({ label: name, days: true, height: 220, unit: unit && ` ${unit}`, ...(total && { y: [0, Math.max(...v) * 1.08] }), layers: [{ type: total ? 'bars' : 'line', pts, color: 'var(--sky)', gap: 4 * DAY }, { type: 'rule', y: mean(v), name: 'promedio' }] }))) + card('', `<p>${help}</p>`);
}

// ───────────── En vivo ─────────────

function pulseCard() {
  const hr = band.hr, z = hr && report.zones.findLast(z => hr >= z.low), tr = band.trace, v = tr.map(x => x.v), lo = Math.min(...v) - 8, hi = Math.max(...v) + 8;
  const hint = band.link !== 'connected' && !band.strap?.on ? 'Conectá la pulsera para ver tu pulso.' : band.badContact ? 'No hace buen contacto: ajustala un poco más arriba de la muñeca.' : band.syncing ? 'Primero termino de sincronizar…' : 'Buscando tu pulso…';
  return `<div class="row"><p><span class="big">${hr ?? '–'}</span> <span class="soft">lpm</span></p><p style="text-align:right">${z ? `<b class="mid">Zona ${z.id}</b><br><span class="soft">${z.name}</span>` : hr ? '<span class="soft">Debajo de Z1</span>' : ''}</p></div>${hr ? '' : `<p class="soft">${hint}</p>`}${band.strap?.on && band.strapHRV ? `<p class="soft small">HRV en vivo (banda de pecho): ${num(band.strapHRV)} ms</p>` : ''}`
    + (tr.length > 1 ? chart({ label: 'Pulso de los últimos 5 minutos', y: [lo, hi], height: 160, tip: false, layers: [...report.zones.map(z => ({ type: 'band', lo: z.low, hi: z.high + 1, color: zoneColor(z.id), opacity: .3, name: `Z${z.id}` })), { type: 'line', pts: tr, color: 'var(--track)', gap: 15e3 }] }) : '');
}
function viewLive() {
  if (recorder.phase !== 'idle') return viewRecording();
  const spot = (m, name, unit) => { const l = store.data.spots.findLast(s => s.metric === m); return `<div class="row"><div>${name}${l ? `<div class="soft tiny">${date(l.t)}, ${time(l.t)}</div>` : ''}</div><div class="row">${l ? `<b class="nums">${l.v}${l.v2 ? `/${l.v2}` : ''} ${unit}</b>` : ''}<button class="button slim" data-act="measure:${m}" ${band.link !== 'connected' || band.measuring || band.syncing ? 'disabled' : ''}>${band.measuring === m ? 'Midiendo…' : 'Medir'}</button></div></div>`; };
  return header('En vivo') + `<div id="status"></div><section class="card" id="pulse">${pulseCard()}</section><button class="button main wide" data-act="kinds">Empezar entrenamiento</button>`
    + `<div id="spots">${card('Medir ahora', [spot('spo2', 'Oxígeno', '%'), spot('pressure', 'Presión', 'mmHg'), spot('stress', 'Estrés', '')].join('<hr>') + '<p class="soft tiny">La presión es una estimación óptica: sirve para ver tendencias, no para diagnosticar.</p>', 'Quedate quieta, con la pulsera firme y a un dedo de la muñeca.')}</div>` + card('Tus zonas cardíacas', zoneList(report.zones), 'Calculadas con tu pulso en reposo y tu máximo.');
}
function clockCard() {
  const r = recorder, w = r.w, gps = KINDS[w.kind].gps, now = Date.now();
  return `<p class="big">${clock(r.elapsed(now))}</p>${gps ? `<div class="grid three">${stat('Distancia', num(w.meters / 1000, 2), 'km')}${stat('Ritmo', r.pace ? clock(r.pace) : '–', '/km')}${stat(`Vuelta ${w.laps.length + 1}`, clock(Math.max(0, now - r.lapStart) / 1000), '', `${num(w.meters - r.lapMeters)} m`)}</div>${r.denied ? '<p class="soft small">Sin permiso de ubicación: se graba sólo el pulso.</p>' : r.accuracy == null || r.accuracy > 25 ? '<p class="soft small">Buscando señal GPS…</p>' : ''}` : ''}`;
}
function viewRecording() {
  const run = recorder.phase === 'running';
  return header(KINDS[recorder.w.kind].label) + `<section class="card" id="clock">${clockCard()}</section><section class="card" id="pulse">${pulseCard()}</section><div class="actions"><button class="button" data-act="pause">${run ? 'Pausa' : 'Seguir'}</button><button class="button" data-act="lap" ${run ? '' : 'disabled'}>Vuelta</button><button class="button main" data-act="finish">Terminar</button></div><button class="button wide" data-act="pocket">Modo bolsillo</button><p class="soft small">Antes de guardar el teléfono, tocá Modo bolsillo: pantalla negra y táctil bloqueado, pero todo sigue grabando. Si apretás el botón de bloqueo, iOS frena el GPS y el pulso en vivo.</p>`;
}

// ───────────── Sueño ─────────────

const STAGE_COLOR = { deep: 'var(--deep)', light: 'var(--sky)', rem: 'var(--grass)', awake: 'var(--track)' };
function viewSleep() {
  const r = report, s = r.sleep; let h = header('Sueño');
  if (!s) h += empty('Sin datos de anoche', 'Dormí con la pulsera y abrí la app a la mañana.');
  else {
    const n = s.night, x = [n.start, nightEnd(n)], slept = asleep(n), late = s.minHR && (s.minHR.t - x[0]) / (x[1] - x[0]) > .75;
    h += card('', `<div class="row" style="justify-content:start;gap:16px"><span class="big">${s.score}</span><div><p class="mid">${s.score >= 85 ? 'Muy buena noche' : s.score >= 70 ? 'Buena noche' : s.score >= 55 ? 'Noche regular' : 'Noche floja'}</p><p class="soft">${time(x[0])} a ${time(x[1])}</p></div></div><div class="grid">${stat('Dormiste', hm(slept), '', `necesitabas ${hm(s.needMinutes)}`)}${stat('Deuda de sueño', hm(s.debtMinutes), '', 'últimas 2 semanas')}</div>`);
    h += card('Fases', hypnogram(timeline(n), STAGE_COLOR, STAGES) + [['deep', 'ideal 13–23 %'], ['rem', 'ideal 20–25 %'], ['light', 'ideal 50–60 %'], ['awake', 'ideal menos de 10 %']].map(([k, ideal]) => `<div class="row small"><span><i class="dot" style="background:${STAGE_COLOR[k]}"></i>${STAGES[k]} <span class="soft tiny">${ideal}</span></span><span class="nums">${hm(stageMinutes(n, k))} · ${round(stageMinutes(n, k) / Math.max(k === 'awake' ? inBed(n) : slept, 1) * 100)} %</span></div>`).join(''));
    if (s.hr.length > 6) h += card('Pulso durante la noche', chart({ label: 'Pulso nocturno', x, unit: ' lpm', layers: [{ type: 'line', pts: s.hr, color: 'var(--track)', gap: 12e5 }, { type: 'dot', ...s.minHR, color: 'var(--track)', name: s.minHR.v }] }) + `<div class="grid three">${stat('Promedio', num(s.avgHR), 'lpm')}${stat('Bajó', num(s.dip), '%', 'ideal 10–20 %')}${stat('HRV', num(s.avgHRV), 'ms')}</div>`, late ? 'Tu mínimo llegó cerca del despertar: tardaste en recuperar (cena tarde, alcohol o entrenamiento nocturno).' : `Tu mínimo llegó a las ${time(s.minHR.t)}, con tiempo para recuperar.`);
    if (s.hrv.length > 3) h += card('HRV por media hora', chart({ label: 'HRV nocturna', x, height: 120, unit: ' ms', layers: [{ type: 'line', pts: s.hrv, color: 'var(--sky)' }] }), 'Lo ideal es que suba hacia la madrugada.');
    h += card('Estructura', `<div class="grid">${stat('Eficiencia', num(s.efficiency * 100), '%', 'tiempo en cama durmiendo')}${stat('Ciclos', s.cycles, '', 'lo habitual es 4–6')}${stat('Despertares', s.awakenings, '', `el más largo, ${s.longestAwake} min`)}${stat('Hasta el profundo', s.minutesToDeep ?? '–', 'min')}${stat('Hasta el REM', s.minutesToREM ?? '–', 'min', 'lo habitual es 70–120')}${stat('Profundo temprano', s.deepFirstHalf == null ? '–' : num(s.deepFirstHalf * 100), '%', 'en la primera mitad')}${stat('Oxígeno mínimo', num(s.minSpo2), '%')}${stat('Regularidad', s.irregularity == null ? '–' : `±${num(s.irregularity)}`, 'min', 'variación de horario')}</div>`);
    h += card('Qué sumó y qué restó', s.factors.map(f => component({ name: f.name, detail: `${f.value} · ${round(f.points)} de ${f.maxPoints}`, score: f.points / f.maxPoints * 100 })).join(''));
  }
  const d = r.days.slice(-14).filter(x => x.asleepMinutes != null).map(x => ({ t: x.day, v: x.asleepMinutes / 60 }));
  if (d.length > 1) h += card('Últimas dos semanas', chart({ label: 'Horas dormidas por noche', days: true, digits: 1, unit: ' h', y: [0, Math.max(10, ...d.map(x => x.v))], yTicks: [0, 4, 8], layers: [{ type: 'bars', pts: d, color: 'var(--sky)' }, { type: 'rule', y: store.profile.sleepNeedHours, name: 'objetivo' }] }), 'Horas dormidas por noche.');
  if (r.sleepScores.length > 2) h += card('Puntaje de sueño', chart({ label: 'Puntaje de sueño', days: true, y: [0, 100], yTicks: [0, 50, 100], height: 120, layers: [{ type: 'line', pts: r.sleepScores.slice(-30), color: 'var(--sky)' }] }));
  return h;
}

// ───────────── Rendimiento ─────────────

function viewPerformance() {
  const r = report, p = r.performance, L = r.load.at(-1), [label, why] = STATUS[p.status], v = r.vo2, target = DISCIPLINES[store.profile.discipline], c = store.settings.competition, line = (pts, key) => pts.map(x => ({ t: x.day, v: x[key] }));
  let h = header('Rendimiento') + card('', `<div class="row" style="justify-content:start;gap:16px"><span class="big">${p.score}</span><div><p class="mid">${label}</p><p class="soft">${p.score === 50 ? 'igual a tu baseline' : `${Math.abs(p.score - 50)} puntos ${p.score > 50 ? 'sobre' : 'bajo'} tu baseline`}</p></div></div><p>${why}</p>${r.performanceTrend.length > 3 ? chart({ label: 'Rendimiento de los últimos 90 días', days: true, y: [0, 100], yTicks: [0, 100], layers: [{ type: 'rule', y: 50, name: 'baseline', below: true }, { type: 'line', pts: r.performanceTrend, color: 'var(--track)' }, { type: 'dot', ...r.performanceTrend.at(-1), color: 'var(--track)' }] }) : ''}${p.components.map(x => component(x, true)).join('')}`);
  if (c) {
    const n = daysBetween(Date.now(), c.date), t = r.taper, tip = r.insights.find(i => i.id === 'taper');
    const past = line(r.load.slice(-21), 'formPercent'), next = t ? line(t.projection, 'formPercent') : [], all = [...past, ...next].map(x => x.v);
    h += card(esc(c.name), (t ? chart({ label: 'Forma hasta la competencia', days: true, unit: ' %', y: [Math.min(-10, ...all) - 3, Math.max(target.form[1], ...all) + 5], layers: [{ type: 'band', lo: target.form[0], hi: target.form[1], color: 'var(--grass)', name: 'ideal', left: true }, { type: 'line', pts: past, color: 'var(--sky)', name: 'Hasta hoy' }, { type: 'line', pts: next, color: 'var(--sky)', dash: true, name: 'Con descarga (punteada)' }, { type: 'rule', x: day(c.date), name: 'competencia' }] }) + `<p class="soft tiny">Forma en % de tu fitness; rango ideal para ${target.label.toLowerCase()}.</p>${tip ? insight(tip) : ''}` : n > 1 ? '<p class="soft">Con unas semanas de datos te digo cuándo empezar la puesta a punto.</p>' : '') + '<button class="link" data-act="race">Cambiar competencia</button>', n > 0 ? `Faltan ${n} días` : n === 0 ? 'Es hoy' : 'Ya pasó');
  } else h += card('Tu próxima competencia', '<button class="button" data-act="race">Agregar competencia</button>', 'Cargá la fecha y te calculo cuándo descargar para llegar en pico.');
  const load = r.load.slice(-90);
  if (load.length > 6) h += card('Fitness y fatiga', chart({ label: 'Fitness y fatiga', days: true, height: 180, layers: [{ type: 'line', pts: line(load, 'fatigue'), color: 'var(--track)', w: 1.5, name: 'Fatiga' }, { type: 'line', pts: line(load, 'fitness'), color: 'var(--sky)', w: 3, name: 'Fitness' }] }) + `<div class="grid three">${stat('Fitness', num(L.fitness))}${stat('Fatiga', num(L.fatigue))}${stat('Forma', signed(L.formPercent), '%')}</div><div class="grid">${stat('Fatiga / fitness', num(L.ratio, 2), '', 'cómodo: 0,8 a 1,3')}${stat('Monotonía', num(r.monotony, 1), '', 'ideal: menos de 2')}</div>`, 'Fitness: carga de 6 semanas. Fatiga: de 7 días. Cuando la fatiga cae por debajo, aparece la forma.');
  h += card('VO₂ máx', `<div class="grid">${stat('Estimado', num(v.value, 1), 'ml/kg/min', `entre ${num(v.low)} y ${num(v.high)}`)}${stat('Para tu edad y sexo', v.category)}</div>${r.vo2Trend.length > 2 ? chart({ label: 'VO₂ máx por semana', days: true, digits: 1, height: 110, layers: [{ type: 'line', pts: r.vo2Trend, color: 'var(--grass)' }] }) : ''}<details><summary>Cómo se calcula</summary><div>${v.parts.map(x => `<div class="row small"><span>${x.method}<br><span class="soft tiny">${esc(x.detail)}</span></span><b class="nums">${num(x.value, 1)}</b></div>`).join('')}</div></details>`, v.isPersonal ? 'Estimado con tus carreras, tu pulso y tu perfil.' : 'Por ahora sólo con fórmulas generales. Corré 15 min o más con GPS para personalizarlo.');
  if (r.racePredictions.length) h += card('Tiempos que tu motor permite', r.racePredictions.map(x => `<div class="row"><span>${x.event}</span><b class="nums">${clock(x.seconds)}</b></div>`).join(''), 'Equivalencias de Daniels: suponen que entrenaste la distancia.') + card('Ritmos de entrenamiento', r.paces.map(x => `<div class="row"><span><b>${x.name}</b><br><span class="soft tiny">${x.use}</span></span><span class="nums">${clock(x.fast)}–${clock(x.slow)} /km</span></div>`).join(''));
  if (sum(r.weekZones.slice(1)) > 0) h += card('Zonas de la semana', zoneList(r.zones, r.weekZones));
  const best = {}; for (const m of store.data.marks) if (!best[m.event] || markRatio(m, best[m.event].value) > 1) best[m.event] = m;
  return h + card('Marcas', store.data.marks.slice(-12).reverse().map(m => `<div class="row"><span>${esc(m.event)}${best[m.event] === m ? ' <b style="color:var(--grass)">PB</b>' : ''}<br><span class="soft tiny">${date(m.date)}</span></span><span class="row"><b class="nums">${markText(m)}</b><button class="link small" data-act="delmark:${m.id}" aria-label="Borrar marca">Borrar</button></span></div>`).join('<hr>') + '<button class="button" data-act="mark">Agregar marca</button>', 'Son la medida más honesta de tu rendimiento: pesan en el puntaje.');
}
const markText = m => !isTimed(m) ? `${num(m.value, 2)} m` : m.value < 60 ? num(m.value, 2) : `${clock(Math.floor(m.value + 1e-6))},${Math.floor(m.value * 10 + 1e-6) % 10}`;

// ───────────── Actividades ─────────────

const SOURCE = { app: 'grabado en la app', band: 'desde la pulsera', detected: 'detectado' };
const workoutRow = w => `<button class="workout row" data-act="workout:${w.id}"><span><b>${KINDS[w.kind].label}</b><br><span class="soft small">${date(w.start)} · ${hm(minutes(w))}${w.meters > 200 ? ` · ${num(w.meters / 1000, 2)} km` : ''}</span></span><span class="soft small">${w.exported ? 'Exportado' : w.avgHR ? `${num(w.avgHR)} lpm` : ''}</span></button>`;
function viewActivities() {
  const all = [...store.data.workouts].reverse(), pend = all.filter(w => w.pending), done = all.filter(w => !w.pending);
  return header('Actividades') + (pend.length ? card('¿Entrenaste?', pend.map(w => workoutRow(w) + `<div class="actions"><button class="button main slim" data-act="confirm:${w.id}">Sí, guardar</button><button class="button slim" data-act="deny:${w.id}">No era eso</button></div>`).join('<hr>'), 'Lo deduje de tu pulso y tus pasos.') : '') + (done.length ? card('', done.slice(0, 80).map(workoutRow).join('<hr>')) : empty('Tu primer entrenamiento', 'Empezalo desde En vivo, o entrená con la pulsera puesta: cuando sincronices lo detecto solo.'));
}
function sheetWorkout(w) {
  const r = report, rest = r.restingHR ?? 60, p = store.profile, step = Math.ceil(w.points.length / 300), hr = w.points.filter(x => x.hr != null).filter((_, i) => i % step === 0).map(x => ({ t: x.t, v: x.hr })), cuts = [w.start, ...w.laps, w.end], at = t => w.points.findLast(x => x.t <= t && x.m != null)?.m ?? 0, map = route(w.points);
  sheet(KINDS[w.kind].label, (map ? card('', map) : '') + card('', `<div class="grid three">${stat('Tiempo', clock(w.active))}${w.meters > 200 ? stat('Distancia', num(w.meters / 1000, 2), 'km') : ''}${pace(w) && w.kind !== 'ride' ? stat('Ritmo', clock(pace(w)), '/km') : ''}${w.avgHR ? stat('Pulso medio', num(w.avgHR)) + stat('Pulso máx', num(w.maxHR)) : ''}${stat('Carga', num(workoutLoad(w, p, rest)))}${w.avgHR ? stat('Calorías', num(kcal(w, p))) : ''}</div>${w.filled ? '<p class="soft small">Un tramo del pulso viene de la memoria de la pulsera (un dato cada 5 min).</p>' : ''}`, `${date(w.start)}, ${time(w.start)} · ${SOURCE[w.source]}`)
    + (hr.length > 3 ? card('Pulso', chart({ label: 'Pulso del entrenamiento', unit: ' lpm', layers: [{ type: 'line', pts: hr, color: 'var(--track)', gap: 7e5 }] })) + card('Tiempo en zonas', zoneList(r.zones, timeInZones(w.points, rest, r.maxHR))) : '')
    + (w.laps.length ? card('Vueltas', cuts.slice(1).map((c, i) => `<div class="row"><span class="soft">${i + 1}</span><b class="nums">${clock((c - cuts[i]) / 1000)}</b><span class="nums soft">${num(at(c) - at(cuts[i]))} m</span></div>`).join('')) : '')
    + card('Editar', `<label class="field">Tipo<select data-change="kind:${w.id}">${Object.entries(KINDS).map(([k, x]) => `<option value="${k}" ${k === w.kind ? 'selected' : ''}>${x.label}</option>`).join('')}</select></label><label class="field">Esfuerzo (1–10)<select data-change="rpe:${w.id}"><option value="">Sin dato</option>${Array.from({ length: 10 }, (_, i) => `<option ${w.rpe === i + 1 ? 'selected' : ''}>${i + 1}</option>`).join('')}</select></label>`)
    + card('Strava', `<button class="button main" data-act="export:${w.id}">Exportar archivo</button><a class="link" href="https://www.strava.com/upload/select" target="_blank" rel="noopener">Abrir la página de subida de Strava</a>`, 'Guardá el archivo en Archivos y subilo en Strava. Es gratis.') + `<button class="link danger" data-act="delete:${w.id}">Borrar actividad</button>`);
}

// ───────────── Hojas ─────────────

function sheet(title, body) { document.body.append($('#toast')); $('#sheet').innerHTML = `<div class="sheet"><header><h1>${title}</h1><button class="button slim" data-act="close">Cerrar</button></header>${body}</div>`; if (!$('#sheet').open) $('#sheet').showModal(); $('#sheet').scrollTop = 0; }
const scale = (name, label, a, b, v) => `<fieldset style="border:0;padding:0;margin:0"><legend><b>${label}</b></legend><div class="seg" style="margin-top:7px">${[1, 2, 3, 4, 5].map(i => `<label><input type="radio" name="${name}" value="${i}" ${i === v ? 'checked' : ''}><span>${i}</span></label>`).join('')}</div><div class="row soft tiny"><span>${a}</span><span>${b}</span></div></fieldset>`;
const check = (name, label, on) => `<label class="field">${label}<input type="checkbox" name="${name}" ${on ? 'checked' : ''}></label>`;
const iso = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }, fromIso = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).getTime(); };

const profileFields = (p, blank) => `<label class="field">Nombre<input name="name" value="${esc(p.name)}" autocomplete="given-name"></label>
<label class="field">Sexo (fisiológico)<select name="sex"><option value="female">Mujer</option><option value="male" ${p.sex === 'male' ? 'selected' : ''}>Varón</option></select></label>
<label class="field">Nacimiento<input type="date" name="birth" value="${blank ? '' : iso(p.birth)}" max="${iso(Date.now())}" required></label>
<label class="field">Altura (cm)<input type="number" inputmode="decimal" name="heightCm" min="120" max="220" step="any" value="${blank ? '' : p.heightCm}" required></label>
<label class="field">Peso (kg)<input type="number" inputmode="decimal" name="weightKg" min="30" max="200" step="any" value="${blank ? '' : p.weightKg}" required></label>
<label class="field">Especialidad<select name="discipline">${Object.entries(DISCIPLINES).map(([k, d]) => `<option value="${k}" ${k === p.discipline ? 'selected' : ''}>${d.label}</option>`).join('')}</select></label>`;
const bluefy = '<p>Safari y Chrome de iPhone no permiten usar Bluetooth desde una página. Instalá <b>Bluefy</b> (gratis) y abrí esta misma dirección ahí.</p><a class="button main" href="https://apps.apple.com/app/bluefy-web-ble-browser/id1492822055">Instalar Bluefy</a>';
const guide = `<ol><li>Abrí <b>Atajos</b> → Automatización → <b>+</b>.</li><li>Elegí <b>Alarma</b> → <b>Se detiene</b> y tu alarma de la mañana.</li><li>Marcá <b>Ejecutar inmediatamente</b>.</li><li>Agregá la acción <b>Abrir app</b> y elegí <b>Bluefy</b>.</li></ol><p class="soft small">Dejá Pista abierta como última pestaña en Bluefy. Al apagar la alarma vas a ver tu noche y, si hay señales, el aviso de posible enfermedad.</p>`;

function sheetSettings() {
  const p = store.profile, s = store.settings;
  sheet('Ajustes', card('Pulsera', `<p class="soft">${statusText()}</p><div class="actions">${band.link === 'connected' ? '<button class="button main" data-act="sync">Sincronizar</button><button class="button" data-act="disconnect">Desconectar</button>' : Band.supported ? '<button class="button main" data-act="connect">Conectar</button><button class="button" data-act="connectany">No aparece en la lista</button>' : ''}</div>${Band.supported ? `<button class="link" data-act="strap">${band.strap ? `${esc(band.strap.name)}: ${band.strap.on ? 'conectada' : 'buscando…'}` : 'Conectar una banda de pecho'}</button>` : bluefy}<p class="soft small">La pulsera habla con una sola app a la vez: cerrá QWatch Pro y, si no aparece, quitale el permiso de Bluetooth.</p>`)
    + card('Que se abra sola a la mañana', guide)
    + `<form data-form="profile">${card('Perfil', `${profileFields(p)}<label class="field">Pulso máximo medido<input type="number" inputmode="numeric" name="measuredMaxHR" min="140" max="225" value="${p.measuredMaxHR ?? ''}" placeholder="por edad"></label><label class="field">Horas de sueño que necesitás<input type="number" inputmode="decimal" name="sleepNeedHours" min="6" max="11" step="0.5" value="${p.sleepNeedHours}"></label>${check('tracksCycle', 'Seguir mi ciclo menstrual', p.tracksCycle)}<button class="button main">Guardar perfil</button>`)}</form>`
    + card('Copia de seguridad', `<div class="actions"><button class="button" data-act="backup">Guardar copia</button><label class="button">Restaurar<input type="file" accept=".json,application/json" data-change="restore" hidden></label></div>`, `Tus datos viven sólo en este teléfono. ${s.lastBackup ? `Última copia: ${date(s.lastBackup)}.` : 'Todavía no guardaste ninguna.'}`)
    + `<form data-form="account">${card('Avanzado', `<label class="field">Usuario de QWatch<input name="account" value="${esc(s.account ?? '')}" placeholder="pista" autocapitalize="off" autocorrect="off" maxlength="60"></label><p class="soft small">Si no llegan sueño ni oxígeno, poné la parte de tu mail anterior a la @ de QWatch Pro.</p><div class="actions"><button class="button">Guardar</button><button type="button" class="button" data-act="log">Exportar registro</button></div><p class="soft small">El registro tiene las tramas crudas de la pulsera, que incluyen tus mediciones.</p>`)}</form>`);
}
const SHEETS = {
  checkin: () => sheet('Esta mañana', `<form data-form="checkin">${card('', scale('energy', 'Energía', 'Agotada', 'Con todo', 3) + scale('soreness', 'Dolor muscular', 'Nada', 'Mucho', 2) + scale('mood', 'Ánimo', 'Bajo', 'Muy bueno', 3) + '<hr>' + check('symptoms', 'Síntomas: garganta, congestión, fiebre o malestar') + check('alcohol', 'Alcohol anoche') + (store.profile.tracksCycle ? check('periodStart', 'Hoy empezó el período') : '') + '<button class="button main">Guardar</button>')}</form>`),
  mark: () => sheet('Nueva marca', `<form data-form="mark">${card('', `<label class="field">Prueba<select name="event">${EVENTS.map(e => `<option ${e === '1500 m' ? 'selected' : ''}>${e}</option>`).join('')}</select></label><label class="field">Fecha<input type="date" name="date" value="${iso(Date.now())}" max="${iso(Date.now())}" required></label><label class="field">Resultado<input name="value" placeholder="4:41,2 o 5,48" required autocomplete="off"></label><p class="soft small">Carreras: minutos:segundos,décimas (4:41,2) o sólo segundos (12,34). Saltos y lanzamientos: metros.</p><button class="button main">Guardar</button>`)}</form>`),
  race: () => { const c = store.settings.competition; sheet('Competencia', `<form data-form="race">${card('', `<label class="field">Nombre<input name="name" value="${esc(c?.name)}" placeholder="Nacional"></label><label class="field">Fecha<input type="date" name="date" value="${iso(c?.date ?? Date.now() + 28 * DAY)}" min="${iso(Date.now())}" required></label><button class="button main">Guardar</button>${c ? '<button type="button" class="link danger" data-act="norace">Quitar competencia</button>' : ''}`)}</form>`); },
  kinds: () => sheet('¿Qué vas a hacer?', `<div class="kinds">${Object.entries(KINDS).map(([k, x]) => `<button class="button" data-act="begin:${k}">${x.label}</button>`).join('')}</div><p class="soft small">Para series, técnica y fuerza el pulso de muñeca se queda corto: al terminar te pido el esfuerzo percibido.</p>`),
  finish: () => sheet('¿Qué tan duro fue?', `<form data-form="finish">${card('', '<p class="mid" id="rpe">5 · Exigente</p><input type="range" name="rpe" min="1" max="10" value="5" data-input="rpe" aria-label="Esfuerzo percibido"><p class="soft small">En series, saltos y fuerza el pulso no muestra toda la carga: este número la corrige.</p><button class="button main">Guardar</button><button type="button" class="button" data-act="goon">Seguir entrenando</button><button type="button" class="link danger" data-act="discard">Descartar</button>')}</form>`),
};
const RPE = ['Muy suave', 'Suave', 'Cómodo', 'Algo duro', 'Exigente', 'Duro', 'Duro', 'Muy duro', 'Casi máximo', 'Máximo'];

// ───────────── Pintar ─────────────

const TABS = { hoy: ['Hoy', '<path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/><circle cx="12" cy="12" r="4"/>', viewToday], vivo: ['En vivo', '<path d="M2 12h5l2.5-7 5 14 2.5-7h5"/>', viewLive], sueno: ['Sueño', '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>', viewSleep], rendimiento: ['Rendimiento', '<path d="M3 18l6-6 4 4 8-9M15 7h6v6"/>', viewPerformance], actividades: ['Actividades', '<rect x="2.5" y="6" width="19" height="12" rx="6"/><rect x="7" y="10" width="10" height="4" rx="2"/>', viewActivities] };
function render(top = false) {
  clearCharts(); const on = store.settings.onboarded; $('#tabs').hidden = !on;
  if (!on) { $('#main').innerHTML = viewWelcome(); return; }
  $('#main').innerHTML = TABS[tab][2](); $('#tabs').innerHTML = Object.entries(TABS).map(([k, [n, svg]]) => `<button data-act="tab:${k}" ${k === tab ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${svg}</svg>${n}</button>`).join('');
  paintStatus(); if (top) scrollTo(0, 0);
}
function viewWelcome() {
  return header('Pista') + `<p>Tu pulsera H59, pensada para atletismo. Todo queda en este teléfono: sin cuentas ni servidores.</p><form data-form="welcome">${card('Tus datos', profileFields(store.profile, true) + '<button class="button main">Empezar</button>', 'Se usan para las zonas cardíacas, el VO₂ máx y las calorías.')}</form>${Band.supported ? '' : card('Falta un paso', bluefy, '', 'warn')}<a class="button" href="?demo=peak">Ver con datos de ejemplo</a><label class="link">Restaurar una copia<input type="file" accept=".json,application/json" data-change="restore" hidden></label>`;
}
const statusText = () => demo ? 'Estás viendo datos de ejemplo.' : band.syncing ? `Sincronizando · ${band.syncing}` : band.link === 'connected' ? `Conectada${band.battery != null ? ` · ${band.battery} % de batería` : ''}${band.charging ? ' · cargando' : ''}` : band.link === 'connecting' ? 'Conectando…' : band.link === 'lost' ? 'Desconectada. Reintento sola mientras la app esté abierta.' : 'Sin conectar';
function paintStatus() {
  const el = $('#status'); if (!el) return; const last = store.settings.lastSync, stale = !last || Date.now() - last > 36e5;
  el.innerHTML = `<div class="row small"><span class="soft">${statusText()}${band.link !== 'connected' && last && !demo ? `<br>Última sincronización: ${date(last)}, ${time(last)}` : ''}</span>${demo ? '<a class="button slim" href="./">Salir</a>' : band.link === 'off' || band.link === 'lost' ? `<button class="button slim ${stale ? 'main' : ''}" data-act="connect">Conectar</button>` : band.link === 'connected' && !band.syncing ? '<button class="button slim" data-act="sync">Sincronizar</button>' : ''}</div>${band.error ? `<p class="small" style="margin-top:6px">${esc(band.error)}</p>` : ''}`;
}
function paintLive() { const a = $('#pulse'), b = $('#clock'); if (a) a.innerHTML = pulseCard(); if (b && recorder.w) b.innerHTML = clockCard(); if (!$('#pocket').hidden && recorder.w) $('#pocket-info').textContent = `${clock(recorder.elapsed())} · ${band.hr ?? '–'} lpm`; }
let toastTimer; function toast(t) { const el = $('#toast'), host = $('#sheet').open ? $('#sheet') : document.body; host.append(el); el.textContent = t; el.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('on'), 4500); }
/// Recalcula todo. Si hay una hoja abierta, espera a que se cierre para no mover la pantalla.
function refresh() { const h = store.history(); h.bandBattery = demo ? 64 : band.battery; report = analyze(h); if ($('#sheet').open) dirty = true; else render(); }

// ───────────── Acciones ─────────────

async function sync() {
  if (demo || recorder.phase !== 'idle') return;
  if (!await band.sync(store.lastSample, (k, v) => k === 'nights' ? v.forEach(n => store.saveNight(n)) : store.saveSeries(k, v))) return;
  store.set('lastSync', Date.now()); store.fillGaps(); const now = Date.now(), from = day(now, -7);
  const found = detectWorkouts({ hr: store.series('hr', from), steps: store.series('steps', from), existing: store.data.workouts, ignored: store.data.ignored, profile: store.profile, rest: report.restingHR ?? 60, bandEnded: pendingEnds, now });
  found.forEach(w => store.saveWorkout(w)); pendingEnds = pendingEnds.filter(e => now - e < 36e5 && !store.data.workouts.some(w => w.source === 'band' && Math.abs(w.end - e) < 15e5));
  refresh(); if (found.length) toast(found.some(w => w.pending) ? 'Encontré un entrenamiento: confirmalo en Actividades.' : 'Guardé el entrenamiento de la pulsera.');
}
async function connect(f) {
  if (!Band.supported) { sheet('Conectar la pulsera', card('', bluefy)); return; }
  try { await f(); if ($('#sheet').open) sheetSettings(); } catch (e) { if (e.name !== 'NotFoundError' && e.name !== 'AbortError') toast(band.error ?? 'No pude conectar. Probá de nuevo con la pulsera cerca.'); }
}
/// iPhone no deja descargar desde una página: se usa el menú Compartir, y si no hay, se copia el texto.
async function share(name, text, type) {
  const file = new File([text], name, { type });
  try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return true; } } catch (e) { if (e.name === 'AbortError') return false; }
  if (!/iPhone|iPad/.test(navigator.userAgent)) { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4); return true; }
  try { await navigator.clipboard.writeText(text); toast('No pude abrir Compartir. Copié el contenido: pegalo en una nota.'); return true; } catch { toast('Este navegador no deja guardar archivos.'); return false; }
}
let lock = null;
/// Que la pantalla no se apague mientras se graba.
async function keepAwake(on) {
  navigator.bluetooth?.setScreenDimEnabled?.(on); // propio de Bluefy
  if (!on) { lock?.release?.().catch(() => {}); lock = null; } else if (!lock || lock.released) lock = await navigator.wakeLock?.request('screen').catch(() => null) ?? null;
}
const find = id => store.data.workouts.find(w => w.id === id), closeSheet = () => $('#sheet').close();
const ACT = {
  tab: k => { const was = tab; tab = k; metric = null; if (k === 'vivo') band.startLive(); else if (was === 'vivo' && recorder.phase === 'idle' && !demo) band.stopLive(); render(true); },
  metric: k => { metric = k; render(true); }, back: () => { metric = null; render(true); }, range: n => { range = Number(n); render(); },
  settings: sheetSettings, close: closeSheet, connect: () => connect(() => band.link === 'lost' && band.name ? band.wake() : band.choose()), connectany: () => connect(() => band.choose(true)), disconnect: () => { band.disconnect(); sheetSettings(); }, strap: () => connect(() => band.chooseStrap()), sync: () => { closeSheetIfOpen(); sync(); },
  measure: async m => { if (demo) return toast('Con datos de ejemplo no hay pulsera para medir.'); const p = band.measure(m); render(); const r = await p; if (r) store.upsert('spots', { ...r, id: uid() }, 'id', 't'); else toast('No pude medir. Ajustá la pulsera, quedate quieta y probá de nuevo.'); render(); },
  begin: k => { closeSheet(); recorder.start(k); keepAwake(true); band.startLive(); band.sport(true); render(true); },
  pause: () => { recorder.phase === 'running' ? recorder.pause() : recorder.resume(); render(); }, lap: () => { recorder.lap(); toast(`Vuelta ${recorder.w.laps.length}`); paintLive(); },
  finish: () => { recorder.pause(); render(); SHEETS.finish(); }, goon: () => { recorder.resume(); closeSheet(); render(); }, discard: () => { if (confirm('¿Descartar este entrenamiento?')) { recorder.discard(); endWorkout(); } },
  pocket: () => { $('#pocket').hidden = false; peek(); document.documentElement.requestFullscreen?.().catch(() => {}); },
  workout: id => sheetWorkout(find(id)), confirm: id => { store.saveWorkout({ ...find(id), pending: false }); refresh(); }, deny: id => { store.deleteWorkout(find(id)); refresh(); },
  delete: id => { if (confirm('¿Borrar esta actividad?')) { store.deleteWorkout(find(id)); dirty = true; closeSheet(); } },
  export: async id => { const w = find(id); if (await share(`pista-${iso(w.start)}-${w.kind}.tcx`, tcx(w, kcal(w, store.profile)), 'application/vnd.garmin.tcx+xml')) { store.saveWorkout({ ...w, exported: true, pending: false }); dirty = true; } },
  delmark: id => { if (confirm('¿Borrar esta marca?')) { store.remove('marks', id); refresh(); } }, norace: () => { store.set('competition', null); dirty = true; closeSheet(); },
  backup: async () => { if (await share(`pista-copia-${iso(Date.now())}.json`, store.backup(), 'application/json')) { store.set('lastBackup', Date.now()); if ($('#sheet').open) sheetSettings(); else render(); } }, log: () => share('pista-registro.txt', band.log, 'text/plain'),
  checkin: SHEETS.checkin, mark: SHEETS.mark, race: SHEETS.race, kinds: SHEETS.kinds,
};
const closeSheetIfOpen = () => { if ($('#sheet').open) closeSheet(); };
function endWorkout() { keepAwake(false); band.sport(false); closeSheet(); if (tab !== 'vivo') band.stopLive(); refresh(); sync(); }
const readProfile = d => ({ ...store.profile, name: d.name.trim(), sex: d.sex, birth: fromIso(d.birth), heightCm: Number(d.heightCm), weightKg: Number(d.weightKg), discipline: d.discipline });
const FORMS = {
  welcome: d => { store.set('profile', readProfile(d)); store.set('onboarded', true); store.set('since', Date.now()); navigator.storage?.persist?.(); refresh(); scrollTo(0, 0); },
  profile: d => { store.set('profile', { ...readProfile(d), measuredMaxHR: d.measuredMaxHR ? Number(d.measuredMaxHR) : null, sleepNeedHours: Number(d.sleepNeedHours) || 8.5, tracksCycle: !!d.tracksCycle }); dirty = true; toast('Perfil guardado'); },
  account: d => { store.set('account', d.account.trim()); band.relogin(); toast('Guardado. Volvé a sincronizar.'); },
  checkin: d => { store.upsert('checkIns', { day: day(Date.now()), energy: Number(d.energy), soreness: Number(d.soreness), mood: Number(d.mood), symptoms: !!d.symptoms, alcohol: !!d.alcohol, periodStart: !!d.periodStart }, 'day', 'day'); dirty = true; closeSheet(); },
  mark: d => { const v = parseMark(d.value); if (v == null) return toast('No entiendo el resultado. Ejemplos: 4:41,2 · 12,34 · 5,48'); store.upsert('marks', { event: d.event, date: fromIso(d.date) + 432e5, value: v }, 'id', 'date'); dirty = true; closeSheet(); },
  race: d => { store.set('competition', { name: d.name.trim() || 'Competencia', date: fromIso(d.date) }); dirty = true; closeSheet(); },
  finish: d => { const w = recorder.finish(); if (w) { store.saveWorkout({ ...w, rpe: Number(d.rpe) }); toast('Entrenamiento guardado'); } else toast('Duró menos de un minuto: no se guardó.'); endWorkout(); },
};
const CHANGE = {
  kind: (id, v) => { store.saveWorkout({ ...find(id), kind: v }); dirty = true; sheetWorkout(find(id)); }, rpe: (id, v) => { store.saveWorkout({ ...find(id), rpe: v ? Number(v) : null }); dirty = true; sheetWorkout(find(id)); },
  restore: async (_, __, el) => { const f = el.files[0]; if (!f || (store.lastSample && !confirm('Esto reemplaza los datos que hay ahora en la app. ¿Seguir?'))) return; try { await store.restore(await f.text()); closeSheetIfOpen(); refresh(); toast('Copia restaurada'); } catch (e) { toast(e.message); } },
};

document.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (!el) return; const [k, ...a] = el.dataset.act.split(':'); ACT[k]?.(a.join(':')); });
document.addEventListener('change', e => { const c = e.target.dataset?.change; if (c) { const [k, ...a] = c.split(':'); CHANGE[k](a.join(':'), e.target.value, e.target); } });
document.addEventListener('input', e => { if (e.target.dataset?.input === 'rpe') $('#rpe').textContent = `${e.target.value} · ${RPE[e.target.value - 1]}`; });
document.addEventListener('submit', e => { e.preventDefault(); FORMS[e.target.dataset.form](Object.fromEntries(new FormData(e.target))); });
$('#sheet').addEventListener('close', () => { if ($('#toast').parentNode !== document.body) document.body.append($('#toast')); if (dirty) { dirty = false; refresh(); } });
$('#sheet').addEventListener('cancel', e => { if (recorder.phase === 'paused' && e.target.querySelector('[data-form=finish]')) e.preventDefault(); });

// Modo bolsillo: pantalla negra; se sale manteniendo apretado.
let hold, dim; const pocket = $('#pocket'), peek = () => { pocket.classList.add('seen'); paintLive(); clearTimeout(dim); dim = setTimeout(() => pocket.classList.remove('seen'), 3500); };
pocket.addEventListener('pointerdown', e => { e.preventDefault(); peek(); hold = setTimeout(() => { pocket.hidden = true; document.exitFullscreen?.().catch(() => {}); render(); }, 2000); });
for (const t of ['pointerup', 'pointercancel']) pocket.addEventListener(t, () => clearTimeout(hold)); pocket.addEventListener('contextmenu', e => e.preventDefault());

setInterval(() => { if (recorder.phase === 'running') paintLive(); }, 1000);
/// Al volver a la app: reconectar, seguir grabando y traer lo que midió la pulsera mientras tanto.
document.addEventListener('visibilitychange', async () => {
  if (document.hidden || !store || demo) return;
  if (recorder.phase !== 'idle') keepAwake(true); else if (store.settings.onboarded && day(report.now) !== day(Date.now())) refresh();
  if (band.link === 'connected') { if (Date.now() - (store.settings.lastSync ?? 0) > 6e5) sync(); } else if (Band.supported) await band.wake();
});

async function boot() {
  if (demo) {
    const h = demoHistory(Date.now(), ['peak', 'build', 'ill'].includes(demo) ? demo : 'peak'); store = new Store(null); for (const k of SERIES) store.saveSeries(k, h[k]); h.nights.forEach(n => store.saveNight(n)); h.workouts.forEach(w => store.saveWorkout(w)); h.checkIns.forEach(c => store.upsert('checkIns', c, 'day', 'day')); h.marks.forEach(m => store.upsert('marks', m, 'id', 'date'));
    store.set('profile', h.profile); store.set('competition', h.competition); store.set('onboarded', true); store.set('lastSync', Date.now()); const now = Date.now(); band.link = 'connected'; band.battery = 64; band.hr = 149; band.hrAt = now + 1e9; band.trace = Array.from({ length: 150 }, (_, i) => ({ t: now - (150 - i) * 2000, v: Math.round(142 + 14 * Math.sin(i / 16) + 3 * Math.sin(i / 3)) }));
  } else {
    let db = null; try { db = await openDB(); } catch { /* sigue en memoria */ }
    store = await new Store(db, () => toast('No pude guardar en el teléfono. Fijate si hay espacio libre.')).load(); if (!db) toast('Este navegador no deja guardar datos: lo de hoy se pierde al cerrar.');
    const d = store.settings.draft; if (d?.active > 120) { store.saveWorkout({ ...d, pending: true }); toast('Recuperé un entrenamiento que había quedado sin cerrar.'); } if (d) store.set('draft', null);
  }
  if (!TABS[tab]) tab = 'hoy'; enableTips($('#main')); enableTips($('#sheet')); refresh();
  if (!demo && store.settings.onboarded && Band.supported) band.resume();
}
boot().catch(e => { console.error(e); $('#main').innerHTML = `<section class="card alert"><h2>No pude abrir Pista</h2><p>${esc(e.message)}</p><button class="button" onclick="location.reload()">Reintentar</button></section>`; });
