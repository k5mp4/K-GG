// Ice inner structure: sheet thickness and the domain of the surface noise.
// A pure function of the full-output position, Seed, settings, and loop
// angle. It never reads textures, colors, or a previous frame, so any frame,
// tile, or evaluation order reproduces the same structure.
// Coordinates are expressed in screen heights: p = globalPx / u_resolution.y.
precision highp float;

uniform float u_mfSeedZ;        // Seed folded into a small hash lattice coordinate.
uniform vec2 u_mfSeedOffset;    // Seed-dependent domain offset in cells.
uniform float u_mfScale;        // Base cells per screen height.
uniform float u_mfThickness;
uniform float u_mfThicknessVariation;
uniform float u_mfWarp;
uniform float u_mfMorph;
uniform float u_mfAngle;        // 2*pi*(cycles*time + phase), evaluated once on the CPU.

const float MF_MAX_THICKNESS = 4.0;

// Sine-free hashes keep the lattice stable across GPUs and large inputs.
vec2 mfHash23(vec3 p3) {
  p3 = fract(p3 * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

float mfGradientNoise(vec2 p, float layer) {
  vec2 i = floor(p);
  vec2 f = p - i;
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float z = u_mfSeedZ + layer;
  float a = dot(mfHash23(vec3(i, z)) * 2.0 - 1.0, f);
  float b = dot(mfHash23(vec3(i + vec2(1.0, 0.0), z)) * 2.0 - 1.0, f - vec2(1.0, 0.0));
  float c = dot(mfHash23(vec3(i + vec2(0.0, 1.0), z)) * 2.0 - 1.0, f - vec2(0.0, 1.0));
  float d = dot(mfHash23(vec3(i + vec2(1.0, 1.0), z)) * 2.0 - 1.0, f - vec2(1.0, 1.0));
  return clamp(mix(mix(a, b, u.x), mix(c, d, u.x), u.y) * 1.6, -1.0, 1.0);
}

// Three fixed octaves: the octave count never changes during a frame or export.
float mfFbm(vec2 p, float layer) {
  const mat2 rotation = mat2(0.80, 0.60, -0.60, 0.80);
  float value = mfGradientNoise(p, layer);
  p = rotation * p * 2.03 + vec2(5.2, 1.3);
  value += 0.5 * mfGradientNoise(p, layer + 1.0);
  p = rotation * p * 2.01 + vec2(1.7, 9.2);
  value += 0.25 * mfGradientNoise(p, layer + 2.0);
  return value / 1.75;
}

// Common domain deformation for every component. The fixed warp shapes the
// structure; the periodic part only uses integer harmonics of the loop angle,
// so the value and its time derivative match at the loop boundary.
vec2 mfDomain(vec2 p) {
  vec2 q = p * u_mfScale + u_mfSeedOffset;
  vec2 warp = vec2(mfFbm(q * 0.35 + vec2(1.7, 9.2), 11.0), mfFbm(q * 0.35 + vec2(8.3, 2.8), 17.0));
  q += warp * u_mfWarp * 1.2;
  if (u_mfMorph > 0.0) {
    vec2 spatialPhase = vec2(
      mfGradientNoise(q * 0.21 + vec2(3.1, 7.7), 23.0),
      mfGradientNoise(q * 0.21 + vec2(5.9, 1.3), 29.0)
    ) * 3.14159265;
    float a = u_mfAngle;
    vec2 motion = vec2(sin(a + spatialPhase.x), cos(a + spatialPhase.y))
      + 0.35 * vec2(sin(2.0 * a + spatialPhase.y), cos(2.0 * a - spatialPhase.x));
    q += motion * u_mfMorph * 0.35;
  }
  return q;
}

// Relative optical distance in [0, MF_MAX_THICKNESS].
float mfThicknessDistance(vec2 q) {
  float n = mfFbm(q * 0.5 + vec2(17.0, 3.0), 41.0);
  return clamp(u_mfThickness * (1.0 + u_mfThicknessVariation * n), 0.0, MF_MAX_THICKNESS);
}

precision mediump float;
