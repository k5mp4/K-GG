// Periodic curl in a unit cube, +Y up. No component depends on its own axis.
@group(0) @binding(0) var<uniform> clock: vec4f; // phase, seed, reserved
@group(0) @binding(1) var volume: texture_storage_3d<rgba16float,write>;

@compute @workgroup_size(4,4,4)
fn generate(@builtin(global_invocation_id) id: vec3u) {
  let tau = 6.28318530718;
  let p = ((vec3f(id)+0.5)/vec3f(textureDimensions(volume))
          + fract(clock.y*vec3f(0.037,0.053,0.071))) * tau;
  let t = tau*clock.x;
  let v = sin(p.yzx + vec3f(t,-t,t)) - cos(p.zxy - vec3f(t,t,-t))
        + 0.35*sin(2*p.zxy + p.yzx - t);
  textureStore(volume,vec3i(id),vec4f(v,1));
}
