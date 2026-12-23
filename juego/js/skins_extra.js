// Aspectos agregados: cada bloque de acá aparece solo en la armería, debajo de los del juego.
const { sin, cos, abs, PI } = Math;
export const extra = ({ THREE, V, tubo, cil, toro, ORO, BRONCE, NEGRO, BLANCO, VIDRIO, CUERO, cuerpo, casquete, pelo, titere, rejilla, elip, mt, EQ, EQD, pTorso, pManga, pPierna }) => ({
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
        MET = mt(0xa8b0b8, 0.3, 0, 0.9),
        PIEL = mt(0x7a5236, 0.8, 2),
        HOC = mt(0x966b48, 0.8, 2),
        NAR = mt(0x120d0b, 0.35, 0);
      T.base([0, 1, 8, 9], m, { inflar: 0.016, pelo: true }).base([0, 1, 8, 9], mt(0x3a2212, 0.95, 3), { inflar: 0.006 });
      T.pieza(elip(0.13, 0.155, 0.13), mt(0x3a2212, 0.95, 3), 'head', V(0, 1.69, 0))
        .pieza(elip(0.136, 0.16, 0.136), m, 'head', V(0, 1.69, 0), null, true)
        // cara: piel pelada, ceño, hocico con boca y colmillos
        .pieza(elip(0.092, 0.098, 0.05), PIEL, 'head', V(0, 1.695, 0.125))
        .pieza(elip(0.058, 0.044, 0.05), HOC, 'head', V(0, 1.648, 0.158))
        .pieza(elip(0.026, 0.017, 0.02), NAR, 'head', V(0, 1.676, 0.2))
        .pieza(elip(0.04, 0.0075, 0.012), NAR, 'head', V(0, 1.632, 0.198))
        .par((s) =>
          T.pieza(elip(0.018, 0.0135, 0.012), mt(0xe9e4d8, 0.2, 0), 'head', V(s * 0.038, 1.722, 0.166))
            .pieza(elip(0.0105, 0.0105, 0.008), mt(0x2f6fa8, 0.08, 0), 'head', V(s * 0.038, 1.722, 0.175))
            .pieza(elip(0.005, 0.005, 0.005), mt(0x050505, 0.05, 0), 'head', V(s * 0.038, 1.722, 0.182))
            .pieza(elip(0.034, 0.011, 0.018), mt(0x2c190c, 0.95, 3), 'head', V(s * 0.04, 1.746, 0.164), V(0, 0, s * 0.22))
            .pieza(new THREE.ConeGeometry(0.0055, 0.02, 8), mt(0xf0ead6, 0.4, 0), 'head', V(s * 0.022, 1.638, 0.2), V(PI, 0, 0)),
        );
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
        OJ = mt(0xffc21a, 0.15, 0, 0, 2.2);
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
        .pieza(elip(0.1, 0.108, 0.05), SOM, 'head', V(0, 1.668, 0.142))
        .pieza(new THREE.TorusGeometry(0.104, 0.017, 10, 36).scale(1, 1.1, 1), TU, 'head', V(0, 1.668, 0.148), V(-0.08, 0, 0))
        .par((s) => T.pieza(elip(0.024, 0.021, 0.014), OJ, 'head', V(s * 0.041, 1.682, 0.184)))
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
        .copa(
          [
            [1.56, 0.155, 0.14, 0.16],
            [1.72, 0.155, 0.14, 0.165],
            [1.84, 0.11, 0.11, 0.12],
          ],
          CAP,
        )
        .pieza(elip(0.1, 0.092, 0.05), mt(0x8d6a45, 0.9, 3), 'head', V(0, 1.672, 0.13))
        .pieza(elip(0.046, 0.034, 0.04), mt(0xb08d62, 0.9, 3), 'head', V(0, 1.642, 0.168))
        .pieza(elip(0.02, 0.014, 0.014), mt(0x161210, 0.35, 0), 'head', V(0, 1.66, 0.204))
        .pieza(elip(0.024, 0.005, 0.008), mt(0x2a1810, 0.7, 0), 'head', V(0, 1.627, 0.2))
        .par((s) => T.pieza(elip(0.019, 0.019, 0.013), mt(0x140d08, 0.06, 0), 'head', V(s * 0.044, 1.696, 0.172)))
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
});
