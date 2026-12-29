import { day, sum, MIN, HOUR } from './util.js?v=7';
/// Protocolo BLE de la pulsera H59 (familia QC Wireless / Colmi, app QWatch Pro).
/// Basado en la ingeniería inversa de OpenH59; las notificaciones 0x73/0x77/0x78 salen de la
/// documentación comunitaria de la misma familia. Código puro, sin Bluetooth: se prueba en Node.

export const UUID = {
  command: '6e40fff0-b5a3-f393-e0a9-e50e24dcca9e', commandWrite: '6e400002-b5a3-f393-e0a9-e50e24dcca9e', commandNotify: '6e400003-b5a3-f393-e0a9-e50e24dcca9e',
  rich: 'de5bf728-d711-4e47-af26-65e3012a5dc7', richWrite: 'de5bf72a-d711-4e47-af26-65e3012a5dc7', richNotify: 'de5bf729-d711-4e47-af26-65e3012a5dc7',
};
const C = { time: 1, battery: 3, hrHistory: 21, hrLog: 22, spo2Auto: 0x2c, stressAuto: 0x36, stress: 55, hrvAuto: 0x38, hrv: 57, steps: 67, realtime: 105, realtimeStop: 106, notify: 0x73, sport: 0x77, sportTick: 0x78, find: 0x50 };
export const METRICS = { hr: 1, pressure: 2, spo2: 3, stress: 8 };
const METRIC_OF = { ...Object.fromEntries(Object.entries(METRICS).map(([k, v]) => [v, k])), 6: 'hr' }; // 6: pulso continuo, según la familia Colmi
const AUTO = { hr: C.hrLog, stress: C.stressAuto, hrv: C.hrvAuto, spo2: C.spo2Auto };

const checksum = p => sum(p) & 255;
/// 16 bytes: comando, 14 de datos, checksum.
export const packet = (cmd, sub = []) => { const p = [cmd, ...sub, ...Array(14 - sub.length).fill(0)]; return [...p, checksum(p)]; };
export const isValid = p => p.length === 16 && checksum(p.slice(0, 15)) === p[15];
export function crc16(data) { let c = 0xffff; for (const b of data) { c ^= b; for (let i = 0; i < 8; i++) c = c & 1 ? (c >> 1) ^ 0xa001 : c >> 1; } return c; }
/// Canal "rico": 0xBC | tipo | largo LE | crc16 LE | cuerpo.
export const richFrame = (type, body = []) => { const c = crc16(body); return [0xbc, type, body.length & 255, body.length >> 8, c & 255, c >> 8, ...body]; };

const bcd = v => (Math.floor(v / 10) << 4) | v % 10, unbcd = b => (b >> 4) * 10 + (b & 15);
export const ask = {
  setTime: t => { const d = new Date(t); return packet(C.time, [bcd(d.getFullYear() % 100), bcd(d.getMonth() + 1), bcd(d.getDate()), bcd(d.getHours()), bcd(d.getMinutes()), bcd(d.getSeconds()), 1]); },
  battery: () => packet(C.battery), find: () => packet(C.find, [0x55, 0xaa]),
  /// El reloj de la pulsera es local "ingenuo": se pide la medianoche local como si fuera UTC.
  hr: d => { const m = new Date(day(d)), t = m.getTime() / 1000 - m.getTimezoneOffset() * 60; return packet(C.hrHistory, [0, 8, 16, 24].map(s => (t >>> s) & 255)); },
  stress: ago => packet(C.stress, [ago]), hrv: ago => packet(C.hrv, [ago]), steps: ago => packet(C.steps, [ago, 0x0f, 0, 0x5f, 1]),
  /// Medición automática. Sólo el pulso admite elegir el intervalo; el resto se prende o se apaga.
  readAuto: k => packet(AUTO[k], [1]), setAuto: k => packet(AUTO[k], k === 'hr' ? [2, 1, 5] : [2, 1]),
  start: (m, type = METRICS[m]) => packet(C.realtime, [type, 1]), stop: (m, type = METRICS[m]) => packet(C.realtimeStop, [type, 0, 0]),
  sport: on => packet(C.sport, [on ? 1 : 4, 1]),
  login: account => richFrame(0x4a, [1, 1, 0, 0xff, 0xfe, ...[...account].flatMap(c => [c.charCodeAt(0) & 255, c.charCodeAt(0) >> 8])]),
  richInit: () => richFrame(0x30), spo2: ago => richFrame(0x2a, [-ago & 255]), sleep: () => richFrame(0x27, [0xff, 1]),
};

