import { day, daysBetween, num, signed, hm, clock, time, date, parseMark, clamp, sum, mean, round, uid, DAY } from './util.js?v=7';
import { DISCIPLINES, KINDS, STAGES, EVENTS, isTimed, markRatio, inBed, asleep, stageMinutes, timeline, nightEnd, minutes, pace } from './model.js?v=7';
import { analyze, STATUS, ILLNESS, STRESS, stressBand, timeInZones, workoutLoad, kcal, tcx, detectWorkouts } from './engine.js?v=7';
import { Store, openDB, SERIES } from './store.js?v=7';
import { Band } from './band.js?v=7';
import { Recorder } from './recorder.js?v=7';
import { Coach, weekText } from './coach.js?v=7';
import { demoHistory } from './demo.js?v=7';
import { chart, hypnogram, route, enableTips, clearCharts } from './charts.js?v=7';

const $ = s => document.querySelector(s), esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
/// Presente sólo dentro de la app de iPhone (ios/): ahí el Bluetooth no depende de la página.
const app = globalThis.pistaApp;
const params = new URLSearchParams(location.search), demo = params.get('demo');
let store, report, tab = params.get('tab') ?? 'hoy', range = 30, perf = 'forma', metric = null, pendingEnds = [], dirty = false;

const CHECK = ['hr', 'spo2', 'pressure', 'stress'], EVERY = 3e5;
const band = new Band((event, x) => {
  if (event === 'change') { paintStatus(); paintLive(); const b = $('[data-act=cancelcheck]'); if (b && band.measuring) b.textContent = checkText(); }
  if (event === 'hr') { recorder.heart(x); paintLive(); }
  if (event === 'ready') { if (x) store.set('bandId', x); if (app && store.settings.alerts == null) app.allowNotices().then(on => store.set('alerts', on)).catch(() => {}); if (tab === 'vivo' || recorder.phase !== 'idle') band.startLive(); if (recorder.phase === 'idle') sync(); }
  if (event === 'sportEnded' && recorder.phase === 'idle') { pendingEnds.push(x); sync(); setTimeout(() => sync(), 36e4); }
}, () => store?.settings.account || 'pista');
const recorder = new Recorder(w => store?.set('draft', w));

// ───────────── Piezas ─────────────

/// Botón ⓘ: guarda la explicación y la muestra al tocarlo.
const info = (title, html) => html ? `<button type="button" class="i" data-act="info" data-title="${esc(title)}" data-text="${esc(html)}" aria-label="Qué es ${esc(title)}">i</button>` : '';
/// o: info (explicación), sub (dato bajo el título), right (dato a la derecha), cls.
const card = (title, body, o = {}) => `<section class="card ${o.cls ?? ''}">${title ? `<div class="row head"><div><h2>${title}${info(title, o.info)}</h2>${o.sub ? `<p class="soft small">${o.sub}</p>` : ''}</div>${o.right ?? ''}</div>` : ''}${body}</section>`;
const CHEVRON = '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
const fold = (title, body, o = {}) => `<details class="card fold"><summary><h2>${title}${info(title, o.info)}</h2>${o.right ?? ''}${CHEVRON}</summary><div>${body}</div></details>`;
const more = (title, body) => `<details class="more"><summary>${title}${CHEVRON}</summary><div>${body}</div></details>`;
const val = (v, unit = '') => `<span class="val"><b>${v}</b>${unit && ` ${unit}`}</span>`;
const stat = (label, value, unit = '', detail = '') => `<div class="stat"><span>${label}</span><b>${value}</b>${unit ? `<i>${unit}</i>` : ''}${detail ? `<small>${detail}</small>` : ''}</div>`;
const chips = (act, list, on) => `<div class="seg">${list.map(([k, n]) => `<label><input type="radio" name="${act}" data-act="${act}:${k}" ${k === on ? 'checked' : ''}><span>${n}</span></label>`).join('')}</div>`;
const terms = list => `<dl>${list.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`;
const zoneColor = i => i ? `color-mix(in srgb, var(--track) ${[25, 42, 60, 80, 100][i - 1]}%, var(--card))` : 'var(--lane)';
const TONE = { good: ['var(--grass)', 'M5 13l4 4L19 7'], info: ['var(--sky)', 'M12 11v6M12 7v.5'], warning: ['var(--gold)', 'M12 7v6M12 16.5v.5'], alert: ['var(--track)', 'M12 6v8M12 17.5v.5'] };
const icon = s => `<svg class="tone" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" style="fill:${TONE[s][0]}"/><path d="${TONE[s][1]}" style="fill:none;stroke:var(--card);stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round"/></svg>`;
const insight = i => `<details class="insight"><summary>${icon(i.severity)}<b>${esc(i.title)}</b>${CHEVRON}</summary><div><p class="soft">${esc(i.evidence)}</p><p>${esc(i.action)}</p></div></details>`;
const component = (c, baseline) => {
  const a = Math.min(c.score, 50), w = Math.abs(c.score - 50), fill = baseline ? `left:${a}%;width:${Math.max(w, 1.5)}%;background:var(--${c.score >= 50 ? 'grass' : 'track'})` : `left:0;width:${Math.max(c.score, 2)}%;background:var(--sky)`;
  return `<div><div class="row small"><b>${esc(c.name)}</b><span class="soft">${esc(c.detail)}</span></div><div class="bar"><i style="${fill}"></i>${baseline ? '<u></u>' : ''}</div></div>`;
};
const empty = (title, text) => card(title, `<p class="soft">${text}</p>`);
const header = (title, right = '', sub = '') => `<header><div>${sub ? `<p class="soft small">${sub}</p>` : ''}<h1>${title}</h1></div>${right}</header>`;
const GEAR = '<button class="round" data-act="settings" aria-label="Ajustes"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/></svg></button>';
const zoneList = (zones, mins) => { const top = mins && Math.max(...mins, .1); return [...zones].reverse().map(z => `<div class="zone"><b class="small">Z${z.id}</b><div><div class="row small"><span>${z.name}</span><span class="nums soft">${mins ? hm(mins[z.id]) : `${z.low}–${z.high}`}</span></div><div class="bar"><i style="left:0;width:${mins ? Math.max(mins[z.id] / top * 100, 1) : 100}%;background:${zoneColor(z.id)}"></i></div></div></div>`).join(''); };
const zoneInfo = () => `<p>Calculadas con tu pulso en reposo y tu máximo.</p>${terms(report.zones.map(z => [`Z${z.id} ${z.name}`, `${z.low}–${z.high} lpm. ${z.purpose}.`]))}`;

function oval(lanes, center) {
  const w = 15, gap = 5; let s = '';
  lanes.forEach(([, v, color], i) => {
    const o = w / 2 + i * (w + gap), k = 100 - o, x = 324 - o, d = `M162 ${200 - o}H${x - k}A${k} ${k} 0 0 0 ${x - k} ${o}H${o + k}A${k} ${k} 0 0 0 ${o + k} ${200 - o}Z`;
    s += `<path d="${d}" style="fill:none;stroke:var(--lane);stroke-width:${w}"/>${v > 0 ? `<path d="${d}" pathLength="100" stroke-dasharray="${clamp(v, 0, 100)} 200" style="fill:none;stroke:${color};stroke-width:${w};stroke-linecap:round"/>` : ''}`;
  });
  return `<div class="oval"><svg viewBox="0 0 324 200" role="img" aria-label="${lanes.map(l => `${l[0]} ${l[1] ?? 'sin datos'}`).join(', ')}">${s}</svg><div>${center}</div></div><div class="lanes">${lanes.map(l => `<div><b>${l[1] ?? '–'}</b><span><i class="dot" style="background:${l[2]}"></i>${l[0]}</span></div>`).join('')}</div>`;
}

// ───────────── Hoy ─────────────

