// Glass surfaces whose shape changes over the Animation loop: Flow, Melt, Slab,
// Fluted, Liquid, Sheets, and Cellophane. Each surface has a dedicated program
// that fixes KGG_GLASS_SURFACE, and the general postprocess fallback picks the
// surface at run time. Both include this one file, so they render the same
// image. Organic and Ripple stay in glass-field / glass-optics / glass-compact.
//
// Loop contract: every time dependence goes through glassMotionProgress(), which
// spans 0..1, and uses whole harmonics of it (or whole lattice cells, ribs, and
// sheets). The last frame therefore continues into the first one for any setting.
#if !defined(KGG_LIGHTWEIGHT) && !defined(KGG_PRISM_ONLY) && !defined(KGG_LEGACY_GLASS_ONLY)
#if defined(KGG_GLASS_SURFACE)
#define GLASS_SURFACE KGG_GLASS_SURFACE
#else
#define GLASS_SURFACE u_glassSurfaceType
#endif
const float GLASS_MOTION_TAU = 6.28318530718;
const int GLASS_SURFACE_FLOW = 2;
const int GLASS_SURFACE_MELT = 3;
const int GLASS_SURFACE_SLAB = 4;
const int GLASS_SURFACE_FLUTED = 5;
const int GLASS_SURFACE_LIQUID = 6;
const int GLASS_SURFACE_SHEETS = 7;
const int GLASS_SURFACE_CELLOPHANE = 8;
// Sample offsets never exceed these multiples of Refraction, Chromatic
// Aberration, and Roughness. getPostprocessStackSamplePadding() in glass.ts
// reserves the same radius for tiled exports.
const float GLASS_MOTION_REFRACTION_GAIN = 2.5;
const float GLASS_MOTION_CHROMATIC_GAIN = 1.5;
const float GLASS_MOTION_ROUGHNESS_GAIN = 2.0;
const float GLASS_MOTION_FLUTED_SCATTER_GAIN = 6.0;

bool glassUsesMotionSurface() {
  return GLASS_SURFACE >= GLASS_SURFACE_FLOW;
}

float glassMotionProgress() {
  float cycles = floor(glassFloat(u_glassCycles, 1.0, 1.0, 8.0) + 0.5);
  return fract(prismLoopProgress() * cycles + glassFloat(u_glassEvolution, 0.0, 0.0, 1.0));
}

float glassMotionScale() {
  return glassFloat(u_glassScale, 3.2, 0.5, 12.0);
}

// The default Stretch of 4 gives every surface but Flow and Melt its neutral shape.
float glassMotionStretchRatio() {
  return glassFloat(u_glassStretch, 4.0, 0.25, 8.0) / 4.0;
}

float glassMotionWarp() {
  return glassFloat(u_glassWarp, 0.55, 0.0, 1.0);
}

float glassMotionSeedPhase() {
  return glassFloat(u_glassSeed, 0.0, 0.0, 99.0) * 1.7;
}

vec2 glassMotionRotate(vec2 p, float angle) {
  float c = cos(angle);
  float s = sin(angle);
  return vec2(c * p.x + s * p.y, c * p.y - s * p.x);
}

// Lattice gradients swing around their own angle with an individual phase, so
// ridges form and dissolve in place instead of sliding with the lattice.
float glassMotionCorner(vec2 cell, vec2 delta, float seedOffset, float angle, float motion, float periodY) {
  if (periodY > 0.0) cell.y = mod(cell.y, periodY);
  vec2 phase = hash22(cell, glassFloat(u_glassSeed, 0.0, 0.0, 99.0) + seedOffset) * GLASS_MOTION_TAU;
  float direction = phase.x + motion * (2.4 * sin(angle + phase.y) + 0.8 * cos(2.0 * angle - 3.0 * phase.y));
  return dot(vec2(cos(direction), sin(direction)), delta);
}

float glassMotionNoise(vec2 p, float seedOffset, float angle, float motion, float periodY) {
  vec2 cell = floor(p);
  vec2 local = fract(p);
  vec2 fade = local * local * local * (local * (local * 6.0 - 15.0) + 10.0);
  float n00 = glassMotionCorner(cell, local, seedOffset, angle, motion, periodY);
  float n10 = glassMotionCorner(cell + vec2(1.0, 0.0), local - vec2(1.0, 0.0), seedOffset, angle, motion, periodY);
  float n01 = glassMotionCorner(cell + vec2(0.0, 1.0), local - vec2(0.0, 1.0), seedOffset, angle, motion, periodY);
  float n11 = glassMotionCorner(cell + vec2(1.0), local - vec2(1.0), seedOffset, angle, motion, periodY);
  return finiteFloat(mix(mix(n00, n10, fade.x), mix(n01, n11, fade.x), fade.y), 0.0);
}

