// colisiones crudas de mapa.mjs -> datos/colisiones.json del juego: separa pisos, barandas y paredes giradas.
import fs from 'fs';
const [, , ent, sal] = process.argv, d = JSON.parse(fs.readFileSync(ent)), R = (v) => Math.round(v * 1000) / 1000, W = d.walls;
d.walls = W.filter((w) => w.b && w.k !== 'piso' && w.k !== 'baranda'); d.floors = W.filter((w) => w.k === 'piso').map((w) => ({ b: [w.b[0], w.b[1], w.b[4], w.b[5]], y: w.b[3], t: R(w.b[3] - w.b[2]), k: 'piso' }));
d.walls_rot = W.filter((w) => w.obb); d.railings = W.filter((w) => w.k === 'baranda'); fs.writeFileSync(sal, JSON.stringify(d)); console.log(W.length, '->', d.walls.length, d.floors.length, d.railings.length, d.walls_rot.length);
