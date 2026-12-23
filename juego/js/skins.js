// Aspectos elegibles. Son solo ropa: no cambian el arma ni la clase. Los personajes de fantasía son diseños propios del juego.
import { THREE, V } from './base.js';
import { Traje, cabezaDe, rejilla, elip, mt, EQ, EQD, pTorso, pManga, pPierna } from './trajes.js';
import { matTraje, matCabeza, matPelo } from './materiales.js';
const { sin, cos, abs, PI } = Math,
  tubo = (a, b, r, q = 10) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(b ? [a, ...b] : a), 14, r, q),
  cil = (r0, r1, h, n = 24) => new THREE.CylinderGeometry(r0, r1, h, n),
  toro = (r, g) => new THREE.TorusGeometry(r, g, 8, 28);
const ORO = mt(0xc79a3a, 0.28, 0, 1),
  BRONCE = mt(0x8a6232, 0.38, 0, 0.95),
  NEGRO = mt(0x121214, 0.5, 2),
  BLANCO = mt(0xe6e2d6, 0.8, 1),
  VIDRIO = mt(0x0b1a20, 0.08, 0, 0.3),
  CUERO = mt(0x3a2415, 0.6, 2);
const cuerpo = (T, p, c, g = NEGRO, b = NEGRO) => T.base([0], p).base([1], c).base([8], g).base([9], b);
const casquete = (y0, alto, rx, rf, rb, dz = 0, n = 7) =>
  Array.from({ length: n }, (_, i) => {
    const t = ((i / (n - 1)) * PI) / 2,
      c = Math.max(0.02, cos(t));
    return [y0 + sin(t) * alto, rx * c, rf * c, rb * c, dz];
  });