// Flow and Melt share one octave loop. Flow turns the gradients and lets each
// octave push the next finer one. Melt also drops every octave by a whole
// number of cells per cycle at its own speed.
float glassMotionNoiseHeight(vec2 p, float progress, float motion, bool melt) {
  float angle = progress * GLASS_MOTION_TAU;
  float scale = glassMotionScale();
  float stretch = glassFloat(u_glassStretch, 4.0, 0.25, 8.0);
  float complexity = glassFloat(float(u_glassComplexity), 4.0, 1.0, 5.0);
  float warp = glassMotionWarp();
  p *= vec2(scale, scale / stretch);
  float fall = progress + motion * (0.055 * sin(angle) + 0.02 * sin(2.0 * angle + 1.0));

  vec2 warpUv = melt ? vec2(p.x * 0.8, p.y + fall * 4.0) : p * 0.73;
  float warpPeriod = melt ? 4.0 : 0.0;
  float warpX = glassMotionNoise(warpUv, 17.0, angle, motion, warpPeriod);
  float warpY = melt ? 0.0 : glassMotionNoise(warpUv, 43.0, -angle, motion, 0.0);
  p += vec2(warpX, warpY) * warp * (melt ? 0.58 : 0.85);

  vec2 base = p;
  vec2 frequency = vec2(1.0);
  float value = 0.0;
  float weight = 0.56;
  float weightSum = 0.0;
  float footprint = glassUvPixelFootprint(scale, melt ? 1.0 : stretch, glassResolution()) * (1.0 + warp * 0.85);
  for (int i = 0; i < 5; i++) {
    if (float(i) >= complexity) break;
    float fi = float(i);
    float period = melt ? 4.0 + 6.0 * fi : 0.0;
    vec2 q = melt
      ? base * frequency + vec2(fi * 5.3, fall * period)
      : p;
    // Opposite turns keep the first two octaves from pulsing together.
    float turn = i == 1 ? -angle : angle;
    float octave = glassMotionNoise(q, 71.0 + fi * 29.0, turn, motion * (1.0 - 0.15 * fi), period);
    float bandLimit = 1.0 - smoothstep(0.35, 0.9, clamp(footprint, 0.0, 100.0));
    value += octave * weight * bandLimit;
    weightSum += weight * bandLimit;
    p = mat2(0.8, -0.6, 0.6, 0.8) * p * 1.93 + vec2(11.7, -8.3)
      + octave * motion * vec2(0.55, -0.35);
    frequency *= vec2(2.07, 1.55);
    footprint *= melt ? 2.07 : 1.93;
    weight *= 0.52;
  }
  return 0.5 + 0.42 * value / max(weightSum, 0.0001);
}

// Slab has two independent faces. Each mixes a resting relief with travelling
// waves; the back face turns against the front one, which reads as thickness.
float glassMotionSlabHeight(vec2 p, float progress, float motion, bool back) {
  float angle = progress * GLASS_MOTION_TAU;
  float seedPhase = glassMotionSeedPhase();
  vec2 q = p * glassMotionScale() * 1.94;
  q.y /= glassMotionStretchRatio();
  if (back) {
    q = glassMotionRotate(q, -0.88) * 0.84;
    float restBack = 0.44 * cos(q.x * 0.98 + q.y * 0.62 - 0.9 + seedPhase)
      + 0.34 * sin(q.x * 0.64 - q.y * 1.18 + 0.4 - seedPhase)
      + 0.18 * cos(q.x * 1.78 + q.y * 1.44 + seedPhase * 2.3);
    float flowBack = 0.42 * cos(q.x * 1.02 + q.y * 0.66 + angle - 0.9 + seedPhase)
      + 0.32 * sin(q.x * 0.68 - q.y * 1.22 - angle + 0.4 - seedPhase)
      + 0.20 * cos(q.x * 1.66 + q.y * 1.34 + 2.0 * angle + 0.7 + seedPhase * 2.3);
    return mix(restBack, flowBack, motion) * 0.056;
  }
  q += vec2(
    sin(q.y * 0.72 + 0.6 + seedPhase + motion * sin(angle)),
    cos(q.x * 0.68 - 0.4 - seedPhase + motion * cos(angle))
  ) * glassMotionWarp() * (0.62 + 0.76 * motion);
  float rest = sin(q.x * 1.05 + q.y * 0.52 + 0.5 + seedPhase);
  float restHeight = 0.40 * (rest + 0.22 * sin(2.0 * rest))
    + 0.32 * cos(q.x * 0.58 - q.y * 1.22 - 0.7 - seedPhase)
    + 0.18 * sin(q.x * 1.92 - q.y * 1.38 + 1.2 + seedPhase * 1.9);
  float wave = sin(q.x * 1.12 + q.y * 0.56 - angle + seedPhase);
  float flowHeight = 0.40 * (wave + 0.22 * sin(2.0 * wave))
    + 0.30 * cos(q.x * 0.64 - q.y * 1.26 + angle + 0.8 - seedPhase)
    + 0.20 * sin(q.x * 1.84 - q.y * 1.22 - 2.0 * angle + 1.9 + seedPhase * 1.9);
  return mix(restHeight, flowHeight, motion) * 0.061;
}

// Six lenses on closed orbits. The inverse-square potential is smooth at the
// centres and builds a neck between two lenses before they merge.
float glassMotionLiquidPotential(vec2 p, float progress, float motion) {
  float angle = progress * GLASS_MOTION_TAU;
  float seedPhase = glassMotionSeedPhase();
  vec2 resolution = glassResolution();
  vec2 spread = max(resolution / min(resolution.x, resolution.y) * 0.9, vec2(1.0));
  float size = 3.2 / glassMotionScale();
  float stretchRatio = glassMotionStretchRatio();
  float potential = 0.0;
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    float b = fi * 2.399963 + seedPhase;
    vec2 center = (0.13 + 0.048 * fi) * vec2(cos(b), sin(b));
    float harmonic = mod(fi, 2.0) + 1.0;
    center += motion * vec2(0.26 * sin(angle + b), 0.21 * cos(harmonic * angle + 1.7 * b));
    float radius = (0.165 - 0.007 * fi) * size * (1.0 + 0.14 * motion * sin(harmonic * angle + 1.3 * b));
    vec2 delta = p - glassMotionRotate(center * spread, glassFloat(u_glassRotation, 0.0, -6.28318530718, 6.28318530718));
    delta.y /= stretchRatio;
    float radiusSquared = radius * radius;
    potential += radiusSquared / (dot(delta, delta) + radiusSquared * 0.42);
  }
  return potential;
}