const METRIC = {
  restingHR: ['Pulso en reposo', 'lpm', 'La media hora más baja mientras dormís. Baja con el fitness; sube con fatiga, calor, alcohol o enfermedad.'],
  hrv: ['HRV nocturna', 'ms', 'Variación entre latidos. Compará siempre contra vos misma: más alta que tu normal suele indicar buena recuperación.'],
  spo2: ['SpO₂ nocturna', '%', 'Oxígeno en sangre. Lo habitual es 95–100 %. Una lectura baja aislada suele ser la pulsera floja.'],
  stress: ['Estrés', '', 'Lo calcula la pulsera a partir de la HRV. Menos de 30 es calma; más de 60, activación.'],
  steps: ['Pasos', '', 'Total del día.'], activeKcal: ['Calorías activas', 'kcal', 'Estimadas con tu pulso, peso, edad y sexo durante la actividad intensa.'],
};
const isTotal = k => k === 'steps' || k === 'activeKcal';
/// Dos semanas en miniatura, sin ejes: el detalle está al tocar.
function spark(k) {
  const d = report.days.slice(-14).map((x, i) => [i, x[k]]).filter(x => x[1] != null); if (d.length < 3) return '<svg class="spark" viewBox="0 0 120 30"></svg>';
  const v = d.map(x => x[1]), hi = Math.max(...v), lo = isTotal(k) ? 0 : Math.min(...v), n = Math.max(d.at(-1)[0], 1), X = i => 4 + i / n * 112, Y = y => 26 - (y - lo) / (hi - lo || 1) * 22;
  return `<svg class="spark" viewBox="0 0 120 30" aria-hidden="true">${isTotal(k) ? d.map(([i, y]) => `<rect x="${X(i) - 2.5}" y="${Y(y)}" width="5" height="${Math.max(1, 28 - Y(y))}" rx="1.5" class="${i === n ? 'on' : ''}"/>`).join('') : `<path d="M${d.map(([i, y]) => `${X(i).toFixed(1)} ${Y(y).toFixed(1)}`).join('L')}"/><circle cx="${X(d.at(-1)[0])}" cy="${Y(d.at(-1)[1])}" r="3.5"/>`}</svg>`;
}
const tile = (k, value, note = '') => `<button class="tile" data-act="metric:${k}"><span>${METRIC[k][0]}</span><p><b>${value}</b> ${METRIC[k][1]}</p>${spark(k)}<small>${note || '&nbsp;'}</small></button>`;
function viewToday() {
  if (metric) return viewMetric();
  const r = report, t = r.today, power = r.battery.at(-1), bat = power?.v, p = store.profile, k = store.settings.lastBackup ?? store.settings.since ?? Date.now(), ready = r.readiness;
  let h = header(p.name ? `Hola, ${esc(p.name)}` : 'Hoy', `<div class="tools"><span id="status"></span>${GEAR}</div>`, new Date(r.now).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'short' })) + '<div id="notice"></div>';
  const ill = r.illness;
  if (ill.level === 'alert' || ill.level === 'watch') h += card('', `<div class="row head"><h2 class="lead">${icon(ill.level === 'alert' ? 'alert' : 'warning')}${ILLNESS[ill.level]}</h2></div><p>${ill.level === 'alert' ? 'Hoy no entrenes fuerte. Líquidos, comida y a dormir temprano.' : 'Bajá la intensidad hoy. Si mañana sigue igual, descansá.'}</p>${ill.level === 'alert' ? '<p class="small"><b>Con fiebre, dolor de pecho o falta de aire, consultá.</b></p>' : ''}${more('Qué cambió', `<ul>${ill.signs.map(s => `<li>${esc(s)}</li>`).join('')}</ul>${ill.context.length ? `<p class="soft small">${ill.context.map(esc).join(' ')}</p>` : ''}`)}`, { cls: ill.level === 'alert' ? 'alert' : 'warn' });
  h += card('', oval([['Preparación', ready?.score, 'var(--track)'], ['Sueño', r.sleep?.score, 'var(--sky)'], ['Batería', bat == null ? null : round(bat), 'var(--grass)']], `<span class="big">${ready?.score ?? '–'}</span>`)
    + (ready ? `<p class="verdict">${ready.title}${info('Preparación', `<p>${ready.advice}</p>${ready.components.map(c => component(c)).join('')}`)}</p>` : '<p class="soft verdict">Tu preparación aparece cuando te despertás, si dormís con la pulsera.</p>'), { cls: 'hero' });
  if (!store.data.checkIns.some(c => c.day === day(Date.now()))) h += card('', `<div class="row"><h2>¿Cómo amaneciste?${info('Check-in', '<p>Toma 10 segundos. Afina la preparación y el aviso de enfermedad con lo que la pulsera no puede medir.</p>')}</h2><button class="button slim" data-act="checkin">Anotar</button></div>`);
  const list = r.insights.filter(i => i.id !== 'ill'); if (list.length) h += card('', list.map(insight).join('<hr>'), { cls: 'list' });
  if (!demo && Date.now() - k > (app ? 60 : 14) * DAY && store.lastSample) h += card('', `<div class="row"><h2>Guardá una copia${info('Copia de seguridad', app ? '<p>La copia automática se borra junto con la app. Guardá una en iCloud o mandátela, por si cambiás de teléfono.</p>' : '<p>Tus datos viven sólo en este teléfono, y iOS puede borrarlos si no abrís la app por varios días.</p>')}</h2><button class="button slim" data-act="backup">Guardar</button></div>`);
  const base = d => d ? `normal ${num(d.baseline)}` : '';
  h += `<div class="tiles">${tile('restingHR', num(t.restingHR), base(r.rhrDeviation))}${tile('hrv', num(t.hrv), base(r.hrvDeviation))}${tile('spo2', num(t.spo2), t.spo2Low ? `mínima ${num(t.spo2Low)} %` : '')}${tile('stress', num(t.stress), t.stress != null ? STRESS[stressBand(t.stress)] : '')}${tile('steps', Math.max(t.steps, band.stepsToday?.day === t.day ? band.stepsToday.steps : 0).toLocaleString('es-AR'), `${num(t.meters / 1000, 1)} km`)}${tile('activeKcal', num(t.activeKcal), `${num(t.activeMinutes)} min intensos`)}</div>`;
  if (r.battery.length <= 6 && store.lastSample) h += card('Batería corporal', '<p class="soft">Aparece después de tu primera noche con la pulsera.</p>');
  if (r.battery.length > 6) h += card('Batería corporal', chart({ label: 'Batería corporal de hoy', y: [0, 100], yTicks: [0, 50, 100], height: 120, layers: [{ type: 'line', pts: r.battery, color: 'var(--grass)', fill: true, gap: 12e5 }] }), { right: val(num(bat)), sub: r.now - power.t > 27e5 ? `Hasta las ${time(power.t)}: después no hay mediciones` : '', info: '<p>Tu energía estimada, de 0 a 100. Se carga durmiendo y en calma; se gasta con esfuerzo y estrés.</p><p>La pulsera no la mide: la calcula Pista con tu sueño, pulso, estrés y HRV. No tiene por qué coincidir con la de otra marca. Si falta un tramo, la línea se corta.</p>' });
  const s = r.stressToday, C = ['var(--sky)', 'var(--grass)', 'var(--gold)', 'var(--track)'];
  if (s.length) h += card('Estrés', chart({ label: 'Estrés de hoy', y: [0, 100], yTicks: [0, 50, 100], height: 120, layers: [{ type: 'bars', pts: s, color: v => C[stressBand(v)], width: 5 }] }) + `<div class="keys">${STRESS.map((n, i) => `<span><i class="dot" style="background:${C[i]}"></i>${n}</span>`).join('')}</div>`, { right: val(num(mean(s.map(x => x.v))), 'prom.'), info: `<p>Un valor cada media hora, calculado por la pulsera a partir de la HRV.</p>${terms(STRESS.map((n, i) => [`${n} (${['0–29', '30–59', '60–79', '80–100'][i]})`, `${round(s.filter(x => stressBand(x.v) === i).length / s.length * 100)} % de hoy`]))}` });
  h += `<button class="button wide" data-act="records">Ver todas las mediciones</button>`;
  if (r.cycle) h += card('Ciclo', '', { right: val(`Día ${r.cycle.day}`, r.cycle.phase ?? '') });
  return h + `<p class="foot">No es un dispositivo médico${info('Uso de Pista', '<p>Pista orienta tu entrenamiento. No diagnostica ni reemplaza una consulta médica.</p>')}</p>`;
}
function viewMetric() {
  const [name, unit, help] = METRIC[metric], total = isTotal(metric), pts = report.days.slice(-range).filter(d => d[metric] != null && (!total || d[metric] > 0)).map(d => ({ t: d.day, v: d[metric] })), v = pts.map(p => p.v);
  return header(`${name}${info(name, `<p>${help}</p>`)}`, '<button class="button slim" data-act="back">Volver</button>') + chips('range', [[7, '7 días'], [30, '30 días'], [90, '90 días']], range)
    + (pts.length < 2 ? empty('Todavía hay pocos datos', 'Usá la pulsera unos días, también de noche.') : card('', `<div class="grid three">${stat('Último', num(v.at(-1)), unit)}${stat('Promedio', num(mean(v)))}${stat('Rango', `${num(Math.min(...v))}–${num(Math.max(...v))}`)}</div>` + chart({ label: name, days: true, height: 220, unit: unit && ` ${unit}`, ...(total && { y: [0, Math.max(...v) * 1.08] }), layers: [{ type: total ? 'bars' : 'line', pts, color: 'var(--sky)', gap: 4 * DAY }, { type: 'rule', y: mean(v), name: 'promedio' }] })));
}

// ───────────── En vivo ─────────────

function pulseCard() {
  const hr = band.hr, z = hr && report.zones.findLast(z => hr >= z.low), tr = band.trace, v = tr.map(x => x.v), lo = Math.min(...v) - 8, hi = Math.max(...v) + 8;
  const hint = band.link !== 'connected' && !band.strap?.on ? 'Conectá la pulsera para ver tu pulso' : band.checking ? 'Midiendo todo…' : band.badContact ? 'Ajustala un poco más arriba de la muñeca' : band.silent ? 'La pulsera no contesta. Cerrá QWatch Pro y reconectá' : band.syncing ? 'Termino de sincronizar y arranco…' : 'Buscando tu pulso… puede tardar 30 s';
  return `<div class="live"><span class="big">${hr ?? '–'}</span><span class="soft">${hr ? 'lpm' : hint}</span></div><div class="zbar" role="img" aria-label="${z ? `Zona ${z.id}` : 'Sin zona'}">${report.zones.map(x => `<i class="${z?.id === x.id ? 'on' : ''}" style="background:${zoneColor(x.id)}"></i>`).join('')}</div><p class="verdict">${z ? `Zona ${z.id} · ${z.name}` : hr ? 'Debajo de Z1' : '&nbsp;'}</p>${band.strap?.on && band.strapHRV ? `<p class="soft small verdict">HRV ${num(band.strapHRV)} ms</p>` : ''}`
    + (tr.length > 1 ? chart({ label: 'Pulso de los últimos 5 minutos', y: [lo, hi], height: 140, tip: false, layers: [...report.zones.map(z => ({ type: 'band', lo: z.low, hi: z.high + 1, color: zoneColor(z.id), opacity: .3, name: `Z${z.id}` })), { type: 'line', pts: tr, color: 'var(--track)', gap: 15e3 }] }) : '');
}
const NAMES = { hr: 'pulso', spo2: 'oxígeno', pressure: 'presión', stress: 'estrés' };
const checkText = () => `Midiendo ${NAMES[band.measuring] ?? NAMES[CHECK[band.checking.i]]} · ${band.checking.i + 1} de ${band.checking.n} · Cancelar`;
function viewLive() {
  if (recorder.phase !== 'idle') return viewRecording();
  const busy = band.checking, off = band.link !== 'connected' || busy || band.syncing, hv = report.lastHRV;
  const spot = (m, name, unit) => { const l = store.data.spots.findLast(s => s.metric === m); return `<button class="tile" data-act="measure:${m}" ${off ? 'disabled' : ''}><span>${name}</span><p><b>${l ? `${l.v}${l.v2 ? `/${l.v2}` : ''}` : '–'}</b>${l && unit === '%' ? ' %' : ''}</p><small>${l ? `${day(l.t) === day(Date.now()) ? time(l.t) : date(l.t)}` : unit === 'mmHg' ? unit : '&nbsp;'}</small><em>${band.measuring === m ? 'Midiendo…' : 'Medir'}</em></button>`; };
  return header('En vivo', '<div class="tools"><span id="status"></span></div>') + `<div id="notice"></div><section class="card" id="pulse">${pulseCard()}</section><button class="button main wide" data-act="kinds">Empezar entrenamiento</button>`
    + `<div id="spots">${card('Medir ahora', `${busy?.n > 1 ? `<button class="button wide" data-act="cancelcheck">${checkText()}</button>` : `<button class="button main wide" data-act="checkall" ${off && !demo ? 'disabled' : ''}>Medir todo</button>`}<div class="tiles three">${spot('hr', 'Pulso', '')}${spot('spo2', 'Oxígeno', '%')}${spot('pressure', 'Presión', 'mmHg')}${spot('stress', 'Estrés', '')}<div class="tile"><span>HRV</span><p><b>${hv ? hv.v : '–'}</b></p><small>${hv ? day(hv.t) === day(Date.now()) ? time(hv.t) : date(hv.t) : '&nbsp;'}</small><em class="soft">Automática</em></div></div><label class="field small">Repetir cada 5 min con la app abierta<input type="checkbox" data-change="repeat" ${store.settings.repeat ? 'checked' : ''}></label>`, { info: '<p>Quedate quieta, con la pulsera firme y a un dedo de la muñeca. «Medir todo» tarda entre 1 y 3 minutos: el sensor es uno solo, así que mide de a una cosa.</p><p>La HRV no se puede pedir en el momento: la pulsera la registra sola cada media hora.</p><p>«Repetir» mantiene la pantalla encendida y gasta más batería de la pulsera.</p><p>La presión es una estimación óptica: sirve para ver tendencias, no para diagnosticar.</p>' })}</div>` + fold('Zonas cardíacas', zoneList(report.zones), { info: zoneInfo() });
}
function clockCard() {
  const r = recorder, w = r.w, gps = KINDS[w.kind].gps, now = Date.now();
  return `<p class="big" style="text-align:center">${clock(r.elapsed(now))}</p>${gps ? `<div class="grid three">${stat('Distancia', num(w.meters / 1000, 2), 'km')}${stat('Ritmo', r.pace ? clock(r.pace) : '–', '/km')}${stat(`Vuelta ${w.laps.length + 1}`, clock(Math.max(0, now - r.lapStart) / 1000), '', `${num(w.meters - r.lapMeters)} m`)}</div>${r.denied ? '<p class="soft small">Sin permiso de ubicación: se graba sólo el pulso.</p>' : r.accuracy == null || r.accuracy > 25 ? '<p class="soft small">Buscando señal GPS…</p>' : ''}` : ''}`;
}
const repRow = (r, i) => `<div class="row small"><span class="soft">${i + 1}</span><b class="nums">${r.secs < 60 ? `${num(r.secs, 1)} s` : clock(r.secs)}</b><span class="soft nums">${r.meters ? `${num(r.meters)} m` : ''}</span><span class="soft nums">${r.hr ? `${r.hr} lpm` : ''}${r.drop != null ? ` · −${r.drop}` : ''}</span></div>`;
const DROP = '<p>Pulso máximo de cada repetición y cuánto bajó al minuto de terminarla (o al final de la pausa, si es más corta).</p><p>Si baja cada vez menos, ya estás cansada: es buena señal para cortar o alargar la pausa.</p>';
const phaseClock = () => { const c = recorder.coach, t = Math.max(0, c.clock(recorder.elapsed())); return clock(c.phase === 'work' && c.plan.by === 'm' ? Math.floor(t) : Math.ceil(t)); };
function seriesCard() {
  const c = recorder.coach, p = c.plan, on = recorder.phase === 'running', size = p.by === 'm' ? `${p.work} m` : clock(p.work);
  const [title, action] = { ready: [`${p.reps} × ${size}, pausa ${clock(p.rest)}`, 'Empezar series'], count: ['Preparada…', 'Salir ya'], work: [`Repetición ${c.rep} de ${p.reps}`, p.by === 'm' ? 'Terminé' : 'Cortar acá'], rest: [`Pausa · sigue la ${c.rep + 1} de ${p.reps}`, 'Salir ya'], done: ['Series terminadas', null] }[c.phase];
  return `<div class="row head"><h2>${title}${info('Series', DROP)}</h2></div>${['count', 'work', 'rest'].includes(c.phase) ? `<p class="big" id="phase" style="text-align:center;color:var(--${c.phase === 'work' ? 'track' : 'sky'})">${phaseClock()}</p>` : ''}${action ? `<button class="button main wide" data-act="rep" ${on ? '' : 'disabled'}>${action}</button>` : ''}${c.results.map(repRow).join('')}`;
}
function viewRecording() {
  const run = recorder.phase === 'running';
  return header(KINDS[recorder.w.kind].label) + (recorder.coach.plan ? `<section class="card" id="series">${seriesCard()}</section>` : '') + `<section class="card" id="clock">${clockCard()}</section><div class="actions"><button class="button" data-act="pause">${run ? 'Pausa' : 'Seguir'}</button><button class="button" data-act="lap" ${run ? '' : 'disabled'}>Vuelta</button><button class="button main" data-act="finish">Terminar</button></div><button class="button wide" data-act="pocket">Modo bolsillo</button><p class="foot">${app ? 'Podés bloquear el teléfono: sigue grabando' : 'No bloquees el teléfono: usá Modo bolsillo'}${info('Modo bolsillo', `<p>Deja la pantalla negra y el táctil bloqueado, pero todo sigue grabando. Se sale manteniendo apretado 2 segundos.</p>${app ? '' : '<p>Si apretás el botón de bloqueo, iOS frena el GPS y el pulso en vivo.</p>'}`)}</p><section class="card" id="pulse">${pulseCard()}</section>`;
}

