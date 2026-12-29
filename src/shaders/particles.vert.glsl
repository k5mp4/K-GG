#version 300 es
precision highp float;

layout(location = 0) in vec2 a_corner;
layout(location = 1) in vec4 a_seed0;
layout(location = 2) in vec4 a_seed1;

uniform vec2 u_resolution;
uniform vec2 u_fullResolution;
uniform vec2 u_tileOffset;
uniform vec2 u_gradAnchor0;
uniform vec2 u_gradAnchor1;
uniform vec2 u_emitterPoint;
uniform int u_emitterType;
uniform int u_perlinMode;
uniform float u_particleCount;
uniform float u_time;
uniform float u_size;
uniform float u_sizeRandomness;
uniform float u_lifeCycle;
uniform float u_lifeRandom;
uniform float u_sizeOverLife;
uniform float u_speed;
uniform float u_spread;
uniform float u_turbulence;
uniform float u_opacity;
uniform float u_colorVariance;
uniform float u_direction;
uniform float u_edgeFade;
uniform float u_curlScale;
uniform float u_curlStrength;
uniform float u_curlSpeed;
uniform float u_curlEvolution;
uniform float u_radialForce;
uniform float u_radialFalloff;
uniform float u_depth;

out vec2 v_corner;
out vec2 v_sourceUv;
out float v_alpha;
out float v_spark;
out float v_depth;
out float v_colorJitter;
out float v_life;

const float PI = 3.141592653589793;

float wrap01(float v) {
  return fract(v + 1000.0);
}

vec2 wrap01(vec2 v) {
  return fract(v + vec2(1000.0));
}

float hash31(vec3 p) {
  return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453123);
}

vec3 valueNoise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec3 n000 = vec3(hash31(i + vec3(0.0, 0.0, 0.0)), hash31(i + vec3(17.0, 0.0, 0.0)), hash31(i + vec3(29.0, 0.0, 0.0)));
  vec3 n100 = vec3(hash31(i + vec3(1.0, 0.0, 0.0)), hash31(i + vec3(18.0, 0.0, 0.0)), hash31(i + vec3(30.0, 0.0, 0.0)));
  vec3 n010 = vec3(hash31(i + vec3(0.0, 1.0, 0.0)), hash31(i + vec3(17.0, 1.0, 0.0)), hash31(i + vec3(29.0, 1.0, 0.0)));
  vec3 n110 = vec3(hash31(i + vec3(1.0, 1.0, 0.0)), hash31(i + vec3(18.0, 1.0, 0.0)), hash31(i + vec3(30.0, 1.0, 0.0)));
  vec3 n001 = vec3(hash31(i + vec3(0.0, 0.0, 1.0)), hash31(i + vec3(17.0, 0.0, 1.0)), hash31(i + vec3(29.0, 0.0, 1.0)));
  vec3 n101 = vec3(hash31(i + vec3(1.0, 0.0, 1.0)), hash31(i + vec3(18.0, 0.0, 1.0)), hash31(i + vec3(30.0, 0.0, 1.0)));
  vec3 n011 = vec3(hash31(i + vec3(0.0, 1.0, 1.0)), hash31(i + vec3(17.0, 1.0, 1.0)), hash31(i + vec3(29.0, 1.0, 1.0)));
  vec3 n111 = vec3(hash31(i + vec3(1.0, 1.0, 1.0)), hash31(i + vec3(18.0, 1.0, 1.0)), hash31(i + vec3(30.0, 1.0, 1.0)));
  vec3 x00 = mix(n000, n100, f.x);
  vec3 x10 = mix(n010, n110, f.x);
  vec3 x01 = mix(n001, n101, f.x);
  vec3 x11 = mix(n011, n111, f.x);
  return mix(mix(x00, x10, f.y), mix(x01, x11, f.y), f.z) * 2.0 - 1.0;
}

