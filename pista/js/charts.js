import { clamp, time, date } from './util.js?v=3';
/// Gráficos SVG chicos y sin dependencias. Cada uno guarda sus datos para mostrar el valor al tocar.
const registry = new Map(); let next = 0;
const W = 330, L = 28, B = 18, T = 8;

const nice = (lo, hi, n = 3) => { const raw = (hi - lo) / n, p = 10 ** Math.floor(Math.log10(raw || 1)), step = [1, 2, 2.5, 5, 10].map(k => k * p).find(k => k >= raw), out = []; for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(6)); return out; };
const short = t => new Date(t).toLocaleDateString('es-AR', { day: 'numeric', month: 'numeric' });

/// layers: line{pts,color,w,dash,fill,name} · bars{pts,color|fn,width} · band{lo,hi,color,name} · rule{y|x,name} · dot{t,v,color,name}
export function chart({ layers, y, x, height = 150, label, unit = '', digits = 0, yTicks, days = false, tip = true }) {
  const pts = layers.flatMap(l => l.pts ?? []); if (!pts.length) return '';
  const xs = pts.map(p => p.t), pad = days && layers.some(l => l.type === 'bars') ? 432e5 : 0; x ??= [Math.min(...xs) - pad, Math.max(...xs) + pad]; if (x[0] === x[1]) x = [x[0] - 1, x[1] + 1];
  if (!y) { const vs = pts.map(p => p.v), a = Math.min(...vs), b = Math.max(...vs), m = Math.max((b - a) * 0.12, 1); y = [a - m, b + m]; }
  const H = height, X = t => L + (t - x[0]) / (x[1] - x[0]) * (W - L - 4), Y = v => T + (1 - (clamp(v, ...y) - y[0]) / (y[1] - y[0])) * (H - T - B), f = n => n.toFixed(1), id = `c${next++}`;
  let s = '';
  for (const l of layers) if (l.type === 'band') { const a = Y(Math.min(l.hi, y[1])), b = Y(Math.max(l.lo, y[0])); if (b > a) s += `<rect x="${L}" y="${f(a)}" width="${W - L - 4}" height="${f(b - a)}" style="fill:${l.color};opacity:${l.opacity ?? .16}"/>${l.name && b - a > 12 ? `<text x="${l.left ? L + 4 : W - 7}" y="${f(l.left ? b - 5 : a + 11)}" text-anchor="${l.left ? 'start' : 'end'}">${l.name}</text>` : ''}`; }
  for (const v of yTicks ?? nice(...y)) s += `<line x1="${L}" x2="${W - 4}" y1="${f(Y(v))}" y2="${f(Y(v))}" style="stroke:var(--lane)"/><text x="${L - 6}" y="${f(Y(v) + 4)}" text-anchor="end">${String(v).replace('.', ',')}</text>`;
  let seen; for (let i = 0; i < 4; i++) { const t = x[0] + (x[1] - x[0]) * i / 3, name = days ? short(t) : time(t); if (name === seen) continue; seen = name; s += `<text x="${f(X(t))}" y="${H - 3}" text-anchor="${i === 0 ? 'start' : i === 3 ? 'end' : 'middle'}">${name}</text>`; }
  for (const l of layers) {
    if (l.type === 'bars') { const w = l.width ?? Math.max(2, (W - L) / Math.max(l.pts.length, 7) * 0.62); for (const p of l.pts) { const h = Math.max(1, Y(y[0]) - Y(p.v)); s += `<rect x="${f(X(p.t) - w / 2)}" y="${f(Y(p.v))}" width="${f(w)}" height="${f(h)}" rx="${Math.min(3, w / 2)}" style="fill:${typeof l.color === 'function' ? l.color(p.v) : l.color}"/>`; } }
    if (l.type === 'line' && l.pts.length) {
      // Un hueco largo en los datos corta la línea en vez de inventar un tramo.
      let d = '', prev = null; for (const p of l.pts) { d += `${prev && !(l.gap && p.t - prev.t > l.gap) ? 'L' : 'M'}${f(X(p.t))} ${f(Y(p.v))}`; prev = p; }
      if (l.fill) s += `<path d="${d}L${f(X(l.pts.at(-1).t))} ${f(Y(y[0]))}L${f(X(l.pts[0].t))} ${f(Y(y[0]))}Z" style="fill:${l.color};opacity:.14"/>`;
      s += `<path d="${d}" style="fill:none;stroke:${l.color};stroke-width:${l.w ?? 2};stroke-linejoin:round;stroke-linecap:round;${l.dash ? 'stroke-dasharray:5 4' : ''}"/>`;
    }
    if (l.type === 'rule') s += l.x != null ? `<line x1="${f(X(l.x))}" x2="${f(X(l.x))}" y1="${T}" y2="${H - B}" style="stroke:var(--track)"/><text x="${f(X(l.x) - 4)}" y="${T + 9}" text-anchor="end">${l.name}</text>` : `<line x1="${L}" x2="${W - 4}" y1="${f(Y(l.y))}" y2="${f(Y(l.y))}" style="stroke:var(--soft);stroke-dasharray:4 4"/>${l.name ? `<text x="${L + 3}" y="${f(Y(l.y) + (l.below ? 13 : -4))}">${l.name}</text>` : ''}`;
    if (l.type === 'dot') s += `<circle cx="${f(X(l.t))}" cy="${f(Y(l.v))}" r="4.5" style="fill:${l.color};stroke:var(--card);stroke-width:2"/>${l.name ? `<text x="${f(X(l.t))}" y="${f(Y(l.v) + 17)}" text-anchor="middle">${l.name}</text>` : ''}`;
  }
  if (tip) registry.set(id, { series: layers.filter(l => l.pts?.length && l.type !== 'band'), x, days, unit, digits });
  const named = layers.filter(l => l.name && l.type === 'line');
  return `<div class="chart" id="${id}"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}">${s}<line class="cursor" y1="${T}" y2="${H - B}" style="stroke:var(--soft);display:none"/></svg></div>${named.length > 1 ? `<div class="keys">${named.map(l => `<span><i class="dot" style="background:${l.color}"></i>${l.name}</span>`).join('')}</div>` : ''}`;
}
export const clearCharts = () => registry.clear();

