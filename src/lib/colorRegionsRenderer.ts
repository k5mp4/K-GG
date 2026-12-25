import { hexToRgb01, rgbToOklab } from './colorSpace';
import { computeColorRegionMask, type ColorRegionAnalysis } from './colorRegions';
import {
  COLOR_REGION_BLEND_MODE_INDEX,
  COLOR_REGION_FIT_MODE_INDEX,
  COLOR_REGION_SMOOTH_MAX,
  MAX_REGION_EXCLUDES,
  MAX_REGION_SEEDS,
  type ColorRegion,
  type ColorRegionFitMode,
} from '../types/colorRegions';
import type { TileRenderOptions } from '../types/rendering';

const VERSION = '#version 300 es\nprecision highp float;\nprecision highp int;\n';

const FULLSCREEN_VERTEX = `${VERSION}
out vec2 v_uv;
void main() {
  v_uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(v_uv * 2.0 - 1.0, 0.0, 1.0);
}`;

const FIT_UV_GLSL = `
vec2 canvasUvToImageUv(vec2 uv, vec2 fullSize, vec2 sourceSize, int fitMode, out bool inside) {
  float cAspect = max(fullSize.x, 1.0) / max(fullSize.y, 1.0);
  float iAspect = max(sourceSize.x, 1.0) / max(sourceSize.y, 1.0);
  vec2 outUv = uv;
  inside = true;
  if (fitMode == 0) {
    if (iAspect > cAspect) {
      float scaleY = cAspect / iAspect;
      outUv.y = (uv.y - 0.5) / scaleY + 0.5;
    } else {
      float scaleX = iAspect / cAspect;
      outUv.x = (uv.x - 0.5) / scaleX + 0.5;
    }
    if (outUv.x < 0.0 || outUv.x > 1.0 || outUv.y < 0.0 || outUv.y > 1.0) {
      inside = false;
    }
  } else if (fitMode == 1) {
    if (iAspect > cAspect) {
      outUv.x = 0.5 + (uv.x - 0.5) * (cAspect / iAspect);
    } else {
      outUv.y = 0.5 + (uv.y - 0.5) * (iAspect / cAspect);
    }
  }
  return clamp(outUv, 0.0, 1.0);
}
`;

const REGION_MASK_GLSL = `
float srgbToLinear(float c) {
  float x = clamp(c, 0.0, 1.0);
  return x <= 0.04045 ? x / 12.92 : pow((x + 0.055) / 1.055, 2.4);
}

vec3 rgbToOklab(vec3 rgb) {
  float lr = srgbToLinear(rgb.r);
  float lg = srgbToLinear(rgb.g);
  float lb = srgbToLinear(rgb.b);
  float l = pow(max(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb, 0.0), 1.0 / 3.0);
  float m = pow(max(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb, 0.0), 1.0 / 3.0);
  float s = pow(max(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb, 0.0), 1.0 / 3.0);
  return vec3(
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  );
}

float computeRawRegionMask(vec4 srcColor) {
  if (srcColor.a <= 0.002) return 0.0;
  if (u_useMaskTex == 1) {
    vec2 globalUv = (u_tileOffset + v_uv * u_tileSize) / max(u_fullSize, vec2(1.0));
    bool inside;
    vec2 imgUv = canvasUvToImageUv(globalUv, u_fullSize, u_sourceSize, u_fitMode, inside);
    if (!inside) return 0.0;
    return texture(u_maskTex, vec2(imgUv.x, 1.0 - imgUv.y)).r;
  }
  if (u_seedCount <= 0) return 0.0;
  vec3 lab = rgbToOklab(srcColor.rgb);
  float minSeed = 1.0e6;
  for (int i = 0; i < ${MAX_REGION_SEEDS}; i++) {
    if (i >= u_seedCount) break;
    minSeed = min(minSeed, distance(lab, u_seedOklab[i]));
  }
  float f = max(u_feather, 0.0005);
  float w = 1.0 - smoothstep(u_tolerance, u_tolerance + f, minSeed);
  if (w <= 0.0) return 0.0;

  if (u_excludeCount > 0) {
    float minExcl = 1.0e6;
    for (int i = 0; i < ${MAX_REGION_EXCLUDES}; i++) {
      if (i >= u_excludeCount) break;
      minExcl = min(minExcl, distance(lab, u_excludeOklab[i]));
    }
    float cut = u_tolerance * 0.75;
    w *= smoothstep(cut, cut + f, minExcl);
  }
  return w * srcColor.a;
}
`;