/// ¿Ya llegó el último paquete de una respuesta de varias tramas?
export function isComplete(frames) {
  const last = frames.at(-1); if (!last) return false;
  if (last[1] === 0xff) return true;
  if (last[0] === C.steps) return last[6] > 0 && last[5] === last[6] - 1;
  if (![C.hrHistory, C.stress, C.hrv].includes(last[0])) return true;
  const head = frames.find(f => f[1] === 0); return !!head && head[2] > 1 && last[1] === head[2] - 1;
}

const slots = (frames, d, interval, offset, from) => {
  const base = day(d), out = [];
  for (const p of frames.filter(isValid)) {
    if (p[1] === 0xff) return [];
    if (p[1] === 0) { if (p[3] >= 1 && p[3] <= 60) interval = p[3]; continue; }
    p.slice(from(p), 15).forEach((v, i) => { const m = (offset(p) + i) * interval; if (v > 0 && v < 255 && m < 1440) out.push({ t: base + m * MIN, v }); });
  }
  return out.sort((a, b) => a.t - b.t);
};
const length = n => sum(n.segments, s => s.minutes);
export const parse = {
  hr: (f, d) => slots(f.filter(p => p[0] === C.hrHistory), d, 5, p => p[1] === 1 ? 0 : 9 + (p[1] - 2) * 13, p => p[1] === 1 ? 6 : 2),
  /// Estrés y HRV: un valor por bloque, normalmente de 30 minutos. El primer paquete repite el
  /// número de día pedido antes de los datos: trae 12 valores, no 13.
  slots: (f, d) => slots(f, d, 30, p => p[1] === 1 ? 0 : 12 + (p[1] - 2) * 13, p => p[1] === 1 ? 3 : 2),
  /// Respuesta a `readAuto`: [comando, 1, prendido, minutos].
  auto: f => { const p = f.find(p => isValid(p) && p[1] === 1); return p ? { on: p[2] === 1, every: p[3] || null } : null; },
  steps: f => f.flatMap(p => {
    if (!isValid(p) || p[0] !== C.steps || p[1] === 0xff || p[1] === 0xf0 || p[4] >= 96) return [];
    const mo = unbcd(p[2]), dd = unbcd(p[3]); if (mo < 1 || mo > 12 || dd < 1 || dd > 31) return [];
    const u = i => p[i] | p[i + 1] << 8;
    return [{ t: new Date(2000 + unbcd(p[1]), mo - 1, dd, p[4] >> 2, p[4] % 4 * 15).getTime(), steps: u(9), kcal: u(7), meters: u(11) }];
  }),
  /// Cuerpo: [día] + 24 pares (mín, máx), uno por hora.
  spo2: (b, d) => {
    const base = day(d), max = [], min = [], ok = v => v >= 50 && v <= 100;
    for (let h = 0; h < 24 && b.length > 2 + 2 * h; h++) { const t = base + h * HOUR; if (ok(b[2 + 2 * h])) max.push({ t, v: b[2 + 2 * h] }); if (ok(b[1 + 2 * h])) min.push({ t, v: b[1 + 2 * h] }); }
    return { max, min };
  },
  /// Cuerpo: N, y por noche [días atrás][?][inicio u16][fin u16] + pares (fase, minutos).
  sleep: (b, today) => {
    const map = { 2: 'light', 3: 'deep', 4: 'rem', 5: 'awake' }, out = []; if (b.length < 8) return out;
    for (let k = 0, i = 1; k < b[0] && i + 6 <= b.length; k++) {
      const i16 = k => (b[k] | b[k + 1] << 8) << 16 >> 16, ago = b[i], start = i16(i + 2), end = i16(i + 4), length = ((end - start) % 1440 + 1440) % 1440, segments = []; let acc = 0;
      for (i += 6; i + 2 <= b.length && acc < length && map[b[i]]; i += 2) {
        const stage = map[b[i]], minutes = b[i + 1], l = segments.at(-1); acc += minutes;
        if (minutes > 0) { if (l?.stage === stage) l.minutes += minutes; else segments.push({ stage, minutes }); }
      }
      // Si se durmió antes de medianoche, el inicio cae en el día anterior.
      const d = day(today, -ago); if (segments.length) out.push({ day: d, start: d + (start > end ? start - 1440 : start) * MIN, segments });
    }
    // Una siesta comparte el día con la noche: vale el tramo más largo.
    return out.filter(n => !out.some(o => o !== n && o.day === n.day && length(o) > length(n)));
  },
};