float glassMotionLiquidHeight(vec2 p, float progress, float motion) {
  float angle = progress * GLASS_MOTION_TAU;
  float edge = glassMotionLiquidPotential(p, progress, motion) - 1.38;
  float inside = 0.5 * (edge + sqrt(edge * edge + 0.025));
  // Level off towards the middle so no lens shows a bump at its centre.
  inside = (1.0 - exp(-1.3 * inside)) / 1.3;
  float dome = max(sqrt(inside * 0.2 + 0.008) - 0.08944, 0.0) * 0.46;
  float bed = 0.01 * glassMotionWarp()
    * sin(p.x * 7.5 + motion * sin(angle)) * cos(p.y * 6.5 - motion * cos(angle));
  return dome + bed;
}

float glassMotionHeight(vec2 p, float progress, float motion) {
  float height = 0.0;
  if (GLASS_SURFACE == GLASS_SURFACE_SLAB) {
    height = glassMotionSlabHeight(p, progress, motion, false);
  } else if (GLASS_SURFACE == GLASS_SURFACE_LIQUID) {
    height = glassMotionLiquidHeight(p, progress, motion);
  } else {
    height = glassMotionNoiseHeight(p, progress, motion, GLASS_SURFACE == GLASS_SURFACE_MELT);
  }
  return height;
}

vec2 glassMotionStep(int index, float stepSize) {
  if (index == 1) return vec2(-stepSize, 0.0);
  if (index == 2) return vec2(stepSize, 0.0);
  if (index == 3) return vec2(0.0, -stepSize);
  if (index == 4) return vec2(0.0, stepSize);
  return vec2(0.0);
}

// Slope in xy, Laplacian in z, height in w. One call site in a loop keeps the
// height field from being inlined five times.
vec4 glassMotionSurface(vec2 p, float rotation, float progress, float motion, float stepSize) {
  vec4 result = vec4(0.0);
  for (int i = 0; i < 5; i++) {
    vec2 offset = glassMotionStep(i, stepSize);
    float height = glassMotionHeight(glassMotionRotate(p + offset, rotation), progress, motion);
    if (i == 0) {
      result.w = height;
      result.z -= 4.0 * height;
    } else {
      result.xy += height * offset / (2.0 * stepSize * stepSize);
      result.z += height;
    }
  }
  result.z /= stepSize * stepSize;
  return result;
}

vec2 glassMotionSlabBackSlope(vec2 p, float rotation, float progress, float motion, float stepSize) {
  vec2 slope = vec2(0.0);
  for (int i = 1; i < 5; i++) {
    vec2 offset = glassMotionStep(i, stepSize);
    slope += glassMotionSlabHeight(glassMotionRotate(p + offset, rotation), progress, motion, true)
      * offset / (2.0 * stepSize * stepSize);
  }
  return slope;
}

vec2 glassMotionBoundSlope(vec2 slope) {
  slope = vec2(finiteFloat(slope.x, 0.0), finiteFloat(slope.y, 0.0));
  return slope / (1.0 + length(slope) * 0.085);
}

// Keeps small offsets proportional to the slope and never reaches length 1.
vec2 glassMotionSoftLimit(vec2 offset) {
  offset = vec2(finiteFloat(offset.x, 0.0), finiteFloat(offset.y, 0.0));
  return offset / sqrt(1.0 + dot(offset, offset));
}

// Two studio lamps and a soft strip. Light Motion moves them on closed orbits.
float glassMotionHighlight(vec3 normal, float angle, float lightMotion, float stripAmount) {
  vec3 reflected = vec3(2.0 * normal.z * normal.xy, 2.0 * normal.z * normal.z - 1.0);
  float c = cos(angle);
  float s = sin(angle);
  vec3 key = normalize(vec3(-0.44 + 0.56 * lightMotion * s, 0.46 + 0.34 * lightMotion * c, 0.78));
  vec3 fill = normalize(vec3(0.52 - 0.46 * lightMotion * c, -0.38 + 0.42 * lightMotion * s, 0.74));
  float keyLobe = max(dot(reflected, key), 0.0001);
  float fillLobe = max(dot(reflected, fill), 0.0001);
  float bar = glassMotionRotate(reflected.xy, -0.45 - 0.55 * lightMotion * s).x - 0.24 * lightMotion * c;
  // A level surface facing the viewer must stay clear, so the strip needs slope.
  float strip = exp(-24.0 * bar * bar) * smoothstep(-0.15, 0.75, reflected.z)
    * smoothstep(0.0, 0.12, 1.0 - normal.z);
  return pow(keyLobe, 84.0) * 0.95 + pow(keyLobe, 16.0) * 0.17
    + pow(fillLobe, 56.0) * 0.55 + pow(fillLobe, 12.0) * 0.09
    + strip * stripAmount;
}

