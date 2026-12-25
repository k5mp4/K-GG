import {
  buildReactionStart, getReactionGrid, REACTION_PATTERNS, resolveReactionGrowth,
  type ReactionDiffusionConfig, type ReactionGrid, type ReactionOutline,
} from './reactionDiffusion';

/**
 * Runs the Gray-Scott simulation of the Reaction-Diffusion gradient on the GPU
 * and keeps its growth as a stack of snapshots, so any moment of the loop can be
 * read without running the simulation again. The preview spreads the steps over
 * several frames; every other output waits for the settled result.
 */
const VERSION = '#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\nprecision highp sampler2DArray;\n';

const VERTEX = `${VERSION}
void main() {
  gl_Position = vec4(vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2.0 - 1.0, 0.0, 1.0);
}`;

const STEP_FRAGMENT = `${VERSION}
uniform sampler2D u_state; // u, v
uniform sampler2D u_inside;
uniform bool u_masked;
uniform vec2 u_rates; // feed, kill
out vec4 o_state;
vec2 at(ivec2 p) { return texelFetch(u_state, clamp(p, ivec2(0), textureSize(u_state, 0) - 1), 0).rg; }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec2 s = at(p);
  vec2 spread = 0.2 * (at(p + ivec2(1, 0)) + at(p - ivec2(1, 0)) + at(p + ivec2(0, 1)) + at(p - ivec2(0, 1)))
    + 0.05 * (at(p + ivec2(1, 1)) + at(p - ivec2(1, 1)) + at(p + ivec2(1, -1)) + at(p + ivec2(-1, 1))) - s;
  float reaction = s.x * s.y * s.y;
  vec2 next = s + vec2(1.0, 0.5) * spread
    + vec2(u_rates.x * (1.0 - s.x) - reaction, reaction - (u_rates.x + u_rates.y) * s.y);
  if (u_masked && texelFetch(u_inside, p, 0).r < 0.5) next.y = 0.0;
  o_state = vec4(next, 0.0, 1.0);
}`;

const STORE_FRAGMENT = `${VERSION}
uniform sampler2D u_state;
uniform vec2 u_range;
out vec4 o_value;
void main() {
  float v = texelFetch(u_state, ivec2(gl_FragCoord.xy), 0).g;
  o_value = vec4(clamp((v - u_range.x) / (u_range.y - u_range.x), 0.0, 1.0));
}`;

const RESOLVE_FRAGMENT = `${VERSION}
uniform sampler2DArray u_layers;
uniform float u_layer;
out vec4 o_value;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  int layer = int(u_layer);
  float share = u_layer - float(layer);
  float value = texelFetch(u_layers, ivec3(p, layer), 0).r;
  if (share > 0.0) value = mix(value, texelFetch(u_layers, ivec3(p, layer + 1), 0).r, share);
  o_value = vec4(value);
}`;

export const REACTION_DIFFUSION_PROGRAMS = {
  step: [VERTEX, STEP_FRAGMENT],
  store: [VERTEX, STORE_FRAGMENT],
  resolve: [VERTEX, RESOLVE_FRAGMENT],
} as const;

/** Asks the preview to draw the current frame again while a pattern is still growing. */
export const REACTION_REDRAW_EVENT = 'kgg:reaction-diffusion-redraw';

const growing = new Set<ReactionDiffusionRenderer>();
let finishNow = false;

/**
 * Brings the pattern in the preview to its final state at once. Returns false
 * when nothing is growing. Exports that read the preview canvas call this first.
 */
export function finishReactionDiffusionPreview(): boolean {
  if (growing.size === 0) return false;
  finishNow = true;
  try {
    window.dispatchEvent(new Event(REACTION_REDRAW_EVENT));
  } finally {
    finishNow = false;
  }
  return true;
}

export type ReactionField = { texture: WebGLTexture; grid: ReactionGrid };

export type ReactionDiffusionRenderer = {
  /**
   * Draws the pattern of one frame, or returns null when it is unavailable.
   * `aspect` is that of the canvas, or of the shape while `outline` is given.
   */
  render(config: ReactionDiffusionConfig, time: number, aspect: number, outline: ReactionOutline | null, live: boolean): ReactionField | null;
  /** Ends a frame: frees patterns it did not use and keeps growing ones going. */
  endFrame(): void;
  dispose(): void;
};

const MAX_ENTRIES = 12;
const MIN_LAYERS = 24;
const MAX_LAYERS = 48;
const LAYER_TEXEL_BUDGET = 20_000_000;

