// Shared by the Generator, the fused Noise + Diffuse pass, and the stack's
// Diffuse pass, so all of them place the same grain. Needs diffuseHash().
uniform int u_diffuseGrainPattern;          // 0=Classic, 1=Blue Noise, 2=Shards
uniform int u_diffuseColorPick;             // 0=Single, 1=Similar, 2=Average, 3=Before Color, 4=Misregister
uniform highp float u_diffuseLinkContrast;  // -1..1, 0=plain Noise Linked
uniform highp sampler2D u_diffuseBlueNoise; // RG: normal distribution, variance 1

const highp float DIFFUSE_BLUE_SIZE = 128.0;
// Neighbour correlation of the texture (blueNoise.ts, checked by its test).
const highp float DIFFUSE_BLUE_ADJACENT = -0.237;
const highp float DIFFUSE_BLUE_DIAGONAL = -0.122;
// Standard deviation of Classic Block and Smooth, so that switching the
// pattern keeps the spread and changes only how the grain is distributed.
const highp float DIFFUSE_BLOCK_DEVIATION = 0.577;
const highp float DIFFUSE_SMOOTH_DEVIATION = 0.429;

highp vec2 diffuseBlueNoise(highp vec2 cell, highp vec2 seedOffset) {
  highp vec2 texel = mod(floor(cell) + floor(seedOffset), DIFFUSE_BLUE_SIZE);
  return texture2D(u_diffuseBlueNoise, (texel + 0.5) / DIFFUSE_BLUE_SIZE).rg;
}

// Blue Noise displacement for Block (smoothGrain=false) and Smooth.
highp vec2 diffuseBlueDisplacement(highp vec2 coord, highp float cellSize, highp vec2 seedOffset, bool smoothGrain) {
  // Below one pixel the lattice would be skipped over and turn white again.
  highp vec2 grainCoord = coord / max(cellSize, 1.0);
  highp vec2 cell = floor(grainCoord);
  if (!smoothGrain) return diffuseBlueNoise(cell, seedOffset) * DIFFUSE_BLOCK_DEVIATION;
  highp vec2 b = fract(grainCoord);
  b = b * b * (3.0 - 2.0 * b);
  highp vec2 a = 1.0 - b;
  highp vec2 value = a.y * (a.x * diffuseBlueNoise(cell, seedOffset) + b.x * diffuseBlueNoise(cell + vec2(1.0, 0.0), seedOffset))
    + b.y * (a.x * diffuseBlueNoise(cell + vec2(0.0, 1.0), seedOffset) + b.x * diffuseBlueNoise(cell + vec2(1.0, 1.0), seedOffset));
  // Blue neighbours cancel when averaged. Divide by the resulting deviation,
  // which depends on the position in the cell, to keep the spread even.
  highp vec2 square = a * a + b * b;
  highp vec2 cross2 = a * b;
  highp float variance = square.x * square.y
    + 2.0 * DIFFUSE_BLUE_ADJACENT * (cross2.x * square.y + cross2.y * square.x)
    + 4.0 * DIFFUSE_BLUE_DIAGONAL * cross2.x * cross2.y;
  return value * DIFFUSE_SMOOTH_DEVIATION / sqrt(max(variance, 0.01));
}

// Shards: every irregular piece moves as one, with a little fine grain on top.
// Grain sets their size, from as fine as the other patterns to visible pieces.
highp vec2 diffuseShardDisplacement(highp vec2 coord, highp float cellSize, highp vec2 seedOffset, bool smoothGrain) {
  highp vec2 position = coord / max(2.0 * cellSize, 1.5);
  highp vec2 cell = floor(position);
  highp vec2 shard = cell;
  highp float nearest = 1.0e9;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      highp vec2 candidate = cell + vec2(float(x), float(y));
      highp vec2 offset = candidate + 0.5 + 0.5 * diffuseHash(candidate + seedOffset + 5.0) - position;
      highp float distance2 = dot(offset, offset);
      if (distance2 < nearest) {
        nearest = distance2;
        shard = candidate;
      }
    }
  }
  return diffuseBlueNoise(shard, seedOffset) * 0.45
    + diffuseBlueDisplacement(coord, cellSize, seedOffset, smoothGrain) * 0.13;
}

// The patterns that read u_diffuseBlueNoise.
highp vec2 diffuseTextureDisplacement(highp vec2 coord, highp float cellSize, highp vec2 seedOffset, bool smoothGrain) {
  if (u_diffuseGrainPattern == 2) return diffuseShardDisplacement(coord, cellSize, seedOffset, smoothGrain);
  return diffuseBlueDisplacement(coord, cellSize, seedOffset, smoothGrain);
}

