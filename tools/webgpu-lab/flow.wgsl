struct Params {
  frame: vec4f, // width, height, phase, particle count
  path: vec4f, // scale, strength, speed, seed
  shape: vec4f, // width, stretch, size, density
  color: vec4f, // particle opacity, retention, contrast, flow opacity
  display: vec4f, // view, warp strength, reset
}
struct Particle { centerAxis: vec4f, extentDepth: vec4f }
@group(0) @binding(0) var<uniform> p: Params;
@group(0) @binding(1) var vectors: texture_3d<f32>;
@group(0) @binding(2) var wrap: sampler;
@group(0) @binding(3) var<storage,read_write> outputParticles: array<Particle>;
@group(0) @binding(4) var<storage,read> particles: array<Particle>;
@group(0) @binding(5) var density: texture_2d<f32>;
@group(0) @binding(6) var previous: texture_2d<f32>;
@group(0) @binding(7) var ramp: texture_2d<f32>;
@group(0) @binding(8) var linearClamp: sampler;

fn field(point:vec3f) -> vec3f {
  return textureSampleLevel(vectors,wrap,point*p.path.x*0.135,0).xyz;
}
fn direction(point:vec3f, ray:vec3f) -> vec3f {
  let v = field(point+ray*0.72);
  let lateral = normalize(v-ray*dot(ray,v)+vec3f(0.0001));
  return normalize(ray*0.62+lateral*clamp(0.42+p.path.y*0.85,0.35,1.45));
}
fn project(point:vec3f) -> vec2f {
  return point.xy * vec2f(1.8,1.35) * (1.85*3.2)/(32-point.z)
       * vec2f(p.frame.y/p.frame.x,1);
}
@compute @workgroup_size(64)
fn integrate(@builtin(global_invocation_id) id:vec3u) {
  if(f32(id.x)>=p.frame.w){return;}
  let line = f32(id.x/64u);
  let z = 2*(line+0.5)/ceil(p.frame.w/64)-1;
  let angle = 6.2831853*fract(line*0.61803399+p.path.w*0.037);
  let ray = vec3f(vec2f(cos(angle),sin(angle))*sqrt(max(0,1-z*z)),z);
  let age = fract((f32(id.x%64u)+0.5)/64+p.frame.z);
  let stride = age*(0.8+9.6*p.path.z+0.32*p.shape.y)/7;
  var point = ray*0.035;
  for(var i=0;i<7;i++){point += direction(point,ray)*stride;}
  let center = project(point);
  let ahead = project(point+0.045*direction(point,ray));
  let axis = normalize((ahead-center)*p.frame.xy+vec2f(0.00001));
  let depth = 32-point.z;
  let radius = p.shape.x*p.shape.z*clamp(32/depth,0.32,1.8);
  let extent = max(vec2f(1.2,0.75),radius*vec2f(1+1.6*p.shape.y,0.62));
  outputParticles[id.x] = Particle(vec4f(center,axis),vec4f(extent,depth/64,0));
}

struct Splat {
  @builtin(position) pos:vec4f,
  @location(0) local:vec2f,
  @location(1) depth:f32,
}
@vertex fn sprite(@builtin(instance_index) i:u32,@builtin(vertex_index) j:u32) -> Splat {
  let a = particles[i];
  let corner = vec2f(f32(j&1u),f32(j>>1u))*2-1;
  let axis = a.centerAxis.zw;
  let offset = mat2x2f(axis,vec2f(-axis.y,axis.x))*(corner*a.extentDepth.xy);
  return Splat(vec4f(a.centerAxis.xy+offset*2/p.frame.xy,0,1),corner,a.extentDepth.z);
}
@fragment fn splat(s:Splat) -> @location(0) vec4f {
  let feather = 1-smoothstep(vec2f(0.82),vec2f(1),abs(s.local));
  let weight = feather.x*feather.y*exp(-3.5*s.local.y*s.local.y)*mix(1.18,0.58,s.depth);
  return vec4f(weight*p.shape.w*p.color.x*0.008,0,0,0);
}

@vertex fn triangle(@builtin(vertex_index) i:u32) -> @builtin(position) vec4f {
  return vec4f(f32(i&1u)*4-1,f32(i>>1u)*4-1,0,1);
}
struct Frame { @location(0) trail:vec4f, @location(1) rgba:vec4f }
@fragment fn composite(@builtin(position) pos:vec4f) -> Frame {
  let uv = pos.xy/p.frame.xy;
  var sum = 0.0;
  for(var y=-2;y<=2;y++){
    for(var x=-2;x<=2;x++){
      let weights = array<f32,3>(6,4,1);
      let q = uv+vec2f(f32(x),f32(y))*1.5/p.frame.xy;
      sum += textureSampleLevel(density,linearClamp,q,0).r*weights[abs(x)]*weights[abs(y)];
    }
  }
  let old = textureLoad(previous,vec2i(pos.xy),0).r;
  let trail = mix(sum/256,old,p.color.y*(1-p.display.z));
  let d = 1-exp(-trail*6);
  let mask = pow(d,1/max(0.15,p.color.z));
  let tint = textureSampleLevel(ramp,linearClamp,vec2f(mask,0.5),0);
  let white = 1-exp(-vec3f(0.74,0.84,1)*trail*24);
  let rgb = mix(tint.rgb*mix(0.28,1,d),white,0.10+0.55*smoothstep(0.18,0.72,d));
  var result = vec4f(rgb,tint.a)*smoothstep(0.004,0.025,d)*p.color.w;
  // A second consumer traces a ramp backwards through the same volume.
  if(p.display.x>0.5){
    var q = (vec2f(uv.x,1-uv.y)-0.5)*vec2f(p.frame.x/p.frame.y,1);
    let v = field(vec3f(q,0));
    for(var i=0;i<10;i++){q -= field(vec3f(q,0)).xy*p.display.y*0.025;}
    let t = 0.5+0.5*sin(6.2831853*(q.x+q.y*0.5));
    result = textureSampleLevel(ramp,linearClamp,vec2f(t,0.5),0);
    if(p.display.x>1.5){result=vec4f(0.5+v*0.21,1);}
  }
  return Frame(vec4f(trail,0,0,1),result);
}