const BASE_FRAGMENT = `${VERSION}
uniform sampler2D u_source;
uniform vec2 u_fullSize;
uniform vec2 u_tileSize;
uniform vec2 u_tileOffset;
uniform vec2 u_sourceSize;
uniform int u_fitMode;
in vec2 v_uv;
out vec4 o_color;
${FIT_UV_GLSL}
void main() {
  vec2 globalUv = (u_tileOffset + v_uv * u_tileSize) / max(u_fullSize, vec2(1.0));
  bool inside;
  vec2 imgUv = canvasUvToImageUv(globalUv, u_fullSize, u_sourceSize, u_fitMode, inside);
  if (!inside) {
    o_color = vec4(0.0);
    return;
  }
  o_color = texture(u_source, vec2(imgUv.x, 1.0 - imgUv.y));
}`;

const MASK_FRAGMENT = `${VERSION}
uniform sampler2D u_source;
uniform sampler2D u_maskTex;

uniform vec2 u_fullSize;
uniform vec2 u_tileSize;
uniform vec2 u_tileOffset;
uniform vec2 u_sourceSize;
uniform int u_fitMode;

uniform int u_useMaskTex;
uniform vec3 u_seedOklab[${MAX_REGION_SEEDS}];
uniform int u_seedCount;
uniform vec3 u_excludeOklab[${MAX_REGION_EXCLUDES}];
uniform int u_excludeCount;
uniform float u_tolerance;
uniform float u_feather;

in vec2 v_uv;
out vec4 o_color;

${FIT_UV_GLSL}
${REGION_MASK_GLSL}

void main() {
  vec4 src = texture(u_source, v_uv);
  float m = computeRawRegionMask(src);
  o_color = vec4(m, 0.0, 0.0, 1.0);
}`;

// Separable 1D Gaussian blur for smooth spatial region thresholds.
const BLUR_MASK_FRAGMENT = `${VERSION}
uniform sampler2D u_maskIn;
uniform vec2 u_texelStep; // (1/vpW, 0) or (0, 1/vpH)
uniform float u_radius;   // blur radius in pixels
in vec2 v_uv;
out vec4 o_color;
void main() {
  float r = clamp(u_radius, 0.0, ${COLOR_REGION_SMOOTH_MAX.toFixed(1)});
  if (r <= 0.05) {
    o_color = texture(u_maskIn, v_uv);
    return;
  }
  float sigma = max(r * 0.45, 0.5);
  float stepScale = max(1.0, r / 16.0);
  float sum = texture(u_maskIn, v_uv).r;
  float total = 1.0;
  for (int i = 1; i <= 16; i++) {
    float offsetPx = float(i) * stepScale;
    if (offsetPx > r * 1.15) break;
    float w = exp(-0.5 * (offsetPx * offsetPx) / (sigma * sigma));
    vec2 delta = u_texelStep * offsetPx;
    sum += (texture(u_maskIn, v_uv + delta).r + texture(u_maskIn, v_uv - delta).r) * w;
    total += 2.0 * w;
  }
  o_color = vec4(clamp(sum / total, 0.0, 1.0), 0.0, 0.0, 1.0);
}`;

