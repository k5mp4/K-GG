// Grid spacing and dt are one cell and one tick. xy velocity, z dye, w pressure.
struct Controls {
  grid: vec4f, // side, tick, viscosity, diffusivity
  force: vec4f, // retention, speed, confinement, dye
  brush: vec4f, // cursor UV, impulse in grid cells
  settings: vec4f, // brush radius, automatic emitters, pointer down, demo
  dots: vec4f, // count, radius, inertia, coupling
  view: vec4f, // mode, output side, strength, standalone color display
  cycle: vec4f, // lifetime in simulation ticks, ramp mode, padding
}
@group(0) @binding(0) var<uniform> p: Controls;
@group(0) @binding(1) var<storage,read> src: array<vec4f>;
@group(0) @binding(2) var<storage,read_write> dst: array<vec4f>;
@group(0) @binding(3) var image: texture_storage_2d<rgba8unorm,write>;

const X = vec2i(1,0);
const Y = vec2i(0,1);
fn idx(q: vec2i) -> i32 {
  let n = i32(p.grid.x);
  let a = (q + n) % n;
  return a.y*n+a.x;
}
fn at(q: vec2i) -> vec4f { return src[idx(q)]; }
fn sampleField(q: vec2f) -> vec4f {
  let a = vec2i(floor(q));
  let f = fract(q);
  return mix(mix(at(a),at(a+X),f.x),mix(at(a+Y),at(a+X+Y),f.x),f.y);
}
fn curl(q: vec2i) -> f32 {
  return 0.5*(at(q+X).y-at(q-X).y-at(q+Y).x+at(q-Y).x);
}
fn sources(uv:vec2f) -> vec3f {
  let t = p.grid.y*0.025;
  let dir = vec2f(cos(t),sin(t));
  let offset = uv-0.5;
  let a = offset-dir*(0.22+0.08*sin(2*t));
  let b = offset+dir*(0.22+0.08*cos(3*t));
  let mouse = (uv-p.brush.xy)/p.settings.x;
  return vec3f(exp(-dot(a,a)*540)*p.settings.y,exp(-dot(b,b)*540)*p.settings.y,
               exp(-dot(mouse,mouse))*p.settings.z);
}
@compute @workgroup_size(8,8)
fn advect(@builtin(global_invocation_id) id: vec3u) {
  let q = vec2i(id.xy);
  let a = at(q);
  let back = sampleField(vec2f(q)-a.xy);
  let avg = (at(q-X)+at(q+X)+at(q-Y)+at(q+Y))*0.25;
  let g = vec2f(abs(curl(q+X))-abs(curl(q-X)),abs(curl(q+Y))-abs(curl(q-Y)));
  let vortex = vec2f(g.y,-g.x)*curl(q)/max(length(g),0.0001);
  let t = p.grid.y*0.045;
  let dir = vec2f(cos(t),sin(t));
  let delta = (vec2f(q)+0.5)/p.grid.x - 0.5 - 0.21*dir;
  let weight = exp(-dot(delta,delta)*850);
  var impulse = weight*p.force.y*vec2f(-dir.y,dir.x);
  var ink = weight;
  if(p.settings.w>0){
    let jets = sources((vec2f(q)+0.5)/p.grid.x);
    let angle = p.grid.y*0.025;
    let tangent = vec2f(-sin(angle),cos(angle));
    impulse = (jets.x-jets.y)*tangent*p.force.y + jets.z*p.brush.zw;
    ink = jets.x+jets.y+jets.z;
  }
  let v = mix(back.xy,avg.xy,p.grid.z)*0.994 + p.force.z*vortex + impulse;
  let dye = mix(back.z,avg.z,p.grid.w)*p.force.x + ink*p.force.w;
  dst[idx(q)] = vec4f(clamp(v,vec2f(-8),vec2f(8)),min(dye,8),0);
}
// Backward divergence and forward gradient give the five-point Laplacian.
@compute @workgroup_size(8,8)
fn pressure(@builtin(global_invocation_id) id: vec3u) {
  let q = vec2i(id.xy);
  let a = at(q);
  let div = a.x-at(q-X).x + a.y-at(q-Y).y;
  let sum = at(q+X).w+at(q-X).w+at(q+Y).w+at(q-Y).w;
  dst[idx(q)] = vec4f(a.xyz,(sum-div)*0.25);
}
@compute @workgroup_size(8,8)
fn project(@builtin(global_invocation_id) id: vec3u) {
  let q = vec2i(id.xy);
  let a = at(q);
  let v = a.xy - (vec2f(at(q+X).w,at(q+Y).w)-a.w);
  dst[idx(q)] = vec4f(v,a.zw);
  let hue = vec3f(0.5)+0.5*cos(vec3f(0,2,4)+a.z*2+length(v));
  textureStore(image,q,vec4f(vec3f(0.04,0.025,0.1)+hue*(1-exp(-a.z*3)),1));
}
