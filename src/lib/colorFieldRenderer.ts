import type { MeshGradientConfig } from '../types/gradient';
import {
  BOUNDARY_GLSL,
  BOUNDARY_VERTICES,
  MAX_BOUNDARY_CURVES,
  prepareBoundaries,
  type BoundaryCurve,
} from './boundaryCurve';
import { MAX_POINTS, packPoints, type FreePoint } from './freeform';
import { buildSmoothMeshGeometry, FOLD_LEVEL_SIZE, FOLD_MASK_FULL, FOLD_MASK_SIZE, SHEET_WEIGHT_GLSL, SMOOTH_FIELD_SIZE, SMOOTH_STRIDE, type SmoothMeshReuseBuffers } from './meshSurface';

/**
 * Renders color fields that are too expensive or impossible to evaluate per
 * sample in the main gradient shader (smooth Mesh, Freeform with boundary
 * curves) into one half-float texture. The main shader then samples it like
 * the classic Mesh texture, so effects, tiles, preview and export share it.
 *
 * The size is fixed: preview and export read identical texels.
 */
const VERSION = '#version 300 es\nprecision highp float;\nprecision highp int;\n';

const FULLSCREEN_VERTEX = `${VERSION}
out vec2 v_uv;
void main() {
  v_uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(v_uv * 2.0 - 1.0, 0.0, 1.0);
}`;

const SHEET_VERTEX = `${VERSION}
layout(location = 0) in vec3 a_position; // xy, area ratio
layout(location = 1) in vec4 a_color;
layout(location = 2) in float a_ramp;
out float v_area;
out vec4 v_color;
out float v_ramp;
void main() {
  v_area = a_position.z;
  v_color = a_color;
  v_ramp = a_ramp;
  gl_Position = vec4(a_position.xy * 2.0 - 1.0, 0.0, 1.0);
}`;

const SHEET_FRAGMENT = `${VERSION}
uniform sampler2D u_ramp;
uniform bool u_direct;
in float v_area;
in vec4 v_color;
in float v_ramp;
layout(location = 0) out vec4 o_color;
layout(location = 1) out vec4 o_weight; // weight, number of sheets
void main() {
  float weight = ${SHEET_WEIGHT_GLSL};
  float size = float(textureSize(u_ramp, 0).x);
  vec4 color = u_direct ? v_color : texture(u_ramp, vec2((clamp(v_ramp, 0.0, 1.0) * (size - 1.0) + 0.5) / size, 0.5));
  o_color = color * weight;
  o_weight = vec4(weight, 1.0, 0.0, 0.0);
}`;

// Image pyramid for holes and folds. Downwards: average the covered pixels.
// The sums are normalized first so a stretched sheet does not outweigh others.
const PULL_FRAGMENT = `${VERSION}
uniform sampler2D u_color;
uniform sampler2D u_weight;
uniform bool u_sums; // the source holds sums and a sheet count, not averages
layout(location = 0) out vec4 o_color;
layout(location = 1) out vec4 o_weight; // covered, folded share
void main() {
  ivec2 base = ivec2(gl_FragCoord.xy) * 2;
  vec4 color = vec4(0.0);
  float covered = 0.0, folded = 0.0;
  for (int i = 0; i < 4; i++) {
    ivec2 p = base + ivec2(i & 1, i >> 1);
    vec2 weight = texelFetch(u_weight, p, 0).rg;
    folded += u_sums ? clamp(weight.g - 1.0, 0.0, 1.0) : weight.g;
    if (weight.r > 0.0) { color += texelFetch(u_color, p, 0) / weight.r; covered += 1.0; }
  }
  o_color = covered > 0.0 ? color / covered : vec4(0.0);
  o_weight = vec4(covered > 0.0 ? 1.0 : 0.0, folded * 0.25, 0.0, 0.0);
}`;

