// Appended to fluid.wgsl. Coordinates are UV with Y down, velocity is cells/tick.
@group(0) @binding(4) var inkIn: texture_2d<f32>;
@group(0) @binding(5) var inkOut: texture_storage_2d<rgba16float,write>;
@group(0) @binding(6) var periodic: sampler;
@group(0) @binding(7) var<storage,read_write> state: array<vec4f>;
@group(0) @binding(8) var<storage,read> points: array<vec4f>;

fn dyeAt(uv:vec2f) -> vec3f {
  return textureSampleLevel(inkIn,periodic,uv,0).rgb;
}

@compute @workgroup_size(8,8)
fn transport(@builtin(global_invocation_id) id:vec3u) {
  let q = vec2i(id.xy);
  let uv = (vec2f(q)+0.5)/p.grid.x;
  let back = uv-at(q).xy/p.grid.x;
  let dx = vec2f(1,0)/p.grid.x;
  let dy = vec2f(0,1)/p.grid.x;
  let avg = (dyeAt(back+dx)+dyeAt(back-dx)+dyeAt(back+dy)+dyeAt(back-dy))*0.25;
  let old = mix(dyeAt(back),avg,p.grid.w)*p.force.x;
  if (p.view.w == 0) {
    // Track the rest UV relative to the cell, so a periodic seam never
    // interpolates absolute coordinates from opposite sides of the image.
    let offset = old.xy + (back - uv);
    textureStore(inkOut,q,vec4f(clamp(offset,vec2f(-0.35),vec2f(0.35)),0,1));
    return;
  }
  let jets = sources(uv);
  let brushColor = 0.5+0.5*cos(vec3f(0,2,4)+p.grid.y*0.025);
  let pulse = 0.5+0.5*cos(p.grid.y*0.12);
  let cool = mix(vec3f(0.12,0.015,1.1),vec3f(0.01,1.3,1.8),pulse);
  let warm = mix(vec3f(1.9,0.04,0.22),vec3f(1.6,0.56,0.035),1-pulse);
  let pigment = jets.x*cool+jets.y*warm+jets.z*brushColor*2;
  textureStore(inkOut,q,vec4f(min(old+pigment*p.force.w,vec3f(12)),1));
}

fn hash(i:u32) -> f32 {
  var x = i*747796405u+2891336453u;
  x = ((x>>((x>>28u)+4u))^x)*277803737u;
  return f32((x>>22u)^x)/4294967296.0;
}

// Both stages derive the same age and generation from the simulation tick.
// Offset the births to avoid respawning the entire cloud on the same frame.
fn lifetime(i:u32) -> u32 {
  return select(max(2u,u32(p.cycle.x)),240u+i%181u,p.view.w>0);
}
fn clockFor(i:u32,life:u32) -> u32 {
  return u32(p.grid.y)+u32(hash(i)*f32(life));
}
fn rampFor(i:u32) -> f32 {
  let life = lifetime(i);
  let tick = clockFor(i,life);
  let age = f32(tick%life)/f32(life-1u);
  let seed = i*2u + (tick/life)*31847u + 197531u;
  let start = hash(seed);
  if(p.cycle.y==1){return start;}
  if(p.cycle.y==2){return age;}
  return mix(start,hash(seed+1u),age);
}