// Distance over which the Noise stretch is measured. Finer detail than this
// would flip the scatter from pixel to pixel and read as extra grain.
highp float diffuseLinkStep(highp vec2 resolution) {
  return max(min(resolution.x, resolution.y) * 0.006, 2.0);
}

// Noise Linked spreads color by scatter / stretch. This gain multiplies in a
// power of the stretch: 0 keeps the spread, a positive contrast widens calm
// areas and tightens compressed ones, and -1 evens the spread out.
// dx and dy are the Noise UV differences over one diffuseLinkStep. warp is
// Amount * Scale; it estimates the typical stretch, so that the slider changes
// the difference between areas and not the overall amount of scatter.
highp float diffuseLinkGain(highp vec2 dx, highp vec2 dy, highp vec2 resolution, highp float warp) {
  highp float stepSize = diffuseLinkStep(resolution);
  highp vec2 stretchX = dx * resolution / stepSize;
  highp vec2 stretchY = dy * resolution / stepSize;
  highp float stretch2 = 0.5 * (dot(stretchX, stretchX) + dot(stretchY, stretchY));
  highp float typical2 = 1.0 + min(12.0 * warp * warp, 45.0);
  highp float exponent = u_diffuseLinkContrast > 0.0 ? 1.5 * u_diffuseLinkContrast : u_diffuseLinkContrast;
  return clamp(pow((stretch2 + 0.05) / typical2, -0.5 * exponent), 0.1, 4.0);
}

// Color Pick. Similar, Average, and Misregister read several scattered positions per pixel.
// Every candidate takes its own grain, so the positions are independent.
const int DIFFUSE_PICKS = 5;

highp vec2 diffusePickSeed(int index) {
  return float(index) * vec2(37.0, 71.0);
}

// Similar searches wider than Single because it keeps the nearest color, which
// tightens the result. Average steps outwards from near to far. Misregister
// leaves room for the shift between the plates.
highp float diffusePickReach(int index) {
  if (u_diffuseColorPick == 4) return 0.7;
  return u_diffuseColorPick == 1 ? 1.4 : 0.43 + 0.3 * float(index);
}

// Misregister prints red, green, and blue as plates that miss each other.
highp vec2 diffusePickShift(int index) {
  if (u_diffuseColorPick != 4) return vec2(0.0);
  if (index == 0) return vec2(0.16, 0.064);
  return index == 1 ? vec2(-0.048, -0.16) : vec2(-0.16, 0.08);
}

void diffusePickAdd(int index, highp vec4 color, highp vec4 original, inout highp vec4 picked, inout highp float nearest) {
  if (u_diffuseColorPick == 2) {
    if (index < 4) picked += 0.25 * vec4(color.rgb * color.a, color.a);
    return;
  }
  if (u_diffuseColorPick == 4) {
    if (index == 0) picked.ra += vec2(color.r, color.a / 3.0);
    else if (index == 1) picked.ga += vec2(color.g, color.a / 3.0);
    else if (index == 2) picked.ba += vec2(color.b, color.a / 3.0);
    return;
  }
  highp vec4 difference = color - original;
  highp float distance2 = dot(difference, difference);
  if (distance2 < nearest) {
    nearest = distance2;
    picked = color;
  }
}

highp vec4 diffusePickResult(highp vec4 picked) {
  if (u_diffuseColorPick != 2) return picked;
  return picked.a > 0.0 ? vec4(picked.rgb / picked.a, picked.a) : vec4(0.0);
}

// Before Color: the grain plus a slow swell many grains wide, as a multiple of
// the scatter. The swell keeps flat bands from looking mechanically even.
highp vec2 diffuseShake(highp vec2 displacement, highp vec2 coord, highp float cellSize, highp vec2 seedOffset) {
  highp vec2 swellCoord = coord / (28.0 * max(cellSize, 1.0));
  highp vec2 cell = floor(swellCoord);
  highp vec2 f = fract(swellCoord);
  f = f * f * (3.0 - 2.0 * f);
  highp vec2 swell = mix(
    mix(diffuseHash(cell + seedOffset), diffuseHash(cell + vec2(1.0, 0.0) + seedOffset), f.x),
    mix(diffuseHash(cell + vec2(0.0, 1.0) + seedOffset), diffuseHash(cell + 1.0 + seedOffset), f.x),
    f.y
  );
  return displacement * 1.4 + swell * 0.53;
}
