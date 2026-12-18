// Escena de Babylon: luz, cielo, mar, niebla y el material del buque (port del buque.gdshader de Godot).
import { Engine } from '@babylonjs/core/Engines/engine.js';
import { Scene } from '@babylonjs/core/scene.js';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight.js';
import { CascadedShadowGenerator } from '@babylonjs/core/Lights/Shadows/cascadedShadowGenerator.js';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial.js';
import { Effect } from '@babylonjs/core/Materials/effect.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase.js';
import { RawTexture2DArray } from '@babylonjs/core/Materials/Textures/rawTexture2DArray.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { Constants } from '@babylonjs/core/Engines/constants.js';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration.js';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera.js';
import { Material } from '@babylonjs/core/Materials/material.js';

export const ALTURA_AGUA = 8.6;

export function crearMotor(canvas, calidad) {
  const engine = new Engine(canvas, calidad !== 'baja', {
    preserveDrawingBuffer: false, stencil: false, powerPreference: 'high-performance', antialias: calidad !== 'baja',
  }, true);
  const dpr = window.devicePixelRatio || 1;
  const escala = { alta: Math.min(dpr, 2), media: Math.min(dpr, 1.5) * 0.85, baja: Math.min(dpr, 1.25) * 0.7 }[calidad] || 1;
  engine.setHardwareScalingLevel(1 / escala);
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  scene.clearColor = new Color4(0.71, 0.83, 0.92, 1);
  scene.ambientColor = new Color3(0, 0, 0);
  scene.fogMode = Scene.FOGMODE_EXP;
  scene.fogDensity = 0.0018;
  scene.fogColor = new Color3(0.71, 0.83, 0.92);
  scene.skipPointerMovePicking = true;
  scene.autoClear = true;
  const ip = scene.imageProcessingConfiguration;
  ip.toneMappingEnabled = true;
  ip.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
  ip.exposure = +(new URLSearchParams(location.search).get('exp') || 1.8);
  ip.contrast = 1.06;

  const camara = new FreeCamera('cam', new Vector3(0, 14, 0), scene);
  camara.minZ = 0.04; camara.maxZ = 900; camara.fov = 78 * Math.PI / 180;
  camara.inputs.clear();

  // Sol (mismos ángulos que Godot: rotation_degrees -52, -35)
  const dir = solDir(-52, -35);
  const sol = new DirectionalLight('sol', new Vector3(dir[0], dir[1], dir[2]), scene);
  sol.intensity = 1.9; sol.diffuse = new Color3(1.0, 0.95, 0.88); sol.specular = new Color3(0.25, 0.24, 0.22);
  let sombras = null;
  if (calidad === 'alta') {
    const csm = new CascadedShadowGenerator(2048, sol);
    csm.numCascades = 2; csm.shadowMaxZ = 70; csm.lambda = 0.7; csm.stabilizeCascades = true;
    csm.bias = 0.002; csm.normalBias = 0.02; csm.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
    csm.usePercentageCloserFiltering = true; csm.autoCalcDepthBounds = false;
    sombras = csm;
  } else if (calidad === 'media') {
    const sg = new ShadowGenerator(2048, sol);
    sg.usePercentageCloserFiltering = true; sg.filteringQuality = ShadowGenerator.QUALITY_LOW;
    sg.bias = 0.003; sg.normalBias = 0.03;
    sol.shadowMinZ = -60; sol.shadowMaxZ = 80; sol.autoUpdateExtends = false; sol.autoCalcShadowZBounds = false;
    sol.orthoLeft = -40; sol.orthoRight = 40; sol.orthoTop = 40; sol.orthoBottom = -40;
    sombras = sg;
    sombras._seguir = true;
  }

  cielo(scene);
  const mar = crearMar(scene);
  return { engine, scene, camara, sol, sombras, mar };
}

function solDir(rx, ry) {
  // Godot: luz direccional apunta hacia -Z local, rotada por X luego Y.
  const a = rx * Math.PI / 180, b = ry * Math.PI / 180;
  const d = [0, Math.sin(a), -Math.cos(a)];
  return [d[0] * Math.cos(b) + d[2] * Math.sin(b), d[1], -d[0] * Math.sin(b) + d[2] * Math.cos(b)];
}

function cielo(scene) {
  Effect.ShadersStore.cieloVertexShader = `precision highp float;
attribute vec3 position; uniform mat4 worldViewProjection; varying vec3 vDir;
void main(){ vDir = position; vec4 p = worldViewProjection*vec4(position,1.0); gl_Position = p.xyww; }`;
  Effect.ShadersStore.cieloFragmentShader = `precision highp float; varying vec3 vDir;
void main(){ vec3 d = normalize(vDir); float y = d.y;
 vec3 arriba = vec3(0.16,0.41,0.72), horiz = vec3(0.71,0.83,0.92), abajo = vec3(0.08,0.2,0.3);
 vec3 c = y > 0.0 ? mix(horiz, arriba, pow(clamp(y,0.0,1.0), 0.55)) : mix(horiz, abajo, pow(clamp(-y,0.0,1.0),0.4));
 gl_FragColor = vec4(c,1.0); }`;
  const m = new ShaderMaterial('cielo', scene, 'cielo', { attributes: ['position'], uniforms: ['worldViewProjection'] });
  m.backFaceCulling = false; m.disableDepthWrite = true;
  const s = MeshBuilder.CreateSphere('cielo', { diameter: 1600, segments: 16, sideOrientation: 2 }, scene);
  s.material = m; s.infiniteDistance = true; s.isPickable = false; s.applyFog = false;
  s.renderingGroupId = 0; s.alwaysSelectAsActiveMesh = true;
  return s;
}

