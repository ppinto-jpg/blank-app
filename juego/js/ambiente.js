// Cielo, sol, mar y revelado final de la imagen.
import { THREE, G, V, clamp, lerp } from './base.js';
import { Datos } from './carga.js';
import { Juego } from './ajustes.js';
import { T, U, luzEn, baja } from './materiales.js';
import { Fn, uniform, texture, vec2, vec3, vec4, float, mix, smoothstep, abs, max, min, pow, dot, normalize, length, cross, positionWorld, positionLocal, positionWorldDirection, cameraPosition, screenUV, varying, sin, cos, atan, asin, exp, select, pass, mrt, output, normalView, velocity, packNormalToRGB, unpackRGBToNormal, sample, builtinAOContext, fog, sqrt } from 'three/tsl';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { traa } from 'three/addons/tsl/display/TRAANode.js';
const cieloDe = (d) => { const u = atan(d.z, d.x).div(Math.PI * 2).add(0.5), v = float(0.5).sub(asin(d.y.clamp(-1, 1)).div(Math.PI)).div(0.53125); return texture(T.cielo, vec2(u, v.clamp(0.002, 0.938))).level(0).rgb.pow(3).mul(Datos.cielo.max); };
const BRUMA = vec3(0.62, 0.75, 0.9), DENS = 0.0011;
export class Ambiente {
  constructor(render, escena, camara, calidad) {
    this.r = render; this.e = escena; this.c = camara; this.cal = calidad; this.expo = 0.5;
    escena.backgroundNode = Fn(() => { const d = positionWorldDirection.normalize(), c = cieloDe(normalize(vec3(d.x, max(d.y, 0.004), d.z))); return mix(c, BRUMA.mul(1.5), baja(0, 0.05, d.y).mul(0.7)); })();
    const dis = length(positionWorld.sub(cameraPosition)); escena.fogNode = fog(BRUMA.mul(1.5), float(1).sub(exp(dis.mul(-DENS))));
    const s = (this.sol = new THREE.DirectionalLight(0xffffff, 1)); s.color.setRGB(1, 0.943, 0.857); s.intensity = 10.5; const alta = calidad === 'alta'; this.dir = U.dirSol.value.clone(); this.R = alta ? 38 : 26;
    if (calidad !== 'baja') { s.castShadow = true; s.shadow.mapSize.setScalar(alta ? 3072 : 1536); const k = s.shadow.camera; k.left = k.bottom = -this.R; k.right = k.top = this.R; k.near = 1; k.far = 220; s.shadow.bias = -0.0002; s.shadow.normalBias = 0.03; s.shadow.radius = 2; U.radio.value = this.R; U.directo.value = 1; escena.add(s, s.target); } else { U.directo.value = 0; U.radio.value = 0; }
    this.mar(); this.revelado();
  }
  // olas de Gerstner; el mar no se dibuja adentro del casco
  mar() {
    const g = new THREE.BufferGeometry(), P = [], I = [], nr = this.cal === 'baja' ? 60 : 120, na = this.cal === 'baja' ? 80 : 160; for (let i = 0; i <= nr; i++) { const r = 0.6 + 2600 * (i / nr) ** 3.2 + i * 0.35; for (let j = 0; j < na; j++) { const a = j / na * Math.PI * 2; P.push(Math.cos(a) * r, 0, Math.sin(a) * r); } } for (let i = 0; i < nr; i++) for (let j = 0; j < na; j++) { const a = i * na + j, b = i * na + (j + 1) % na, c = a + na, d = b + na; I.push(a, b, c, b, d, c); } g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
    const m = new THREE.MeshBasicNodeMaterial(), OL = [[1, 0.3, 0.075, 0.3, 0.9], [-0.4, 1, 0.13, 0.16, 1.2], [0.7, 0.7, 0.29, 0.075, 1.75], [-0.9, 0.35, 0.52, 0.036, 2.3], [0.2, -0.95, 0.9, 0.018, 3]]; this.incl = uniform(V()); this.cen = uniform(V());
    const p0 = positionLocal.xz.add(this.cen.xz), ola = (p, w) => { const [x, z, f, a, v] = w, l = Math.hypot(x, z), q = dot(p, vec2(x / l, z / l)).mul(f).add(U.t.mul(v)); return { x: x / l, z: z / l, f, a, s: sin(q), c: cos(q) }; };
    const lejos = baja(60, 500, length(positionLocal.xz)), W = OL.map((w) => ola(p0, w)); let y = float(0), dx = float(0), dz = float(0); for (const w of W) { y = y.add(w.s.mul(w.a)); dx = dx.sub(w.c.mul(w.a * w.x * 1.1)); dz = dz.sub(w.c.mul(w.a * w.z * 1.1)); }
    const px = p0.x.add(dx.mul(lejos)), pz = p0.y.add(dz.mul(lejos)); m.positionNode = vec3(px.sub(this.cen.x), y.mul(lejos).add(pz.mul(this.incl.x)).sub(px.mul(this.incl.z)), pz.sub(this.cen.z)); const h = varying(y), base = varying(p0);
    const N = this.normales(), semi = Fn(([x]) => { const q = x.div(1.1).add(65), a = float(9).add(sin(min(1, q.add(2).div(8)).mul(1.5708))), t = q.sub(104).div(33.3).clamp(), b = sqrt(max(float(1).sub(pow(t, 1.8)), 0)).mul(10); return select(q.lessThan(-2).or(q.greaterThan(137.3)), -1, select(q.lessThan(6), a, select(q.lessThan(104), 10, b))).mul(1.1); });
    const wp = positionWorld, bz = abs(wp.z).sub(semi(wp.x)).toVar(), dc = max(bz, max(wp.x.sub(79.5), wp.x.add(73.7).negate())).toVar(); m.maskNode = bz.greaterThan(-0.06);
    m.colorNode = Fn(() => {
      const v = cameraPosition.sub(wp).toVar(), d = length(v).toVar(), vv = v.div(d), p = base; let gx = float(0), gz = float(0); for (const w of OL) { const q = ola(p, w); gx = gx.add(q.c.mul(w[3] * w[2] * q.x)); gz = gz.add(q.c.mul(w[3] * w[2] * q.z)); }
      const n1 = texture(N, p.mul(0.043).add(vec2(U.t.mul(0.012), U.t.mul(0.008)))).xy.mul(2).sub(1), n2 = texture(N, p.mul(0.171).add(vec2(U.t.mul(-0.021), U.t.mul(0.03)))).xy.mul(2).sub(1), n3 = texture(N, p.mul(0.0067).add(vec2(U.t.mul(0.004), 0))).xy.mul(2).sub(1), f = baja(40, 900, d), nl = n1.mul(0.24).add(n2.mul(0.14).mul(f)).add(n3.mul(0.12)), n = normalize(vec3(gx.negate().mul(1.2).add(nl.x), 1, gz.negate().mul(1.2).add(nl.y))).toVar();
      const co = max(dot(n, vv), 0.02), fr = float(0.02).add(pow(float(1).sub(co), 5).mul(0.98)).mul(mix(1, 0.72, smoothstep(50, 700, d))), r = vv.negate().reflect(n).toVar(), ry = normalize(vec3(r.x, abs(r.y).add(0.02), r.z));
      // el casco se refleja: rayo contra la caja del buque
      const tz = abs(wp.z).sub(10).div(max(r.z.mul(wp.z.sign()).negate(), 0.001)), hx = wp.x.add(r.x.mul(tz)), hy = wp.y.add(ry.y.mul(tz)), casco = select(r.z.mul(wp.z).lessThan(0).and(abs(hx.sub(3)).lessThan(68)), baja(12, 16, hy), 0), ref = mix(cieloDe(ry).min(9), vec3(0.055, 0.075, 0.1), casco.mul(0.9));
      const hs = normalize(vv.add(U.dirSol)), bri = pow(max(dot(n, hs), 0), mix(900, 180, smoothstep(0, 400, d))).mul(mix(90, 22, smoothstep(0, 400, d))), sss = pow(max(dot(vv.negate(), U.dirSol), 0), 3).mul(max(h, 0)).mul(0.5), agua = mix(vec3(0.004, 0.028, 0.05), vec3(0.02, 0.14, 0.17), h.mul(0.55).add(0.35).clamp()).mul(2.4).add(vec3(0.02, 0.2, 0.18).mul(sss));
      const es = texture(N, p.mul(0.23).add(vec2(U.t.mul(0.02), U.t.mul(-0.015)))).z, cre = smoothstep(0.38, 0.6, h.add(es.sub(0.5).mul(0.4))).mul(0.5), bor = baja(0, 2.6, dc.add(es.mul(2.2)).sub(0.6)).mul(smoothstep(0.2, 0.75, es.add(0.25))), foam = max(cre.mul(smoothstep(0.6, 0.95, es)), bor).mul(baja(60, 400, d)).clamp();
      const c = mix(agua, ref, fr).add(U.sol.mul(0.1).mul(bri).mul(float(1).sub(casco))); return mix(c, vec3(2.9, 3.05, 3.1), foam);
    })();
    const o = (this.agua = new THREE.Mesh(g, m)); o.position.y = 8.6; o.frustumCulled = false; this.e.add(o); G.mar = { inclinar: (x, z) => { this.incl.value.set(Math.tan(x), 0, Math.tan(z)); }, nivel: (y) => { o.position.y = 8.6 + y; } };
  }
  // textura repetible: xy = normal de olitas, z = dibujo de espuma
  normales() {
    if (T.olas) return T.olas; const n = 256, h = new Float32Array(n * n), e = new Float32Array(n * n), O = []; let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 46; i++) { const a = R() * 6.283, k = 2 + R() * R() * 26; O.push([Math.round(Math.cos(a) * k), Math.round(Math.sin(a) * k), R() * 6.283, 1 / (1.5 + k)]); }
    const sn = new Float32Array(4096).map((_, i) => Math.sin(i / 4096 * 6.28318)); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let v = 0; for (const [a, b, f, w] of O) v += w * sn[(((a * x + b * y) * 16 + f * 652) | 0) & 4095]; h[y * n + x] = v; }
    const F = []; for (let i = 0; i < 90; i++) F.push([R() * n, R() * n]); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let a = 1e9, b = 1e9; for (const [u, v] of F) { let dx = Math.abs(u - x), dy = Math.abs(v - y); if (dx > n / 2) dx = n - dx; if (dy > n / 2) dy = n - dy; const d = dx * dx + dy * dy; if (d < a) { b = a; a = d; } else if (d < b) b = d; } e[y * n + x] = 1 - Math.min(1, (Math.sqrt(b) - Math.sqrt(a)) / 14); }
    const d = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, X = (h[y * n + (x + 1) % n] - h[i]) * 5, Y = (h[((y + 1) % n) * n + x] - h[i]) * 5, l = Math.hypot(X, Y, 1); d[i * 4] = (-X / l * 0.5 + 0.5) * 255; d[i * 4 + 1] = (-Y / l * 0.5 + 0.5) * 255; d[i * 4 + 2] = clamp(e[i] * 0.75 + h[i] * 0.16 + 0.1, 0, 1) * 255; d[i * 4 + 3] = 255; }
    const t = (T.olas = new THREE.DataTexture(d, n, n)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
  }
  revelado() {
    const { r, e, c } = this; r.toneMapping = THREE.ACESFilmicToneMapping; if (this.cal === 'baja') { this.pp = null; return; } const pp = (this.pp = new THREE.RenderPipeline(r)); let img;
    if (this.cal === 'alta') {
      const pre = pass(e, c, { type: THREE.UnsignedByteType }); pre.transparent = false; pre.setMRT(mrt({ output: packNormalToRGB(normalView), velocity })); const vt = pre.getTexture('velocity'); vt.type = THREE.HalfFloatType; vt.format = THREE.RGFormat; const nor = sample((u) => unpackRGBToNormal(pre.getTextureNode().sample(u))), dep = pre.getTextureNode('depth'), gt = ao(dep, nor, c); gt.resolutionScale = 0.5; gt.radius.value = 0.6; gt.samples.value = 10; if (gt.useTemporalFiltering !== undefined) gt.useTemporalFiltering = true;
      const es = pass(e, c); es.options.samples = 0; es.contextNode = builtinAOContext(gt.getTextureNode().sample(screenUV).r); img = traa(es, dep, pre.getTextureNode('velocity'), c); img.useSubpixelCorrection = false; this.pasos = [pre, es];
    } else { const es = pass(e, c); es.options.samples = 4; img = es; this.pasos = [es]; }
    const br = bloom(img, 0.16, 0.6, 2.2), col = img.rgb.add(br.rgb), v = screenUV.sub(0.5), vi = float(1).sub(dot(v, v).mul(0.42)), g = dot(col, vec3(0.2126, 0.7152, 0.0722)); pp.outputNode = vec4(mix(vec3(g), col, 1.08).mul(vi), 1);
  }
  proceso(dt) {
    const c = V().setFromMatrixPosition(this.c.matrixWorld); U.t.value = G.t % 3600; this.cen.value.set(Math.round(c.x / 4) * 4, 0, Math.round(c.z / 4) * 4); this.agua.position.x = this.cen.value.x; this.agua.position.z = this.cen.value.z;
    // el ojo se adapta: adentro se ve claro, y al salir encandila un instante
    const [a, s, k] = luzEn(c), E = a + s * 6 + k * 2 + 0.25, meta = clamp(0.4 * (11 / E) ** 0.5, 0.36, 1.7); this.expo = lerp(this.expo, meta, this.salto ? 1 : 1 - Math.exp(-dt * (meta < this.expo ? 3.2 : 1.6))); this.salto = false; this.r.toneMappingExposure = this.expo * (this.brillo ?? 1);
    const L = this.sol; if (L.castShadow) { const px = this.R * 2 / L.shadow.mapSize.x, d = this.dir, x = V(d.z, 0, -d.x).normalize(), y = V().crossVectors(d, x), q = V().addScaledVector(x, Math.round(c.dot(x) / px) * px).addScaledVector(y, Math.round(c.dot(y) / px) * px).addScaledVector(d, c.dot(d)); L.target.position.copy(q); L.position.copy(q).addScaledVector(d, 110); L.target.updateMatrixWorld(); }
  }
  dibujar() { if (this.pp) this.pp.render(); else this.r.render(this.e, this.c); }
}