type Program = { program: WebGLProgram; uniform: (name: string) => WebGLUniformLocation | null };
type Entry = {
  grid: ReactionGrid;
  pattern: ReactionDiffusionConfig['pattern'];
  /** Released once the last step is done. */
  states: WebGLTexture[];
  inside: WebGLTexture | null;
  layers: WebGLTexture;
  layerCount: number;
  output: WebGLTexture;
  resolved: number;
  step: number;
  steps: number;
  /** Index of the newest snapshot; 0 is the empty canvas. */
  built: number;
  used: number;
};

/** Returns null when float render targets are unavailable; the gradient is then drawn without the pattern. */
export function createReactionDiffusionRenderer(gl: WebGL2RenderingContext): ReactionDiffusionRenderer | null {
  if (!gl.getExtension('EXT_color_buffer_float')) return null;
  const programs = new Map<keyof typeof REACTION_DIFFUSION_PROGRAMS, Program>();
  const entries = new Map<string, Entry>();
  const outlineIds = new WeakMap<object, number>();
  const vertexArray = gl.createVertexArray();
  const framebuffer = gl.createFramebuffer();
  let nextOutlineId = 1;
  let frame = 0;
  let clock = 0;
  let stepsPerFrame = 64;
  let lastLiveAt = 0;
  let disposed = false;

  function getProgram(key: keyof typeof REACTION_DIFFUSION_PROGRAMS): Program {
    const existing = programs.get(key);
    if (existing) return existing;
    const program = gl.createProgram();
    if (!program) throw new Error('Reaction-diffusion program allocation failed');
    REACTION_DIFFUSION_PROGRAMS[key].forEach((source, index) => {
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
      throw new Error(`Reaction-diffusion program ${key} failed: ${log}`);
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

  function createTexture(target: number, filter: number): WebGLTexture {
    const texture = gl.createTexture();
    if (!texture) throw new Error('Reaction-diffusion texture allocation failed');
    gl.bindTexture(target, texture);
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
  }

  function freeSimulation(entry: Entry) {
    entry.states.forEach(texture => gl.deleteTexture(texture));
    entry.states = [];
    gl.deleteTexture(entry.inside);
    entry.inside = null;
  }

  function freeEntry(key: string, entry: Entry) {
    freeSimulation(entry);
    gl.deleteTexture(entry.layers);
    gl.deleteTexture(entry.output);
    entries.delete(key);
  }

  function drawTo(target: WebGLTexture, layer: number | null, grid: ReactionGrid) {
    if (layer === null) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target, 0);
    else gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, target, 0, layer);
    gl.viewport(0, 0, grid.width, grid.height);
  }

  function createEntry(config: ReactionDiffusionConfig, grid: ReactionGrid, outline: ReactionOutline | null): Entry {
    const { width, height } = grid;
    const start = buildReactionStart(config, grid, outline);
    const layerCount = Math.max(MIN_LAYERS, Math.min(MAX_LAYERS, Math.floor(LAYER_TEXEL_BUDGET / (width * height))));
    // Raw data must arrive unchanged whatever the main renderer uploaded last.
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    const states = [start.state, null].map(data => {
      const texture = createTexture(gl.TEXTURE_2D, gl.NEAREST);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, width, height, 0, gl.RG, gl.FLOAT, data);
      return texture;
    });
    let inside: WebGLTexture | null = null;
    if (start.inside) {
      inside = createTexture(gl.TEXTURE_2D, gl.NEAREST);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, width, height, 0, gl.RED, gl.UNSIGNED_BYTE, start.inside);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    }
    const layers = createTexture(gl.TEXTURE_2D_ARRAY, gl.NEAREST);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.R16F, width, height, layerCount);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, null);
    const output = createTexture(gl.TEXTURE_2D, gl.LINEAR);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R16F, width, height);
    // The first snapshot is the empty canvas, so growth 0 shows no seeds.
    drawTo(layers, 0, grid);
    gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]);
    return { grid, pattern: config.pattern, states, inside, layers, layerCount, output, resolved: -1, step: 0, steps: start.steps, built: 0, used: 0 };
  }

  function advance(entry: Entry, count: number) {
    const { feed, kill, low, high } = REACTION_PATTERNS[entry.pattern];
    const step = getProgram('step');
    const store = getProgram('store');
    const until = Math.min(entry.steps, entry.step + count);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, entry.inside);
    gl.activeTexture(gl.TEXTURE0);
    while (entry.step < until) {
      // Most of the visible growth is early, so the first snapshots are closer together.
      const snapshotAt = Math.ceil(entry.steps * ((entry.built + 1) / (entry.layerCount - 1)) ** 1.8);
      const stop = Math.min(until, snapshotAt);
      gl.useProgram(step.program);
      gl.uniform1i(step.uniform('u_state'), 0);
      gl.uniform1i(step.uniform('u_inside'), 1);
      gl.uniform1i(step.uniform('u_masked'), entry.inside ? 1 : 0);
      gl.uniform2f(step.uniform('u_rates'), feed, kill);
      for (; entry.step < stop; entry.step += 1) {
        gl.bindTexture(gl.TEXTURE_2D, entry.states[entry.step % 2]);
        drawTo(entry.states[(entry.step + 1) % 2], null, entry.grid);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      if (entry.step === snapshotAt) {
        gl.useProgram(store.program);
        gl.uniform1i(store.uniform('u_state'), 0);
        gl.uniform2f(store.uniform('u_range'), low, high);
        gl.bindTexture(gl.TEXTURE_2D, entry.states[entry.step % 2]);
        entry.built += 1;
        drawTo(entry.layers, entry.built, entry.grid);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        // Keeps one submission short enough for the driver's time limit.
        gl.flush();
      }
    }
    if (entry.step >= entry.steps) freeSimulation(entry);
  }

  function resolve(entry: Entry, growth: number) {
    const layer = Math.min(growth * (entry.layerCount - 1), entry.built);
    if (entry.resolved === layer) return;
    const program = getProgram('resolve');
    gl.useProgram(program.program);
    gl.uniform1i(program.uniform('u_layers'), 0);
    gl.uniform1f(program.uniform('u_layer'), layer);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, entry.layers);
    drawTo(entry.output, null, entry.grid);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, null);
    entry.resolved = layer;
  }

  function getOutlineId(outline: ReactionOutline | null): number {
    if (!outline) return 0;
    const existing = outlineIds.get(outline.field);
    if (existing) return existing;
    outlineIds.set(outline.field, nextOutlineId);
    return nextOutlineId++;
  }

  /** Steps for this preview frame: as many as still leave it responsive. */
  function getLiveSteps(): number {
    const now = performance.now();
    const elapsed = now - lastLiveAt;
    lastLiveAt = now;
    if (elapsed < 24) stepsPerFrame = Math.min(512, stepsPerFrame * 1.5);
    else if (elapsed > 45 && elapsed < 1000) stepsPerFrame = Math.max(24, stepsPerFrame * 0.6);
    return Math.round(stepsPerFrame);
  }

  function scheduleRedraw() {
    const scheduledAt = frame;
    requestAnimationFrame(() => {
      // Playback already drew a newer frame, which scheduled its own redraw.
      if (!disposed && frame === scheduledAt) window.dispatchEvent(new Event(REACTION_REDRAW_EVENT));
    });
  }

  const renderer: ReactionDiffusionRenderer = {
    render(config, time, aspect, outline, live) {
      if (disposed || gl.isContextLost()) return null;
      const grid = getReactionGrid(config.cells, aspect, outline !== null);
      const key = JSON.stringify([
        config.pattern, config.seed, outline ? config.contourFollow : 0, getOutlineId(outline), outline?.contentScale, grid.width, grid.height,
      ]);
      gl.disable(gl.BLEND);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.SCISSOR_TEST);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindVertexArray(vertexArray);
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      try {
        let entry = entries.get(key);
        if (!entry) {
          if (entries.size >= MAX_ENTRIES) {
            const [oldestKey, oldest] = [...entries].reduce((a, b) => (b[1].used < a[1].used ? b : a));
            freeEntry(oldestKey, oldest);
          }
          entry = createEntry(config, grid, outline);
          entries.set(key, entry);
        }
        entry.used = ++clock;
        if (entry.step < entry.steps) advance(entry, live && !finishNow ? getLiveSteps() : Infinity);
        resolve(entry, resolveReactionGrowth(config, time));
        return { texture: entry.output, grid };
      } finally {
        gl.bindVertexArray(null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        for (const unit of [1, 0]) {
          gl.activeTexture(gl.TEXTURE0 + unit);
          gl.bindTexture(gl.TEXTURE_2D, null);
        }
      }
    },
    endFrame() {
      if (disposed) return;
      frame += 1;
      let unfinished = false;
      for (const [key, entry] of [...entries]) {
        if (entry.used <= frameStart) freeEntry(key, entry);
        else if (entry.step < entry.steps) unfinished = true;
      }
      frameStart = clock;
      if (unfinished) {
        growing.add(renderer);
        scheduleRedraw();
      } else {
        growing.delete(renderer);
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      growing.delete(renderer);
      for (const [key, entry] of [...entries]) freeEntry(key, entry);
      for (const { program } of programs.values()) gl.deleteProgram(program);
      gl.deleteVertexArray(vertexArray);
      gl.deleteFramebuffer(framebuffer);
    },
  };
  let frameStart = 0;
  return renderer;
}