export function hypnogram(line, colors, labels) {
  const rows = ['awake', 'rem', 'light', 'deep'], a = line[0].start, b = line.at(-1).end, X = t => 66 + (t - a) / (b - a) * (W - 70); let s = '';
  rows.forEach((r, i) => { s += `<text x="0" y="${i * 34 + 22}">${labels[r]}</text><line x1="66" x2="${W - 4}" y1="${i * 34 + 18}" y2="${i * 34 + 18}" style="stroke:var(--lane)"/>`; });
  for (const p of line) s += `<rect x="${X(p.start).toFixed(1)}" y="${rows.indexOf(p.stage) * 34 + 7}" width="${Math.max(1.5, X(p.end) - X(p.start) - .7).toFixed(1)}" height="22" rx="3" style="fill:${colors[p.stage]}"/>`;
  for (let i = 0; i < 4; i++) { const t = a + (b - a) * i / 3; s += `<text x="${X(t).toFixed(1)}" y="152" text-anchor="${i === 0 ? 'start' : i === 3 ? 'end' : 'middle'}">${time(t)}</text>`; }
  return `<div class="chart"><svg viewBox="0 0 ${W} 156" role="img" aria-label="Fases del sueño durante la noche">${s}</svg></div>`;
}
/// Recorrido GPS, sin mapa de fondo: no se manda tu ubicación a nadie.
export function route(points) {
  const p = points.filter(q => q.lat != null); if (p.length < 6) return '';
  const k = Math.cos(p[0].lat * Math.PI / 180), xs = p.map(q => q.lon * k), ys = p.map(q => -q.lat), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0, z = Math.min(310 / (w || 1e-9), 190 / (h || 1e-9)), ox = (W - w * z) / 2, oy = (210 - h * z) / 2;
  const P = i => `${(ox + (xs[i] - x0) * z).toFixed(1)} ${(oy + (ys[i] - y0) * z).toFixed(1)}`;
  return `<svg viewBox="0 0 ${W} 210" role="img" aria-label="Recorrido" style="display:block;width:100%"><path d="M${p.map((_, i) => P(i)).join('L')}" style="fill:none;stroke:var(--track);stroke-width:3.5;stroke-linejoin:round;stroke-linecap:round"/>${[[0, 'var(--grass)'], [p.length - 1, 'var(--ink)']].map(([i, c]) => `<circle cx="${P(i).split(' ')[0]}" cy="${P(i).split(' ')[1]}" r="5" style="fill:${c};stroke:var(--card);stroke-width:2"/>`).join('')}</svg>`;
}

/// Un solo manejador para todos los gráficos: muestra el dato más cercano al dedo.
export function enableTips(root) {
  let open = null; const close = () => { if (open) { open.querySelector('.tip')?.remove(); const c = open.querySelector('.cursor'); if (c) c.style.display = 'none'; open = null; } };
  const move = e => {
    const el = e.target.closest?.('.chart'), c = el && registry.get(el.id); if (!c) return close(); if (open && open !== el) close(); open = el;
    const r = el.getBoundingClientRect(), t = c.x[0] + clamp(((e.clientX - r.left) / r.width * W - L) / (W - L - 4), 0, 1) * (c.x[1] - c.x[0]);
    const near = c.series.map(l => ({ l, p: l.pts.reduce((a, b) => Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a) })), best = near.reduce((a, b) => Math.abs(b.p.t - t) < Math.abs(a.p.t - t) ? b : a).p;
    const px = L + (best.t - c.x[0]) / (c.x[1] - c.x[0]) * (W - L - 4), show = near.filter(n => n.p.t === best.t), many = show.length > 1;
    let tip = el.querySelector('.tip'); if (!tip) { tip = document.createElement('div'); tip.className = 'tip'; el.append(tip); }
    tip.textContent = `${c.days ? date(best.t) : time(best.t)} · ${show.map(n => (many ? n.l.name + ' ' : '') + n.p.v.toFixed(c.digits).replace('.', ',')).join(' · ')}${c.unit}`;
    const half = tip.offsetWidth / 2; tip.style.left = `${clamp(px / W * r.width, half, r.width - half)}px`;
    const cur = el.querySelector('.cursor'); cur.setAttribute('x1', px); cur.setAttribute('x2', px); cur.style.display = '';
  };
  root.addEventListener('pointerdown', move); root.addEventListener('pointermove', move); root.addEventListener('pointerleave', close); addEventListener('scroll', close, { passive: true });
}