const COMPOSITE_FRAGMENT = `${VERSION}
uniform sampler2D u_base;
uniform sampler2D u_source;
uniform sampler2D u_gradTex;
uniform sampler2D u_maskTex;
uniform sampler2D u_blurredMaskTex;

uniform vec2 u_fullSize;
uniform vec2 u_tileSize;
uniform vec2 u_tileOffset;
uniform vec2 u_sourceSize;
uniform int u_fitMode;

uniform int u_useBlurredMask;
uniform int u_useMaskTex;
uniform vec3 u_seedOklab[${MAX_REGION_SEEDS}];
uniform int u_seedCount;
uniform vec3 u_excludeOklab[${MAX_REGION_EXCLUDES}];
uniform int u_excludeCount;
uniform float u_tolerance;
uniform float u_feather;

uniform int u_blendMode;
uniform float u_opacity;

in vec2 v_uv;
out vec4 o_color;

${FIT_UV_GLSL}
${REGION_MASK_GLSL}

// W3C / Adobe Soft Light
float softLightChannel(float b, float s) {
  if (s <= 0.5) {
    return b - (1.0 - 2.0 * s) * b * (1.0 - b);
  }
  float d = (b <= 0.25) ? (((16.0 * b - 12.0) * b + 4.0) * b) : sqrt(b);
  return b + (2.0 * s - 1.0) * (d - b);
}

float overlayChannel(float b, float s) {
  return b < 0.5 ? (2.0 * b * s) : (1.0 - 2.0 * (1.0 - b) * (1.0 - s));
}

float hardLightChannel(float b, float s) {
  return overlayChannel(s, b);
}

float luma(vec3 c) {
  return dot(c, vec3(0.299, 0.587, 0.114));
}

vec3 clipColor(vec3 c) {
  float l = luma(c);
  float n = min(min(c.r, c.g), c.b);
  float x = max(max(c.r, c.g), c.b);
  if (n < 0.0) c = l + ((c - l) * l) / max(l - n, 1.0e-5);
  if (x > 1.0) c = l + ((c - l) * (1.0 - l)) / max(x - l, 1.0e-5);
  return clamp(c, 0.0, 1.0);
}

vec3 setLum(vec3 c, float targetL) {
  return clipColor(c + vec3(targetL - luma(c)));
}

vec3 applyBlendMode(vec3 b, vec3 s, int mode) {
  if (mode == 0) {
    return vec3(softLightChannel(b.r, s.r), softLightChannel(b.g, s.g), softLightChannel(b.b, s.b));
  } else if (mode == 1) {
    return s;
  } else if (mode == 2) {
    return vec3(overlayChannel(b.r, s.r), overlayChannel(b.g, s.g), overlayChannel(b.b, s.b));
  } else if (mode == 3) {
    return b * s;
  } else if (mode == 4) {
    return 1.0 - (1.0 - b) * (1.0 - s);
  } else if (mode == 5) {
    return vec3(hardLightChannel(b.r, s.r), hardLightChannel(b.g, s.g), hardLightChannel(b.b, s.b));
  } else if (mode == 6) {
    return clamp(b + 2.0 * s - 1.0, 0.0, 1.0);
  } else if (mode == 7) {
    return setLum(s, luma(b));
  } else if (mode == 8) {
    return min(b, s);
  } else if (mode == 9) {
    return max(b, s);
  }
  return s;
}

void main() {
  vec4 base = texture(u_base, v_uv);
  vec4 src = texture(u_source, v_uv);
  float mask = u_useBlurredMask == 1
    ? texture(u_blurredMaskTex, v_uv).r * src.a
    : computeRawRegionMask(src);
  if (mask <= 0.0001 || u_opacity <= 0.0001) {
    o_color = base;
    return;
  }
  vec4 grad = texture(u_gradTex, v_uv);
  vec3 blended = applyBlendMode(base.rgb, grad.rgb, u_blendMode);
  float weight = clamp(mask * grad.a * u_opacity, 0.0, 1.0);
  o_color = vec4(clamp(mix(base.rgb, blended, weight), 0.0, 1.0), base.a);
}`;

const PRESENT_FRAGMENT = `${VERSION}
uniform sampler2D u_tex;
in vec2 v_uv;
out vec4 o_color;
void main() {
  o_color = texture(u_tex, v_uv);
}`;