function crearMar(scene) {
  Effect.ShadersStore.marVertexShader = `precision highp float;
attribute vec3 position; uniform mat4 world; uniform mat4 viewProjection; uniform float tiempo;
varying vec3 wpos; varying float h;
float ola(vec2 p, vec2 d, float f, float a, float s){ return a*sin(dot(p,d)*f + tiempo*s); }
void main(){ vec3 w = (world*vec4(position,1.0)).xyz;
 h = ola(w.xz, normalize(vec2(1.0,0.3)), 0.08, 0.35, 0.9) + ola(w.xz, normalize(vec2(-0.4,1.0)), 0.13, 0.18, 1.3) + ola(w.xz, vec2(0.7,0.7), 0.31, 0.06, 2.1);
 w.y += h; wpos = w; gl_Position = viewProjection*vec4(w,1.0); }`;
  Effect.ShadersStore.marFragmentShader = `#extension GL_OES_standard_derivatives : enable
precision highp float; varying vec3 wpos; varying float h; uniform vec3 camPos;
void main(){ vec3 dx = dFdx(wpos), dy = dFdy(wpos); vec3 n = normalize(cross(dx, dy)); if (n.y < 0.0) n = -n;
 vec3 v = normalize(camPos - wpos); float fres = pow(1.0 - clamp(dot(n,v),0.0,1.0), 4.0);
 vec3 c = mix(vec3(0.03,0.18,0.32), vec3(0.12,0.42,0.6), clamp(h*0.9+0.4,0.0,1.0));
 c = mix(c, vec3(0.71,0.83,0.92), fres*0.7); c += vec3(smoothstep(0.38,0.52,h))*0.25;
 float d = length(camPos - wpos); c = mix(c, vec3(0.71,0.83,0.92), 1.0 - exp(-0.0018*d));
 gl_FragColor = vec4(c,1.0); }`;
  const m = new ShaderMaterial('mar', scene, 'mar', { attributes: ['position'], uniforms: ['world', 'viewProjection', 'tiempo', 'camPos'] });
  m.backFaceCulling = false;
  const plano = MeshBuilder.CreateGround('mar', { width: 1400, height: 1400, subdivisions: 160 }, scene);
  plano.position.y = ALTURA_AGUA; plano.material = m; plano.isPickable = false;
  let t = 0;
  scene.onBeforeRenderObservable.add(() => {
    t += scene.getEngine().getDeltaTime() / 1000;
    const cam = scene.activeCamera;
    m.setFloat('tiempo', t);
    if (cam) m.setVector3('camPos', cam.globalPosition);
  });
  return plano;
}

// ---------- Material del buque ----------
// COLOR_0 = pintura, TEXCOORD_0 = (cielo horneado, rebote horneado), TEXCOORD_1.x = tipo de superficie (0..8)
class PluginBuque extends MaterialPluginBase {
  constructor(material, texCR) {
    super(material, 'PluginBuque', 200, { BUQUE: false });
    this.texCR = texCR;
    this._enable(true);
  }
  prepareDefines(defines) { defines.BUQUE = true; }
  getClassName() { return 'PluginBuque'; }
  getAttributes(attributes) { if (!attributes.includes('uv')) attributes.push('uv'); if (!attributes.includes('uv2')) attributes.push('uv2'); }
  getSamplers(samplers) { samplers.push('detalleCR'); }
  getUniforms() { return { ubo: [{ name: 'detalle', size: 1, type: 'float' }], fragment: 'uniform float detalle;' }; }
  bindForSubMesh(ubo) { ubo.updateFloat('detalle', 1.0); ubo.setTexture('detalleCR', this.texCR); }
  getCustomCode(tipo) {
    if (tipo === 'vertex') return {
      CUSTOM_VERTEX_DEFINITIONS: `#ifndef UV1
attribute vec2 uv;
#endif
#ifndef UV2
attribute vec2 uv2;
#endif
varying vec2 vB1; varying float vB2;`,
      CUSTOM_VERTEX_MAIN_END: `vB1 = uv; vB2 = uv2.x;`,
    };
    if (tipo === 'fragment') return {
      CUSTOM_FRAGMENT_DEFINITIONS: `varying vec2 vB1; varying float vB2; uniform highp sampler2DArray detalleCR;
const float ESC[9] = float[](2.4, 1.6, 2.44, 3.0, 1.0, 1.0, 2.4, 0.6, 1.2);`,
      CUSTOM_FRAGMENT_UPDATE_DIFFUSE: `
int bId = int(clamp(floor(vB2 + 0.5), 0.0, 8.0));
vec3 bN = normalize(vNormalW); vec3 bA = abs(bN);
bool bPiso = bN.y > 0.7 && bId != 2 && bId != 4 && bId != 5 && bId != 7 && bId != 8;
int bCapa = bPiso ? 1 : bId;
vec2 bUv = bA.y >= bA.x && bA.y >= bA.z ? vPositionW.xz : (bA.x >= bA.z ? vec2(vPositionW.z, -vPositionW.y) : vec2(vPositionW.x, -vPositionW.y));
bUv /= ESC[bCapa];
vec4 bCr = texture(detalleCR, vec3(bUv, float(bCapa)));
float bMult = mix(1.0, bCr.r * 2.0, detalle);
baseColor.rgb = max(baseColor.rgb, vec3(bId == 3 ? 0.06 : 0.04)) * bMult;
float bCielo = max(vB1.x, 0.13);
`,
      CUSTOM_FRAGMENT_BEFORE_FOG: `
vec3 bRelleno = vec3(0.42, 0.45, 0.50) * bCielo * (0.55 + 0.45 * clamp(bN.y * 0.5 + 0.5, 0.0, 1.0));
bRelleno += mix(vec3(0.02, 0.05, 0.09), vec3(0.25, 0.40, 0.65), clamp(bN.y * 0.5 + 0.5, 0.0, 1.0)) * 1.7 * bCielo;
color.rgb = color.rgb * mix(1.0, bCielo, 0.1) + baseColor.rgb * (bRelleno * 1.9 + vec3(1.0, 0.92, 0.82) * vB1.y * 5.0);
color.rgb = toGammaSpace(max(color.rgb, 0.0));
`,
    };
    return null;
  }
}