// Each invocation only touches its own particle. The pressure pass has finished.
@compute @workgroup_size(128)
fn drift(@builtin(global_invocation_id) id:vec3u) {
  let i = id.x;
  if(f32(i)>=p.dots.x){return;}
  var s = state[i];
  // Stagger lifetimes so inertial tracers do not all collect in the same eddies.
  let frame = u32(p.grid.y);
  let life = lifetime(i);
  if(frame==0u || clockFor(i,life)%life==0u){
    let seed = 2u*i+frame*31847u;
    s = vec4f(hash(seed),hash(seed+1u),0,0);
  }
  let uv = s.xy;
  let flow = sampleField(uv*p.grid.x-0.5).xy;
  let t = p.grid.y*0.012;
  let q = 6.2831853*uv;
  // A divergence-free background current avoids collecting all tracers
  // in narrow sinks when the jets are quiet.
  let diagonal = 0.42*cos(3.0*(q.x+q.y)-t);
  let current = vec2f(sin(2*q.y+t)+diagonal,cos(2*q.x-t)-diagonal);
  let demoWind = vec2f(sin(2*q.y+t)+0.45*cos(3*q.x-t),
                       cos(2*q.x-t)+0.45*sin(3*q.y+t));
  let wind = select(current,demoWind,p.view.w>0);
  let delta = uv-p.brush.xy;
  let local = exp(-dot(delta,delta)/(4*p.settings.x*p.settings.x))*p.settings.z;
  let hand = local*(p.brush.zw + vec2f(-delta.y,delta.x)*20);
  let targetV = mix(wind*p.force.y+hand,flow,p.dots.w);
  let v = mix(targetV,s.zw,p.dots.z);
  state[i] = vec4f(fract(uv+v/p.grid.x),v);
}

@vertex fn screen(@builtin(vertex_index) i:u32)->@builtin(position) vec4f {
  return vec4f(f32(i&1u)*4-1,f32(i>>1u)*4-1,0,1);
}
@fragment fn background(@builtin(position) pos:vec4f)->@location(0) vec4f {
  let uv = pos.xy/p.view.y;
  let dye = dyeAt(uv);
  if (p.view.w == 0) {
    // Signed square root gives subpixel precision near rest. Byte 128
    // means exactly zero. B marks screen-position coloring.
    let shift = select(dye.xy,vec2f(0),p.view.x==1)*p.view.z;
    let packed = 128.0 + 127.0*sign(shift)*sqrt(abs(shift)/0.35);
    return vec4f(packed/255.0,select(0.0,1.0,p.cycle.y==0),1);
  }
  let exposure = select(select(1.65,0.52,p.view.x==2),0.0,p.view.x==1);
  let base = vec3f(0.012,0.019,0.045)*p.view.w;
  return vec4f((base+1-exp(-dye*exposure))*p.view.z,1);
}

struct Dot {
  @builtin(position) pos:vec4f,
  @location(0) corner:vec2f,
  @location(1) color:vec3f,
  @location(2) @interpolate(flat) ramp:f32,
}
@vertex fn particle(@builtin(instance_index) i:u32,@builtin(vertex_index) j:u32)->Dot {
  let s = points[i];
  let speed = min(length(s.zw),5);
  let axis = select(vec2f(1,0),s.zw/max(length(s.zw),0.0001),speed>0.0001);
  let side = vec2f(-axis.y,axis.x);
  let corner = vec2f(f32(j&1u),f32(j>>1u))*2-1;
  let brightness = hash(i+85237u);
  let radius = p.dots.y*(0.55+brightness*0.85);
  // Lengthen fast tracers along their velocity to make direction readable.
  let stretch = select(0.85,1.55,p.view.w==0);
  let offset = (axis*corner.x*(1+speed*stretch)+side*corner.y)*radius;
  let clip = (s.xy+offset/p.view.y)*2-1;
  let cold = mix(vec3f(0.12,0.37,0.85),vec3f(0.25,1,0.95),brightness);
  let color = mix(cold,vec3f(1,0.49,0.15),smoothstep(0.4,2.5,speed));
  return Dot(vec4f(clip.x,-clip.y,0,1),corner,color*(0.28+0.6*brightness+0.27*speed),rampFor(i));
}
@fragment fn glowing(dotIn:Dot)->@location(0) vec4f {
  let fade = 1-smoothstep(0.05,1.0,dot(dotIn.corner,dotIn.corner));
  if (p.view.w == 0) {
    let tail = smoothstep(-1.0,0.4,dotIn.corner.x);
    // Keep the center opaque so it can reproduce the exact ramp color.
    let coverage = smoothstep(0.0,0.72,fade*(0.5+0.5*tail));
    // Premultiply the ramp coordinate so soft edges keep their color.
    return vec4f(dotIn.ramp*coverage,coverage,coverage*p.view.z,coverage);
  }
  return vec4f(dotIn.color*fade*p.view.z,0);
}