float glassMotionFresnel(float cosTheta, float f0) {
  float x = clamp(1.0 - cosTheta, 0.0, 1.0);
  return f0 + (1.0 - f0) * x * x * x * x * x;
}

// Thin-film interference on the Liquid rim, after the optical path difference
// 2 * n * d * cos(theta) of a film with index 1.38.
vec3 glassMotionThinFilm(float cosTheta, float thicknessNm) {
  float cosFilm = sqrt(max(1.0 - (1.0 - cosTheta * cosTheta) / (1.38 * 1.38), 0.0));
  float path = 2.0 * 1.38 * thicknessNm * cosFilm;
  return 0.5 + 0.5 * cos(GLASS_MOTION_TAU * path / vec3(625.0, 535.0, 455.0))
    * exp(-0.00000028 * path * path);
}

// Overlapping panes that slide across the picture by one spacing per cycle. The
// shape of a pane follows its position, not its number, so each pane arrives
// exactly where the next one started. Offsets are in units of 1 / Scale.
struct GlassSheets {
  vec2 offset;
  float shade;
  float sheen;
  float layers;
};

GlassSheets glassMotionSheets(vec2 q, float progress, float motion, float lightMotion, float pixel) {
  const float gap = 0.27;
  float angle = progress * GLASS_MOTION_TAU;
  float seedPhase = glassMotionSeedPhase();
  float stretchRatio = glassMotionStretchRatio();
  // Shrinking the bend together with Stretch keeps the edge slope bounded, and
  // with it the number of panes that can reach one pixel.
  float bendAmount = glassMotionWarp() / 0.55 * min(stretchRatio, 1.0);
  float edgeWidth = 0.05 * (0.4 + 1.2 * glassFloat(u_glassThickness, 0.5, 0.0, 1.0));
  float along = q.y / stretchRatio;
  float antialias = max(0.0012, pixel);
  float lineWidth = max(0.0035, pixel * 1.5);
  float nearest = floor(q.x / gap - progress);
  GlassSheets result = GlassSheets(vec2(0.0), 1.0, 0.0, 0.0);
  for (int i = -3; i <= 3; i++) {
    float x0 = (nearest + float(i) + progress) * gap;
    float restPhase = along * 2.3 + x0 * 3.1 + seedPhase;
    float swayPhase = along * 4.0 - angle + x0 * 5.0 - seedPhase;
    float bend = (0.15 * sin(restPhase) + 0.05 * motion * sin(swayPhase)) * bendAmount;
    float slope = (0.345 * cos(restPhase) + 0.2 * motion * cos(swayPhase)) * bendAmount / stretchRatio;
    // Signed distance to the leading edge; the pane lies on the positive side.
    float distance = (q.x - x0 - bend) / sqrt(1.0 + slope * slope);
    float inside = smoothstep(-antialias, antialias, distance);
    float cover = inside * (1.0 - smoothstep(0.30, 0.46, distance));
    float edge = exp(-max(distance, 0.0) / edgeWidth);
    result.offset += normalize(vec2(1.0, -slope)) * cover * (0.045 - 0.17 * edge);
    result.shade *= 1.0 - 0.34 * (1.0 - inside) * exp(min(distance, 0.0) / 0.045);
    float glowPhase = along * 3.0 + x0 * 4.0 + seedPhase;
    float glow = 0.6 + 0.4 * mix(sin(glowPhase), sin(glowPhase + angle), lightMotion);
    float line = exp(-distance * distance / (lineWidth * lineWidth)) * 0.0035 / lineWidth;
    result.sheen += inside * (0.55 * line + 0.16 * edge * glow) + cover * 0.022;
    result.layers += cover;
  }
  return result;
}

// Integer arithmetic below 2^24 stays exact, so every pixel gets the same value
// for a vertex however the compiler groups the terms. A sine hash of a large
// argument does not promise that.
float glassMotionPermute(float x) {
  x = (x * 34.0 + 1.0) * x;
  return x - 289.0 * floor((x + 0.5) / 289.0);
}

vec2 glassMotionCellRandom(vec2 cell, float salt) {
  cell -= 289.0 * floor((cell + 0.5) / 289.0);
  float seed = floor(glassFloat(u_glassSeed, 0.0, 0.0, 99.0) + 0.5) + salt;
  float first = glassMotionPermute(glassMotionPermute(glassMotionPermute(cell.x) + cell.y) + seed);
  return (vec2(first, glassMotionPermute(first + 57.0)) + 0.5) / 289.0;
}

// Crumpled film: a jittered triangle lattice whose facets stay flat and meet in
// folds. The vertices bob on closed orbits.
// Position in xyz and a random value that stays with the vertex in w.
vec4 glassMotionFilmVertex(vec2 cell, float angle, float motion) {
  vec2 jitter = glassMotionCellRandom(cell, 3.0);
  vec2 lift = glassMotionCellRandom(cell, 11.0);
  float phase = lift.x * GLASS_MOTION_TAU;
  vec2 lattice = cell + (jitter - 0.5) * 0.42 + vec2(cos(angle + phase), sin(angle + phase)) * 0.022 * motion;
  vec2 position = vec2(lattice.x + 0.5 * lattice.y, 0.8660254 * lattice.y);
  float height = 0.24 * sin(position.x * 1.15 - position.y * 0.85 + motion * 0.45 * sin(angle))
    + 0.16 * cos(position.x * 0.75 + position.y * 1.35 + motion * 0.45 * cos(angle))
    + (lift.y - 0.5) * 0.74
    + motion * (0.26 * sin(angle + phase) + 0.08 * cos(2.0 * angle - phase * 1.7));
  return vec4(position, height * glassMotionWarp() / 0.55, jitter.x + lift.y);
}

