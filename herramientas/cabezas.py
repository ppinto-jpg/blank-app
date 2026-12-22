# Arma juego/modelos/cabezas.glb con los datos CC0 de MakeHuman (paquete npm ara3d-data).
# Uso: python3 cabezas.py CARPETA_ASSETS SALIDA.glb
import zlib, sys, struct, json, io, numpy as np
from PIL import Image, ImageFilter
R, SAL = sys.argv[1:3]
def pack(f):
    d = zlib.decompress(open(f, 'rb').read(), 47); n = struct.unpack('<I', d[4:8])[0]; h = json.loads(d[8:8 + n]); b = d[8 + n:]; o = {}
    for a in h['arrays']:
        t = {'Uint32Array': '<u4', 'Float32Array': '<f4', 'Uint8Array': 'u1', 'Uint16Array': '<u2'}[a['type']]; o[a['name']] = np.frombuffer(b, t, a['length'], a['offset'])
    return h['meta'], o
_, B = pack(R + '/base.pack'); TM, TT = pack(R + '/targets.pack'); base = B['positions'].reshape(-1, 3).astype(float)
def eje(e, a, n): return np.cumsum((TT[e + 'lo'][a:a + n].astype(np.uint16) | TT[e + 'hi'][a:a + n].astype(np.uint16) << 8).astype(np.int16).astype(np.int64)).astype(np.int16)  # vienen como diferencias
def deforma(l):
    p = base.copy()
    for k, w in l.items():
        a, n, s = TM['targets'][k]; p[np.cumsum(TT['idx'][a:a + n].astype(np.int64)) % 65536] += np.stack([eje(e, a, n) for e in 'xyz'], 1) * s * w
    return p
AT = 1024; ZP = (1300, 360, 2048, 1760)  # recorte de la cara dentro de la textura de piel
def malla(P, V, U, tam=4):
    q = V.reshape(-1, tam); u = U.reshape(-1, tam); c = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); cu = np.concatenate([u[:, [0, 1, 2]], u[:, [0, 2, 3]]]); return c, cu
def normales(P, T):
    n = np.zeros_like(P); f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    for i in range(3): np.add.at(n, T[:, i], f)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
def proxy(f, P):
    m, o = pack(R + '/proxies/' + f); r = o['refs'].reshape(-1, 3); w = o['weights'].reshape(-1, 3); s = np.array([abs(P[a][i] - P[b][i]) / d for i, (a, b, d) in enumerate(m['scale'])]); X = (P[r] * w[..., None]).sum(1) + o['offsets'].reshape(-1, 3) * s
    fs = o['faceSizes']; assert (fs == 4).all() or True; T, TU, k = [], [], 0
    for n in fs.tolist():
        v = o['faceVerts'][k:k + n]; u = o['faceUVs'][k:k + n]; k += n
        for i in range(1, n - 1): T.append((v[0], v[i], v[i + 1])); TU.append((u[0], u[i], u[i + 1]))
    return X, np.array(T), np.array(TU), o['uvs'].reshape(-1, 2), m