/// Tramas sueltas: mediciones en vivo y avisos de la pulsera.
export function parseEvent(p) {
  if (!isValid(p)) return null;
  const hr = v => v >= 30 && v <= 230, u24 = i => p[i] << 16 | p[i + 1] << 8 | p[i + 2];
  if (p[0] === C.battery) return { type: 'battery', percent: p[1], charging: p[2] > 0 };
  if (p[0] === C.realtime) {
    const metric = METRIC_OF[p[1]]; if (!metric) return null;
    if (p[2]) return { type: 'ended', metric };
    if (metric === 'pressure') return p[4] && p[5] ? { type: 'value', metric, v: p[4], v2: p[5] } : null;
    return (metric === 'hr' ? hr(p[3]) : metric === 'spo2' ? p[3] >= 50 && p[3] <= 100 : p[3] > 0) ? { type: 'value', metric, v: p[3] } : p[3] ? null : { type: 'searching', metric };
  }
  if (p[0] === C.notify) {
    if (p[1] === 7) return { type: 'sportEnded' };
    if (p[1] === 0x0c) return { type: 'battery', percent: p[2], charging: p[3] > 0 };
    if (p[1] === 0x12) return { type: 'totals', steps: u24(2), meters: u24(8) };
  }
  if (p[0] === C.sportTick && hr(p[5])) return { type: 'value', metric: 'hr', v: p[5] };
  return null;
}

/// Rearma tramas del canal rico, que llegan partidas en varias notificaciones.
export class RichAssembler {
  buffer = [];
  feed(data) {
    this.buffer.push(...data); const out = []; let i;
    while ((i = this.buffer.indexOf(0xbc)) >= 0) {
      const b = this.buffer = this.buffer.slice(i); if (b.length < 6) return out;
      const n = b[2] | b[3] << 8; if (b.length < 6 + n) return out;
      const body = b.slice(6, 6 + n);
      if (n === 0 || (b[4] | b[5] << 8) === crc16(body)) { out.push({ type: b[1], body }); this.buffer = b.slice(6 + n); } else this.buffer = b.slice(1); // 0xBC falso: resincronizar
    }
    this.buffer = []; return out;
  }
}

/// Característica estándar 0x2A37: bandas de pecho y sensores de brazo.
export function parseHeartRate(d) {
  if (d.length < 2) return null;
  const wide = d[0] & 1; if (wide && d.length < 3) return null;
  let i = (wide ? 3 : 2) + (d[0] & 8 ? 2 : 0); const rr = [];
  if (d[0] & 16) for (; i + 1 < d.length; i += 2) rr.push((d[i] | d[i + 1] << 8) / 1.024);
  return { hr: wide ? d[1] | d[2] << 8 : d[1], rr };
}
/// rMSSD en ms, descartando saltos de más del 20 % (latidos ectópicos o artefactos).
export const rmssd = rr => { const d = rr.slice(1).map((x, i) => [rr[i], x]).filter(([a, b]) => Math.abs(b - a) < 0.2 * a).map(([a, b]) => (b - a) ** 2); return d.length >= 20 ? Math.sqrt(sum(d) / d.length) : null; };
