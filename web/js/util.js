export const DAY = 864e5, MIN = 6e4, HOUR = 36e5;
/// Medianoche local de `t`, corrida `off` días (respeta cambios de hora).
export const day = (t, off = 0) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + off).getTime(); };
export const daysBetween = (a, b) => Math.round((day(b) - day(a)) / DAY);

export const clamp = (x, a, b) => Math.min(Math.max(x, a), b);
export const round = x => Math.sign(x) * Math.round(Math.abs(x));
export const sum = (v, f = x => x) => v.reduce((a, x) => a + f(x), 0);
export const mean = v => v.length ? sum(v) / v.length : null;
export const sd = v => { if (v.length < 2) return null; const m = mean(v); return Math.sqrt(sum(v, x => (x - m) ** 2) / (v.length - 1)); };
export const percentile = (v, p) => {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b), i = p * (s.length - 1), lo = Math.floor(i), hi = Math.min(lo + 1, s.length - 1);
  return s[lo] + (s[hi] - s[lo]) * (i - lo);
};
export const median = v => percentile(v, 0.5);
export const least = v => v.length ? v.reduce((a, b) => Math.min(a, b)) : null;
export const most = v => v.length ? v.reduce((a, b) => Math.max(a, b)) : null;
export const present = v => v.filter(x => x != null);

/// Tramo [a, b) de una serie ordenada [{t}], por búsqueda binaria.
export const slice = (s, a, b) => {
  const lower = d => { let lo = 0, hi = s.length; while (lo < hi) { const m = (lo + hi) >> 1; if (s[m].t < d) lo = m + 1; else hi = m; } return lo; };
  return s.slice(lower(a), lower(b));
};

const two = n => String(n).padStart(2, '0');
export const num = (v, d = 0) => v == null || !isFinite(v) ? '–' : v.toFixed(d).replace('.', ',').replace(/^-(0(,0+)?)$/, '$1');
export const signed = (v, d = 0) => (v >= 0 ? '+' : '−') + num(Math.abs(v), d);
export const hm = minutes => { const m = round(minutes); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${two(m % 60)}`; };
export const clock = s => { const t = round(s); return t >= 3600 ? `${Math.floor(t / 3600)}:${two(Math.floor(t / 60) % 60)}:${two(t % 60)}` : `${Math.floor(t / 60)}:${two(t % 60)}`; };
export const time = t => { const d = new Date(t); return `${two(d.getHours())}:${two(d.getMinutes())}`; };
export const date = t => new Date(t).toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'short' });
/// "12,34", "2:05,3" o "1:20:03" → segundos (o metros).
export const parseMark = s => {
  const p = String(s).trim().replaceAll(',', '.').split(':');
  if (p.length > 3 || p.some(x => !/^\d+(\.\d*)?$/.test(x))) return null;
  const v = p.reduce((a, x) => a * 60 + Number(x), 0);
  return v > 0 ? v : null;
};
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