vec3 curlField(vec3 p) {
  float e = 0.075;
  vec3 dx = vec3(e, 0.0, 0.0);
  vec3 dy = vec3(0.0, e, 0.0);
  vec3 dz = vec3(0.0, 0.0, e);
  vec3 px0 = valueNoise3(p - dx);
  vec3 px1 = valueNoise3(p + dx);
  vec3 py0 = valueNoise3(p - dy);
  vec3 py1 = valueNoise3(p + dy);
  vec3 pz0 = valueNoise3(p - dz);
  vec3 pz1 = valueNoise3(p + dz);
  float x = py1.z - py0.z - pz1.y + pz0.y;
  float y = pz1.x - pz0.x - px1.z + px0.z;
  float z = px1.y - px0.y - py1.x + py0.x;
  return normalize(vec3(x, y, z) + vec3(0.0001));
}

// Quintic gradient noise. Integer hashing keeps the lattice stable across frames.
float cornerDot(ivec3 cell, vec3 delta) {
  uvec3 c = uvec3(cell);
  uint h = c.x * 1597334677u ^ c.y * 3812015801u ^ c.z * 2798796415u;
  h = (h ^ (h >> 16u)) * 2246822519u;
  h ^= h >> 13u;
  vec3 g = vec3(uvec3(h, h >> 8u, h >> 16u) & 255u) - 127.5;
  return dot(normalize(g), delta);
}

float perlin3(vec3 p) {
  ivec3 cell = ivec3(floor(p));
  vec3 d = fract(p);
  vec3 w = d*d*d*(d*(d*6.0 - 15.0) + 10.0);
  vec2 planes;
  for (int z = 0; z < 2; ++z) {
    ivec3 c = cell + ivec3(0, 0, z);
    vec3 f = d - vec3(0, 0, z);
    planes[z] = mix(
      mix(cornerDot(c, f), cornerDot(c + ivec3(1,0,0), f - vec3(1,0,0)), w.x),
      mix(cornerDot(c + ivec3(0,1,0), f - vec3(0,1,0)),
          cornerDot(c + ivec3(1,1,0), f - vec3(1,1,0)), w.x), w.y);
  }
  return mix(planes.x, planes.y, w.z);
}

// Evaluate the same folded shell at arbitrary times, including export seeks.
vec3 shellPosition(vec3 ray, float t, float shell) {
  float travel = t * u_speed;
  float front = 1.0 - exp(-travel * 1.35);
  float radius = front * u_spread * 1.09;
  // A thin equatorial band rolls back toward the origin at its two edges.
  float lag = pow(abs(ray.z) / 0.38, 3.0) * (0.38 + 0.52 * front)
    + 0.006 * a_seed0.z;
  vec3 q = ray * u_curlScale * (0.43 + 0.21 * front)
    + vec3(2.3 + shell * 3.7, 7.1 + shell * 1.9, u_curlEvolution + travel * u_curlSpeed * 0.42);
  float n = perlin3(q);
  vec3 fold = vec3(n, perlin3(q.yzx + n), perlin3(q.zxy - n));
  float detail = perlin3(q * 2.7 + fold * 2.6);
  vec3 pos = ray * (1.0 - lag + u_turbulence * (0.68*n + 0.12*detail))
    + fold * u_curlStrength * (0.31 + 0.72 * front);
  pos.z *= u_depth;
  return pos * radius;
}

// Persistent single-shell surface that stays continuously visible while
// evolving smoothly along a closed circular trajectory in 3D Perlin noise space.
vec3 persistentPosition(vec3 ray, float phaseAngle) {
  float motionScale = min(1.0, u_speed * 2.0);
  float breath = 0.86 + 0.06 * motionScale * sin(phaseAngle);
  float radius = breath * u_spread * 1.06;
  float lag = pow(abs(ray.z) / 0.38, 3.0) * (0.38 + 0.52 * breath)
    + 0.006 * a_seed0.z;
  float loopRadius = u_lifeCycle * u_speed * max(u_curlSpeed, 0.25) * 0.22;
  vec3 loopOffset = vec3(
    cos(phaseAngle) * loopRadius,
    sin(phaseAngle) * loopRadius,
    u_curlEvolution + 0.25 * sin(phaseAngle) * loopRadius
  );
  vec3 q = ray * u_curlScale * (0.43 + 0.21 * breath)
    + vec3(2.3, 7.1, 0.0) + loopOffset;
  float n = perlin3(q);
  vec3 fold = vec3(n, perlin3(q.yzx + n), perlin3(q.zxy - n));
  float detail = perlin3(q * 2.7 + fold * 2.6);
  vec3 pos = ray * (1.0 - lag + u_turbulence * (0.68 * n + 0.12 * detail))
    + fold * u_curlStrength * (0.31 + 0.72 * breath);
  pos.z *= u_depth;
  return pos * radius;
}