// Signed distance to a counterclockwise triangle: positive inside.
float glassMotionFacetDistance(vec2 q, vec2 a, vec2 b, vec2 c) {
  vec2 ab = b - a;
  vec2 bc = c - b;
  vec2 ca = a - c;
  vec3 edges = vec3(
    (ab.x * (q.y - a.y) - ab.y * (q.x - a.x)) / length(ab),
    (bc.x * (q.y - b.y) - bc.y * (q.x - b.x)) / length(bc),
    (ca.x * (q.y - c.y) - ca.y * (q.x - c.x)) / length(ca)
  );
  float nearest = min(edges.x, min(edges.y, edges.z));
  return nearest >= 0.0 ? nearest : -length(min(edges, vec3(0.0)));
}

struct GlassFilm {
  vec3 normal;
  vec3 creaseNormal;
  float crease;
  float strain;
  float facet;
};

// Every facet near the pixel contributes by its distance, so the result has no
// jump at a fold, at a vertex, or where the nearest fold changes. The mean of
// the facet normals gets shorter as they disagree, which measures the fold.
GlassFilm glassMotionFilm(vec2 q, float angle, float motion, float pixel) {
  vec2 origin = floor(vec2(q.x - q.y * 0.57735027, q.y * 1.15470054)) - 1.0;
  float foldWidth = clamp(pixel * 2.5, 0.05, 0.14);
  const float strainWidth = 0.36;
  vec4 vertices[16];
  for (int i = 0; i < 16; i++) {
    float row = floor((float(i) + 0.5) / 4.0);
    vertices[i] = glassMotionFilmVertex(origin + vec2(float(i) - row * 4.0, row), angle, motion);
  }
  vec4 folded = vec4(0.0);
  vec4 strained = vec4(0.0);
  vec2 bulge = vec2(0.0);
  float facetSum = 0.0;
  for (int y = 0; y < 3; y++) {
    for (int x = 0; x < 3; x++) {
      vec4 v10 = vertices[y * 4 + x + 1];
      vec4 v01 = vertices[y * 4 + x + 4];
      for (int k = 0; k < 2; k++) {
        vec4 a = k == 0 ? vertices[y * 4 + x] : vertices[y * 4 + x + 5];
        vec4 b = k == 0 ? v10 : v01;
        vec4 c = k == 0 ? v01 : v10;
        float distance = glassMotionFacetDistance(q, a.xy, b.xy, c.xy);
        float foldWeight = smoothstep(-foldWidth, foldWidth, distance);
        float strainWeight = smoothstep(-strainWidth, strainWidth, distance);
        vec3 normal = normalize(cross(b.xyz - a.xyz, c.xyz - a.xyz));
        folded += vec4(normal, 1.0) * foldWeight;
        strained += vec4(normal, 1.0) * strainWeight;
        // Taut film still bulges a little inside each facet.
        float facet = fract(a.w + b.w + c.w);
        vec2 local = q - (a.xy + b.xy + c.xy) / 3.0;
        facetSum += facet * foldWeight;
        bulge += foldWeight * (local * 0.17 * sin(facet * GLASS_MOTION_TAU + 0.6)
          + 0.045 * vec2(cos(local.y * 5.0 + facet * 12.0), sin(local.x * 5.0 - facet * 9.0)));
      }
    }
  }
  folded /= max(folded.w, 0.0001);
  strained /= max(strained.w, 0.0001);
  GlassFilm film;
  film.creaseNormal = normalize(folded.xyz);
  film.normal = normalize(vec3(
    film.creaseNormal.xy + bulge / max(folded.w, 0.0001) * min(glassMotionWarp() / 0.55, 1.0),
    film.creaseNormal.z
  ));
  // The squared length falls short of 1 by (1 - cos(fold angle)) / 2 on a fold.
  film.crease = smoothstep(0.02, 0.36, 2.0 * (1.0 - dot(folded.xyz, folded.xyz)));
  film.strain = 1.0 - exp(-4.0 * (1.0 - dot(strained.xyz, strained.xyz)));
  film.facet = facetSum / max(folded.w, 0.0001);
  return film;
}

vec3 glassMotionTransmission(vec2 baseUv, vec2 direction, float refractionPx, float chromaticPx, int steps) {
  vec2 resolution = glassResolution();
  int sampleCount = steps * 2 + 1;
  vec3 color = vec3(0.0);
  vec3 weightSum = vec3(0.0);
  vec3 center = vec3(0.0);
  for (int i = 0; i < 7; i++) {
    if (i >= sampleCount) break;
    float t = float(i) / float(sampleCount - 1) * 2.0 - 1.0;
    vec2 offset = direction * (refractionPx - t * chromaticPx) / resolution;
    vec3 sampleColor = sampleGlassSource(baseUv + offset).rgb;
    vec3 weight = vec3(max(-t, 0.0), 1.0 - abs(t), max(t, 0.0));
    color += sampleColor * weight;
    weightSum += weight;
    if (i == steps) center = sampleColor;
  }
  return glassV2AdjustChromaticResidual(
    color / max(weightSum, vec3(0.0001)),
    center,
    glassFloat(u_glassV2ChromaticHue, 0.0, -3.14159265359, 3.14159265359),
    glassFloat(u_glassV2ChromaticSaturation, 1.0, 0.0, 2.0)
  );
}

