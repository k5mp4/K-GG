import type { WebGLContext } from './webgl';

type PassResources = {
  texture: WebGLTexture;
  framebuffer: WebGLFramebuffer;
  width: number;
  height: number;
};

const passes = new WeakMap<WebGLContext, PassResources>();

/** Reads the finished canvas, bottom row first. `target` holds width × height × 4 bytes. */
export function readCanvasPixels(ctx: WebGLContext, target: Uint8Array): void {
  const { gl } = ctx;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, target);
}

/** Keeps `pixels` as the picture `drawAeResult` copies to the canvas. */
export function uploadAeResult(ctx: WebGLContext, pixels: Uint8Array, width: number, height: number): void {
  const { gl } = ctx;
  let pass = passes.get(ctx);
  if (pass && (pass.width !== width || pass.height !== height)) {
    releaseAeEffectsPass(ctx);
    pass = undefined;
  }
  gl.activeTexture(gl.TEXTURE0);
  if (!pass) {
    pass = { texture: gl.createTexture(), framebuffer: gl.createFramebuffer(), width, height };
    passes.set(ctx, pass);
    gl.bindTexture(gl.TEXTURE_2D, pass.texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, width, height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, pass.framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, pass.texture, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  gl.bindTexture(gl.TEXTURE_2D, pass.texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  gl.bindTexture(gl.TEXTURE_2D, null);
}

/** Replaces the canvas with the last result. False when there is none for this canvas size. */
export function drawAeResult(ctx: WebGLContext): boolean {
  const pass = passes.get(ctx);
  const { gl } = ctx;
  const { drawingBufferWidth: width, drawingBufferHeight: height } = gl;
  if (!pass || pass.width !== width || pass.height !== height) return false;
  gl.disable(gl.SCISSOR_TEST);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, pass.framebuffer);
  gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
  gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return true;
}

export function releaseAeEffectsPass(ctx: WebGLContext): void {
  const pass = passes.get(ctx);
  if (!pass) return;
  passes.delete(ctx);
  ctx.gl.deleteFramebuffer(pass.framebuffer);
  ctx.gl.deleteTexture(pass.texture);
}