export const COLOR_REGIONS_PROGRAMS = {
  base: [FULLSCREEN_VERTEX, BASE_FRAGMENT],
  mask: [FULLSCREEN_VERTEX, MASK_FRAGMENT],
  blurMask: [FULLSCREEN_VERTEX, BLUR_MASK_FRAGMENT],
  composite: [FULLSCREEN_VERTEX, COMPOSITE_FRAGMENT],
  present: [FULLSCREEN_VERTEX, PRESENT_FRAGMENT],
} as const;

type ProgramKey = keyof typeof COLOR_REGIONS_PROGRAMS;
type CompiledProgram = {
  program: WebGLProgram;
  uniform: (name: string) => WebGLUniformLocation | null;
};

export type ColorRegionsFrameBeginInput = {
  sourceCanvas: HTMLCanvasElement;
  sourceVersion: number;
  fitMode: ColorRegionFitMode;
  width: number;
  height: number;
  tile?: TileRenderOptions;
};

export type ColorRegionsCompositeRegionInput = {
  region: ColorRegion;
  sourceVersion: number;
  sourceWidth: number;
  sourceHeight: number;
  fitMode: ColorRegionFitMode;
  analysis: ColorRegionAnalysis | null;
  width: number;
  height: number;
  tile?: TileRenderOptions;
};

export type ColorRegionsRenderer = {
  beginFrame(input: ColorRegionsFrameBeginInput): boolean;
  compositeFromBackbuffer(input: ColorRegionsCompositeRegionInput): boolean;
  present(): boolean;
  dispose(): void;
};