// ───────────── Sueño ─────────────

const STAGE_COLOR = { deep: 'var(--deep)', light: 'var(--sky)', rem: 'var(--grass)', awake: 'var(--track)' };
function viewSleep() {
  const r = report, s = r.sleepShown; let h = header('Sueño');
  if (!s) h += empty('Sin datos de anoche', 'Dormí con la pulsera y abrí la app a la mañana.');
  else {
    const n = s.night, x = [n.start, nightEnd(n)], slept = asleep(n), late = s.minHR && (s.minHR.t - x[0]) / (x[1] - x[0]) > .75;
    h += card('', `<div class="score"><span class="big">${s.score}</span><div><p class="mid">${s.score >= 85 ? 'Muy buena noche' : s.score >= 70 ? 'Buena noche' : s.score >= 55 ? 'Noche regular' : 'Noche floja'}</p><p class="soft">${r.sleep ? '' : `${date(n.day)} · `}${time(x[0])} – ${time(x[1])}</p></div></div><div class="grid">${stat('Dormiste', hm(slept), '', `de ${hm(s.needMinutes)}`)}${stat(`Deuda${info('Deuda de sueño', '<p>Lo que dormiste de menos en las últimas 2 semanas, con más peso en los días recientes. Se paga de a poco: 30–60 minutos extra por noche.</p>')}`, hm(s.debtMinutes))}</div>${more('Qué sumó y qué restó', s.factors.map(f => component({ name: f.name, detail: f.value, score: f.points / f.maxPoints * 100 })).join(''))}`);
    h += card('Fases', hypnogram(timeline(n), STAGE_COLOR, STAGES) + `<div class="stages">${['deep', 'rem', 'light', 'awake'].map(k => `<div><i class="dot" style="background:${STAGE_COLOR[k]}"></i>${STAGES[k]}<b>${hm(stageMinutes(n, k))}</b><span class="soft">${round(stageMinutes(n, k) / Math.max(k === 'awake' ? inBed(n) : slept, 1) * 100)} %</span></div>`).join('')}</div>`, { info: terms([['Profundo · ideal 13–23 %', 'Repara músculos y libera hormona de crecimiento.'], ['REM · ideal 20–25 %', 'Fija la técnica y regula el ánimo.'], ['Liviano · ideal 50–60 %', 'La transición entre fases; ocupa la mitad de la noche.'], ['Despierta · menos de 10 %', 'Es normal despertarse un rato y no recordarlo.']]) });
    if (s.hr.length > 6) h += card('Pulso nocturno', chart({ label: 'Pulso nocturno', x, unit: ' lpm', height: 135, layers: [{ type: 'line', pts: s.hr, color: 'var(--track)', gap: 12e5 }, { type: 'dot', ...s.minHR, color: 'var(--track)', name: s.minHR.v }] }) + `<div class="grid three">${stat('Promedio', num(s.avgHR), 'lpm')}${stat('Bajó', num(s.dip), '%')}${stat('HRV', num(s.avgHRV), 'ms')}</div>`, { sub: late ? 'El mínimo llegó tarde: te costó recuperar' : '', info: '<p>Conviene que el mínimo llegue en la primera parte de la noche. Si llega cerca del despertar, suele ser por cena tarde, alcohol o entrenamiento nocturno.</p><p>«Bajó» compara tu pulso dormida con el del día: lo ideal es 10–20 % o más.</p>' });
    h += fold('Más detalle', `<div class="grid">${stat('Eficiencia', num(s.efficiency * 100), '%')}${stat('Ciclos', s.cycles)}${stat('Despertares', s.awakenings, '', s.awakenings ? `el más largo, ${s.longestAwake} min` : '')}${stat('Hasta el profundo', s.minutesToDeep ?? '–', 'min')}${stat('Hasta el REM', s.minutesToREM ?? '–', 'min')}${stat('Profundo temprano', s.deepFirstHalf == null ? '–' : num(s.deepFirstHalf * 100), '%')}${stat('Oxígeno mínimo', num(s.minSpo2), '%')}${stat('Regularidad', s.irregularity == null ? '–' : `±${num(s.irregularity)}`, 'min')}</div>` + (s.hrv.length > 3 ? `<h3>HRV durante la noche</h3>${chart({ label: 'HRV nocturna', x, height: 110, unit: ' ms', layers: [{ type: 'line', pts: s.hrv, color: 'var(--sky)' }] })}` : ''), { info: terms([['Eficiencia', 'Cuánto del tiempo en cama dormiste. Bien: más de 85 %.'], ['Ciclos', 'Vueltas completas de liviano a REM. Lo habitual es 4–6.'], ['Hasta el REM', 'Lo habitual es 70–120 minutos.'], ['Profundo temprano', 'Qué parte del sueño profundo llegó en la primera mitad. Conviene que sea la mayor.'], ['Regularidad', 'Cuánto varía tu horario de una noche a otra.'], ['HRV', 'Lo ideal es que suba hacia la madrugada.']]) });
  }
  const d = r.days.slice(-14).filter(x => x.asleepMinutes != null).map(x => ({ t: x.day, v: x.asleepMinutes / 60 }));
  if (d.length > 1) h += card('Últimas dos semanas', chart({ label: 'Horas dormidas por noche', days: true, digits: 1, unit: ' h', y: [0, Math.max(10, ...d.map(x => x.v))], yTicks: [0, 4, 8], height: 130, layers: [{ type: 'bars', pts: d, color: 'var(--sky)' }, { type: 'rule', y: store.profile.sleepNeedHours, name: 'objetivo' }] }), { right: val(num(mean(d.map(x => x.v)), 1), 'h prom.') });
  if (r.sleepScores.length > 2) h += fold('Evolución del puntaje', chart({ label: 'Puntaje de sueño', days: true, y: [0, 100], yTicks: [0, 50, 100], height: 120, layers: [{ type: 'line', pts: r.sleepScores.slice(-30), color: 'var(--sky)' }] }));
  return h;
}

// ───────────── Rendimiento ─────────────