void perlinPersistent() {
  float cycle = max(u_lifeCycle, 0.001);
  float phaseAngle = 2.0 * PI * fract(u_time / cycle + u_direction / (2.0 * PI));
  uint sampleIdx = uint(gl_InstanceID);
  float shellCount = max(1.0, u_particleCount);
  float u = clamp((float(sampleIdx) + 0.5) / shellCount, 0.0, 1.0);
  float jitter = 0.45 * sqrt(4.775 / shellCount);
  float z = clamp((1.0 - 2.0 * u) * 0.38 + (a_seed1.y - 0.5) * jitter, -0.38, 0.38);
  float angle = float((sampleIdx * 1640531527u) >> 8u) * (2.0 * PI / 16777216.0)
    + (a_seed1.z - 0.5) * jitter;
  vec3 ray = vec3(vec2(cos(angle), sin(angle)) * sqrt(max(0.0, 1.0 - z * z)), z);
  vec3 pos = persistentPosition(ray, phaseAngle);
  // Differentiate along the periodic noise trajectory before projection.
  float dt = 0.005;
  float nextAngle = phaseAngle + (2.0 * PI * dt / cycle);
  float speed = length(persistentPosition(ray, nextAngle) - pos) / dt;
  float perspective = 1.0 / max(0.45, 1.0 + pos.z * 0.52);
  float unit = min(u_fullResolution.x, u_fullResolution.y);
  vec2 center = u_emitterPoint * u_fullResolution + pos.xy * unit * perspective;
  float size = max(0.85, u_size * 1.05 * unit / 620.0 * perspective * mix(0.82, 1.18, a_seed0.w));
  vec2 pixel = center + a_corner * size - u_tileOffset;
  gl_Position = vec4(pixel / u_resolution * 2.0 - 1.0, 0.0, 1.0);
  v_corner = a_corner;
  v_alpha = u_opacity * 0.15 * clamp(perspective, 0.45, 1.3);
  float maxExtent = max(u_spread * 1.25, 0.001);
  v_life = clamp(length(pos) / maxExtent, 0.0, 1.0);
  v_spark = clamp(speed * 1.9, 0.0, 1.0);
  v_sourceUv = vec2(0.0);
  v_depth = 0.0;
  v_colorJitter = 0.0;
}