vec4 glassMotion(vec2 globalUv, vec2 globalCoord) {
  vec2 resolution = glassResolution();
  float minDimension = min(resolution.x, resolution.y);
  vec2 baseUv = diffuseGlassGlobalUv(globalUv, globalCoord);
  vec4 original = sampleGlassSource(baseUv);
  float mixAmount = glassFloat(u_glassMix, 1.0, 0.0, 1.0);
  if (mixAmount <= 0.0001) return applyDiffuseDither(original, globalCoord);

  float refractionPx = glassFloat(u_glassRefraction, 32.0, 0.0, 120.0) * GLASS_MOTION_REFRACTION_GAIN;
  float chromaticPx = glassFloat(u_glassChromaticAberration, 4.0, 0.0, 80.0) * GLASS_MOTION_CHROMATIC_GAIN;
  float roughness = glassFloat(u_glassRoughness, 1.5, 0.0, 12.0);
  float highlightAmount = glassFloat(u_glassHighlight, 0.45, 0.0, 2.0) / 0.45;
  float ior = glassFloat(u_glassIor, 1.5, 1.0, 2.5);
  float motion = glassFloat(u_glassMotion, 0.35, 0.0, 1.0);
  float lightMotion = glassFloat(u_glassLightMotion, 0.6, 0.0, 1.0);
  float caustics = glassFloat(u_glassCaustics, 0.5, 0.0, 1.0);
  float rotation = glassFloat(u_glassRotation, 0.0, -6.28318530718, 6.28318530718);
  int chromaticSteps = int(clamp(float(u_glassChromaticSteps), 1.0, 3.0));
  float progress = glassMotionProgress();
  float angle = progress * GLASS_MOTION_TAU;
  float f0 = pow((ior - 1.0) / (ior + 1.0), 2.0);
  vec2 p = (globalUv - vec2(0.5)) * resolution / minDimension;
  bool noiseSurface = GLASS_SURFACE <= GLASS_SURFACE_MELT;

  vec3 normal;
  vec2 direction;
  vec2 scatterDirection;
  float scatterPx = roughness * GLASS_MOTION_ROUGHNESS_GAIN;
  float scatterMix = clamp(roughness / 12.0, 0.0, 1.0);
  float laplacian = 0.0;
  float causticFocus = 0.0;
  float shade = 1.0;
  float sheen = 0.0;
  float opticalDepth = 1.0;
  float ghostMix = 0.0;
  vec2 ghostDirection = vec2(0.0);
  vec3 ghostTint = vec3(1.0);
  vec3 glintTint = vec3(1.0);
  vec3 film = vec3(0.0);
  float rim = 0.0;

  if (GLASS_SURFACE == GLASS_SURFACE_FLUTED) {
    // Half-cylinder ribs have a closed-form normal. The ribs always advance by
    // two per cycle; Motion only changes how far their widths swell and shrink.
    float warp = glassMotionWarp() / 0.55;
    float ribs = glassMotionScale() * 4.375;
    vec2 q = glassMotionRotate(p, rotation);
    float along = q.y / glassMotionStretchRatio();
    float slump = 0.24 * sin(q.x * 5.2 - angle)
      + 0.16 * cos(along * 3.8 + angle + 0.7)
      + 0.10 * sin((q.x * 0.8 + along * 0.6) * 7.5 - 2.0 * angle);
    float rib = fract((q.x + motion * warp * slump * 0.095) * ribs - 2.0 * progress) - 0.5;
    float ribPixels = ribs / minDimension;
    float seamWidth = clamp(2.5 * ribPixels, 0.08, 0.35);
    float bandLimit = 1.0 - smoothstep(0.15, 0.45, ribPixels);
    float seam = 1.0 - smoothstep(0.5 - seamWidth, 0.5, abs(rib));
    float dome = 0.5 + 0.5 * cos(rib * GLASS_MOTION_TAU);
    float groove = (1.0 - seam) * bandLimit;
    float slopeX = clamp(rib * 2.35, -1.0, 1.0) * seam * 0.96;
    float slopeY = (0.14 * cos(along * 6.5 + q.x * 3.0)
      + 0.18 * motion * sin(along * 5.0 - angle + q.x * 4.0)) * (0.4 + 0.6 * dome) * 0.55 * warp;
    vec2 localSlope = vec2(slopeX, slopeY) / (0.58 + 0.42 * dome) * bandLimit;
    normal = normalize(vec3(-glassMotionRotate(localSlope, -rotation), 1.0));
    direction = refract(vec3(0.0, 0.0, -1.0), normal, 1.0 / ior).xy * 2.4;
    scatterDirection = glassMotionRotate(vec2(0.0, 1.0), -rotation);
    scatterPx = roughness * GLASS_MOTION_FLUTED_SCATTER_GAIN;
    scatterMix = clamp(roughness / 1.5, 0.0, 1.0) * (0.42 + 0.32 * groove);
    shade = 1.0 - 0.28 * groove;
    sheen = groove * 0.10;
  } else if (GLASS_SURFACE == GLASS_SURFACE_SHEETS) {
    // The panes always advance; Motion only makes their edges sway.
    float unit = glassMotionScale() / 3.2;
    float tilt = rotation - 0.42;
    GlassSheets sheets = glassMotionSheets(
      glassMotionRotate(p, tilt) * unit, progress, motion, lightMotion, unit / minDimension
    );
    vec2 bent = glassMotionRotate(sheets.offset, -tilt) * (1.0 - 1.0 / ior) * 3.0;
    direction = bent / 0.12;
    normal = normalize(vec3(-bent * 2.0, 1.0));
    scatterDirection = glassMotionRotate(vec2(1.0, 0.0), -tilt);
    shade = sheets.shade;
    sheen = sheets.sheen;
    opticalDepth = sheets.layers * (0.2 + 0.8 * glassFloat(u_glassThickness, 0.5, 0.0, 1.0));
  } else if (GLASS_SURFACE == GLASS_SURFACE_CELLOPHANE) {
    float unit = glassMotionScale() * 1.4375;
    float tilt = rotation + 0.24;
    float stretchRatio = glassMotionStretchRatio();
    vec2 q = glassMotionRotate(p, tilt) * unit;
    q.y /= stretchRatio;
    GlassFilm sheet = glassMotionFilm(q, angle, motion, unit / (minDimension * min(stretchRatio, 1.0)));
    normal = vec3(glassMotionRotate(sheet.normal.xy, -tilt), sheet.normal.z);
    vec3 creaseNormal = vec3(glassMotionRotate(sheet.creaseNormal.xy, -tilt), sheet.creaseNormal.z);
    direction = refract(vec3(0.0, 0.0, -1.0), normal, 1.0 / ior).xy * 1.04;
    scatterDirection = glassSafeDirection(vec2(-normal.y, normal.x));
    float tiltAmount = 1.0 - normal.z;
    float fold = sheet.strain;
    // Strained film rotates polarized light by a different amount per
    // wavelength: sin^2(pi * retardation / lambda).
    float retardation = 230.0 + 560.0 * (1.35 * tiltAmount + 0.8 * fold) + 220.0 * sheet.facet
      + 115.0 * motion * sin(angle + sheet.facet * GLASS_MOTION_TAU);
    vec3 strain = sin(0.5 * GLASS_MOTION_TAU * retardation / vec3(635.0, 535.0, 460.0));
    strain = max(mix(vec3(0.5), strain * strain, 2.0 * glassFloat(u_glassIridescence, 0.5, 0.0, 1.0)), vec3(0.0));
    float fresnel = glassMotionFresnel(normal.z, f0);
    ghostDirection = 2.0 * normal.z * normal.xy * 0.8;
    ghostMix = clamp(fresnel * 0.44 + tiltAmount * 0.18, 0.0, 0.48);
    ghostTint = 0.62 + 0.80 * strain;
    glintTint = min(mix(vec3(1.0), 0.42 + 0.78 * strain, 0.48), vec3(1.0));
    float creaseGlint = glassMotionHighlight(creaseNormal, angle, lightMotion, 0.0);
    film = strain;
    rim = 0.42 * clamp(fresnel * 0.65 + tiltAmount * 0.34 + fold * (0.16 + 0.45 * creaseGlint), 0.0, 0.72);
    shade = 1.0 - 0.08 * sheet.crease;
    sheen = 0.5 * glassMotionHighlight(normal, angle, lightMotion, 0.0)
      + sheet.crease * (0.05 + 0.9 * creaseGlint);
    opticalDepth = 1.0 / max(normal.z, 0.4);
  } else {
    float stepSize = max(clamp(0.0144 / glassMotionScale(), 0.0012, 0.0045), 0.75 / minDimension);
    vec4 surface = glassMotionSurface(p, rotation, progress, motion, stepSize);
    vec2 slope = glassMotionBoundSlope(surface.xy);
    normal = glassSafeNormal(slope);
    laplacian = finiteFloat(surface.z, 0.0);
    vec3 entry = refract(vec3(0.0, 0.0, -1.0), normal, 1.0 / ior);
    direction = entry.xy * 2.4;
    scatterDirection = glassSafeDirection(vec2(-slope.y, slope.x));
    float focusScale = 3.2 / glassMotionScale();
    causticFocus = 0.0027 * focusScale * focusScale;

    if (GLASS_SURFACE == GLASS_SURFACE_SLAB) {
      float amount = glassFloat(u_glassThickness, 0.5, 0.0, 1.0) * 2.0;
      float backHeight = glassMotionSlabHeight(glassMotionRotate(p, rotation), progress, motion, true);
      float thickness = clamp(0.105 + (surface.w - backHeight) * 0.78, 0.048, 0.165) * amount;
      vec2 travel = entry.xy * thickness / max(-entry.z, 0.32);
      vec3 backNormal = glassSafeNormal(glassMotionBoundSlope(
        glassMotionSlabBackSlope(p + travel, rotation, progress, motion, stepSize)
      ));
      // refract() returns zero past the critical angle, which would cut a hard
      // outline into the picture. Hold the ray at grazing exit instead and fade
      // the reflection in over the last few degrees.
      float backCos = clamp(-dot(entry, backNormal), 0.0, 1.0);
      float transmitted = 1.0 - ior * ior * (1.0 - backCos * backCos);
      vec3 leaving = ior * entry + (ior * backCos - sqrt(max(transmitted, 0.0))) * backNormal;
      float totalReflection = 1.0 - smoothstep(0.0, 0.25, transmitted);
      direction = (travel + leaving.xy * 0.095 / max(-leaving.z, 0.32)) / 0.12;
      vec3 bounced = reflect(entry, backNormal);
      ghostDirection = (travel - bounced.xy * thickness * 1.75) / 0.12;
      float frontSlope = 1.0 - normal.z;
      float backSlope = 1.0 - backCos;
      float backFresnel = max(glassMotionFresnel(backCos, f0), totalReflection * 0.88);
      ghostMix = clamp(backFresnel * 0.58, 0.0, 0.58);
      opticalDepth = thickness / 0.105;
      shade = 1.0 - 0.28 * clamp(frontSlope * 1.3 + backSlope * 0.9, 0.0, 1.0);
      sheen = pow(max(frontSlope, 0.0001), 1.8) * 0.22 + pow(max(backSlope, 0.0001), 2.0) * 0.16
        + 0.35 * glassMotionHighlight(backNormal, angle + 0.75, lightMotion, 0.26);
      causticFocus = 0.05 * focusScale * focusScale;
    } else if (GLASS_SURFACE == GLASS_SURFACE_LIQUID) {
      float potential = glassMotionLiquidPotential(glassMotionRotate(p, rotation), progress, motion);
      float edge = potential - 1.38;
      float inside = smoothstep(1.18, 1.58, potential);
      rim = exp(-26.0 * edge * edge);
      float fresnel = glassMotionFresnel(normal.z, f0);
      shade = 1.0 - 0.20 * rim;
      ghostDirection = 2.0 * normal.z * normal.xy;
      ghostMix = clamp(fresnel * 0.58 * inside, 0.0, 0.48);
      float current = sin(p.x * 5.8 - p.y * 4.4 + angle) * cos(p.y * 5.0 + p.x * 3.2 - angle);
      film = glassMotionThinFilm(
        normal.z,
        290.0 + 240.0 * inside * (1.0 - normal.z) + 120.0 * motion * current + 65.0 * clamp(potential - 1.2, 0.0, 2.0)
      ) * glassFloat(u_glassIridescence, 0.5, 0.0, 1.0) * 2.0;
      rim = 0.38 * rim + 0.72 * fresnel * (0.25 + 0.75 * inside);
      causticFocus = 0.006;
    }
  }

  direction = glassMotionSoftLimit(direction);
  vec3 color = glassMotionTransmission(baseUv, direction, refractionPx, chromaticPx, chromaticSteps);
  if (roughness > 0.0001) {
    vec2 centerUv = baseUv + direction * refractionPx / resolution;
    vec2 scatter = scatterDirection * scatterPx / resolution;
    vec3 blurred = (color * 2.0 + sampleGlassSource(centerUv + scatter).rgb + sampleGlassSource(centerUv - scatter).rgb) * 0.25;
    color = mix(color, blurred, scatterMix);
  }
  if (ghostMix > 0.0) {
    vec3 ghost = sampleGlassSource(baseUv + glassMotionSoftLimit(ghostDirection) * refractionPx / resolution).rgb;
    color = mix(color, ghost * ghostTint, ghostMix);
  }

  // White tint absorbs nothing; a colored one deepens with the glass thickness.
  vec3 tint = clamp(vec3(
    finiteFloat(u_glassV2TransmissionTint.r, 1.0),
    finiteFloat(u_glassV2TransmissionTint.g, 1.0),
    finiteFloat(u_glassV2TransmissionTint.b, 1.0)
  ), 0.0, 1.0);
  color *= pow(max(tint, vec3(0.0001)), vec3(opticalDepth)) * shade;

  if (caustics > 0.0 && causticFocus > 0.0) {
    // First-order 1 / |det J| of the refracted light: convex ridges gather it,
    // valleys lose it. Blue focuses slightly closer than red.
    vec3 spread = 1.0 + laplacian * causticFocus * vec3(0.89, 1.0, 1.11);
    vec3 flux = clamp(1.0 / sqrt(spread * spread + 0.12), 0.45, 2.4);
    color *= mix(vec3(1.0), flux, caustics);
  }
  color += film * rim * 0.62;

  vec3 highlightTint = clamp(vec3(
    finiteFloat(u_glassV2HighlightTint.r, 1.0),
    finiteFloat(u_glassV2HighlightTint.g, 1.0),
    finiteFloat(u_glassV2HighlightTint.b, 1.0)
  ), 0.0, 1.0) * glintTint;
  float fresnel = glassMotionFresnel(normal.z, f0);
  float highlight = glassMotionHighlight(normal, angle, lightMotion, noiseSurface ? 0.0 : 0.26)
    * (noiseSurface ? 0.42 : 0.30 + 0.9 * fresnel) + fresnel * 0.2 + sheen;
  vec3 lit = 1.0 - (1.0 - clamp(color, 0.0, 1.0))
    * (1.0 - clamp(highlight * highlightAmount, 0.0, 1.0) * highlightTint);
  return applyDiffuseDither(vec4(mix(original.rgb, lit, mixAmount), original.a), globalCoord);
}
#endif