const line = (pts, key) => pts.map(x => ({ t: x.day, v: x[key] }));
const viewPerformance = () => header('Rendimiento') + chips('perf', [['forma', 'Forma'], ['motor', 'Motor'], ['marcas', 'Marcas']], perf) + { forma: viewForm, motor: viewEngine, marcas: viewMarks }[perf]();
function viewForm() {
  const r = report, p = r.performance, L = r.load.at(-1), [label, why] = STATUS[p.status], target = DISCIPLINES[store.profile.discipline], c = store.settings.competition, load = r.load.slice(-90);
  let h = card('', `<div class="score"><span class="big">${p.score}</span><div><p class="mid">${label}${info(label, `<p>${why}</p><p class="soft">50 es tu nivel habitual. Por encima estás mejor que tu baseline; por debajo, peor.</p>`)}</p><p class="soft">${p.score === 50 ? 'igual que tu baseline' : `${signed(p.score - 50)} vs. tu baseline`}</p></div></div>${r.performanceTrend.length > 3 ? chart({ label: 'Rendimiento de los últimos 90 días', days: true, height: 130, y: [0, 100], yTicks: [0, 100], layers: [{ type: 'rule', y: 50, name: 'baseline', below: true }, { type: 'line', pts: r.performanceTrend, color: 'var(--track)' }, { type: 'dot', ...r.performanceTrend.at(-1), color: 'var(--track)' }] }) : ''}${more('De dónde sale', p.components.map(x => component(x, true)).join(''))}`);
  if (c) {
    const n = daysBetween(Date.now(), c.date), t = r.taper, tip = r.insights.find(i => i.id === 'taper');
    const past = line(r.load.slice(-21), 'formPercent'), next = t ? line(t.projection, 'formPercent') : [], all = [...past, ...next].map(x => x.v);
    h += card(esc(c.name), (t ? chart({ label: 'Forma hasta la competencia', days: true, unit: ' %', height: 140, y: [Math.min(-10, ...all) - 3, Math.max(target.form[1], ...all) + 5], layers: [{ type: 'band', lo: target.form[0], hi: target.form[1], color: 'var(--grass)', name: 'ideal', left: true }, { type: 'line', pts: past, color: 'var(--sky)', name: 'Hasta hoy' }, { type: 'line', pts: next, color: 'var(--sky)', dash: true, name: 'Proyección (punteada)' }, { type: 'rule', x: day(c.date), name: 'competencia' }] }) + (tip ? insight({ ...tip, title: 'Qué hacer ahora' }) : '') : n > 1 ? '<p class="soft">Con unas semanas de datos te digo cuándo descargar.</p>' : '') + '<button class="link small" data-act="race">Cambiar competencia</button>', { right: n > 0 ? val(n, n === 1 ? 'día' : 'días') : val(n === 0 ? 'Hoy' : 'Ya pasó'), info: `<p>Forma en % de tu fitness. La banda verde es el rango ideal para ${target.label.toLowerCase()} el día de la competencia.</p><p>La línea punteada muestra cómo llegarías siguiendo la descarga sugerida.</p>` });
  } else h += card('', `<div class="row"><h2>Próxima competencia${info('Puesta a punto', '<p>Con la fecha te calculo cuándo empezar a descargar para llegar en pico.</p>')}</h2><button class="button slim" data-act="race">Agregar</button></div>`);
  if (load.length > 6) h += card('Fitness y fatiga', chart({ label: 'Fitness y fatiga', days: true, height: 160, layers: [{ type: 'line', pts: line(load, 'fatigue'), color: 'var(--track)', w: 1.5, name: 'Fatiga' }, { type: 'line', pts: line(load, 'fitness'), color: 'var(--sky)', w: 3, name: 'Fitness' }] }) + `<div class="grid three">${stat('Fitness', num(L.fitness))}${stat('Fatiga', num(L.fatigue))}${stat('Forma', signed(L.formPercent), '%')}</div>${more('Riesgo de sobrecarga', `<div class="grid">${stat('Fatiga / fitness', num(L.ratio, 2), '', 'cómodo: 0,8–1,3')}${stat('Monotonía', num(r.monotony, 1), '', 'ideal: menos de 2')}</div>`)}`, { info: terms([['Fitness', 'Promedio de carga de las últimas 6 semanas.'], ['Fatiga', 'Promedio de los últimos 7 días.'], ['Forma', 'La diferencia. Cuando la fatiga cae por debajo del fitness, aparece la forma.'], ['Monotonía', 'Qué tan parecidos son tus días. Alternar fuertes y suaves la baja.']]) });
  return h;
}
function viewEngine() {
  const r = report, v = r.vo2;
  let h = card(`VO₂ máx`, `<div class="score"><span class="big">${num(v.value, 1)}</span><div><p class="mid">${v.category}</p><p class="soft">entre ${num(v.low)} y ${num(v.high)}</p></div></div>${r.vo2Trend.length > 2 ? chart({ label: 'VO₂ máx por semana', days: true, digits: 1, height: 110, layers: [{ type: 'line', pts: r.vo2Trend, color: 'var(--grass)' }] }) : ''}${more('Cómo se calcula', v.parts.map(x => `<div class="row small"><span>${x.method}<br><span class="soft tiny">${esc(x.detail)}</span></span><b class="nums">${num(x.value, 1)}</b></div>`).join(''))}`, { sub: v.isPersonal ? '' : 'Provisorio: corré 15 min con GPS', info: `<p>El oxígeno que podés usar por minuto y kilo (ml/kg/min). La categoría es para tu edad y sexo.</p><p>${v.isPersonal ? 'Está estimado con tus carreras, tu pulso y tu perfil.' : 'Por ahora sale de fórmulas generales. Corré 15 minutos o más con GPS para personalizarlo.'}</p>` });
  if (r.racePredictions.length) h += card('Tiempos posibles', r.racePredictions.map(x => `<div class="row"><span>${x.event}</span><b class="nums">${clock(x.seconds)}</b></div>`).join(''), { info: '<p>Lo que tu motor permite hoy según las equivalencias de Daniels. Suponen que entrenaste la distancia.</p>' }) + card('Ritmos de entrenamiento', r.paces.map(x => `<div class="row"><span>${x.name}</span><b class="nums">${clock(x.fast)}–${clock(x.slow)}</b></div>`).join(''), { info: `<p>En minutos por kilómetro.</p>${terms(r.paces.map(x => [x.name, x.use]))}` });
  if (sum(r.weekZones.slice(1)) > 0) h += card('Zonas de la semana', zoneList(r.zones, r.weekZones), { info: zoneInfo() });
  return h;
}
function viewMarks() {
  const best = {}, all = store.data.marks; for (const m of all) if (!best[m.event] || markRatio(m, best[m.event].value) > 1) best[m.event] = m;
  return (all.length ? card('Tus marcas', all.slice(-20).reverse().map(m => `<div class="row"><span>${esc(m.event)}${best[m.event] === m ? ' <span class="pb">PB</span>' : ''}<br><span class="soft tiny">${date(m.date)}</span></span><span class="row"><b class="nums mid">${markText(m)}</b><button class="x" data-act="delmark:${m.id}" aria-label="Borrar marca de ${esc(m.event)}">×</button></span></div>`).join('<hr>'), { info: '<p>Son la medida más honesta de tu rendimiento, por eso pesan en el puntaje. PB es tu mejor marca.</p>' }) : empty('Todavía no hay marcas', 'Cargá tus resultados de pista o competencia.')) + '<button class="button main wide" data-act="mark">Agregar marca</button>';
}
const markText = m => !isTimed(m) ? `${num(m.value, 2)} m` : m.value < 60 ? num(m.value, 2) : `${clock(Math.floor(m.value + 1e-6))},${Math.floor(m.value * 10 + 1e-6) % 10}`;

// ───────────── Actividades ─────────────