void perlinBurst() {
  if (u_perlinMode == 1) {
    perlinPersistent();
    return;
  }
  float cycle = max(u_lifeCycle, 0.001);
  // Interleave two isotropic Fibonacci shells in the same instance buffer.
  // Each wraps at zero opacity while the other is fully visible, and both
  // return to their exact initial states after one full cycle.
  int shellIdx = gl_InstanceID & 1;
  uint sampleIdx = uint(gl_InstanceID >> 1);
  float shell = float(shellIdx);
  float shellCount = max(1.0, floor(max(u_particleCount, 2.0) * 0.5));
  float t = cycle * fract(u_time / cycle + u_direction / (2.0 * PI) + shell * 0.5);
  float age = t / cycle;
  float u = clamp((float(sampleIdx) + 0.5) / shellCount, 0.0, 1.0);
  // Golden-angle Fibonacci band gives isotropic blue-noise-like spacing on the
  // equatorial strip, eliminating random clumping and stipple holes.
  float jitter = 0.45 * sqrt(4.775 / shellCount);
  float z = clamp((1.0 - 2.0 * u) * 0.38 + (a_seed1.y - 0.5) * jitter, -0.38, 0.38);
  float angle = float((sampleIdx * 1640531527u) >> 8u) * (2.0 * PI / 16777216.0)
    + shell * 1.6180339887 + (a_seed1.z - 0.5) * jitter;
  vec3 ray = vec3(vec2(cos(angle), sin(angle)) * sqrt(max(0.0, 1.0 - z * z)), z);
  vec3 pos = shellPosition(ray, t, shell);
  // Differentiate before projection and before wrapping the cycle.
  float speed = length(shellPosition(ray, t + 0.005, shell) - pos) / 0.005;
  float perspective = 1.0 / max(0.45, 1.0 + pos.z * 0.52);
  float unit = min(u_fullResolution.x, u_fullResolution.y);
  vec2 center = u_emitterPoint * u_fullResolution + pos.xy * unit * perspective;
  float front = 1.0 - exp(-t * u_speed * 1.35);
  // Keep particle footprints compact so 3D folds stay crisp and in focus while
  // the isotropic Fibonacci density merges neighboring splats smoothly.
  float footprint = mix(0.68, 1.15, front);
  float size = max(0.85, u_size * footprint * unit / 620.0 * perspective * mix(0.82, 1.18, a_seed0.w));
  vec2 pixel = center + a_corner * size - u_tileOffset;
  gl_Position = vec4(pixel / u_resolution * 2.0 - 1.0, 0.0, 1.0);
  v_corner = a_corner;
  float fadeIn = smoothstep(0.0, 0.22, age);
  float fadeOut = 1.0 - smoothstep(0.62, 1.0, age);
  float densityScale = mix(0.28, 0.88, front);
  v_alpha = u_opacity * 0.24 * densityScale * fadeIn * fadeOut * clamp(perspective, 0.45, 1.3);
  v_life = age;
  v_spark = clamp(speed * 2.4, 0.0, 1.0);
  v_sourceUv = vec2(0.0);
  v_depth = 0.0;
  v_colorJitter = 0.0;
}

