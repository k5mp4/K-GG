export function reference(canvas, sources) {
  const gl = canvas.getContext('webgl2', { antialias: false })
  if (!gl) throw Error('WebGL2 unavailable')
  const debug = gl.getExtension('WEBGL_debug_renderer_info')
  const renderer = debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)
  const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2')
  const start = performance.now()
  const gradient = sources.gradient
    .split('} else if (u_gradientType == 2) {')[1]
    .split('} else if')[0]
  const noise = sources.noise.match(/float randDW[^]*?(?=float fbmDW)/)[0]
  const programs = [
    `const vec2 u_gradAnchor0=vec2(0),u_gradAnchor1=vec2(1,0),u_gradAnchor2=vec2(0,1),u_gradAnchor3=vec2(1);
     float field(vec2 uv){ ${gradient} }
     void main(){
       float t=clamp(field(gl_FragCoord.xy/frame.xy)*3.,0.,3.);
       int k=min(int(t),2);
       color=mix(colors[k],colors[k+1],t-float(k));
     }`,
    `${noise}
     uniform sampler2D base,history;
     void main(){
       ivec2 xy=ivec2(gl_FragCoord.xy);
       float n=valueNoiseDW(gl_FragCoord.xy/frame.xy*12.+frame.zw)-.5;
       vec3 rgb=texelFetch(base,xy,0).rgb+vec3(n*factors.x);
       color=vec4(mix(rgb,texelFetch(history,xy,0).rgb,factors.y),1.);
     }`,
  ].map((body) => {
    const program = gl.createProgram()
    for (const [type, code] of [
      [
        gl.VERTEX_SHADER,
        'void main(){gl_Position=vec4(float(gl_VertexID&1)*4.-1.,float(gl_VertexID>>1)*4.-1.,0.,1.);}',
      ],
      [
        gl.FRAGMENT_SHADER,
        'precision highp float; precision highp sampler2D; layout(std140) uniform Params{vec4 frame,factors,colors[4];}; out vec4 color;\n' +
          body,
      ],
    ]) {
      const shader = gl.createShader(type)
      gl.shaderSource(shader, '#version 300 es\n' + code)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
        throw Error(gl.getShaderInfoLog(shader))
      gl.attachShader(program, shader)
      gl.deleteShader(shader)
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw Error(gl.getProgramInfoLog(program))
    gl.useProgram(program)
    gl.uniform1i(gl.getUniformLocation(program, 'history'), 1)
    return program
  })
  const compile = performance.now() - start
  const buf = gl.createBuffer()
  gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, buf)
  gl.bufferData(gl.UNIFORM_BUFFER, 96, gl.DYNAMIC_DRAW)
  gl.disable(gl.DITHER)
  const { width: w, height: h } = canvas
  const targets = Array.from({ length: 3 }, () => {
    const tex = gl.createTexture(),
      fb = gl.createFramebuffer()
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h)
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      tex,
      0,
    )
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
      throw Error('FBO')
    gl.clear(gl.COLOR_BUFFER_BIT)
    return { tex, fb }
  })
  let last = 1
  return {
    info: { renderer, compile, timer: !!timer },
    draw(data, measure) {
      const q = measure && timer && gl.createQuery()
      if (q) gl.beginQuery(timer.TIME_ELAPSED_EXT, q)
      gl.bufferSubData(gl.UNIFORM_BUFFER, 0, data)
      gl.useProgram(programs[0])
      gl.bindFramebuffer(gl.FRAMEBUFFER, targets[0].fb)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.useProgram(programs[1])
      for (const i of [0, 1]) {
        gl.activeTexture(gl.TEXTURE0 + i)
        gl.bindTexture(gl.TEXTURE_2D, targets[i ? last : 0].tex)
      }
      last = 3 - last
      gl.bindFramebuffer(gl.FRAMEBUFFER, targets[last].fb)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      if (q) gl.endQuery(timer.TIME_ELAPSED_EXT)
      return q
    },
    async sync(q) {
      const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
      gl.flush()
      while (true) {
        const state = gl.clientWaitSync(f, 0, 0)
        if (state === gl.WAIT_FAILED) throw Error('GL fence')
        if (state !== gl.TIMEOUT_EXPIRED) break
        await new Promise((resolve) => setTimeout(resolve, 0))
      }
      gl.deleteSync(f)
      if (gl.getError()) throw Error('GL error')
      if (!q) return null
      const ms =
        gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE) &&
        !gl.getParameter(timer.GPU_DISJOINT_EXT)
          ? gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6
          : null
      gl.deleteQuery(q)
      return ms
    },
    upload(bytes) {
      gl.bindTexture(gl.TEXTURE_2D, targets[0].tex)
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        0,
        0,
        w,
        h,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        bytes,
      )
    },
    read() {
      const bytes = new Uint8Array(w * h * 4)
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, bytes)
      return bytes
    },
    present() {
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null)
      gl.blitFramebuffer(
        0,
        0,
        w,
        h,
        0,
        0,
        w,
        h,
        gl.COLOR_BUFFER_BIT,
        gl.NEAREST,
      )
    },
    dispose() {
      for (const { tex, fb } of targets) {
        gl.deleteTexture(tex)
        gl.deleteFramebuffer(fb)
      }
      programs.forEach((p) => gl.deleteProgram(p))
      gl.deleteBuffer(buf)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}