export function createColorRegionsRenderer(gl: WebGL2RenderingContext): ColorRegionsRenderer {
  const programs = new Map<ProgramKey, CompiledProgram>();
  const textures: WebGLTexture[] = [];
  const framebuffers: WebGLFramebuffer[] = [];
  let disposed = false;

  const vao = gl.createVertexArray();
  const sourceTexture = ownTexture();
  const maskTexture = ownTexture();
  const capturedGradTexture = ownTexture();

  gl.bindTexture(gl.TEXTURE_2D, maskTexture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 1, 1, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array([0]));
  gl.bindTexture(gl.TEXTURE_2D, capturedGradTexture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));

  let targetW = 0;
  let targetH = 0;
  let fittedSourceTex: WebGLTexture | null = null;
  let fittedSourceFbo: WebGLFramebuffer | null = null;
  let pingTex: WebGLTexture | null = null;
  let pingFbo: WebGLFramebuffer | null = null;
  let pongTex: WebGLTexture | null = null;
  let pongFbo: WebGLFramebuffer | null = null;
  let maskPingTex: WebGLTexture | null = null;
  let maskPingFbo: WebGLFramebuffer | null = null;
  let maskPongTex: WebGLTexture | null = null;
  let maskPongFbo: WebGLFramebuffer | null = null;

  let currentReadTex: WebGLTexture | null = null;
  let nextWriteIsPing = true;
  let uploadedSourceVersion = -1;
  const contiguousMaskCache = new Map<string, { data: Uint8Array; width: number; height: number }>();

  const seedBuf = new Float32Array(MAX_REGION_SEEDS * 3);
  const excludeBuf = new Float32Array(MAX_REGION_EXCLUDES * 3);

  function ownTexture(): WebGLTexture {
    const tex = gl.createTexture();
    if (!tex) throw new Error('ColorRegions texture allocation failed');
    textures.push(tex);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  function createTarget(
    w: number,
    h: number,
    internalFormat: number = gl.RGBA8,
    format: number = gl.RGBA,
  ): { tex: WebGLTexture; fbo: WebGLFramebuffer } {
    const tex = ownTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, w, h, 0, format, gl.UNSIGNED_BYTE, null);
    const fbo = gl.createFramebuffer();
    if (!fbo) throw new Error('ColorRegions framebuffer allocation failed');
    framebuffers.push(fbo);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      throw new Error('ColorRegions framebuffer incomplete');
    }
    return { tex, fbo };
  }

  function removeTex(t: WebGLTexture | null) {
    if (!t) return;
    gl.deleteTexture(t);
    const idx = textures.indexOf(t);
    if (idx >= 0) textures.splice(idx, 1);
  }

  function removeFbo(f: WebGLFramebuffer | null) {
    if (!f) return;
    gl.deleteFramebuffer(f);
    const idx = framebuffers.indexOf(f);
    if (idx >= 0) framebuffers.splice(idx, 1);
  }

  function releaseTargets() {
    removeTex(fittedSourceTex); fittedSourceTex = null;
    removeFbo(fittedSourceFbo); fittedSourceFbo = null;
    removeTex(pingTex); pingTex = null;
    removeFbo(pingFbo); pingFbo = null;
    removeTex(pongTex); pongTex = null;
    removeFbo(pongFbo); pongFbo = null;
    removeTex(maskPingTex); maskPingTex = null;
    removeFbo(maskPingFbo); maskPingFbo = null;
    removeTex(maskPongTex); maskPongTex = null;
    removeFbo(maskPongFbo); maskPongFbo = null;
    currentReadTex = null;
  }

  function ensureTargets(vpW: number, vpH: number) {
    if (vpW === targetW && vpH === targetH && fittedSourceTex && pingTex && pongTex) return;
    releaseTargets();
    targetW = vpW;
    targetH = vpH;
    const fitted = createTarget(vpW, vpH);
    fittedSourceTex = fitted.tex;
    fittedSourceFbo = fitted.fbo;
    const ping = createTarget(vpW, vpH);
    pingTex = ping.tex;
    pingFbo = ping.fbo;
    const pong = createTarget(vpW, vpH);
    pongTex = pong.tex;
    pongFbo = pong.fbo;
    gl.bindTexture(gl.TEXTURE_2D, capturedGradTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, vpW, vpH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  }

  function ensureMaskBlurTargets(vpW: number, vpH: number) {
    if (maskPingTex && maskPongTex) return;
    const mPing = createTarget(vpW, vpH, gl.R8, gl.RED);
    maskPingTex = mPing.tex;
    maskPingFbo = mPing.fbo;
    const mPong = createTarget(vpW, vpH, gl.R8, gl.RED);
    maskPongTex = mPong.tex;
    maskPongFbo = mPong.fbo;
  }

  function getProgram(key: ProgramKey): CompiledProgram {
    const existing = programs.get(key);
    if (existing) return existing;
    const program = gl.createProgram();
    if (!program) throw new Error(`ColorRegions program ${key} allocation failed`);
    COLOR_REGIONS_PROGRAMS[key].forEach((source, idx) => {
      const shader = gl.createShader(idx ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER);
      if (!shader) return;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(shader);
        gl.deleteShader(shader);
        gl.deleteProgram(program);
        throw new Error(`ColorRegions shader ${key} compile error: ${log}`);
      }
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    });
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(program);
      gl.deleteProgram(program);
      throw new Error(`ColorRegions program ${key} link error: ${log}`);
    }
    const cache = new Map<string, WebGLUniformLocation | null>();
    const entry: CompiledProgram = {
      program,
      uniform(name) {
        if (!cache.has(name)) cache.set(name, gl.getUniformLocation(program, name));
        return cache.get(name) ?? null;
      },
    };
    programs.set(key, entry);
    return entry;
  }

  function uploadSourceIfNeeded(canvas: HTMLCanvasElement, version: number) {
    if (uploadedSourceVersion === version) return;
    gl.bindTexture(gl.TEXTURE_2D, sourceTexture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    uploadedSourceVersion = version;
    contiguousMaskCache.clear();
  }

  function withSavedState(work: () => void): boolean {
    if (disposed || gl.isContextLost()) return false;
    const prevFbo = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
    const prevViewport = gl.getParameter(gl.VIEWPORT) as Int32Array;
    const prevProgram = gl.getParameter(gl.CURRENT_PROGRAM) as WebGLProgram | null;
    const prevActiveTex = gl.getParameter(gl.ACTIVE_TEXTURE) as number;
    const prevBlend = gl.isEnabled(gl.BLEND);
    const prevScissor = gl.isEnabled(gl.SCISSOR_TEST);
    const prevVao = gl.getParameter(gl.VERTEX_ARRAY_BINDING) as WebGLVertexArrayObject | null;
    const prevUnpackAlign = gl.getParameter(gl.UNPACK_ALIGNMENT) as number;
    try {
      gl.disable(gl.BLEND);
      gl.disable(gl.SCISSOR_TEST);
      gl.colorMask(true, true, true, true);
      gl.bindVertexArray(vao);
      work();
      return true;
    } catch (error) {
      if (!gl.isContextLost()) console.warn('ColorRegions GPU pass failed:', error);
      return false;
    } finally {
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, prevUnpackAlign);
      gl.bindFramebuffer(gl.FRAMEBUFFER, prevFbo);
      gl.viewport(prevViewport[0], prevViewport[1], prevViewport[2], prevViewport[3]);
      gl.useProgram(prevProgram);
      gl.activeTexture(prevActiveTex);
      if (prevBlend) gl.enable(gl.BLEND);
      else gl.disable(gl.BLEND);
      if (prevScissor) gl.enable(gl.SCISSOR_TEST);
      else gl.disable(gl.SCISSOR_TEST);
      gl.bindVertexArray(prevVao);
    }
  }

  function resolveViewport(width: number, height: number, tile?: TileRenderOptions): [number, number, number, number] {
    const vpW = Math.min(tile ? tile.viewport[0] : width, gl.drawingBufferWidth);
    const vpH = Math.min(tile ? tile.viewport[1] : height, gl.drawingBufferHeight);
    const ox = tile ? tile.offset[0] : 0;
    const oy = tile ? tile.offset[1] : 0;
    return [vpW, vpH, ox, oy];
  }

  function beginFrame(input: ColorRegionsFrameBeginInput): boolean {
    const [vpW, vpH, ox, oy] = resolveViewport(input.width, input.height, input.tile);
    if (vpW <= 0 || vpH <= 0) return false;
    return withSavedState(() => {
      ensureTargets(vpW, vpH);
      uploadSourceIfNeeded(input.sourceCanvas, input.sourceVersion);
      gl.viewport(0, 0, vpW, vpH);
      const baseProg = getProgram('base');
      gl.useProgram(baseProg.program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, sourceTexture);
      gl.uniform1i(baseProg.uniform('u_source'), 0);
      gl.uniform2f(baseProg.uniform('u_fullSize'), input.width, input.height);
      gl.uniform2f(baseProg.uniform('u_tileSize'), vpW, vpH);
      gl.uniform2f(baseProg.uniform('u_tileOffset'), ox, oy);
      gl.uniform2f(baseProg.uniform('u_sourceSize'), input.sourceCanvas.width, input.sourceCanvas.height);
      gl.uniform1i(baseProg.uniform('u_fitMode'), COLOR_REGION_FIT_MODE_INDEX[input.fitMode] ?? 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fittedSourceFbo);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      currentReadTex = fittedSourceTex;
      nextWriteIsPing = true;
    });
  }

  function compositeFromBackbuffer(input: ColorRegionsCompositeRegionInput): boolean {
    if (!currentReadTex || !fittedSourceTex || targetW <= 0 || targetH <= 0) return false;
    const [vpW, vpH, ox, oy] = resolveViewport(input.width, input.height, input.tile);
    if (vpW !== targetW || vpH !== targetH) return false;
    const { region, analysis, sourceVersion } = input;
    const smoothRadius = Math.max(0, Math.min(COLOR_REGION_SMOOTH_MAX, region.smooth ?? 0));

    return withSavedState(() => {
      // Capture the Effect-Stack-processed gradient frame from the default framebuffer.
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, capturedGradTexture);
      gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, vpW, vpH);

      let useMaskTex = 0;
      if (region.contiguous && analysis && region.seedPoint) {
        const maskKey = `${sourceVersion}:${region.id}:${region.seedColors.join(',')}:${region.excludedColors.join(',')}:${region.tolerance}:${region.feather}:${region.seedPoint.join(',')}`;
        let cached = contiguousMaskCache.get(maskKey);
        if (!cached) {
          cached = {
            data: computeColorRegionMask(analysis, region),
            width: analysis.width,
            height: analysis.height,
          };
          if (contiguousMaskCache.size > 32) contiguousMaskCache.clear();
          contiguousMaskCache.set(maskKey, cached);
        }
        gl.activeTexture(gl.TEXTURE3);
        gl.bindTexture(gl.TEXTURE_2D, maskTexture);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, cached.width, cached.height, 0, gl.RED, gl.UNSIGNED_BYTE, cached.data);
        useMaskTex = 1;
      }

      seedBuf.fill(0);
      const seedCount = Math.min(region.seedColors.length, MAX_REGION_SEEDS);
      for (let s = 0; s < seedCount; s += 1) {
        const lab = rgbToOklab(hexToRgb01(region.seedColors[s]));
        seedBuf[s * 3] = lab.L;
        seedBuf[s * 3 + 1] = lab.a;
        seedBuf[s * 3 + 2] = lab.b;
      }
      excludeBuf.fill(0);
      const excludeCount = Math.min(region.excludedColors.length, MAX_REGION_EXCLUDES);
      for (let e = 0; e < excludeCount; e += 1) {
        const lab = rgbToOklab(hexToRgb01(region.excludedColors[e]));
        excludeBuf[e * 3] = lab.L;
        excludeBuf[e * 3 + 1] = lab.a;
        excludeBuf[e * 3 + 2] = lab.b;
      }

      const fitIdx = COLOR_REGION_FIT_MODE_INDEX[input.fitMode] ?? 0;
      let useBlurredMask = 0;

      if (smoothRadius > 0.05) {
        ensureMaskBlurTargets(vpW, vpH);
        gl.viewport(0, 0, vpW, vpH);

        // Pass A: Render raw soft mask into maskPingFbo
        const maskProg = getProgram('mask');
        gl.useProgram(maskProg.program);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, fittedSourceTex);
        gl.activeTexture(gl.TEXTURE3);
        gl.bindTexture(gl.TEXTURE_2D, maskTexture);
        gl.uniform1i(maskProg.uniform('u_source'), 1);
        gl.uniform1i(maskProg.uniform('u_maskTex'), 3);
        gl.uniform2f(maskProg.uniform('u_fullSize'), input.width, input.height);
        gl.uniform2f(maskProg.uniform('u_tileSize'), vpW, vpH);
        gl.uniform2f(maskProg.uniform('u_tileOffset'), ox, oy);
        gl.uniform2f(maskProg.uniform('u_sourceSize'), input.sourceWidth, input.sourceHeight);
        gl.uniform1i(maskProg.uniform('u_fitMode'), fitIdx);
        gl.uniform1i(maskProg.uniform('u_useMaskTex'), useMaskTex);
        gl.uniform3fv(maskProg.uniform('u_seedOklab'), seedBuf);
        gl.uniform1i(maskProg.uniform('u_seedCount'), seedCount);
        gl.uniform3fv(maskProg.uniform('u_excludeOklab'), excludeBuf);
        gl.uniform1i(maskProg.uniform('u_excludeCount'), excludeCount);
        gl.uniform1f(maskProg.uniform('u_tolerance'), region.tolerance);
        gl.uniform1f(maskProg.uniform('u_feather'), region.feather);
        gl.bindFramebuffer(gl.FRAMEBUFFER, maskPingFbo);
        gl.drawArrays(gl.TRIANGLES, 0, 3);

        // Pass B: Horizontal Gaussian blur (maskPing -> maskPong)
        const blurProg = getProgram('blurMask');
        gl.useProgram(blurProg.program);
        gl.activeTexture(gl.TEXTURE4);
        gl.bindTexture(gl.TEXTURE_2D, maskPingTex);
        gl.uniform1i(blurProg.uniform('u_maskIn'), 4);
        gl.uniform2f(blurProg.uniform('u_texelStep'), 1 / vpW, 0);
        gl.uniform1f(blurProg.uniform('u_radius'), smoothRadius);
        gl.bindFramebuffer(gl.FRAMEBUFFER, maskPongFbo);
        gl.drawArrays(gl.TRIANGLES, 0, 3);

        // Pass C: Vertical Gaussian blur (maskPong -> maskPing)
        gl.bindTexture(gl.TEXTURE_2D, maskPongTex);
        gl.uniform2f(blurProg.uniform('u_texelStep'), 0, 1 / vpH);
        gl.bindFramebuffer(gl.FRAMEBUFFER, maskPingFbo);
        gl.drawArrays(gl.TRIANGLES, 0, 3);

        useBlurredMask = 1;
      }

      const compProg = getProgram('composite');
      gl.useProgram(compProg.program);
      gl.viewport(0, 0, vpW, vpH);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, currentReadTex);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, fittedSourceTex);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, capturedGradTexture);
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, maskTexture);
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_2D, maskPingTex ?? maskTexture);

      gl.uniform1i(compProg.uniform('u_base'), 0);
      gl.uniform1i(compProg.uniform('u_source'), 1);
      gl.uniform1i(compProg.uniform('u_gradTex'), 2);
      gl.uniform1i(compProg.uniform('u_maskTex'), 3);
      gl.uniform1i(compProg.uniform('u_blurredMaskTex'), 4);

      gl.uniform2f(compProg.uniform('u_fullSize'), input.width, input.height);
      gl.uniform2f(compProg.uniform('u_tileSize'), vpW, vpH);
      gl.uniform2f(compProg.uniform('u_tileOffset'), ox, oy);
      gl.uniform2f(compProg.uniform('u_sourceSize'), input.sourceWidth, input.sourceHeight);
      gl.uniform1i(compProg.uniform('u_fitMode'), fitIdx);

      gl.uniform1i(compProg.uniform('u_useBlurredMask'), useBlurredMask);
      gl.uniform1i(compProg.uniform('u_useMaskTex'), useMaskTex);
      gl.uniform3fv(compProg.uniform('u_seedOklab'), seedBuf);
      gl.uniform1i(compProg.uniform('u_seedCount'), seedCount);
      gl.uniform3fv(compProg.uniform('u_excludeOklab'), excludeBuf);
      gl.uniform1i(compProg.uniform('u_excludeCount'), excludeCount);
      gl.uniform1f(compProg.uniform('u_tolerance'), region.tolerance);
      gl.uniform1f(compProg.uniform('u_feather'), region.feather);

      gl.uniform1i(compProg.uniform('u_blendMode'), COLOR_REGION_BLEND_MODE_INDEX[region.blendMode] ?? 0);
      gl.uniform1f(compProg.uniform('u_opacity'), region.opacity);

      const writeFbo = nextWriteIsPing ? pingFbo! : pongFbo!;
      const writeTex = nextWriteIsPing ? pingTex! : pongTex!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, writeFbo);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      currentReadTex = writeTex;
      nextWriteIsPing = !nextWriteIsPing;
    });
  }

  function present(): boolean {
    if (!currentReadTex || targetW <= 0 || targetH <= 0) return false;
    return withSavedState(() => {
      const presProg = getProgram('present');
      gl.useProgram(presProg.program);
      gl.viewport(0, 0, targetW, targetH);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, currentReadTex);
      gl.uniform1i(presProg.uniform('u_tex'), 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    });
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const { program } of programs.values()) gl.deleteProgram(program);
    programs.clear();
    textures.forEach(t => gl.deleteTexture(t));
    textures.length = 0;
    framebuffers.forEach(f => gl.deleteFramebuffer(f));
    framebuffers.length = 0;
    if (vao) gl.deleteVertexArray(vao);
    contiguousMaskCache.clear();
  }

  return { beginFrame, compositeFromBackbuffer, present, dispose };
}