export async function cargarTexturaDetalle(scene, base) {
  const imgs = await Promise.all([...Array(9).keys()].map(k => cargarImagen(`${base}dcr${k}.webp`)));
  const w = 512, h = 512;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  const datos = new Uint8Array(w * h * 4 * 9);
  imgs.forEach((im, k) => { cx.clearRect(0, 0, w, h); cx.drawImage(im, 0, 0, w, h); datos.set(cx.getImageData(0, 0, w, h).data, k * w * h * 4); });
  const t = new RawTexture2DArray(datos, w, h, 9, Constants.TEXTUREFORMAT_RGBA, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  t.wrapU = Texture.WRAP_ADDRESSMODE; t.wrapV = Texture.WRAP_ADDRESSMODE;
  t.anisotropicFilteringLevel = 4;
  return t;
}

function cargarImagen(url) {
  return new Promise((ok, mal) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = mal; i.src = url; });
}

export function materialBuque(scene, texCR) {
  const m = new StandardMaterial('buque', scene);
  m.diffuseColor = new Color3(1, 1, 1);
  m.specularColor = new Color3(0.08, 0.08, 0.08);
  m.specularPower = 24;
  m.ambientColor = new Color3(0, 0, 0);
  m.backFaceCulling = true;
  m.maxSimultaneousLights = 2;
  m.sideOrientation = Material.CounterClockWiseSideOrientation;
  new PluginBuque(m, texCR);
  return m;
}

// Para materiales con colores lineales (como en Godot): relleno de cielo y paso a gamma al final.
class PluginLineal extends MaterialPluginBase {
  constructor(material) { super(material, 'PluginLineal', 210, { LINEAL: false }); this._enable(true); }
  prepareDefines(d) { d.LINEAL = true; }
  getClassName() { return 'PluginLineal'; }
  getCustomCode(tipo) {
    if (tipo !== 'fragment') return null;
    const r = (this._material._relleno || [0.5, 0.54, 0.6]).map(x => x.toFixed(3)).join(',');
    return { CUSTOM_FRAGMENT_BEFORE_FOG: `color.rgb = toGammaSpace(max(color.rgb + diffuseColor * baseColor.rgb * (vec3(${r}) * (0.6 + 0.4 * clamp(normalW.y * 0.5 + 0.5, 0.0, 1.0)) + mix(vec3(0.02, 0.05, 0.09), vec3(0.25, 0.40, 0.65), clamp(normalW.y * 0.5 + 0.5, 0.0, 1.0)) * 0.85), 0.0));` };
  }
}
export function materialLineal(scene, nombre, color, rugosidad = 0.8, relleno = [0.42 * 1.2, 0.45 * 1.2, 0.5 * 1.2]) {
  const m = new StandardMaterial(nombre, scene);
  m.diffuseColor = new Color3(color[0], color[1], color[2]);
  const brillo = Math.max(0, 1 - rugosidad);
  m.specularColor = new Color3(brillo * 0.35, brillo * 0.35, brillo * 0.35);
  m.specularPower = 6 + brillo * 120;
  m.ambientColor = new Color3(0, 0, 0);
  m.sideOrientation = Material.CounterClockWiseSideOrientation;
  m._relleno = relleno;
  new PluginLineal(m);
  return m;
}