// Upwards: holes and folds take the coarser level, everything else stays exact.
const PUSH_FRAGMENT = `${VERSION}
uniform sampler2D u_color;
uniform sampler2D u_weight;
uniform sampler2D u_coarse;
uniform sampler2D u_coarseMask;
uniform int u_size;
in vec2 v_uv;
layout(location = 0) out vec4 o_color;
layout(location = 1) out vec4 o_mask;
vec4 tent(sampler2D source) {
  vec2 h = 0.5 / vec2(textureSize(source, 0));
  return 0.25 * (texture(source, v_uv + h) + texture(source, v_uv - h)
    + texture(source, v_uv + vec2(h.x, -h.y)) + texture(source, v_uv + vec2(-h.x, h.y)));
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec2 weight = texelFetch(u_weight, p, 0).rg;
  float mask = 0.0;
  if (u_size > ${FOLD_MASK_SIZE}) mask = tent(u_coarseMask).r;
  if (u_size == ${FOLD_MASK_SIZE}) {
    // Overlap in the texel or a neighbor, so the mask is already full on the outline of a fold.
    for (int i = 0; i < 9; i++) {
      ivec2 q = clamp(p + ivec2(i % 3 - 1, i / 3 - 1), ivec2(0), ivec2(${FOLD_MASK_SIZE - 1}));
      mask = max(mask, texelFetch(u_weight, q, 0).g);
    }
    mask = min(1.0, mask / ${FOLD_MASK_FULL});
  }
  o_mask = vec4(mask);
  vec4 own = weight.r > 0.0 ? texelFetch(u_color, p, 0) / weight.r : vec4(0.0);
  float amount = weight.r > 0.0 ? (u_size > ${FOLD_LEVEL_SIZE} ? mask : 0.0) : 1.0;
  o_color = u_size > 1 && amount > 0.0 ? mix(own, tent(u_coarse), amount) : own;
}`;

// Same point kernel as sampleFreeform in gradient.frag.glsl, times the boundary factor.
const FREEFORM_FRAGMENT = `${VERSION}
uniform vec4 u_points[${MAX_POINTS * 5}];
uniform vec4 u_sides[${MAX_POINTS}]; // side of each point for up to 3 curves
uniform int u_count;
uniform vec2 u_scale; // canvas size in short sides
${BOUNDARY_GLSL}
in vec2 v_uv;
out vec4 o_color;
void main() {
  vec2 position = v_uv * u_scale;
  float side[${MAX_BOUNDARY_CURVES}];
  for (int c = 0; c < ${MAX_BOUNDARY_CURVES}; c++) side[c] = c < u_curveCount ? boundarySide(c, position) : 0.0;
  vec4 sum = vec4(0.0);
  float total = 0.0;
  for (int i = 0; i < u_count; i++) {
    vec4 p = u_points[i * 5];
    vec4 color = u_points[i * 5 + 1];
    vec4 h = u_points[i * 5 + 2];
    vec4 v = u_points[i * 5 + 3];
    vec4 kernel = u_points[i * 5 + 4];
    vec2 d = (v_uv - p.xy) * u_scale * vec2(1.0, -1.0);
    float dist = dot(d, d);
    vec4 proj = max(vec4(dot(d, h.xy), dot(d, h.zw), dot(d, v.xy), dot(d, v.zw)), 0.0);
    float q = dist / (p.z * p.z * max(dot(proj, proj) / max(dist, 1e-12), 1e-6));
    float spread = 0.04 + kernel.x * 0.6;
    float falloff = spread + q;
    float weight = p.w / (falloff * falloff);
    if (kernel.y == 1.0) weight = max(weight * 1e-5, p.w * exp(-q / spread) / (spread * spread));
    if (kernel.y == 2.0) weight *= max(1e-5, (spread / falloff) * (spread / falloff));
    for (int c = 0; c < u_curveCount; c++) {
      weight *= boundaryFactor(u_sides[i][c], side[c], u_curveInfo[c].z);
    }
    sum += vec4(color.rgb, 1.0) * color.a * weight;
    total += weight;
  }
  o_color = vec4(sum.rgb / max(sum.a, 1e-35), sum.a / max(total, 1e-35));
}`;