const SOURCE = { app: 'grabado en la app', band: 'desde la pulsera', detected: 'detectado' };
const LOOP = '<rect x="3" y="6.5" width="18" height="11" rx="5.5"/>', KIND_ICON = { run: '<circle cx="14.5" cy="4.6" r="1.7"/><path d="M7.5 10.5L11 8l3.5 1.5-2.5 4.5 3 2.5v4.5M12 14l-2.5 3.5h-4M14.5 9.5L16 12h3"/>', track: LOOP + '<rect x="7" y="10.3" width="10" height="3.4" rx="1.7"/>', walk: '<circle cx="12.5" cy="4.4" r="1.7"/><path d="M12 8.5l-1 5.5 3 2.5 1 4.5M11 14l-1 3.5L7.5 21M12 8.5L8.5 11v3M12 8.5l2 3 3 1"/>', ride: '<circle cx="6" cy="15" r="3.6"/><circle cx="18" cy="15" r="3.6"/><path d="M6 15l4-7h5l3 7M10 8l3 7"/>', strength: '<path d="M4 9v6M7 7v10M17 7v10M20 9v6M7 12h10"/>', technique: '<path d="M4 18c3-12 9-12 12-3M13 15l3 1 2-3"/>', swim: '<path d="M3 10c3-3 6 3 9 0s6 3 9 0M3 16c3-3 6 3 9 0s6 3 9 0"/>', other: '<path d="M3 12h4l3-6 4 12 3-6h4"/>' };
const workoutRow = w => `<button class="workout" data-act="workout:${w.id}"><span class="kind"><svg viewBox="0 0 24 24" aria-hidden="true">${KIND_ICON[w.kind]}</svg></span><span><b>${KINDS[w.kind].label}</b><br><span class="soft small">${date(w.start)}${w.exported ? ' · Exportado' : ''}</span></span><span class="end"><b class="nums">${w.meters > 200 ? `${num(w.meters / 1000, 1)} km` : hm(minutes(w))}</b><br><span class="soft small">${w.meters > 200 ? hm(minutes(w)) : w.avgHR ? `${num(w.avgHR)} lpm` : ''}</span></span></button>`;
function viewActivities() {
  const all = [...store.data.workouts].reverse(), pend = all.filter(w => w.pending), weeks = new Map(), monday = t => day(t, -((new Date(t).getDay() + 6) % 7)), now = monday(Date.now());
  for (const w of all.filter(w => !w.pending).slice(0, 80)) { const k = monday(w.start); weeks.set(k, [...weeks.get(k) ?? [], w]); }
  return header('Actividades') + (pend.length ? card('¿Entrenaste?', pend.map(w => workoutRow(w) + `<div class="actions"><button class="button main slim" data-act="confirm:${w.id}">Sí, guardar</button><button class="button slim" data-act="deny:${w.id}">No era eso</button></div>`).join('<hr>'), { info: '<p>Lo deduje de tu pulso y tus pasos. Si lo guardás, cuenta para tu carga y tu rendimiento.</p>' }) : '')
    + ([...weeks].map(([k, list]) => { const km = sum(list, w => w.meters) / 1000; return card(k === now ? 'Esta semana' : k === day(now, -7) ? 'Semana pasada' : `Semana del ${new Date(k).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })}`, list.map(workoutRow).join('<hr>'), { right: `<span class="soft small nums">${hm(sum(list, minutes))}${km > .2 ? ` · ${num(km, 1)} km` : ''}</span>` }); }).join('') || empty('Tu primer entrenamiento', 'Empezalo desde En vivo, o entrená con la pulsera puesta: al sincronizar lo detecto solo.')) + (all.length ? '<button class="button wide" data-act="week">Compartir resumen de la semana</button>' : '');
}
function sheetWorkout(w) {
  const r = report, rest = r.restingHR ?? 60, p = store.profile, step = Math.ceil(w.points.length / 300), hr = w.points.filter(x => x.hr != null).filter((_, i) => i % step === 0).map(x => ({ t: x.t, v: x.hr })), cuts = [w.start, ...w.laps, w.end], at = t => w.points.findLast(x => x.t <= t && x.m != null)?.m ?? 0, map = route(w.points);
  sheet(KINDS[w.kind].label, `<p class="soft small">${date(w.start)}, ${time(w.start)} · ${SOURCE[w.source]}</p>` + (map ? card('', map) : '') + card('', `<div class="grid three">${stat('Tiempo', clock(w.active))}${w.meters > 200 ? stat('Distancia', num(w.meters / 1000, 2), 'km') : ''}${pace(w) && w.kind !== 'ride' ? stat('Ritmo', clock(pace(w)), '/km') : ''}${w.avgHR ? stat('Pulso medio', num(w.avgHR)) + stat('Pulso máx', num(w.maxHR)) : ''}${stat('Carga', num(workoutLoad(w, p, rest)))}${w.avgHR ? stat('Calorías', num(kcal(w, p))) : ''}</div>${w.filled ? `<p class="soft small">Pulso completado${info('Pulso completado', '<p>El teléfono se bloqueó en un tramo. Ese pulso viene de la memoria de la pulsera, con un dato cada 5 minutos.</p>')}</p>` : ''}`)
    + (hr.length > 3 ? card('Pulso', chart({ label: 'Pulso del entrenamiento', unit: ' lpm', layers: [{ type: 'line', pts: hr, color: 'var(--track)', gap: 7e5 }] })) + card('Tiempo en zonas', zoneList(r.zones, timeInZones(w.points, rest, r.maxHR))) : '')
    + (w.reps?.length ? card('Series', w.reps.map(repRow).join(''), { info: DROP }) : '')
    + (w.laps.length ? card('Vueltas', cuts.slice(1).map((c, i) => `<div class="row"><span class="soft">${i + 1}</span><b class="nums">${clock((c - cuts[i]) / 1000)}</b><span class="nums soft">${num(at(c) - at(cuts[i]))} m</span></div>`).join('')) : '')
    + card('', `<label class="field">Tipo<select data-change="kind:${w.id}">${Object.entries(KINDS).map(([k, x]) => `<option value="${k}" ${k === w.kind ? 'selected' : ''}>${x.label}</option>`).join('')}</select></label><label class="field">Esfuerzo (1–10)<select data-change="rpe:${w.id}"><option value="">Sin dato</option>${Array.from({ length: 10 }, (_, i) => `<option ${w.rpe === i + 1 ? 'selected' : ''}>${i + 1}</option>`).join('')}</select></label>`)
    + card('Strava', `<button class="button main" data-act="export:${w.id}">Exportar archivo</button><a class="link small" href="https://www.strava.com/upload/select" target="_blank" rel="noopener">Abrir la página de subida de Strava</a>`, { info: '<p>1. Exportá y elegí «Guardar en Archivos».</p><p>2. Abrí la página de subida de Strava y elegí ese archivo. Es gratis.</p>' }) + `<button class="link danger" data-act="delete:${w.id}">Borrar actividad</button>`);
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
const guide = `<ol><li>Abrí <b>Atajos</b> → Automatización → <b>+</b>.</li><li>Elegí <b>Alarma</b> → <b>Se detiene</b> y tu alarma de la mañana.</li><li>Marcá <b>Ejecutar inmediatamente</b>.</li><li>Agregá la acción <b>Abrir URL</b> y pegá la dirección.</li></ol><button class="button" data-act="copylink">Copiar dirección</button>`;
const renewGuide = `<ol><li>En <b>Atajos</b>, creá un atajo con: <b>Abrir app</b> SideStore, acción de <b>VPN</b> para conectar SideStore (o LocalDevVPN), <b>Esperar</b> 5 s, <b>Refresh All Apps</b> de SideStore, <b>Esperar</b> 60 s y <b>VPN</b> para desconectar.</li><li>Probalo a mano: en SideStore → My Apps, Pista tiene que volver a <b>7 DAYS</b>.</li><li>En <b>Automatización → + → Hora del día</b>, elegí todos los días a una hora con Wi-Fi y el teléfono desbloqueado.</li><li>Marcá <b>Ejecutar inmediatamente</b> y elegí ese atajo.</li></ol>`;
const LINK = `bluefy://open?url=${location.origin}${location.pathname}%23volver`;
const iconGuide = () => `<ol><li>Copiá la dirección de la página del ícono.</li><li>Pegala en <b>Safari</b> (no en Bluefy).</li><li>Tocá <b>Compartir</b> → <b>Agregar a inicio</b>.</li></ol><button class="button main" data-act="copyicon">Copiar dirección</button>${more('Si ese ícono no abre Bluefy', '<ol><li>Abrí <b>Atajos</b> → <b>+</b> → acción <b>Abrir URL</b>.</li><li>Pegá la dirección de abajo.</li><li>Tocá el nombre del atajo → <b>Agregar a pantalla de inicio</b>.</li></ol><button class="button" data-act="copylink">Copiar dirección para Atajos</button>')}`;
/// Lo que registró la pulsera, sin elaborar: para controlar que mide y comparar con QWatch Pro.
function sheetRecords(ago = 0) {
  ago = Number(ago); const a = day(Date.now(), -ago), b = day(a, 1), now = Date.now(), end = Math.min(b, now), s = Object.fromEntries(SERIES.map(k => [k, store.series(k, a).filter(x => x.t >= a && x.t < b)])), start = Math.min(...['hr', 'stress', 'hrv', 'spo2'].map(k => s[k][0]?.t ?? end));
  const row = (k, name, every, unit) => { const auto = band.auto[k], list = s[k], due = Math.ceil((end - a) / 6e4 / every), last = list.at(-1); return `<div><div class="row small"><b>${name}</b><span class="soft">${list.length} de ${due}${last ? ` · última ${time(last.t)}: ${last.v}${unit}` : ''}</span></div><div class="bar"><i style="left:0;width:${clamp(list.length / due * 100, 1, 100)}%;background:var(--sky)"></i></div><p class="soft tiny">Cada ${k === 'hr' && auto?.every ? auto.every : every} min · ${auto ? auto.on ? 'automática activada' : 'la pulsera la tiene apagada' : 'sin confirmar: sincronizá'}</p></div>`; };
  const hours = Array.from({ length: 24 }, (_, i) => new Date(a).setHours(i)).filter(t => t < end).reverse(), at = (k, t) => s[k].filter(x => x.t >= t && x.t < t + 36e5), avg = l => l.length ? round(mean(l.map(x => x.v))) : '–', spots = store.data.spots.filter(x => x.t >= a && x.t < b).reverse();
  sheet('Mediciones', chips('records', [[0, 'Hoy'], [1, 'Ayer'], [2, 'Anteayer']], ago)
    + card('Automáticas', row('hr', 'Pulso', 5, ' lpm') + row('stress', 'Estrés', 30, '') + row('hrv', 'HRV', 30, ' ms') + row('spo2', 'Oxígeno', 60, ' %'), { info: '<p>«120 de 144» son las mediciones guardadas sobre las posibles a esta hora. Es normal que falten: la pulsera saltea las que salen mal o cuando no la tenés puesta.</p><p>El pulso es lo único que la pulsera deja registrar cada 5 minutos. Estrés y HRV los guarda cada 30 y el oxígeno cada hora; ese intervalo es fijo. La presión no se registra sola.</p>' })
    + (start < end || s.steps.length ? card('Por hora', `<table><thead><tr><th>Hora</th><th>Pulso</th><th>Estrés</th><th>HRV</th><th>O₂</th><th>Pasos</th></tr></thead><tbody>${hours.map(t => { const h = at('hr', t).map(x => x.v), st = at('steps', t); return `<tr><td>${time(t)}</td><td>${h.length ? `${Math.min(...h)}–${Math.max(...h)}` : '–'}</td><td>${avg(at('stress', t))}</td><td>${avg(at('hrv', t))}</td><td>${avg(at('spo2', t))}</td><td>${st.length ? sum(st, x => x.steps) : '–'}</td></tr>`; }).join('')}</tbody></table>`, { info: '<p>Pulso: mínimo y máximo de la hora. Estrés y HRV: promedio. O₂: máximo. Son los datos tal como los guarda la pulsera, para comparar con QWatch Pro.</p>' }) : card('', '<p class="soft">No hay mediciones de este día.</p>'))
    + (spots.length ? card('Medidas por vos', spots.map(x => `<div class="row small"><span>${time(x.t)} · ${NAMES[x.metric]}</span><b class="nums">${x.v}${x.v2 ? `/${x.v2}` : ''}</b></div>`).join('')) : ''));
}

function sheetSettings() {
  const p = store.profile, s = store.settings;
  sheet('Ajustes', card('Pulsera', `<div class="actions">${band.link === 'connected' ? '<button class="button main" data-act="sync">Sincronizar</button><button class="button" data-act="disconnect">Desconectar</button><button class="button" data-act="find">Buscar pulsera</button><button class="button" data-act="log">Exportar registro</button>' : Band.supported ? '<button class="button main" data-act="connect">Conectar</button><button class="button" data-act="connectany">No aparece</button><button class="button" data-act="log">Exportar registro</button>' : ''}</div>${Band.supported ? `<button class="link small" data-act="strap">${band.strap ? `${esc(band.strap.name)}: ${band.strap.on ? 'conectada' : 'buscando…'}` : 'Conectar una banda de pecho'}</button>` : bluefy}${app ? s.lastBackground ? `<p class="soft tiny">Última sincronización de fondo: ${date(s.lastBackground)}, ${time(s.lastBackground)}</p>` : '' : s.lastReturn ? `<p class="soft tiny">${esc(s.lastReturn)}</p>` : ''}`, { sub: statusText(), info: '<p>La pulsera habla con una sola app a la vez. Cerrá QWatch Pro y, si no aparece, quitale el permiso de Bluetooth en los ajustes del iPhone.</p><p>«No aparece» muestra todos los dispositivos cercanos.</p><p>«Exportar registro» guarda lo que hablaron la app y la pulsera, para encontrar fallas. Incluye tus mediciones.</p>' })
    + card('Copia de seguridad', `<div class="actions"><button class="button" data-act="backup">Guardar</button><label class="button">Restaurar<input type="file" accept=".json,application/json" data-change="restore" hidden></label></div>`, { sub: s.lastBackup ? `Última: ${date(s.lastBackup)}` : 'Todavía no guardaste ninguna', info: app ? '<p>La app guarda sola una copia en Archivos → En mi iPhone → Pista, pero se borra junto con la app. Guardá una en iCloud de vez en cuando.</p>' : '<p>Tus datos viven sólo en este teléfono, y iOS puede borrarlos si no abrís la app por varios días. Guardá una copia cada tanto.</p>' })
    + fold('Perfil', `<form data-form="profile">${profileFields(p)}<label class="field">Pulso máximo<input type="number" inputmode="numeric" name="measuredMaxHR" min="140" max="225" value="${p.measuredMaxHR ?? ''}" placeholder="por edad"></label><label class="field">Horas de sueño<input type="number" inputmode="decimal" name="sleepNeedHours" min="6" max="11" step="0.5" value="${p.sleepNeedHours}"></label>${check('tracksCycle', 'Seguir mi ciclo', p.tracksCycle)}<button class="button main">Guardar perfil</button></form>`, { info: '<p>Se usa para las zonas, el VO₂ máx y las calorías.</p><p>Si mediste tu pulso máximo en un test, cargalo: es más preciso que el estimado por edad. En horas de sueño poné las que necesitás para sentirte bien.</p>' })
    + (app ? card('', `<label class="field"><span>Avisos del teléfono${info('Avisos', '<p>A la mañana, tu preparación y cómo dormiste, con las señales de que te podés estar enfermando. A la noche, si la pulsera no llega con la batería.</p><p>Salen cuando la app sincroniza de fondo: la hora la decide iPhone.</p>')}</span><input type="checkbox" data-change="alerts" ${s.alerts === false ? '' : 'checked'}></label>`) : '')
    + (app ? fold('Que se renueve sola', renewGuide, { info: '<p>Apple hace vencer a los 7 días las apps instaladas por afuera de la App Store. SideStore la renueva desde el teléfono; con esta automatización lo intenta todos los días.</p><p>En SideStore → My Apps ves cuántos días quedan. Si baja de 5, abrí SideStore y tocá el contador.</p>' }) : fold('Ícono en la pantalla de inicio', iconGuide(), { info: '<p>El ícono abre Pista dentro de Bluefy. Si ya estaba abierta, vuelve sin recargar para no cortar la conexión.</p><p>En Ajustes → Pulsera ves si la última vez volvió sin recargar.</p>' })
    + fold('Abrir sola a la mañana', guide))
    + '<button class="button wide" data-act="records">Ver todas las mediciones</button>'
    + fold('Avanzado', `<form data-form="account"><label class="field">Usuario de QWatch<input name="account" value="${esc(s.account ?? '')}" placeholder="pista" autocapitalize="off" autocorrect="off" maxlength="60"></label><button class="button">Guardar</button></form>`, { info: '<p><b>Usuario de QWatch:</b> si no llegan sueño ni oxígeno, poné la parte de tu mail anterior a la @ de QWatch Pro.</p>' }));
}
const SHEETS = {
  checkin: () => sheet('Esta mañana', `<form data-form="checkin">${card('', scale('energy', 'Energía', 'Agotada', 'Con todo', 3) + scale('soreness', 'Dolor muscular', 'Nada', 'Mucho', 2) + scale('mood', 'Ánimo', 'Bajo', 'Muy bueno', 3) + '<hr>' + check('symptoms', 'Síntomas: garganta, congestión, fiebre o malestar') + check('alcohol', 'Alcohol anoche') + (store.profile.tracksCycle ? check('periodStart', 'Hoy empezó el período') : '') + '<button class="button main">Guardar</button>')}</form>`),
  mark: () => sheet('Nueva marca', `<form data-form="mark">${card('', `<label class="field">Prueba<select name="event">${EVENTS.map(e => `<option ${e === '1500 m' ? 'selected' : ''}>${e}</option>`).join('')}</select></label><label class="field">Fecha<input type="date" name="date" value="${iso(Date.now())}" max="${iso(Date.now())}" required></label><label class="field"><span>Resultado${info('Resultado', '<p>Carreras: minutos:segundos,décimas (4:41,2) o sólo segundos (12,34).</p><p>Saltos y lanzamientos: metros (5,48).</p>')}</span><input name="value" placeholder="4:41,2 o 5,48" required autocomplete="off"></label><button class="button main">Guardar</button>`)}</form>`),
  race: () => { const c = store.settings.competition; sheet('Competencia', `<form data-form="race">${card('', `<label class="field">Nombre<input name="name" value="${esc(c?.name)}" placeholder="Nacional"></label><label class="field">Fecha<input type="date" name="date" value="${iso(c?.date ?? Date.now() + 28 * DAY)}" min="${iso(Date.now())}" required></label><button class="button main">Guardar</button>${c ? '<button type="button" class="link danger" data-act="norace">Quitar competencia</button>' : ''}`)}</form>`); },
  kinds: () => sheet('Elegí actividad', `<div class="kinds">${Object.entries(KINDS).map(([k, x]) => `<button class="button" data-act="begin:${k}"><svg viewBox="0 0 24 24" aria-hidden="true">${KIND_ICON[k]}</svg>${x.label}</button>`).join('')}</div>${card('', `<label class="field"><span>Zona objetivo${info('Zona objetivo', '<p>Te avisa por voz si te pasás o te quedás corta durante más de 15 segundos. En las series no interviene.</p>')}</span><select data-change="zone"><option value="">Sin objetivo</option>${report.zones.map(z => `<option value="${z.id}" ${Number(store.settings.zone) === z.id ? 'selected' : ''}>Z${z.id} · ${z.low}–${z.high}</option>`).join('')}</select></label><label class="field">Avisos por voz<input type="checkbox" data-change="voice" ${store.settings.voice === false ? '' : 'checked'}></label>`)}`),
  series: () => { const p = store.settings.plan ?? { reps: 6, by: 'm', work: 400, rest: 120 }; sheet('Series', `<form data-form="series">${card('', `<label class="field">Repeticiones<input type="number" inputmode="numeric" name="reps" min="1" max="60" value="${p.reps}" required></label><label class="field">Cada una<span class="pair"><input type="number" inputmode="numeric" name="work" min="5" max="10000" value="${p.work}" required aria-label="Cuánto dura cada repetición"><select name="by" aria-label="Unidad"><option value="m">metros</option><option value="s" ${p.by === 's' ? 'selected' : ''}>segundos</option></select></span></label><label class="field">Pausa (segundos)<input type="number" inputmode="numeric" name="rest" min="5" max="1800" value="${p.rest}" required></label><button class="button main">Empezar</button><button type="button" class="button" data-act="noseries">Sin series programadas</button>`, { info: '<p>Entrá en calor con el entrenamiento ya corriendo y, cuando estés lista, tocá «Empezar series».</p><p>Por metros: tocá el botón al terminar cada repetición. Por segundos: corta sola. La pausa siempre corre sola y la voz te avisa cuándo salir.</p>' })}</form>`); },
  finish: () => sheet(`¿Qué tan duro fue?${info('Esfuerzo percibido', '<p>En series, saltos y fuerza el pulso no muestra toda la carga: este número la corrige.</p>')}`, `<form data-form="finish">${card('', '<p class="mid" id="rpe">5 · Exigente</p><input type="range" name="rpe" min="1" max="10" value="5" data-input="rpe" aria-label="Esfuerzo percibido"><button class="button main">Guardar</button><button type="button" class="button" data-act="goon">Seguir entrenando</button><button type="button" class="link danger" data-act="discard">Descartar</button>')}</form>`),
};
const RPE = ['Muy suave', 'Suave', 'Cómodo', 'Algo duro', 'Exigente', 'Duro', 'Duro', 'Muy duro', 'Casi máximo', 'Máximo'];

// ───────────── Pintar ─────────────

const TABS = { hoy: ['Hoy', '<path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/><circle cx="12" cy="12" r="4"/>', viewToday], vivo: ['En vivo', '<path d="M2 12h5l2.5-7 5 14 2.5-7h5"/>', viewLive], sueno: ['Sueño', '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>', viewSleep], rendimiento: ['Rendimiento', '<path d="M3 18l6-6 4 4 8-9M15 7h6v6"/>', viewPerformance], actividades: ['Actividades', '<rect x="2.5" y="6" width="19" height="12" rx="6"/><rect x="7" y="10" width="10" height="4" rx="2"/>', viewActivities] };
function render(top = false) {
  clearCharts(); const on = store.settings.onboarded; $('#tabs').hidden = !on;
  if (!on) { $('#main').innerHTML = viewWelcome(); return; }
  const was = top ? [] : [...$('#main').querySelectorAll('details')].map(d => d.open);
  $('#main').innerHTML = '<div id="again"></div>' + TABS[tab][2](); const now = [...$('#main').querySelectorAll('details')]; if (now.length === was.length) now.forEach((d, i) => { d.open = was[i]; }); $('#tabs').innerHTML = Object.entries(TABS).map(([k, [n, svg]]) => `<button data-act="tab:${k}" ${k === tab ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${svg}</svg>${n}</button>`).join('');
  paintStatus(); if (top) scrollTo(0, 0);
}
function viewWelcome() {
  return header('Pista') + `<p class="soft">Tu pulsera H59, pensada para atletismo.</p><form data-form="welcome">${card('Tus datos', profileFields(store.profile, true) + '<button class="button main">Empezar</button>', { info: '<p>Se usan para las zonas cardíacas, el VO₂ máx y las calorías. Todo queda en este teléfono: sin cuentas ni servidores.</p>' })}</form>${Band.supported ? '' : card('Falta un paso', bluefy, { cls: 'warn' })}<a class="button" href="?demo=peak">Ver con datos de ejemplo</a><label class="link">Restaurar una copia<input type="file" accept=".json,application/json" data-change="restore" hidden></label>`;
}
const statusText = () => demo ? 'Estás viendo datos de ejemplo.' : band.syncing ? `Sincronizando · ${band.syncing}` : band.link === 'connected' ? `Conectada${band.battery != null ? ` · ${band.battery} % de batería` : ''}${band.charging ? ' · cargando' : ''}` : band.link === 'connecting' ? `Conectando: ${band.step.toLowerCase()}…` : band.link === 'lost' ? 'Desconectada. Reintento sola mientras la app esté abierta.' : 'Sin conectar';
const AGAIN = app ? '<p>La app la reconecta sola apenas la encuentra. Si tarda, acercá la pulsera y cerrá QWatch Pro.</p><p>No se pierde nada: la pulsera sigue midiendo y al reconectar baja lo que falta.</p><p>Si cambiaste de pulsera, tocá Reconectar y elegila.</p>' : '<p>Al recargar la página o cerrar Bluefy, iPhone corta el Bluetooth y puede pedir elegir la pulsera otra vez. Si Bluefy te ofrece <b>permitir conexiones futuras en segundo plano</b> con este dispositivo, dejalo activado.</p><p>No se pierde nada: la pulsera sigue midiendo y al reconectar baja lo que falta.</p><p>Si no aparece en la lista, cerrá QWatch Pro y apagá y prendé el Bluetooth del iPhone.</p>';
function paintStatus() {
  const again = $('#again'), busy = band.link === 'connecting'; if (again) {
    again.hidden = demo || !Band.supported || !(busy || band.link === 'lost' || (band.link === 'off' && store.settings.bandId));
    if (!again.hidden) { const text = busy ? `Conectando…` : 'Pulsera desconectada', key = text + band.step; if (again.dataset.key !== key) { again.dataset.key = key; again.innerHTML = card('', `<div class="row"><div><h2>${text}${info('Reconectar', AGAIN)}</h2>${busy ? `<p class="soft small">${band.step}</p>` : ''}</div><button class="button ${busy ? '' : 'main'} slim" data-act="connect">${busy ? 'Elegir otra vez' : 'Reconectar'}</button></div>`); } } else delete again.dataset.key;
  }
  const el = $('#status'), note = $('#notice'); if (!el) return; const last = store.settings.lastSync, on = band.link === 'connected', cell = `<svg class="cell" viewBox="0 0 26 14" aria-hidden="true"><rect x="1" y="1" width="21" height="12" rx="3.5"/><path d="M24.5 5v4"/><rect class="fill" x="3.5" y="3.5" width="${16 * clamp(band.battery ?? 0, 0, 100) / 100}" height="7" rx="1.5"/></svg>`;
  el.innerHTML = demo ? '<a class="pill" href="./">Salir</a>' : band.syncing || band.link === 'connecting' ? `<span class="pill"><i class="spin"></i>${band.syncing ? `Bajando ${band.progress}` : 'Conectando'}</span>` : on ? `<button class="pill" data-act="sync" aria-label="${statusText()}. Sincronizar">${band.battery != null ? `${cell}${band.battery} %` : 'Conectada'}<svg class="redo" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.5-5.8M20 3.5V8h-4.5"/></svg></button>` : '<button class="pill main" data-act="connect">Conectar</button>';
  if (note) { const old = !on && last && !demo && Date.now() - last > 36e5; note.hidden = !band.error && !old; note.innerHTML = `${band.error ? `<p>${esc(band.error)}</p>` : ''}${old ? `<p>Datos de ${date(last)}, ${time(last)}</p>` : ''}`; }
}
function paintLive() { const a = $('#pulse'), b = $('#clock'); if (a) a.innerHTML = pulseCard(); if (b && recorder.w) b.innerHTML = clockCard(); if ($('#phase')) $('#phase').textContent = phaseClock(); if (!$('#pocket').hidden && recorder.w) $('#pocket-info').textContent = `${clock(recorder.elapsed())} · ${band.hr ?? '–'} lpm`; }
let toastTimer; function toast(t) { const el = $('#toast'), host = $('#sheet').open ? $('#sheet') : document.body; host.append(el); el.textContent = t; el.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('on'), 4500); }
/// Recalcula todo. Si hay una hoja abierta, espera a que se cierre para no mover la pantalla.
function refresh() { const h = store.history(); h.bandBattery = demo ? 64 : band.battery; report = analyze(h); if ($('#sheet').open) dirty = true; else render(); }