def cabeza(nombre, tg, piel, tono, pelo, tinte, ojos, ceja):
    P = deforma(tg); im = Image.new('RGBA', (AT, AT), (0, 0, 0, 0)); tex = lambda f, m='RGBA': Image.open(R + '/textures/' + f).convert(m)
    s = tex(piel).crop(ZP).resize((640, AT), Image.LANCZOS); a = np.asarray(s).astype(float); a[..., :3] = np.clip(a[..., :3] * np.array(tono), 0, 255); im.paste(Image.fromarray(a.astype('u1')), (0, 0))
    partes = []
    # piel
    T, TU = malla(P, B['faceVerts'], B['faceUVs']); uv = B['uvs'].reshape(-1, 2); X = (uv[:, 0] * 2048 - ZP[0]) / (ZP[2] - ZP[0]); Y = ((1 - uv[:, 1]) * 2048 - ZP[1]) / (ZP[3] - ZP[1]); uvs = np.stack([X * 640 / AT, Y], 1)
    top = P[:, 1].max(); ojo = None; EX, ET, EU, EV, _ = proxy('eyes_high-poly.pack', P); ojo = EX.mean(0); ok = (P[T][:, :, 1].min(1) > ojo[1] - 2.35) & (np.abs(P[T][:, :, 0]).max(1) < 1.08) & (X[TU].min(1) > 0.0) & (X[TU].max(1) < 1.0) & (Y[TU].min(1) > 0) & (Y[TU].max(1) < 1.0)
    NP = normales(P, T); partes.append((P, T[ok], TU[ok], uvs, NP, 0))
    # cuello: en la piel de MakeHuman vive pegado al torso, así que va en su propio recorte
    CU = (400, 80, 1152, 420); g = tex(piel).crop(CU).resize((128, 256), Image.LANCZOS); a = np.asarray(g).astype(float); a[..., :3] = np.clip(a[..., :3] * np.array(tono), 0, 255); im.paste(Image.fromarray(a.astype('u1')), (896, 640)); un = np.stack([(896 + 2 + np.clip((uv[:, 0] * 2048 - CU[0]) / (CU[2] - CU[0]), 0, 1) * 124) / AT, (640 + 2 + np.clip(((1 - uv[:, 1]) * 2048 - CU[1]) / (CU[3] - CU[1]), 0, 1) * 252) / AT], 1)
    cy = P[T][:, :, 1]; ck = ~ok & (cy.max(1) < ojo[1] - 0.4) & (cy.min(1) > ojo[1] - 2.7) & (np.abs(P[T][:, :, 0]).max(1) < 1.0) & (uv[TU][:, :, 1].min(1) > 0.78) & (uv[TU][:, :, 0].max(1) < 0.6); partes.append((P, T[ck], TU[ck], un, NP, 0))
    # ojos
    e = tex(ojos).resize((256, 256), Image.LANCZOS); im.paste(e.convert('RGB'), (640, 640)); partes.append((EX, ET, EU, np.stack([(640 + EV[:, 0] * 256) / AT, (640 + (1 - EV[:, 1]) * 256) / AT], 1), normales(EX, ET), 1))
    def tela(f, img, caja, px, tipo, tin):
        X, T, TU, U, m = proxy(f, P); u = np.stack([U[:, 0], 1 - U[:, 1]], 1); us = u[TU.ravel()]; lo, hi = us.min(0), us.max(0); g = tex(img); W, H = g.size; g = g.crop(tuple(int(x) for x in (lo[0] * W, lo[1] * H, hi[0] * W, hi[1] * H))); a = np.asarray(g).astype(float)
        op = a[..., 3] > 100; lu = a[..., :3].mean(2); lm = lu[op].mean(); col = np.clip((lu / lm)[..., None] ** 0.8 * np.array(tin) * 255, 0, 255); a[..., :3] = col; g = Image.fromarray(a.astype('u1')).resize(px, Image.LANCZOS)
        fondo = Image.new('RGBA', px, tuple(int(c * 200) for c in tin) + (0,)); q = np.asarray(g).copy(); q[..., :3] = np.where(q[..., 3:] > 8, q[..., :3], np.asarray(fondo)[..., :3]); im.paste(Image.fromarray(q), caja)
        w = (u - lo) / (hi - lo); partes.append((X, T, TU, np.stack([(caja[0] + w[:, 0] * px[0]) / AT, (caja[1] + w[:, 1] * px[1]) / AT], 1), normales(X, T), tipo))
    tela(f'eyebrows_eyebrow{ceja}.pack', f'eyebrows_eyebrow{ceja}.png', (640, 896), (384, 128), 3, tinte)
    if pelo: tela(f'hair_{pelo}.pack', f'hair_{pelo}.png', (640, 0), (384, 640), 2, tinte)
    # al tamaño y lugar del soldado: metros, ojos a 1,70 y nuca sobre el hueso de la cabeza
    es = 0.1 * 1.03; ref = np.array([0, ojo[1], ojo[2]]); pos, nor, uvo, tip, idx, base_i = [], [], [], [], [], 0
    for X, T, TU, U, N, tipo in partes:
        cl = T.astype(np.int64) * 1000003 + TU; un, first, inv = np.unique(cl.ravel(), return_index=True, return_inverse=True); v = T.ravel()[first]; u = TU.ravel()[first]; pos.append((X[v] - ref) * es + [0, 1.702, 0.083]); nor.append(N[v]); uvo.append(U[u]); tip.append(np.full(len(v), tipo)); idx.append(inv.ravel() + base_i); base_i += len(v)
    return nombre, np.concatenate(pos).astype('<f4'), np.concatenate(nor).astype('<f4'), np.concatenate(uvo).astype('<f4'), np.concatenate(tip).astype('<f4'), np.concatenate(idx).astype('<u2'), im