export const COLOR_FIELD_PROGRAMS = {
  sheet: [SHEET_VERTEX, SHEET_FRAGMENT],
  pull: [FULLSCREEN_VERTEX, PULL_FRAGMENT],
  push: [FULLSCREEN_VERTEX, PUSH_FRAGMENT],
  freeform: [FULLSCREEN_VERTEX, FREEFORM_FRAGMENT],
} as const;

type ProgramKey = keyof typeof COLOR_FIELD_PROGRAMS;
type Program = { program: WebGLProgram; uniform: (name: string) => WebGLUniformLocation | null };
type Level = { size: number; color: WebGLTexture; weight: WebGLTexture; filled: WebGLTexture; mask: WebGLTexture; gather: WebGLFramebuffer; fill: WebGLFramebuffer };

export type ColorFieldRenderer = {
  readonly texture: WebGLTexture;
  renderMesh(mesh: MeshGradientConfig, ramp: WebGLTexture, rampKey: string): boolean;
  renderFreeform(points: FreePoint[], curves: BoundaryCurve[], width: number, height: number): boolean;
  dispose(): void;
};

/** Returns null when half-float targets are unavailable; callers then use the CPU field. */
export function createColorFieldRenderer(gl: WebGL2RenderingContext, size = SMOOTH_FIELD_SIZE): ColorFieldRenderer | null {
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return null;
  const programs = new Map<ProgramKey, Program>();
  const textures: WebGLTexture[] = [];
  const framebuffers: WebGLFramebuffer[] = [];
  const buffers: WebGLBuffer[] = [];
  const vertexArrays: WebGLVertexArrayObject[] = [];
  let signature = '';
  let lastMeshConfig: MeshGradientConfig | null = null;
  let lastMeshRampKey = '';
  let disposed = false;
  let mesh: { vao: WebGLVertexArrayObject; vertices: WebGLBuffer; indices: WebGLBuffer; layout: string; reuse: SmoothMeshReuseBuffers } | null = null;

  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const { program } of programs.values()) gl.deleteProgram(program);
    textures.forEach(texture => gl.deleteTexture(texture));
    framebuffers.forEach(framebuffer => gl.deleteFramebuffer(framebuffer));
    buffers.forEach(buffer => gl.deleteBuffer(buffer));
    vertexArrays.forEach(vao => gl.deleteVertexArray(vao));
  }

  function getProgram(key: ProgramKey): Program {
    const existing = programs.get(key);
    if (existing) return existing;
    const program = gl.createProgram();
    if (!program) throw new Error('Color field program allocation failed');
    COLOR_FIELD_PROGRAMS[key].forEach((source, index) => {
      const shader = gl.createShader(index ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER);
      if (!shader) return;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader); // Freed together with the program.
    });
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(program);
      gl.deleteProgram(program);
      throw new Error(`Color field program ${key} failed: ${log}`);
    }
    const locations = new Map<string, WebGLUniformLocation | null>();
    const entry: Program = {
      program,
      uniform(name) {
        if (!locations.has(name)) locations.set(name, gl.getUniformLocation(program, name));
        return locations.get(name) ?? null;
      },
    };
    programs.set(key, entry);
    return entry;
  }

  function own<T>(list: T[], value: T | null): T {
    if (!value) throw new Error('Color field allocation failed');
    list.push(value);
    return value;
  }

  function createTexture(width: number, format: number): WebGLTexture {
    const texture = own(textures, gl.createTexture());
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, format, width, width);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
  }

  function createFramebuffer(targets: WebGLTexture[]): WebGLFramebuffer {
    const framebuffer = own(framebuffers, gl.createFramebuffer());
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    targets.forEach((texture, index) =>
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + index, gl.TEXTURE_2D, texture, 0));
    gl.drawBuffers(targets.map((_, index) => gl.COLOR_ATTACHMENT0 + index));
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Half-float target is incomplete');
    return framebuffer;
  }

  let levels: Level[] = [];
  /** The pyramid is needed only by the Mesh, so Freeform does not allocate it. */
  function getLevels(): Level[] {
    if (levels.length) return levels;
    const next: Level[] = [];
    for (let width = size; width >= 1; width = Math.floor(width / 2)) {
      const color = createTexture(width, gl.RGBA16F);
      const weight = createTexture(width, gl.RG16F);
      const mask = createTexture(width, gl.R16F);
      const filled = width === size ? texture : createTexture(width, gl.RGBA16F);
      next.push({
        size: width, color, weight, filled, mask,
        gather: createFramebuffer([color, weight]),
        fill: createFramebuffer([filled, mask]),
      });
    }
    levels = next;
    return levels;
  }

  function bind(unit: number, target: WebGLTexture | null) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, target);
  }

  /** Runs a pass with a private vertex array and leaves the renderer's defaults behind. */
  function pass(run: () => void): boolean {
    if (disposed || gl.isContextLost()) return false;
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.SCISSOR_TEST);
    // Allocations inside `run` bind to the active unit.
    gl.activeTexture(gl.TEXTURE0);
    try {
      run();
    } finally {
      gl.disable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ZERO);
      gl.bindVertexArray(null);
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      for (let unit = 3; unit >= 0; unit--) bind(unit, null);
    }
    return true;
  }

  let texture: WebGLTexture;
  let output: WebGLFramebuffer;
  let empty: WebGLVertexArrayObject;
  const previousUnit = gl.getParameter(gl.ACTIVE_TEXTURE) as number;
  try {
    gl.activeTexture(gl.TEXTURE0);
    texture = createTexture(size, gl.RGBA16F);
    output = createFramebuffer([texture]);
    empty = own(vertexArrays, gl.createVertexArray());
  } catch (error) {
    dispose();
    console.warn('GPU color field unavailable:', error);
    return null;
  } finally {
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.activeTexture(previousUnit);
  }

  function uploadMesh(config: MeshGradientConfig): { vao: WebGLVertexArrayObject; count: number } {
    mesh ??= {
      vao: own(vertexArrays, gl.createVertexArray()),
      vertices: own(buffers, gl.createBuffer()),
      indices: own(buffers, gl.createBuffer()),
      layout: '',
      reuse: {},
    };
    const { vertices, indices } = buildSmoothMeshGeometry(config, undefined, mesh.reuse);
    gl.bindVertexArray(mesh.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vertices);
    const layout = `${config.rows}x${config.columns}`;
    if (mesh.layout === layout) {
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, vertices);
    } else {
      gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.DYNAMIC_DRAW);
      const stride = SMOOTH_STRIDE * 4;
      ([[0, 3, 0], [1, 4, 12], [2, 1, 28]] as const).forEach(([location, components, offset]) => {
        gl.enableVertexAttribArray(location);
        gl.vertexAttribPointer(location, components, gl.FLOAT, false, stride, offset);
      });
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.indices);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
      mesh.layout = layout;
    }
    return { vao: mesh.vao, count: indices.length };
  }

  return {
    texture,
    renderMesh(config, ramp, rampKey) {
      if (lastMeshConfig === config && lastMeshRampKey === rampKey) return true;
      const next = `mesh:${JSON.stringify(config)}:${rampKey}`;
      if (signature === next) {
        lastMeshConfig = config;
        lastMeshRampKey = rampKey;
        return true;
      }
      const done = pass(() => {
        const chain = getLevels();
        const sheet = getProgram('sheet');
        const { count } = uploadMesh(config);
        gl.useProgram(sheet.program);
        gl.uniform1i(sheet.uniform('u_ramp'), 0);
        gl.uniform1i(sheet.uniform('u_direct'), config.colorMode === 'direct' ? 1 : 0);
        bind(0, ramp);
        gl.bindFramebuffer(gl.FRAMEBUFFER, chain[0].gather);
        gl.viewport(0, 0, size, size);
        gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]);
        gl.clearBufferfv(gl.COLOR, 1, [0, 0, 0, 0]);
        gl.enable(gl.BLEND);
        gl.blendEquation(gl.FUNC_ADD);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
        gl.disable(gl.BLEND);

        gl.bindVertexArray(empty);
        const pull = getProgram('pull');
        gl.useProgram(pull.program);
        gl.uniform1i(pull.uniform('u_color'), 0);
        gl.uniform1i(pull.uniform('u_weight'), 1);
        for (let i = 1; i < chain.length; i++) {
          gl.uniform1i(pull.uniform('u_sums'), i === 1 ? 1 : 0);
          bind(0, chain[i - 1].color);
          bind(1, chain[i - 1].weight);
          gl.bindFramebuffer(gl.FRAMEBUFFER, chain[i].gather);
          gl.viewport(0, 0, chain[i].size, chain[i].size);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
        }
        const push = getProgram('push');
        gl.useProgram(push.program);
        gl.uniform1i(push.uniform('u_color'), 0);
        gl.uniform1i(push.uniform('u_weight'), 1);
        gl.uniform1i(push.uniform('u_coarse'), 2);
        gl.uniform1i(push.uniform('u_coarseMask'), 3);
        for (let i = chain.length - 1; i >= 0; i--) {
          bind(0, chain[i].color);
          bind(1, chain[i].weight);
          // The coarsest level samples nothing coarser, but the units must not hold its own targets.
          bind(2, chain[i + 1]?.filled ?? null);
          bind(3, chain[i + 1]?.mask ?? null);
          gl.uniform1i(push.uniform('u_size'), chain[i].size);
          gl.bindFramebuffer(gl.FRAMEBUFFER, chain[i].fill);
          gl.viewport(0, 0, chain[i].size, chain[i].size);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
        }
      });
      if (done) {
        signature = next;
        lastMeshConfig = config;
        lastMeshRampKey = rampKey;
      }
      return done;
    },
    renderFreeform(points, curves, width, height) {
      const short = Math.min(width, height);
      const scale: [number, number] = [width / short, height / short];
      const next = `freeform:${JSON.stringify([points, curves])}:${scale[0].toFixed(5)}:${scale[1].toFixed(5)}`;
      if (signature === next) return true;
      const done = pass(() => {
        const freeform = getProgram('freeform');
        const data = packPoints(points);
        const boundaries = prepareBoundaries(curves, points, width, height);
        const vertices = new Float32Array(BOUNDARY_VERTICES * MAX_BOUNDARY_CURVES * 2);
        const info = new Float32Array(MAX_BOUNDARY_CURVES * 4);
        const sides = new Float32Array(MAX_POINTS * 4);
        boundaries.forEach((boundary, c) => {
          vertices.set(boundary.vertices, c * BOUNDARY_VERTICES * 2);
          info.set([...boundary.softness, boundary.strength], c * 4);
          boundary.pointSides.forEach((value, i) => { sides[i * 4 + c] = value; });
        });
        gl.useProgram(freeform.program);
        gl.uniform4fv(freeform.uniform('u_points'), data);
        gl.uniform4fv(freeform.uniform('u_sides'), sides);
        gl.uniform1i(freeform.uniform('u_count'), data.length / 20);
        gl.uniform2f(freeform.uniform('u_scale'), ...scale);
        gl.uniform2fv(freeform.uniform('u_curve'), vertices);
        gl.uniform4fv(freeform.uniform('u_curveInfo'), info);
        gl.uniform1i(freeform.uniform('u_curveCount'), boundaries.length);
        gl.bindVertexArray(empty);
        gl.bindFramebuffer(gl.FRAMEBUFFER, output);
        gl.viewport(0, 0, size, size);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      });
      if (done) {
        signature = next;
        lastMeshConfig = null;
        lastMeshRampKey = '';
      }
      return done;
    },
    dispose,
  };
}