// pelaje: color según la posición, largo y densidad de los mechones
const pelo = (f, largo, dens) => (p) => ({ ...mt(typeof f === 'function' ? f(p) : f), l: largo, d: dens });
const titere = (
  T,
  piel,
  c,
  { largo = 0.022, dens = 190, panza = null, boca = 0x5a1420, nariz, cuernos = null, ojos = 2, raya = null },
) => {
  const f = (p) =>
      raya && sin(p.y * 42 + abs(p.x) * 30) > 0.45
        ? raya
        : panza && p.z > 0.05 && abs(p.x) < 0.11 && p.y > 0.95 && p.y < 1.4
          ? panza
          : c,
    m = pelo(f, largo, dens);
  T.base([0, 1, 8, 9], m, { inflar: 0.012, pelo: true }).base([0, 1, 8, 9], mt(piel, 0.95, 3), { inflar: 0.004 });
  T.pieza(elip(0.135, 0.155, 0.13), mt(piel, 0.95, 3), 'head', V(0, 1.69, 0))
    .pieza(elip(0.139, 0.158, 0.133), m, 'head', V(0, 1.69, 0), null, true)
    .pieza(elip(0.098, 0.034, 0.05), mt(boca, 0.8, 3), 'head', V(0, 1.632, 0.105));
  for (let i = 0; i < ojos; i++) {
    const x = ojos === 1 ? 0 : (i - (ojos - 1) / 2) * 0.092,
      r = ojos === 1 ? 0.058 : 0.04,
      y = 1.795 + (ojos === 3 && i === 1 ? 0.045 : 0);
    T.pieza(elip(r, r, r), mt(0xf4f1e6, 0.25, 0), 'head', V(x, y, 0.085)).pieza(
      elip(r * 0.42, r * 0.42, r * 0.2),
      mt(0x101010, 0.15, 0),
      'head',
      V(x * 0.96, y - 0.004, 0.085 + r * 0.93),
    );
  }
  if (nariz) T.pieza(elip(...nariz.r), mt(nariz.c, 0.9, 3), 'head', V(0, 1.7, 0.14));
  if (cuernos)
    T.par((s) =>
      T.pieza(
        tubo([V(s * 0.07, 1.81, 0), V(s * 0.12, 1.88, -0.01), V(s * 0.11, 1.95, 0.01)], null, 0.017),
        mt(cuernos, 0.7, 3),
        'head',
      ),
    );
  T.brazal();
};
export const SKINS = {
  tripulante: { nombre: 'Tripulante', desc: 'Uniforme táctico de a bordo.' },
  obrero: {
    nombre: 'Obrero de astillero',
    desc: 'Casco, chaleco reflectivo y mameluco.',
    cara: ['criollo', 1.745, { barba: 1 }],
    armar(T) {
      const AZ = mt(0x24405f, 0.9),
        CH = mt(0xff6a10, 0.75),
        RF = mt(0xd5dbd8, 0.25, 0, 0.35, 0.05),
        AM = mt(0xf0b71c, 0.32, 0);
      cuerpo(T, AZ, AZ, mt(0x9a7442, 0.8, 2), mt(0x4a3018, 0.7, 2)).base([12, 15], CUERO);
      T.banda('torso', 1.0, 1.44, CH, { off: 0.018 })
        .banda('torso', 1.06, 1.105, RF, { off: 0.024 })
        .banda('torso', 1.2, 1.245, RF, { off: 0.024 })
        .par((s) =>
          T.banda('torso', 1.245, 1.44, RF, { off: 0.025, a0: s * 0.55 - 0.13, a1: s * 0.55 + 0.13 }).banda(
            s > 0 ? 'pL' : 'pR',
            0.36,
            0.41,
            RF,
            { off: 0.012 },
          ),
        );
      T.copa([[1.752, 0.112, 0.128, 0.132], ...casquete(1.765, 0.115, 0.108, 0.122, 0.128)], AM)
        .visera(1.757, 0.108, 0.122, 0.055, 0.014, AM)
        .pieza(
          rejilla(20, 4, (u, v) => {
            const a = u * PI;
            return V((v - 0.5) * 0.026, 1.765 + sin(a) * 0.121, cos(a) * 0.126);
          }),
          AM,
          'head',
        )
        .brazal();
    },
  },
  buzo: {
    nombre: 'Buzo acorazado',
    desc: 'Armadura de abordaje con escafandra de bronce. Diseño propio.',
    armar(T) {
      const TR = mt(0x16323a, 0.7, 2),
        PL = mt(0x1f5a61, 0.4, 0, 0.55);
      cuerpo(T, TR, TR, CUERO, BRONCE).base([12, 15], BRONCE);
      T.banda('torso', 1.12, 1.42, PL, { off: 0.03, grosor: 0.014 })
        .banda('torso', 0.96, 1.09, PL, { off: 0.024, grosor: 0.01 })
        .banda('torso', 1.09, 1.125, BRONCE, { off: 0.036, grosor: 0.012 });
      T.copa(
        [
          [1.44, 0.15, 0.13, 0.13],
          [1.485, 0.165, 0.15, 0.15],
          [1.52, 0.14, 0.135, 0.135],
        ],
        BRONCE,
        8,
        false,
        'spine_003',
      ).pieza(elip(0.155, 0.165, 0.16), PL, 'head', V(0, 1.69, 0));
      for (const [x, z, a, r] of [
        [0, 0.142, 0, 0.066],
        [0.13, 0.062, 1.1, 0.042],
        [-0.13, 0.062, -1.1, 0.042],
      ])
        T.pieza(toro(r, 0.013), BRONCE, 'head', V(x, 1.7, z), V(0, a, 0)).pieza(
          elip(r, r, 0.022),
          VIDRIO,
          'head',
          V(x, 1.7, z),
          V(0, a, 0),
        );
      T.pieza(cil(0.03, 0.036, 0.04), BRONCE, 'head', V(0, 1.862, 0));
      T.par((s) => {
        const b = s > 0 ? 'bL' : 'bR',
          p = s > 0 ? 'pL' : 'pR',
          l = s > 0 ? '_L' : '_R';
        T.pieza(elip(0.085, 0.07, 0.09), PL, 'upper_arm' + l, V(s * 0.215, 1.47, -0.06))
          .banda(b, 0.5, 0.69, PL, { off: 0.02, grosor: 0.01 })
          .banda(b, 0.485, 0.505, BRONCE, { off: 0.026 })
          .banda(p, 0.15, 0.43, PL, { off: 0.022, grosor: 0.01 })
          .banda(p, 0.6, 0.8, PL, { off: 0.018, grosor: 0.01 })
          .pieza(elip(0.06, 0.06, 0.04), BRONCE, 'shin' + l, V(s * 0.089, 0.53, 0.06))
          .pieza(cil(0.05, 0.05, 0.38), BRONCE, 'spine_003', V(s * 0.062, 1.27, -0.2));
      });
      T.brazal(EQD, 0.3, 0.38, 0.02);
    },
  },
  guardian: {
    nombre: 'Guardián del Faro',
    desc: 'Orden de la luz: sobretodo marfil con ribetes azules. Diseño propio.',
    cara: ['maestro', 9, { barba: 1 }],
    armar(T) {
      const MA = mt(0xd9d5c8, 0.85, 3),
        AZ = mt(0x1b3f73, 0.8, 3);
      cuerpo(T, mt(0x27303c, 0.9), AZ, CUERO, NEGRO).base([12, 15], CUERO);
      T.banda('torso', 0.94, 1.49, MA, { off: 0.02, a0: 0.2, a1: 2 * PI - 0.2 })
        .falda(0.98, 0.42, 0.19, 0.3, MA, { a0: 0.24, a1: 2 * PI - 0.24 })
        .manga(0.2, 0.68, 0.016, 0.026, 0.02, MA)
        .par((s) =>
          T.banda('torso', 0.94, 1.48, AZ, { off: 0.026, a0: s * 0.27 - 0.09, a1: s * 0.27 + 0.09 }).banda(
            s > 0 ? 'bL' : 'bR',
            0.63,
            0.69,
            AZ,
            { off: 0.034 },
          ),
        );
      T.copa(
        [
          [1.46, 0.12, 0.1, 0.12, -0.01],
          [1.54, 0.1, 0.085, 0.115, -0.015],
        ],
        AZ,
        6,
        false,
        'spine_003',
      )
        .pieza(toro(0.028, 0.006), ORO, 'spine_003', V(0, 1.36, 0.165))
        .pieza(elip(0.018, 0.018, 0.01), mt(0xffe2a0, 0.2, 0, 0, 1.5), 'spine_003', V(0, 1.36, 0.165))
        .brazal();
    },
  },
  inquisidor: {
    nombre: 'Inquisidor de la Niebla',
    desc: 'Orden de la sombra: manto ciruela y máscara de cobre. Diseño propio.',
    armar(T) {
      const CI = mt(0x2c1230, 0.85, 3),
        CO = mt(0x9a4f2c, 0.32, 0, 0.95),
        GR = mt(0x1b1a20, 0.7, 2);
      cuerpo(T, GR, GR, NEGRO, NEGRO).base([12, 15], CO);
      T.banda('torso', 1.0, 1.46, GR, { off: 0.02 })
        .falda(1.47, 0.3, 0.17, 0.36, CI, { a0: 0.85, a1: 2 * PI - 0.85, plie: 0.018 })
        .falda(0.98, 0.5, 0.18, 0.27, CI, { np: 13 });
      for (let i = 0; i < 4; i++)
        T.banda('torso', 1.12 + i * 0.075, 1.165 + i * 0.075, CO, { off: 0.028, a0: -0.75, a1: 0.75, grosor: 0.01 });
      T.pieza(elip(0.108, 0.145, 0.125), CI, 'head', V(0, 1.69, -0.012))
        .copa(
          [
            [1.48, 0.14, 0.12, 0.13, -0.01],
            [1.56, 0.11, 0.1, 0.12, -0.01],
          ],
          CI,
          6,
          false,
          'spine_003',
        )
        .pieza(
          rejilla(
            20,
            14,
            (u, v) => {
              const a = (u - 0.5) * 2.1,
                y = 1.585 + v * 0.215;
              return V(sin(a) * 0.1, y, cos(a) * 0.125 + 0.004 - (v - 0.5) ** 2 * 0.05);
            },
            { grosor: 0.006 },
          ),
          CO,
          'head',
        );
      for (let i = 0; i < 5; i++)
        T.pieza(new THREE.BoxGeometry(0.008, 0.085, 0.01), GR, 'head', V((i - 2) * 0.019, 1.625, 0.128 - abs(i - 2) * 0.004));
      T.par((s) =>
        T.pieza(
          elip(0.025, 0.007, 0.008),
          mt(0xff7a2a, 0.3, 0, 0, 2.5),
          'head',
          V(s * 0.038, 1.71, 0.123),
          V(0, s * 0.35, s * 0.25),
        ).pieza(elip(0.09, 0.045, 0.095), CO, s > 0 ? 'upper_arm_L' : 'upper_arm_R', V(s * 0.205, 1.495, -0.06)),
      );
      T.brazal();
    },
  },
  yeti: {
    nombre: 'Yeti austral',
    desc: 'Pelaje blanco azulado, cuernos y colmillos. Diseño propio.',
    capas: 14,
    armar(T) {
      const m = pelo((p) => (p.y < 0.5 || abs(p.x) > 0.55 ? 0x8fb0c8 : 0xdfe9ee), 0.055, 120),
        PI_ = mt(0x4a6072, 0.6, 2);
      T.base([0, 1, 8, 9], PI_, { inflar: 0.004 })
        .base([0, 1, 9], m, { inflar: 0.012, pelo: true })
        .pieza(elip(0.135, 0.165, 0.135), m, 'head', V(0, 1.7, -0.01), null, true)
        .pieza(elip(0.13, 0.16, 0.13), PI_, 'head', V(0, 1.7, -0.01))
        .pieza(elip(0.082, 0.1, 0.05), PI_, 'head', V(0, 1.69, 0.115))
        .pieza(elip(0.055, 0.03, 0.035), mt(0x2b3a48, 0.5, 2), 'head', V(0, 1.632, 0.15));
      T.par((s) =>
        T.pieza(
          tubo([V(s * 0.09, 1.79, 0), V(s * 0.17, 1.82, 0), V(s * 0.19, 1.91, 0.03)], null, 0.022),
          mt(0x2d2a28, 0.55, 2),
          'head',
        )
          .pieza(elip(0.016, 0.013, 0.01), mt(0x9be8ff, 0.15, 0, 0, 1.2), 'head', V(s * 0.034, 1.72, 0.162))
          .pieza(new THREE.ConeGeometry(0.009, 0.045, 8), mt(0xf0ead6, 0.4, 0), 'head', V(s * 0.032, 1.655, 0.178)),
      );
      T.cincha(1, 1.24, 0.06, 0.05, CUERO).brazal(EQ, 0.27, 0.34, 0.05);
    },
  },
  holmes: {
    nombre: 'Sherlock Holmes',
    desc: 'Gorra de cazador, capa de tweed y pipa.',
    cara: ['palido', 1.755, {}],
    armar(T) {
      const TW = mt(0x8a7350, 0.95, 4),
        OS = mt(0x2b2622, 0.85, 3);
      cuerpo(T, OS, OS, CUERO, NEGRO).base([12, 15], CUERO);
      T.banda('torso', 0.94, 1.48, TW, { off: 0.02 })
        .falda(0.98, 0.36, 0.19, 0.29, TW)
        .manga(0.2, 0.7, 0.014, 0.02, 0.008, TW)
        .falda(1.485, 1.08, 0.17, 0.3, TW, { w: pTorso, plie: 0.01 });
      T.copa(
        [
          [1.47, 0.115, 0.1, 0.115, -0.01],
          [1.54, 0.095, 0.085, 0.11, -0.012],
        ],
        TW,
        6,
        false,
        'spine_003',
      )
        .copa([[1.752, 0.107, 0.121, 0.127], ...casquete(1.765, 0.1, 0.107, 0.12, 0.127)], TW)
        .visera(1.758, 0.105, 0.118, 0.055, 0.02, TW)
        .pieza(elip(0.014, 0.01, 0.014), TW, 'head', V(0, 1.868, 0));
      const at = (g) => g.rotateY(PI),
        v = rejilla(
          20,
          4,
          (u, w) => {
            const a = (u - 0.5) * 2.2,
              s = (1 - w) * 0.05 * cos((u - 0.5) * PI);
            return V(sin(a) * (0.105 + s * 0.7), 1.758 - (1 - w) * 0.02, cos(a) * (0.124 + s));
          },
          { grosor: 0.004 },
        );
      T.pieza(at(v), TW, 'head');
      T.par((s) =>
        T.pieza(
          rejilla(8, 6, (u, w) => V(s * (0.112 + 0.004 * sin(w * PI)), 1.765 + w * 0.095, (s > 0 ? 0.5 - u : u - 0.5) * 0.085), {
            grosor: 0.006,
          }),
          TW,
          'head',
        ),
      )
        .pieza(tubo([V(0.018, 1.632, 0.115), V(0.028, 1.612, 0.155), V(0.032, 1.6, 0.18)], null, 0.005), NEGRO, 'head')
        .pieza(cil(0.015, 0.012, 0.036), mt(0x4a2412, 0.35, 0), 'head', V(0.033, 1.615, 0.187))
        .brazal(EQ, 0.27, 0.335, 0.03);
    },
  },
  britanico: {
    nombre: 'Soldado británico',
    desc: 'Casaca roja, correaje blanco y chacó, época napoleónica.',
    cara: ['joven', 1.75, {}],
    armar(T) {
      const RO = mt(0x9c1218, 0.85, 3),
        AM = mt(0xd9c274, 0.8, 3),
        GR = mt(0x73757a, 0.9, 3),
        CH = mt(0x15151a, 0.6, 3);
      cuerpo(T, GR, RO, mt(0xb98a6a, 0.6, 2), NEGRO).base([12, 15], BLANCO);
      T.banda('torso', 0.98, 1.48, RO, { off: 0.014 })
        .falda(0.98, 0.74, 0.17, 0.2, RO, { a0: 1.7, a1: 2 * PI - 1.7, plie: 0.004 })
        .cincha(1.1, 1.22, 0.055, 0.026, BLANCO)
        .cincha(-1.1, 1.22, 0.055, 0.031, BLANCO)
        .pieza(new THREE.BoxGeometry(0.05, 0.062, 0.008), ORO, pTorso, T.en('torso', 1.22, 0, 0.038));
      for (let i = 0; i < 7; i++)
        T.banda('torso', 1.03 + i * 0.058, 1.042 + i * 0.058, BLANCO, { off: 0.019, a0: -0.42, a1: 0.42, grosor: 0.003 }).boton(
          T.en('torso', 1.036 + i * 0.058, 0, 0.026),
          ORO,
        );
      T.copa(
        [
          [1.46, 0.09, 0.082, 0.098, -0.012],
          [1.545, 0.08, 0.075, 0.095, -0.012],
        ],
        AM,
        6,
        false,
        'neck',
      ).par((s) =>
        T.banda(s > 0 ? 'bL' : 'bR', 0.62, 0.7, AM, { off: 0.016 }).pieza(
          elip(0.062, 0.022, 0.05),
          BLANCO,
          s > 0 ? 'shoulder_L' : 'shoulder_R',
          V(s * 0.17, 1.505, -0.05),
        ),
      );
      T.copa(
        [
          [1.752, 0.107, 0.122, 0.127],
          [1.85, 0.103, 0.115, 0.12],
          [1.945, 0.108, 0.118, 0.122],
          [1.95, 0.05, 0.055, 0.055],
          [1.951, 0.001, 0.001, 0.001],
        ],
        CH,
      )
        .visera(1.757, 0.105, 0.119, 0.04, 0.02, NEGRO)
        .pieza(elip(0.034, 0.045, 0.008), ORO, 'head', V(0, 1.85, 0.118))
        .pieza(elip(0.018, 0.055, 0.018), mt(0xe8e4da, 0.95, 3), 'head', V(0, 1.985, 0.105))
        .pieza(elip(0.017, 0.025, 0.017), RO, 'head', V(0, 1.945, 0.108))
        .brazal();
    },
  },
  granadero: {
    nombre: 'Granadero argentino',
    desc: 'Regimiento de Granaderos a Caballo: morrión con penacho punzó.',
    cara: ['criollo', 1.75, {}],
    armar(T) {
      const AZ = mt(0x121f45, 0.85, 3),
        RO = mt(0xa8141c, 0.85, 3),
        CE = mt(0x6fb2de, 0.6, 3);
      cuerpo(T, AZ, AZ, BLANCO, mt(0x0d0d0f, 0.25, 2)).base([12, 15], BLANCO);
      T.banda('torso', 0.98, 1.48, AZ, { off: 0.014 })
        .falda(0.98, 0.72, 0.17, 0.2, AZ, { a0: 1.7, a1: 2 * PI - 1.7, plie: 0.004 })
        .banda('torso', 0.98, 1.47, RO, { off: 0.018, a0: -0.035, a1: 0.035, grosor: 0.003 });
      for (let i = 0; i < 8; i++) T.boton(T.en('torso', 1.02 + i * 0.056, 0.085, 0.022), ORO);
      T.copa(
        [
          [1.46, 0.09, 0.082, 0.098, -0.012],
          [1.55, 0.08, 0.075, 0.095, -0.012],
        ],
        RO,
        6,
        false,
        'neck',
      ).cincha(1.1, 1.22, 0.05, 0.024, BLANCO);
      T.par((s) => {
        const b = s > 0 ? 'bL' : 'bR',
          p = s > 0 ? 'pL' : 'pR';
        T.banda(b, 0.62, 0.7, RO, { off: 0.016 })
          .pieza(elip(0.075, 0.018, 0.055), ORO, s > 0 ? 'shoulder_L' : 'shoulder_R', V(s * 0.175, 1.51, -0.05))
          .banda(p, 0.15, 0.56, mt(0x0d0d0f, 0.22, 2), { off: 0.014 })
          .banda(p, 0.56, 0.86, RO, { off: 0.008, a0: (s * PI) / 2 - 0.16, a1: (s * PI) / 2 + 0.16, grosor: 0.003 });
      });
      T.copa(
        [
          [1.752, 0.107, 0.122, 0.127],
          [1.85, 0.108, 0.12, 0.125],
          [1.955, 0.12, 0.13, 0.135],
          [1.96, 0.06, 0.06, 0.06],
          [1.961, 0.001, 0.001, 0.001],
        ],
        AZ,
      )
        .copa(
          [
            [1.94, 0.1205, 0.131, 0.136],
            [1.96, 0.1225, 0.133, 0.138],
          ],
          ORO,
          3,
        )
        .visera(1.757, 0.105, 0.119, 0.045, 0.022, NEGRO)
        .pieza(elip(0.03, 0.04, 0.008), ORO, 'head', V(0, 1.83, 0.121))
        .pieza(elip(0.02, 0.02, 0.006), CE, 'head', V(0, 1.91, 0.128))
        .pieza(elip(0.01, 0.01, 0.008), BLANCO, 'head', V(0, 1.91, 0.131))
        .pieza(elip(0.022, 0.075, 0.022), RO, 'head', V(0, 2.02, 0.118));
      T.pieza(
        tubo(
          [V(-0.112, 1.94, 0.03), V(-0.075, 1.86, 0.11), V(0, 1.87, 0.13), V(0.075, 1.9, 0.11), V(0.112, 1.94, 0.03)],
          null,
          0.004,
          6,
        ),
        RO,
        'head',
      ).brazal();
    },
  },
  pelusa: {
    nombre: 'Títere Pelusa',
    desc: 'Títere de paño turquesa, tres ojos y panza lila. Diseño propio.',
    capas: 9,
    armar: (T) => titere(T, 0x1a7f7a, 0x35b8ad, { panza: 0xb59be0, ojos: 3, cuernos: 0xe8c65a }),
  },
  grumo: {
    nombre: 'Títere Grumo',
    desc: 'Títere de paño violeta rayado, un solo ojo y nariz de zanahoria. Diseño propio.',
    capas: 9,
    armar: (T) =>
      titere(T, 0x4b2670, 0x7a45ad, { raya: 0xe58ac0, ojos: 1, largo: 0.03, nariz: { r: [0.018, 0.018, 0.06], c: 0xd8e05a } }),
  },
  tomillo: {
    nombre: 'Títere Tomillo',
    desc: 'Títere de paño verde musgo con chaleco a cuadros. Diseño propio.',
    capas: 9,
    armar(T) {
      titere(T, 0x4d5f22, 0x86a03a, { largo: 0.016, dens: 230, boca: 0x40202a, nariz: { r: [0.05, 0.026, 0.03], c: 0x3a4fa0 } });
      T.banda('torso', 1.0, 1.44, mt(0xb8703a, 0.9, 4), { off: 0.04, a0: 0.3, a1: 2 * PI - 0.3 });
    },
  },

  // --- STAR WARS ---
  obiwan: {
    nombre: 'Obi-Wan Kenobi',
    desc: 'Maestro Jedi: túnica beige abierta, manto marrón y cinturón de cuero.',
    cara: ['maestro', 9, { barba: 1 }],
    armar(T) {
      const TU = mt(0xd4c4a2, 0.88, 3),
        MA = mt(0x4a3222, 0.9, 3),
        PA = mt(0x8c775c, 0.9, 1);
      cuerpo(T, PA, TU, CUERO, mt(0x2a1a10, 0.7, 2)).base([12, 15], CUERO);
      T.banda('torso', 0.94, 1.49, MA, { off: 0.022, a0: 0.25, a1: 2 * PI - 0.25 })
        .falda(0.98, 0.36, 0.19, 0.34, MA, { a0: 0.25, a1: 2 * PI - 0.25 })
        .manga(0.18, 0.68, 0.02, 0.032, 0.025, MA)
        .par((s) =>
          T.banda('torso', 0.94, 1.48, TU, { off: 0.016, a0: s * 0.2 - 0.12, a1: s * 0.2 + 0.12 })
        )
        .banda('torso', 0.94, 1.0, CUERO, { off: 0.028 })
        .pieza(elip(0.032, 0.022, 0.018), ORO, 'spine_001', V(0, 0.97, 0.135))
        .brazal();
    },
  },
  anakin: {
    nombre: 'Anakin Skywalker',
    desc: 'Caballero Jedi: túnica oscura, tabardo de cuero y guante mecánico negro.',
    cara: ['joven', 9],
    armar(T) {
      const TU = mt(0x2a2420, 0.88, 3),
        TAB = mt(0x161210, 0.65, 2),
        PA = mt(0x1d1916, 0.9, 1);
      cuerpo(T, PA, TU, CUERO, NEGRO).base([12, 15], CUERO);
      T.base([8], NEGRO); // guante derecho/izquierdo oscuro mecánico
      T.banda('torso', 0.95, 1.48, TU, { off: 0.016 })
        .falda(0.98, 0.44, 0.18, 0.28, TU, { a0: 0.18, a1: 2 * PI - 0.18 })
        .par((s) =>
          T.banda('torso', 0.95, 1.48, TAB, { off: 0.024, a0: s * 0.24 - 0.09, a1: s * 0.24 + 0.09 })
        )
        .banda('torso', 0.95, 1.01, CUERO, { off: 0.03 })
        .pieza(elip(0.03, 0.022, 0.016), mt(0x9a9ea4, 0.3, 0, 0.9), 'spine_001', V(0, 0.98, 0.135))
        .brazal();
    },
  },
  vader: {
    nombre: 'Darth Vader',
    desc: 'Señor oscuro de los Sith: armadura negra brillante, capa y máscara.',
    armar(T) {
      const AR = mt(0x0d0d10, 0.22, 0, 0.65),
        CA = mt(0x08080a, 0.92, 1),
        ROJO = mt(0xff2211, 0.2, 0, 0.2, 0.9),
        VERDE = mt(0x22ff44, 0.2, 0, 0.2, 0.7),
        GRIS = mt(0x5a5e66, 0.35, 0, 0.85);
      cuerpo(T, AR, AR, AR, AR).base([12, 15], AR);
      T.banda('torso', 1.0, 1.46, AR, { off: 0.028, grosor: 0.012 })
        .falda(1.44, 0.22, 0.21, 0.42, CA, { a0: 0.55, a1: 2 * PI - 0.55 })
        .pieza(elip(0.075, 0.06, 0.03), AR, 'spine_003', V(0, 1.24, 0.14))
        .pieza(elip(0.012, 0.012, 0.01), ROJO, 'spine_003', V(-0.025, 1.26, 0.165))
        .pieza(elip(0.012, 0.012, 0.01), VERDE, 'spine_003', V(0.025, 1.26, 0.165))
        .pieza(elip(0.04, 0.01, 0.01), GRIS, 'spine_003', V(0, 1.21, 0.165));
      // Casco Vader acampanado
      T.copa(
        [
          [1.55, 0.165, 0.14, 0.18],
          [1.64, 0.15, 0.135, 0.17],
          [1.74, 0.13, 0.13, 0.145],
          [1.82, 0.105, 0.11, 0.115],
          [1.86, 0.04, 0.04, 0.04],
        ],
        AR,
      )
        .pieza(elip(0.115, 0.125, 0.12), AR, 'head', V(0, 1.69, 0.015))
        .pieza(elip(0.055, 0.038, 0.035), GRIS, 'head', V(0, 1.605, 0.125))
        .par((s) =>
          T.pieza(elip(0.032, 0.024, 0.02), VIDRIO, 'head', V(s * 0.042, 1.71, 0.115))
            .pieza(elip(0.085, 0.065, 0.095), AR, 'upper_arm' + (s > 0 ? '_L' : '_R'), V(s * 0.215, 1.47, -0.04)),
        )
        .brazal();
    },
  },
  maul: {
    nombre: 'Darth Maul',
    desc: 'Aprendiz Sith: túnica negra, rostro rojo y negro con cuernos.',
    armar(T) {
      const NE = mt(0x0c0c0e, 0.9, 1),
        PIEL = mt(0xb51c1c, 0.65, 3),
        CU = mt(0xd8ccb4, 0.45, 0),
        OJ = mt(0xffb800, 0.2, 0, 0, 0.95);
      cuerpo(T, NE, NE, NE, NE).base([12, 15], NE);
      T.banda('torso', 0.94, 1.48, NE, { off: 0.018 })
        .falda(0.98, 0.4, 0.19, 0.31, NE, { a0: 0.22, a1: 2 * PI - 0.22 })
        .manga(0.18, 0.68, 0.02, 0.03, 0.02, NE)
        .pieza(elip(0.115, 0.14, 0.12), PIEL, 'head', V(0, 1.69, 0));
      // Franjas negras faciales y cuernos
      T.par((s) =>
        T.pieza(elip(0.026, 0.014, 0.014), OJ, 'head', V(s * 0.042, 1.71, 0.11))
          .pieza(elip(0.018, 0.055, 0.018), NE, 'head', V(s * 0.04, 1.72, 0.1))
          .pieza(cil(0.004, 0.014, 0.045, 8), CU, 'head', V(s * 0.055, 1.825, 0.04), V(0.25, 0, -s * 0.35))
          .pieza(cil(0.004, 0.012, 0.04, 8), CU, 'head', V(s * 0.085, 1.79, -0.02), V(-0.2, 0, -s * 0.7)),
      )
        .pieza(cil(0.004, 0.014, 0.048, 8), CU, 'head', V(0, 1.84, 0.02), V(0.2, 0, 0))
        .brazal();
    },
  },
  chewbacca: {
    nombre: 'Chewbacca (Wookiee)',
    desc: 'Pelaje marrón largo en todo el cuerpo y bandolera cruzada con cartuchos.',
    capas: 10,
    armar(T) {
      const m = pelo((p) => (sin(p.y * 22 + p.x * 15) > 0.3 ? 0x6b4528 : 0x452a16), 0.036, 220),
        MET = mt(0xa8b0b8, 0.3, 0, 0.9);
      T.base([0, 1, 8, 9], m, { inflar: 0.016, pelo: true }).base([0, 1, 8, 9], mt(0x3a2212, 0.95, 3), { inflar: 0.006 });
      T.pieza(elip(0.13, 0.155, 0.13), mt(0x3a2212, 0.95, 3), 'head', V(0, 1.69, 0))
        .pieza(elip(0.136, 0.16, 0.136), m, 'head', V(0, 1.69, 0), null, true)
        .pieza(elip(0.032, 0.022, 0.028), mt(0x141212, 0.4, 0), 'head', V(0, 1.675, 0.132))
        .par((s) => T.pieza(elip(0.016, 0.014, 0.012), mt(0x121212, 0.15, 0), 'head', V(s * 0.042, 1.725, 0.12)));
      T.cincha(0.75, 1.24, 0.055, 0.042, CUERO);
      for (let i = -3; i <= 3; i++) {
        T.pieza(cil(0.01, 0.01, 0.045, 8), MET, 'spine_003', V(i * 0.038, 1.24 + i * 0.034, 0.15), V(0, 0, 0.78));
      }
      T.brazal();
    },
  },
  jawa: {
    nombre: 'Jawa',
    desc: 'Túnica marrón con capucha profunda y ojos amarillos brillantes.',
    armar(T) {
      const TU = mt(0x523620, 0.94, 1),
        SOM = mt(0x070605, 1, 1),
        OJ = mt(0xffdd22, 0.15, 0, 0, 1.0);
      cuerpo(T, TU, TU, CUERO, mt(0x2a1a10, 0.85, 2)).base([12, 15], CUERO);
      T.banda('torso', 0.94, 1.49, TU, { off: 0.028 })
        .falda(0.98, 0.25, 0.21, 0.34, TU)
        .manga(0.18, 0.68, 0.022, 0.035, 0.025, TU)
        .cincha(0.8, 1.22, 0.048, 0.042, CUERO)
        .cincha(-0.8, 1.22, 0.048, 0.042, CUERO);
      T.copa(
        [
          [1.48, 0.17, 0.18, 0.18],
          [1.62, 0.16, 0.18, 0.18],
          [1.76, 0.135, 0.16, 0.16],
          [1.86, 0.06, 0.06, 0.09],
        ],
        TU,
      )
        .pieza(elip(0.115, 0.12, 0.11), SOM, 'head', V(0, 1.685, 0.02))
        .par((s) => T.pieza(elip(0.022, 0.02, 0.014), OJ, 'head', V(s * 0.04, 1.69, 0.125)))
        .brazal();
    },
  },
  tusken: {
    nombre: 'Tusken Raider',
    desc: 'Morador de las Arenas: túnica arena, vendas, lentes oscuros y respirador.',
    armar(T) {
      const AR = mt(0xc2a982, 0.92, 1),
        VE = mt(0xa89272, 0.95, 1),
        ME = mt(0x706c64, 0.4, 0, 0.85);
      cuerpo(T, AR, AR, CUERO, mt(0x4a3828, 0.8, 2)).base([12, 15], CUERO);
      T.banda('torso', 0.94, 1.48, AR, { off: 0.022 })
        .falda(0.98, 0.34, 0.19, 0.32, AR, { a0: 0.15, a1: 2 * PI - 0.15 })
        .cincha(0.78, 1.24, 0.045, 0.036, CUERO)
        .cincha(-0.78, 1.24, 0.045, 0.036, CUERO)
        .pieza(elip(0.12, 0.145, 0.125), VE, 'head', V(0, 1.69, 0))
        .par((s) =>
          T.pieza(cil(0.022, 0.026, 0.055, 10), ME, 'head', V(s * 0.044, 1.71, 0.12), V(PI / 2, 0, 0))
            .pieza(cil(0.016, 0.016, 0.058, 8), VIDRIO, 'head', V(s * 0.044, 1.71, 0.122), V(PI / 2, 0, 0))
            .pieza(cil(0.008, 0.012, 0.038, 8), ME, 'head', V(s * 0.055, 1.815, 0.02), V(0, 0, -s * 0.3)),
        )
        .pieza(cil(0.024, 0.028, 0.06, 10), ME, 'head', V(0, 1.61, 0.12), V(PI / 2, 0, 0))
        .brazal();
    },
  },
  ewok: {
    nombre: 'Ewok',
    desc: 'Guerrero peludo con capucha de tela y cinturón rústico.',
    capas: 9,
    armar(T) {
      const m = pelo((p) => (p.z > 0.05 && p.y > 1.0 && p.y < 1.38 ? 0x9c7b56 : 0x5c3e26), 0.032, 220),
        CAP = mt(0x7c5a38, 0.92, 1);
      T.base([0, 1, 8, 9], m, { inflar: 0.014, pelo: true }).base([0, 1, 8, 9], mt(0x4a311c, 0.95, 3), { inflar: 0.005 });
      T.pieza(elip(0.135, 0.145, 0.13), mt(0x4a311c, 0.95, 3), 'head', V(0, 1.68, 0))
        .pieza(elip(0.14, 0.15, 0.135), m, 'head', V(0, 1.68, 0), null, true)
        .copa(
          [
            [1.56, 0.155, 0.14, 0.16],
            [1.72, 0.155, 0.14, 0.165],
            [1.84, 0.11, 0.11, 0.12],
          ],
          CAP,
        )
        .pieza(elip(0.026, 0.02, 0.022), mt(0x161210, 0.35, 0), 'head', V(0, 1.66, 0.135))
        .par((s) => T.pieza(elip(0.018, 0.018, 0.014), mt(0x121212, 0.1, 0), 'head', V(s * 0.045, 1.71, 0.125)))
        .brazal();
    },
  },
  // --- PLAZA SÉSAMO ---
  bigbird: {
    nombre: 'Big Bird (Abelardo)',
    desc: 'Plumaje amarillo intenso, pico naranja alargado y piernas rayadas.',
    capas: 9,
    armar(T) {
      titere(T, 0xe8b810, 0xffd21c, {
        largo: 0.032,
        dens: 210,
        boca: 0xc84e18,
        ojos: 2,
        nariz: { r: [0.042, 0.034, 0.12], c: 0xff6e18 },
      });
      T.par((s) =>
        T.banda(s > 0 ? 'pL' : 'pR', 0.1, 0.45, mt(0xff6e18, 0.7, 3), { off: 0.012 })
          .banda(s > 0 ? 'pL' : 'pR', 0.22, 0.28, mt(0xd93878, 0.7, 3), { off: 0.015 }),
      );
    },
  },
  elmo: {
    nombre: 'Elmo',
    desc: 'Títere rojo intenso con nariz naranja ovalada y ojos arriba.',
    capas: 9,
    armar(T) {
      titere(T, 0x9e1212, 0xe82222, {
        largo: 0.028,
        dens: 220,
        boca: 0x1a0808,
        ojos: 2,
        nariz: { r: [0.036, 0.042, 0.048], c: 0xff6b14 },
      });
    },
  },
  comegalletas: {
    nombre: 'Monstruo Comegalletas',
    desc: 'Paño azul peludo, boca ancha negra y ojos saltones.',
    capas: 10,
    armar(T) {
      titere(T, 0x0d428f, 0x1565d8, {
        largo: 0.034,
        dens: 230,
        boca: 0x0a0a0c,
        ojos: 2,
      });
    },
  },
  oscar: {
    nombre: 'Óscar el Gruñón',
    desc: 'Paño verde musgo desprolijo, ceja marrón y tacho de basura metálico.',
    capas: 9,
    armar(T) {
      const TACHO = mt(0x767e82, 0.45, 0, 0.85);
      titere(T, 0x3b4d1b, 0x5c7a26, {
        largo: 0.032,
        dens: 220,
        boca: 0x221010,
        ojos: 2,
      });
      T.pieza(elip(0.088, 0.018, 0.022), mt(0x4a2e16, 0.9, 3), 'head', V(0, 1.835, 0.108));
      T.falda(1.06, 0.35, 0.23, 0.24, TACHO);
    },
  },
  grover: {
    nombre: 'Grover (Archibaldo)',
    desc: 'Títere azul cobalto peludo con nariz rosa redondeada.',
    capas: 9,
    armar(T) {
      titere(T, 0x162f6e, 0x2249ad, {
        largo: 0.028,
        dens: 220,
        boca: 0x3d0c18,
        ojos: 2,
        nariz: { r: [0.034, 0.032, 0.038], c: 0xe86ca2 },
      });
    },
  },
  // --- OTROS ÍCONOS DEL BARCO ---
  drago: {
    nombre: 'Ivan Drago',
    desc: 'Boxeador soviético: pantalón rojo de boxeo y guantes rojos.',
    cara: ['joven', 9],
    armar(T) {
      const RO = mt(0xc81e1e, 0.65, 1),
        PI = mt(0xe0b294, 0.78, 3);
      cuerpo(T, RO, PI, RO, NEGRO).base([12, 15], NEGRO);
      T.banda('torso', 0.94, 1.02, RO, { off: 0.016 })
        .banda('pL', 0.65, 0.94, RO, { off: 0.014 })
        .banda('pR', 0.65, 0.94, RO, { off: 0.014 })
        .par((s) => T.pieza(elip(0.068, 0.072, 0.075), RO, 'hand' + (s > 0 ? '_L' : '_R'), V(s * 0.79, 1.441, -0.068)))
        .brazal();
    },
  },
  mickey: {
    nombre: 'Mickey Mouse',
    desc: 'Cuerpo negro, pantalón rojo con botones blancos, guantes blancos y orejas.',
    armar(T) {
      const RO = mt(0xd91c1c, 0.65, 3),
        AM = mt(0xf2c814, 0.45, 0);
      cuerpo(T, RO, NEGRO, BLANCO, AM).base([12, 15], AM);
      T.banda('torso', 0.94, 1.12, RO, { off: 0.016 })
        .par((s) =>
          T.pieza(elip(0.022, 0.032, 0.01), BLANCO, 'spine_001', V(s * 0.055, 1.03, 0.135))
            .pieza(cil(0.088, 0.088, 0.02, 20), NEGRO, 'head', V(s * 0.115, 1.84, -0.02), V(PI / 2, 0, 0)),
        )
        .pieza(elip(0.118, 0.128, 0.115), NEGRO, 'head', V(0, 1.69, 0))
        .pieza(elip(0.085, 0.075, 0.045), mt(0xf0c9a8, 0.8, 3), 'head', V(0, 1.66, 0.095))
        .pieza(elip(0.022, 0.018, 0.025), NEGRO, 'head', V(0, 1.655, 0.14))
        .brazal();
    },
  },
  lorax: {
    nombre: 'The Lorax',
    desc: 'Paño naranja peludo con bigote y cejas amarillas enormes.',
    capas: 9,
    armar(T) {
      const AM = mt(0xffdd24, 0.78, 3);
      titere(T, 0xd96814, 0xff7b1a, {
        largo: 0.03,
        dens: 220,
        boca: 0x3b1808,
        ojos: 2,
        nariz: { r: [0.034, 0.032, 0.036], c: 0xd8a820 },
      });
      T.par((s) =>
        T.pieza(elip(0.085, 0.032, 0.03), AM, 'head', V(s * 0.068, 1.645, 0.115), V(0, 0, -s * 0.25))
          .pieza(elip(0.048, 0.018, 0.02), AM, 'head', V(s * 0.048, 1.838, 0.11), V(0, 0, s * 0.15)),
      );
    },
  },

  // --- DEPORTES / ÍCONOS ---
  jordan: {
    nombre: 'Michael Jordan',
    desc: 'Camiseta roja de los Bulls #23, short rojo, zapatillas rojas/negras y cabeza rapada.',
    cara: ['criollo', 9],
    armar(T) {
      const RO = mt(0xc8102e, 0.72, 1),
        PI = mt(0x5c3824, 0.78, 3),
        BL = mt(0xf2f0ec, 0.75, 1),
        NE = mt(0x141416, 0.55, 2);
      cuerpo(T, PI, PI, PI, RO).base([12, 15], BL);
      T.banda('torso', 0.94, 1.46, RO, { off: 0.015 })
        .banda('torso', 1.44, 1.47, NE, { off: 0.018 })
        .banda('torso', 1.42, 1.445, BL, { off: 0.017 })
        .banda('pL', 0.62, 0.95, RO, { off: 0.014 })
        .banda('pR', 0.62, 0.95, RO, { off: 0.014 })
        .banda('pL', 0.61, 0.635, BL, { off: 0.016 })
        .banda('pR', 0.61, 0.635, BL, { off: 0.016 })
        .banda('torso', 0.94, 0.98, NE, { off: 0.018 })
        .brazal();
    },
  },
  dibu: {
    nombre: 'Dibu Martínez',
    desc: 'Arquero de la Selección Argentina: buzo verde clásico, short verde y guantes.',
    cara: ['joven', 9, {}],
    armar(T) {
      const VE = mt(0x28b85a, 0.72, 1),
        VD = mt(0x177a3a, 0.75, 1),
        BL = mt(0xf0f2f5, 0.6, 2),
        NE = mt(0x141618, 0.5, 2);
      cuerpo(T, VE, VE, BL, NE).base([12, 15], VE);
      T.banda('torso', 0.94, 1.48, VE, { off: 0.015 })
        .banda('torso', 1.18, 1.24, VD, { off: 0.017 })
        .banda('pL', 0.64, 0.95, VE, { off: 0.014 })
        .banda('pR', 0.64, 0.95, VE, { off: 0.014 })
        .par((s) =>
          T.banda(s > 0 ? 'bL' : 'bR', 0.58, 0.7, VD, { off: 0.016 })
            .pieza(elip(0.055, 0.06, 0.06), BL, 'hand' + (s > 0 ? '_L' : '_R'), V(s * 0.79, 1.441, -0.068)),
        )
        .brazal();
    },
  },
  messi: {
    nombre: 'Lionel Messi',
    desc: 'Selección Argentina: camiseta albiceleste clásica #10, short negro y botines.',
    cara: ['criollo', 9, { barba: 1 }],
    armar(T) {
      const CE = mt(0x52a8e8, 0.75, 1),
        BL = mt(0xf4f6f8, 0.75, 1),
        NE = mt(0x141618, 0.65, 1),
        OR = mt(0xd9a828, 0.35, 0, 0.8),
        PIEL = mt(0xd8aa88, 0.78, 3);
      cuerpo(T, PIEL, BL, PIEL, OR).base([12, 15], BL);
      T.banda('torso', 0.94, 1.48, BL, { off: 0.015 })
        .par((s) =>
          T.banda('torso', 0.94, 1.48, CE, { off: 0.017, a0: s * 0.32 - 0.12, a1: s * 0.32 + 0.12 })
            .banda('torso', 0.94, 1.48, CE, { off: 0.017, a0: PI + s * 0.32 - 0.12, a1: PI + s * 0.32 + 0.12 }),
        )
        .banda('torso', 0.94, 1.48, CE, { off: 0.017, a0: -0.09, a1: 0.09 })
        .banda('pL', 0.64, 0.95, NE, { off: 0.014 })
        .banda('pR', 0.64, 0.95, NE, { off: 0.014 })
        .banda('torso', 0.94, 0.97, NE, { off: 0.016 })
        .banda('pL', 0.64, 0.665, CE, { off: 0.016 })
        .banda('pR', 0.64, 0.665, CE, { off: 0.016 })
        .brazal();
    },
  },
  chiqui: {
    nombre: 'Chiqui Tapia',
    desc: 'Presidente de la AFA: traje azul marino de gala, camisa blanca, corbata celeste y barba.',
    cara: ['criollo', 9, { barba: 1 }],
    armar(T) {
      const AZ = mt(0x14203a, 0.85, 3),
        BL = mt(0xf2f2f2, 0.85, 1),
        CE = mt(0x4ea6e8, 0.6, 1),
        NE = mt(0x121214, 0.45, 2);
      cuerpo(T, AZ, AZ, mt(0xd8aa88, 0.78, 3), NE).base([12, 15], NE);
      T.banda('torso', 0.94, 1.48, AZ, { off: 0.016 })
        .banda('torso', 1.18, 1.49, BL, { off: 0.019, a0: -0.22, a1: 0.22 })
        .banda('torso', 1.12, 1.48, CE, { off: 0.023, a0: -0.055, a1: 0.055 })
        .banda('torso', 0.94, 0.99, CUERO, { off: 0.022 })
        .pieza(elip(0.026, 0.018, 0.012), ORO, 'spine_001', V(0, 0.965, 0.135))
        .boton(T.en('torso', 1.08, 0, 0.024), ORO)
        .brazal();
    },
  },
};
export const LISTA_SKINS = Object.keys(SKINS),
  skin = (n) => SKINS[n] || SKINS.tripulante;