M = 'macrodetails/'; U = lambda e, w=1: {M + f'universal-male-{e}-averagemuscle-averageweight': w}; Z = lambda r, e, w: {M + f'{r}-male-{e}': w}
L = [
    cabeza('joven', {**U('young'), **Z('caucasian', 'young', 1), 'chin/chin-width-incr': .3, 'nose/nose-width1-decr': .2}, 'skin_young_caucasian_male.jpg', (.93, .9, .88), 'short02', (.26, .17, .1), 'eyes_bluegreen.png', '001'),
    cabeza('maestro', {**U('young', .45), **U('old', .55), **Z('caucasian', 'young', .45), **Z('caucasian', 'old', .55), 'head/head-rectangular': .5, 'nose/nose-hump-incr': .4}, 'skin_middleage_caucasian_male.jpg', (.92, .87, .84), 'short04', (.36, .22, .12), 'eyes_blue.png', '003'),
    cabeza('criollo', {**U('young', .75), **U('old', .25), **Z('caucasian', 'young', .6), **Z('asian', 'young', .3), **Z('african', 'young', .1), 'head/head-square': .4, 'nose/nose-hump-incr': .3}, 'skin_middleage_caucasian_male.jpg', (.78, .68, .6), 'short01', (.075, .055, .045), 'eyes_darkbrown.png', '006'),
    cabeza('palido', {**U('young', .6), **U('old', .4), **Z('caucasian', 'young', .6), **Z('caucasian', 'old', .4), 'head/head-invertedtriangular': .7, 'nose/nose-scale-vert-incr': .3, 'head/head-fat-decr': .5}, 'skin_young_caucasian_male.jpg', (.8, .84, .86), 'short02', (.05, .045, .05), 'eyes_brownlight.png', '009'),
]
bi, vis, acc, mes, img = b'', [], [], [], []
def vista(d, t=None):
    global bi
    bi += b'\0' * (-len(bi) % 4); vis.append({'buffer': 0, 'byteOffset': len(bi), 'byteLength': len(d), **({'target': t} if t else {})}); bi += d; return len(vis) - 1
def acceso(a, tp, ct, t):
    a = np.ascontiguousarray(a); q = {'bufferView': vista(a.tobytes(), t), 'componentType': ct, 'count': len(a), 'type': tp}
    if tp == 'VEC3': q['min'] = a.min(0).tolist(); q['max'] = a.max(0).tolist()
    acc.append(q); return len(acc) - 1
for n, p, no, uv, ti, ix, im in L:
    b = io.BytesIO(); im.save(b, 'WEBP', quality=88, method=6); img.append({'bufferView': vista(b.getvalue()), 'mimeType': 'image/webp', 'name': n})
    mes.append({'name': n, 'primitives': [{'attributes': {'POSITION': acceso(p, 'VEC3', 5126, 34962), 'NORMAL': acceso(no, 'VEC3', 5126, 34962), 'TEXCOORD_0': acceso(uv, 'VEC2', 5126, 34962), '_TIPO': acceso(ti, 'SCALAR', 5126, 34962)}, 'indices': acceso(ix, 'SCALAR', 5123, 34963), 'material': len(mes)}]}); print(n, len(p), 'vértices', len(ix) // 3, 'triángulos', p.min(0), p.max(0), len(b.getvalue()))
j = {'asset': {'version': '2.0', 'generator': 'cabezas.py (MakeHuman CC0)'}, 'extensionsUsed': ['EXT_texture_webp'], 'scene': 0, 'scenes': [{'nodes': list(range(len(mes)))}], 'nodes': [{'mesh': i, 'name': m['name']} for i, m in enumerate(mes)], 'meshes': mes, 'materials': [{'name': m['name'], 'pbrMetallicRoughness': {'baseColorTexture': {'index': i}}} for i, m in enumerate(mes)], 'textures': [{'extensions': {'EXT_texture_webp': {'source': i}}} for i in range(len(mes))], 'images': img, 'accessors': acc, 'bufferViews': vis}
bi += b'\0' * (-len(bi) % 4); j['buffers'] = [{'byteLength': len(bi)}]; h = json.dumps(j, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4)
open(SAL, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(h) + len(bi)) + struct.pack('<II', len(h), 0x4E4F534A) + h + struct.pack('<II', len(bi), 0x004E4942) + bi)