void main() {
  if (u_emitterType == 4) {
    perlinBurst();
    return;
  }
  vec2 ab = u_gradAnchor1 - u_gradAnchor0;
  float abLen = max(length(ab), 0.001);
  vec2 axis = ab / abLen;
  vec2 normal = vec2(-axis.y, axis.x);
  vec2 emitterCenter = (u_gradAnchor0 + u_gradAnchor1) * 0.5;
  float dirJitter = (a_seed1.y - 0.5) * u_spread * PI * 2.0;
  float angle = u_direction + dirJitter;
  float speed = u_speed * mix(0.18, 1.35, a_seed1.x);
  float phase = a_seed0.z * PI * 2.0;
  float randomizedLifeCycle = max(u_lifeCycle, 0.001) * mix(1.0, mix(0.35, 2.35, a_seed1.w), clamp(u_lifeRandom, 0.0, 1.0));
  float ageSeconds = mod(u_time + a_seed0.z * randomizedLifeCycle, randomizedLifeCycle);
  float life = clamp(ageSeconds / randomizedLifeCycle, 0.0, 1.0);
  float lineT = a_seed0.x;
  float lineOffset = (a_seed0.y - 0.5) * u_spread;
  vec2 burstDir = vec2(cos(phase), sin(phase));
  float burstRadius = sqrt(a_seed0.x) * mix(0.015, 0.28, clamp(u_spread, 0.0, 1.0));
  vec2 lineUv = mix(u_gradAnchor0, u_gradAnchor1, lineT) + normal * lineOffset * 0.22;
  vec2 burstUv = emitterCenter + burstDir * burstRadius;
  vec2 pointUv = u_emitterPoint;
  vec2 sourceUv = a_seed0.xy;
  if (u_emitterType == 1) {
    sourceUv = lineUv;
  } else if (u_emitterType == 2) {
    sourceUv = burstUv;
  } else if (u_emitterType == 3) {
    sourceUv = pointUv;
  }
  sourceUv = clamp(sourceUv, vec2(0.0), vec2(1.0));
  vec2 centered = sourceUv - vec2(0.5);
  float radial = length(centered);
  vec2 fieldFlowDir = vec2(cos(angle), sin(angle));
  vec2 pointFlowDir = normalize(mix(fieldFlowDir, burstDir, clamp(u_spread, 0.0, 1.0)) + vec2(0.0001));
  vec2 flowDir = u_emitterType == 1 ? axis : u_emitterType == 3 ? pointFlowDir : fieldFlowDir;

  vec3 p = vec3(centered * max(u_curlScale, 0.001), a_seed1.w * 2.0 - 1.0);
  float curlTime = ageSeconds * u_curlSpeed + u_curlEvolution;
  vec3 curl = curlField(p + vec3(curlTime * 0.09 * speed, -curlTime * 0.07 * speed, curlTime * 0.11 * speed + phase));
  float burst = (1.0 - exp(-ageSeconds * 0.45 * max(u_speed, 0.001))) * u_spread;
  vec3 world = vec3(centered, 0.0);
  float radialWeight = pow(clamp(1.0 - radial * 1.41421356, 0.0, 1.0), max(u_radialFalloff, 0.001));
  vec2 radialDir = radial > 0.0001 ? centered / radial : vec2(cos(phase), sin(phase));
  world += curl * burst * u_curlStrength * (0.18 + u_turbulence * 0.62) * mix(0.25, 1.4, a_seed1.x);
  world.xy += radialDir * u_radialForce * burst * mix(0.25, 1.35, radialWeight + a_seed1.y * 0.35);
  world.xy += flowDir * ageSeconds * speed * 0.055;
  world.xy += centered * burst * mix(0.15, 1.15, radial + a_seed1.z);
  if (u_emitterType == 2) {
    world.xy += radialDir * life * speed * u_spread * 0.18;
  } else if (u_emitterType == 3) {
    world.xy += pointFlowDir * ageSeconds * speed * 0.16;
    world.xy += burstDir * life * speed * u_spread * 0.08;
    world.z += sin(life * PI + phase) * u_depth * 0.25;
  }
  world.z += sin(ageSeconds * mix(0.55, 1.8, a_seed1.z) + phase) * u_turbulence * 0.28 * u_depth;
  world.z += ((a_seed1.w - 0.5) * u_spread * 1.15 + curl.z * burst * 0.8) * u_depth;

  float perspective = 1.0 / max(1.0 + world.z * 0.7, 0.35);
  vec2 uv = world.xy * perspective + vec2(0.5);
  vec2 globalPx = uv * u_fullResolution;

  float twinkle = 0.65 + 0.35 * sin(u_time * mix(1.5, 5.5, a_seed1.z) + phase);
  float sizeJitter = mix(1.0, mix(0.25, 2.25, a_seed0.w), clamp(u_sizeRandomness, 0.0, 1.0));
  float lifeSize = mix(1.0, max(0.0, 1.0 - life), clamp(u_sizeOverLife, 0.0, 1.0));
  float size = u_size * sizeJitter * mix(0.65, 1.25, twinkle) * lifeSize * perspective;
  vec2 localPx = globalPx - u_tileOffset;
  vec2 posPx = localPx + a_corner * size;
  vec2 clip = (posPx / u_resolution) * 2.0 - 1.0;

  gl_Position = vec4(clip, 0.0, 1.0);
  v_corner = a_corner;
  v_sourceUv = sourceUv;
  float edgeMask = mix(1.0, smoothstep(1.35, 0.2, radial), clamp(u_edgeFade, 0.0, 1.0));
  float lifeFade = smoothstep(0.0, 0.06, life) * smoothstep(1.0, 0.86, life);
  v_alpha = u_opacity * mix(0.3, 1.0, a_seed1.x) * twinkle * edgeMask * lifeFade;
  v_spark = a_seed0.z;
  v_depth = clamp(world.z * 0.5 + 0.5, 0.0, 1.0);
  v_colorJitter = (a_seed1.w - 0.5) * u_colorVariance;
  v_life = life;
}