// ───────────── Acciones ─────────────

async function sync() {
  if (demo || recorder.phase !== 'idle') return;
  // Se retoma desde la última sincronización que terminó, no desde el último dato: si una se corta, no quedan huecos.
  const done = await band.sync(store.settings.syncedTo, store.settings.richTo, (k, v) => k === 'nights' ? v.forEach(n => store.saveNight(n)) : store.saveSeries(k, v)); if (!done) return;
  store.set('syncedTo', Date.now()); if (done.rich) store.set('richTo', Date.now());
  store.set('lastSync', Date.now()); store.fillGaps(); keepCopy(); const now = Date.now(), from = day(now, -7);
  const found = detectWorkouts({ hr: store.series('hr', from), steps: store.series('steps', from), existing: store.data.workouts, ignored: store.data.ignored, profile: store.profile, rest: report.restingHR ?? 60, bandEnded: pendingEnds, now });
  found.forEach(w => store.saveWorkout(w)); pendingEnds = pendingEnds.filter(e => now - e < 36e5 && !store.data.workouts.some(w => w.source === 'band' && Math.abs(w.end - e) < 15e5));
  refresh(); notices(); if (found.length) toast(found.some(w => w.pending) ? 'Encontré un entrenamiento: confirmalo en Actividades.' : 'Guardé el entrenamiento de la pulsera.');
}
/// Avisos del teléfono (sólo en la app): el resumen de la mañana, y cargar la pulsera antes de dormir.
function notices() {
  if (!app || store.settings.alerts === false) return; const now = Date.now(), today = day(now), hour = new Date(now).getHours(), s = report.sleep, sent = store.settings.sent ?? {}, once = (id, title, body) => { if (sent[id] === today) return; sent[id] = today; store.set('sent', sent); if (document.hidden) app.notify({ id, title, body }).catch(() => {}); };
  if (s && hour >= 5 && hour < 14 && now - nightEnd(s.night) > 15 * 6e4) { // no avisar por un despertar en medio de la noche
    const ill = report.illness.level, R = report.readiness, top = report.insights.find(i => ['alert', 'warning'].includes(i.severity) && i.id !== 'ill');
    once('manana', ill === 'alert' ? ILLNESS.alert : R ? `Preparación ${R.score} · ${R.title}` : `Dormiste ${hm(asleep(s.night))}`, `${ill === 'alert' ? report.illness.signs.slice(0, 2).join('. ') : ill === 'watch' ? ILLNESS.watch : `Sueño ${s.score}/100, ${hm(asleep(s.night))}`}.${top ? ` ${top.title}.` : ''}`);
  }
  if (band.battery != null && band.battery <= 25 && !band.charging && hour >= 19) once('bateria', `Pulsera con ${band.battery} % de batería`, 'Cargala antes de dormir para no perder la noche.');
}
async function connect(f) {
  if (!Band.supported) { sheet('Conectar la pulsera', card('', bluefy)); return; }
  try { await f(); if ($('#sheet').open) sheetSettings(); } catch (e) { if (e.name !== 'NotFoundError' && e.name !== 'AbortError') { if (!band.error || !$('#notice') || $('#sheet').open) toast(band.error ?? 'No pude conectar. Probá de nuevo con la pulsera cerca.'); }; }
}
/// iPhone no deja descargar desde una página: se usa el menú Compartir, y si no hay, se copia el texto.
async function share(name, text, type) {
  const file = new File([text], name, { type });
  try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return true; } } catch (e) { if (e.name === 'AbortError') return false; }
  if (!/iPhone|iPad/.test(navigator.userAgent)) { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4); return true; }
  try { await navigator.clipboard.writeText(text); toast('No pude abrir Compartir. Copié el contenido: pegalo en una nota.'); return true; } catch { toast('Este navegador no deja guardar archivos.'); return false; }
}
/// En la app: una copia automática en el teléfono, visible en Archivos → En mi iPhone → Pista.
let copied = 0;
async function keepCopy(force) { if (!app || demo || !store?.settings.onboarded || (!force && Date.now() - copied < 6e5)) return; copied = Date.now(); try { await app.save(store.backup()); } catch { copied = 0; } }
let lock = null;
/// Que la pantalla no se apague mientras se graba.
async function keepAwake(on) {
  navigator.bluetooth?.setScreenDimEnabled?.(on); // propio de Bluefy
  if (!on) { lock?.release?.().catch(() => {}); lock = null; } else if (!lock || lock.released) lock = await navigator.wakeLock?.request('screen').catch(() => null) ?? null;
}
async function copy(text) { try { await navigator.clipboard.writeText(text); toast('Dirección copiada'); } catch { prompt('Copiá esta dirección:', text); } }
/// Todas las mediciones puntuales, una detrás de otra.
let lastCheck = 0;
async function checkAll(auto = false) {
  if (demo) return toast('Con datos de ejemplo no hay pulsera para medir.');
  lastCheck = Date.now(); keepAwake(true); let n = 0; const p = band.measureAll(CHECK, r => { n++; store.upsert('spots', { ...r, id: uid() }, 'id', 't'); if (tab === 'vivo') render(); }); if (tab === 'vivo') render();
  await p; if (!store.settings.repeat && recorder.phase === 'idle') keepAwake(false); if (tab === 'vivo') render();
  if (!auto) toast(n === CHECK.length ? 'Listo: guardé las 4 mediciones.' : n ? `Guardé ${n} de ${CHECK.length}. Las otras no salieron: ajustá la pulsera y quedate quieta.` : 'No pude medir. Ajustá la pulsera, quedate quieta y probá de nuevo.');
  sync();
}
const find = id => store.data.workouts.find(w => w.id === id), closeSheet = () => $('#sheet').close();
const ACT = {
  info: (_, el) => { $('#info').innerHTML = `<h2>${el.dataset.title}</h2><div>${el.dataset.text}</div><button class="button wide" data-act="infook">Entendido</button>`; $('#info').showModal(); }, infook: () => $('#info').close(), perf: k => { perf = k; render(); },
  tab: k => { const was = tab; tab = k; metric = null; if (k === 'vivo') band.startLive(); else if (was === 'vivo' && recorder.phase === 'idle' && !demo) band.stopLive(); render(true); },
  metric: k => { metric = k; render(true); }, back: () => { metric = null; render(true); }, range: n => { range = Number(n); render(); },
  settings: sheetSettings, close: closeSheet, connect: () => connect(() => band.choose()), connectany: () => connect(() => band.choose(true)), disconnect: () => { band.disconnect(); store.set('bandId', null); sheetSettings(); }, strap: () => connect(() => band.chooseStrap()), sync: () => { closeSheetIfOpen(); sync(); },
  checkall: () => checkAll(), cancelcheck: () => band.cancel(), records: n => sheetRecords(n || 0),
  copylink: () => copy(LINK), copyicon: () => copy(new URL('icono.html', location.href.split(/[?#]/)[0]).href),
  measure: async m => { if (demo) return toast('Con datos de ejemplo no hay pulsera para medir.'); const p = band.measure(m); render(); const r = await p; if (r) store.upsert('spots', { ...r, id: uid() }, 'id', 't'); else toast('No pude medir. Ajustá la pulsera, quedate quieta y probá de nuevo.'); render(); },
  begin: k => k === 'track' ? SHEETS.series() : begin(k), noseries: () => begin('track'), rep: () => { speak(recorder.coach.tap(recorder.elapsed(), live())); render(); },
  find: async () => { try { await band.find(); toast('Listo: fijate si vibra o se prende.'); } catch { toast('Conectá la pulsera primero.'); } }, week: shareWeek,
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
function begin(k, plan = null) { closeSheet(); recorder.start(k, Date.now(), new Coach({ plan, zone: Number(store.settings.zone) || null })); keepAwake(true); band.startLive(); band.sport(true); render(true); }
/// Lo que el acompañante necesita saber en cada momento.
const live = () => { const hr = band.hr; return { hr, zone: hr ? report.zones.findLast(z => hr >= z.low)?.id ?? 0 : null, meters: recorder.w?.meters ?? 0, gps: !!KINDS[recorder.w?.kind]?.gps }; };
function speak(list) {
  if (!list.length || store.settings.voice === false) return; const text = list.join('. ');
  if (app) return void app.say(text).catch(() => {});
  if (globalThis.speechSynthesis) { const u = new SpeechSynthesisUtterance(text); u.lang = 'es-AR'; speechSynthesis.speak(u); }
}
async function shareWeek() {
  const days = report.days.slice(-7), from = days[0].day, P = report.performance, c = store.settings.competition, n = c && daysBetween(Date.now(), c.date);
  const text = weekText({ name: store.profile.name, days, load: report.load, performance: P, status: STATUS[P.status][0], workouts: store.data.workouts.filter(w => !w.pending && w.start >= from), marks: store.data.marks.filter(m => m.date >= from).map(m => `${m.event}, ${markText(m)}`), competition: n > 0 ? `${c.name}: faltan ${n} días` : null, hm, clock, kind: w => KINDS[w.kind].label, date });
  try { if (navigator.share) return void await navigator.share({ text }); } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(text); toast('Copié el resumen: pegalo en un mensaje.'); } catch { prompt('Copiá el resumen:', text); }
}
function endWorkout() { keepAwake(false); band.sport(false); closeSheet(); if (tab !== 'vivo') band.stopLive(); refresh(); sync(); }
const readProfile = d => ({ ...store.profile, name: d.name.trim(), sex: d.sex, birth: fromIso(d.birth), heightCm: Number(d.heightCm), weightKg: Number(d.weightKg), discipline: d.discipline });
const FORMS = {
  series: d => { const plan = { reps: clamp(Math.round(Number(d.reps)) || 1, 1, 60), by: d.by === 's' ? 's' : 'm', work: clamp(Number(d.work) || 200, 5, 10000), rest: clamp(Number(d.rest) || 60, 5, 1800) }; store.set('plan', plan); begin('track', plan); },
  welcome: d => { store.set('profile', readProfile(d)); store.set('onboarded', true); store.set('since', Date.now()); navigator.storage?.persist?.(); refresh(); scrollTo(0, 0); },
  profile: d => { store.set('profile', { ...readProfile(d), measuredMaxHR: d.measuredMaxHR ? Number(d.measuredMaxHR) : null, sleepNeedHours: Number(d.sleepNeedHours) || 8.5, tracksCycle: !!d.tracksCycle }); dirty = true; toast('Perfil guardado'); },
  account: d => { store.set('account', d.account.trim()); band.relogin(); toast('Guardado. Volvé a sincronizar.'); },
  checkin: d => { store.upsert('checkIns', { day: day(Date.now()), energy: Number(d.energy), soreness: Number(d.soreness), mood: Number(d.mood), symptoms: !!d.symptoms, alcohol: !!d.alcohol, periodStart: !!d.periodStart }, 'day', 'day'); dirty = true; closeSheet(); },
  mark: d => { const v = parseMark(d.value); if (v == null) return toast('No entiendo el resultado. Ejemplos: 4:41,2 · 12,34 · 5,48'); store.upsert('marks', { event: d.event, date: fromIso(d.date) + 432e5, value: v }, 'id', 'date'); dirty = true; closeSheet(); },
  race: d => { store.set('competition', { name: d.name.trim() || 'Competencia', date: fromIso(d.date) }); dirty = true; closeSheet(); },
  finish: d => { const w = recorder.finish(); if (w) { store.saveWorkout({ ...w, rpe: Number(d.rpe) }); toast('Entrenamiento guardado'); } else toast('Duró menos de un minuto: no se guardó.'); endWorkout(); },
};
const CHANGE = {
  zone: (_, v) => store.set('zone', v), voice: (_, __, el) => { store.set('voice', el.checked); if (el.checked) speak(['Voz activada']); }, alerts: async (_, __, el) => { const on = el.checked && await app.allowNotices().catch(() => false); store.set('alerts', on); if (el.checked && !on) { el.checked = false; toast('Activá las notificaciones de Pista en Ajustes del iPhone.'); } },
  repeat: (_, __, el) => { store.set('repeat', el.checked); keepAwake(el.checked); if (el.checked && band.link === 'connected' && !demo) checkAll(true); },
  kind: (id, v) => { store.saveWorkout({ ...find(id), kind: v }); dirty = true; sheetWorkout(find(id)); }, rpe: (id, v) => { store.saveWorkout({ ...find(id), rpe: v ? Number(v) : null }); dirty = true; sheetWorkout(find(id)); },
  restore: async (_, __, el) => { const f = el.files[0]; if (!f || (store.lastSample && !confirm('Esto reemplaza los datos que hay ahora en la app. ¿Seguir?'))) return; try { await store.restore(await f.text()); closeSheetIfOpen(); refresh(); toast('Copia restaurada'); } catch (e) { toast(e.message); } },
};

document.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (!el) return; const [k, ...a] = el.dataset.act.split(':'); if (k === 'info') e.preventDefault(); ACT[k]?.(a.join(':'), el); });
document.addEventListener('change', e => { const c = e.target.dataset?.change; if (c) { const [k, ...a] = c.split(':'); CHANGE[k](a.join(':'), e.target.value, e.target); } });
document.addEventListener('input', e => { if (e.target.dataset?.input === 'rpe') $('#rpe').textContent = `${e.target.value} · ${RPE[e.target.value - 1]}`; });
document.addEventListener('submit', e => { e.preventDefault(); FORMS[e.target.dataset.form](Object.fromEntries(new FormData(e.target))); });
$('#sheet').addEventListener('close', () => { if ($('#toast').parentNode !== document.body) document.body.append($('#toast')); if (dirty) { dirty = false; refresh(); } });
$('#sheet').addEventListener('cancel', e => { if (recorder.phase === 'paused' && e.target.querySelector('[data-form=finish]')) e.preventDefault(); });

for (const d of document.querySelectorAll('dialog')) d.addEventListener('click', e => { if (e.target === d && !d.querySelector('[data-form=finish]')) d.close(); }); // tocar afuera cierra

// Modo bolsillo: pantalla negra; se sale manteniendo apretado.
let hold, dim; const pocket = $('#pocket'), peek = () => { pocket.classList.add('seen'); paintLive(); clearTimeout(dim); dim = setTimeout(() => pocket.classList.remove('seen'), 3500); };
pocket.addEventListener('pointerdown', e => { e.preventDefault(); peek(); hold = setTimeout(() => { pocket.hidden = true; document.exitFullscreen?.().catch(() => {}); render(); }, 2000); });
for (const t of ['pointerup', 'pointercancel']) pocket.addEventListener(t, () => clearTimeout(hold)); pocket.addEventListener('contextmenu', e => e.preventDefault());

setInterval(() => { if (recorder.phase !== 'running') return; const c = recorder.coach, was = c.phase; speak(c.tick(recorder.elapsed(), live())); if (c.phase !== was) render(); else paintLive(); }, 1000);
let hiddenAt = 0, alive = 0;
/// Con la app abierta, bajar lo nuevo de la pulsera cada 5 minutos (y medir, si está pedido).
setInterval(() => {
  if (document.hidden) { alive = Date.now(); }
  if (!store || demo || recorder.phase !== 'idle' || band.link !== 'connected' || band.syncing || band.checking || $('#sheet').open) return;
  if (store.settings.repeat && Date.now() - lastCheck > EVERY) checkAll(true); else if (Date.now() - (store.settings.lastSync ?? 0) > EVERY) sync();
}, 15000);
addEventListener('pagehide', () => band.release());
addEventListener('pageshow', e => { if (e.persisted) band.wake(store?.settings.bandId); });
/// Al volver a la app: reconectar, seguir grabando y traer lo que midió la pulsera mientras tanto.
document.addEventListener('visibilitychange', () => comeBack());
// Bluefy avisa por su cuenta cuando pasa a segundo plano o vuelve.
navigator.bluetooth?.addEventListener?.('backgroundstatechanged', e => { band.mark(`Bluefy: cambio de segundo plano ${JSON.stringify(e.detail ?? e.value ?? e.target?.value ?? '')}`); setTimeout(comeBack, 300); });
/// El ícono abre esta misma dirección con «#volver»: no recarga. Se limpia para que el próximo toque también cuente como cambio.
const cleanHash = () => { if (location.hash) history.replaceState(null, '', location.pathname + location.search); };
addEventListener('hashchange', () => { if (location.hash !== '#volver') return; cleanHash(); returned('Volviste con el ícono sin recargar'); comeBack(); });
function returned(text) { band.mark(text); if (store && !demo) store.set('lastReturn', `${time(Date.now())} · ${text}${band.link === 'connected' ? ', pulsera conectada' : ''}.`); }
// Si el navegador abre Pista en otra pestaña, la anterior suelta la pulsera: sólo puede haber una conectada.
const tabs = !demo && globalThis.BroadcastChannel ? new BroadcastChannel('pista') : null; if (tabs) { tabs.onmessage = () => { if (band.link !== 'off' && recorder.phase === 'idle') { band.mark('Se abrió Pista en otra pestaña'); band.disconnect(); } }; tabs.postMessage('abierta'); }
// La app avisa cuando la pulsera volvió a estar conectada.
addEventListener('pulsera-cerca', () => { if (store && !demo) band.wake(store.settings.bandId); });
/// Lo llama la app cuando iOS le da un rato de fondo.
globalThis.pistaDeFondo = async () => {
  await booted; // recién abierta, los datos todavía se están leyendo
  if (!store || demo || !store.settings.onboarded || recorder.phase !== 'idle') return;
  await band.wake(store.settings.bandId);
  for (let i = 0; i < 50 && band.link !== 'connected'; i++) await new Promise(r => setTimeout(r, 200));
  if (band.link === 'connected' && !band.syncing && Date.now() - (store.settings.lastSync ?? 0) > 3 * EVERY) { band.mark('Sincronización de fondo'); await sync(); store.set('lastBackground', Date.now()); }
  // iOS duerme la app cuando esto termina: no soltar una descarga a medias, la haya empezado quien la haya empezado.
  for (let i = 0; i < 120 && band.syncing; i++) await new Promise(r => setTimeout(r, 500));
};
async function comeBack() {
  if (document.hidden) { hiddenAt ||= Date.now(); keepCopy(); return; }
  if (hiddenAt) { if (!app) returned(`Volviste después de ${Math.round((Date.now() - hiddenAt) / 6e4)} min sin recargar`); band.mark(`Estuvo ${Math.round((Date.now() - hiddenAt) / 1000)} s en segundo plano; siguió funcionando ${Math.max(0, Math.round((alive - hiddenAt) / 1000))} s`); hiddenAt = alive = 0; }
  if (!store || demo) return;
  if (recorder.phase !== 'idle' || store.settings.repeat) keepAwake(true); if (recorder.phase !== 'idle') { /* sigue grabando */ } else if (store.settings.onboarded && day(report.now) !== day(Date.now())) refresh();
  if (band.link === 'connected' && Band.supported) await band.wake(store.settings.bandId);
  if (band.link === 'connected') { if (Date.now() - (store.settings.lastSync ?? 0) > EVERY) sync(); } else if (Band.supported) await band.wake(store.settings.bandId);
}

async function boot() {
  if (demo) {
    const h = demoHistory(Date.now(), ['peak', 'build', 'ill'].includes(demo) ? demo : 'peak'); store = new Store(null); for (const k of SERIES) store.saveSeries(k, h[k]); h.nights.forEach(n => store.saveNight(n)); h.workouts.forEach(w => store.saveWorkout(w)); h.checkIns.forEach(c => store.upsert('checkIns', c, 'day', 'day')); h.marks.forEach(m => store.upsert('marks', m, 'id', 'date'));
    store.set('profile', h.profile); store.set('competition', h.competition); store.set('onboarded', true); store.set('lastSync', Date.now()); const now = Date.now(); band.link = 'connected'; band.battery = 64; band.auto = { hr: { on: true, every: 5 }, stress: { on: true }, hrv: { on: true }, spo2: { on: true } }; band.hr = 149; band.hrAt = now + 1e9; band.trace = Array.from({ length: 150 }, (_, i) => ({ t: now - (150 - i) * 2000, v: Math.round(142 + 14 * Math.sin(i / 16) + 3 * Math.sin(i / 3)) }));
  } else {
    let db = null; try { db = await openDB(); } catch { /* sigue en memoria */ }
    store = await new Store(db, () => toast('No pude guardar en el teléfono. Fijate si hay espacio libre.')).load(); if (!db) toast('Este navegador no deja guardar datos: lo de hoy se pierde al cerrar.');
    const d = store.settings.draft; if (d?.active > 120) { store.saveWorkout({ ...d, pending: true }); toast('Recuperé un entrenamiento que había quedado sin cerrar.'); } if (d) store.set('draft', null);
  }
  if (!TABS[tab]) tab = 'hoy'; enableTips($('#main')); enableTips($('#sheet')); refresh();
  if (app && !demo && !store.settings.onboarded) try { const c = await app.load(); if (c) { await store.restore(c); refresh(); toast('Recuperé tus datos de la copia automática.'); } } catch { /* sin copia */ }
  cleanHash(); if (!demo && store.settings.onboarded && Band.supported) { if (!app) returned(`La página se cargó de nuevo; Bluefy ${navigator.bluetooth.getDevices ? 'permite' : 'no permite'} reconectar sin elegir`); band.resume(store.settings.bandId).then(paintStatus); if (store.settings.repeat) keepAwake(true); }
}
const booted = boot().catch(e => { console.error(e); $('#main').innerHTML = `<section class="card alert"><h2>No pude abrir Pista</h2><p>${esc(e.message)}</p><button class="button" onclick="location.reload()">Reintentar</button></section>`; });