const _g = {}; // las mallas se arman una sola vez por aspecto y nivel, cuando hacen falta
export function geosDe(n, nivel) {
  const c = n + nivel;
  if (_g[c]) return _g[c];
  const T = new Traje(nivel);
  skin(n).armar?.(T);
  return (_g[c] = { traje: T._geo(T.a, nivel === 'brazos'), pelo: T._geo(T.p, nivel === 'brazos') });
}
// piezas para colgar del esqueleto de un soldado
export function vestir(n, nivel, color, esqueleto, bind) {
  const s = skin(n),
    r = [];
  if (!s.armar) return r;
  const g = geosDe(n, nivel),
    pon = (geo, mat, k) => {
      if (!geo) return;
      const m = new THREE.SkinnedMesh(geo, mat);
      m.bind(esqueleto, bind || new THREE.Matrix4());
      m.frustumCulled = false;
      m.castShadow = nivel !== 'brazos' && k !== 'pelo';
      m.receiveShadow = true;
      m.name = 'skin_' + k;
      r.push(m);
      return m;
    };
  pon(g.traje, matTraje(color), 'traje');
  if (g.pelo) {
    const c = Math.max(4, Math.round((s.capas || 9) * (nivel === 0 ? 1 : 0.6))),
      m = pon(g.pelo, matPelo(c), 'pelo');
    m.count = c;
  }
  if (s.cara && nivel !== 'brazos') {
    const c = cabezaDe(s.cara[0], s.cara[1]);
    pon(c.geo, matCabeza(s.cara[0], c.mapa, s.cara[2]), 'cara');
  }
  return r;
}
