struct Params {
  frame: vec4f, // width, height, seconds, seed
  mixFactors: vec4f,
  colors: array<vec4f, 4>,
}
@group(0) @binding(0) var<uniform> p: Params;
@group(0) @binding(1) var base: texture_2d<f32>;
@group(0) @binding(2) var history: texture_2d<f32>;

@vertex fn triangle(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  return vec4f(f32(i & 1u)*4-1, f32(i >> 1u)*4-1, 0, 1);
}
fn uv(pos: vec4f) -> vec2f {
  let q = pos.xy / p.frame.xy;
  return vec2f(q.x, 1-q.y);
}
@fragment fn gradient(@builtin(position) pos: vec4f) -> @location(0) vec4f {
  let q = uv(pos);
  var w: vec4f;
  for(var i=0u; i<4u; i++){
    let d = q - vec2f(f32(i&1u), f32(i>>1u));
    w[i] = 1 / max(dot(d,d), 0.0001);
  }
  let t = clamp((w.y*(1./3.) + w.z*(2./3.) + w.w) / dot(w,vec4f(1)) * 3, 0, 3);
  let k = min(u32(t),2u);
  return mix(p.colors[k],p.colors[k+1u],t-f32(k));
}
fn randDW(n: vec2f) -> f32 {
  return fract(sin(dot(n,vec2f(12.9898,4.1414))) * 43758.5453);
}
fn valueNoiseDW(q: vec2f) -> f32 {
  let i = floor(q);
  let f = fract(q);
  let u = f*f*(3-2*f);
  return mix(mix(randDW(i),randDW(i+vec2f(1,0)),u.x),
             mix(randDW(i+vec2f(0,1)),randDW(i+vec2f(1)),u.x),u.y);
}
@fragment fn composite(@builtin(position) pos: vec4f) -> @location(0) vec4f {
  let xy = vec2i(pos.xy);
  let n = valueNoiseDW(uv(pos)*12+p.frame.zw)-0.5;
  let rgb = textureLoad(base,xy,0).rgb + vec3f(n*p.mixFactors.x);
  return vec4f(mix(rgb,textureLoad(history,xy,0).rgb,p.mixFactors.y),1);
}
