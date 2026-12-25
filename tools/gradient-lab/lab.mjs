// Interactive comparison and measurement. See docs/development/gradient-interpolation.md.
import {
  fourAt, fourBase, fourCandidates, fourScenes, frameChange, largestStep, meshAt, meshCandidates, meshScenes,
} from './fields.mjs';
import { createColorFieldRenderer } from '/src/lib/colorFieldRenderer.ts';
import { editMeshPoints } from '/src/lib/gradientLayout.ts';
import { point } from '/src/lib/freeform.ts';

const VIEW = 256;
const SVG = 'http://www.w3.org/2000/svg';

function draw(canvas, field, size) {
  canvas.width = canvas.height = size;
  const image = new ImageData(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const from = ((size - 1 - y) * size + x) * 3, to = (y * size + x) * 4;
    for (let k = 0; k < 3; k++) image.data[to + k] = field[from + k];
    image.data[to + 3] = 255;
  }
  canvas.getContext('2d').putImageData(image, 0, 0);
}

/** One row of candidates that share a draggable state. */
function board(id, candidates, scenes, make, handles, move) {
  const root = document.getElementById(id);
  const bar = document.getElementById(`${id}-bar`);
  const views = Object.entries(candidates).map(([name, run]) => {
    const figure = document.createElement('figure');
    figure.innerHTML = `<div><canvas></canvas><svg width="${VIEW}" height="${VIEW}"></svg></div><figcaption></figcaption>`;
    root.append(figure);
    return { name, run, canvas: figure.querySelector('canvas'), svg: figure.querySelector('svg'), caption: figure.querySelector('figcaption') };
  });
  let state;
  let queued = false;
  const render = () => {
    queued = false;
    for (const view of views) {
      const started = performance.now();
      const field = view.run(state, VIEW);
      const ms = performance.now() - started;
      draw(view.canvas, field, VIEW);
      view.caption.textContent = `${view.name} — 段差 ${largestStep(field, VIEW).toFixed(0)}・CPU ${ms.toFixed(0)} ms`;
      const { points, path } = handles(state);
      if (view.svg.childElementCount !== points.length + 1) {
        view.svg.replaceChildren(document.createElementNS(SVG, 'path'), ...points.map((_, i) => {
          const circle = document.createElementNS(SVG, 'circle');
          circle.setAttribute('r', '6');
          circle.addEventListener('pointerdown', event => circle.setPointerCapture(event.pointerId));
          circle.addEventListener('pointermove', event => {
            if (!circle.hasPointerCapture(event.pointerId)) return;
            const box = view.svg.getBoundingClientRect();
            state = move(state, i, [(event.clientX - box.left) / VIEW, 1 - (event.clientY - box.top) / VIEW]);
            if (!queued) { queued = true; requestAnimationFrame(render); }
          });
          return circle;
        }));
      }
      view.svg.firstChild.setAttribute('d', path ?? '');
      points.forEach((p, i) => {
        view.svg.children[i + 1].setAttribute('cx', p[0] * VIEW);
        view.svg.children[i + 1].setAttribute('cy', (1 - p[1]) * VIEW);
      });
    }
  };
  const show = scene => {
    state = make(scene);
    for (const button of bar.children) button.setAttribute('aria-pressed', button.textContent === scene);
    render();
  };
  for (const scene of Object.keys(scenes)) {
    const button = document.createElement('button');
    button.textContent = scene;
    button.onclick = () => show(scene);
    bar.append(button);
  }
  return show;
}

const showMesh = board('mesh', meshCandidates, meshScenes, meshAt,
  mesh => ({ points: mesh.points }),
  (mesh, i, p) => editMeshPoints(mesh, mesh.points.map((q, j) => (i === j ? p : q))));

const at = p => `${p[0] * VIEW} ${(1 - p[1]) * VIEW}`;
const showFour = board('four', fourCandidates, fourScenes, fourAt,
  ({ points, curve }) => ({
    points: [...points, ...curve.points],
    path: `M ${at(curve.points[0])} C ${curve.points.slice(1).map(at).join(', ')}`,
  }),
  (state, i, p) => (i < 4
    ? { ...state, points: state.points.map((q, j) => (i === j ? p : q)) }
    : { ...state, curve: { ...state.curve, points: state.curve.points.map((q, j) => (i - 4 === j ? p : q)) } }));

const quantile = (values, q) => [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor(values.length * q))];
const pause = () => new Promise(resolve => setTimeout(resolve));

/** Quality at two resolutions, and the largest change in one step of a drag. */
async function quality(candidates, scenes, make) {
  const rows = [];
  for (const scene of Object.keys(scenes)) for (const [name, run] of Object.entries(candidates)) {
    const state = make(scene);
    const row = { scene, name, step128: largestStep(run(state, 128), 128), step512: largestStep(run(state, 512), 512) };
    if (scene !== '基準') {
      const changes = [];
      let previous = null;
      for (let i = 0; i <= 60; i++) {
        const next = run(make(scene, i / 60), 64);
        if (previous) changes.push(frameChange(previous, next));
        previous = next;
      }
      row.dragMedian = quantile(changes, 0.5);
      row.dragMax = Math.max(...changes);
    }
    rows.push(row);
    await pause();
  }
  return rows;
}

/** CPU submit time and time until the GPU has finished, for a new shape on every frame. */
async function speed() {
  const gl = document.createElement('canvas').getContext('webgl2');
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = createColorFieldRenderer(gl);
  if (!renderer) return { error: 'half-float render targets unavailable' };
  const read = gl.createFramebuffer();
  const pixel = new Float32Array(4);
  const measure = async run => {
    const submit = [], done = [];
    for (let i = 0; i < 70; i++) {
      const started = performance.now();
      run(i);
      submit.push(performance.now() - started);
      gl.bindFramebuffer(gl.FRAMEBUFFER, read);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, renderer.texture, 0);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, pixel);
      done.push(performance.now() - started);
      await pause();
    }
    // The first frames compile programs and allocate textures.
    return { submit: quantile(submit.slice(10), 0.5), done: quantile(done.slice(10), 0.5), p95: quantile(done.slice(10), 0.95) };
  };
  const { curve } = fourBase;
  const points = fourBase.points.map(([x, y], i) => ({ ...point(x, y, ['#ff4b6e', '#ffc24b', '#1d2a78', '#2fc6b0'][i]), radius: 1 }));
  const classic = [];
  for (let i = 0; i < 20; i++) {
    const mesh = meshAt('中心を大きく移動', i / 20);
    const started = performance.now();
    meshCandidates['現行 Coons'](mesh, 256);
    classic.push(performance.now() - started);
  }
  const result = {
    gpu: gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER),
    smoothMesh1024: await measure(i => renderer.renderMesh(meshAt('中心を大きく移動', i / 70), null, '')),
    boundary1024x1: await measure(i => renderer.renderFreeform(points, [{ ...curve, strength: 1 - i / 100 }], 1024, 1024)),
    boundary1024x3: await measure(i => renderer.renderFreeform(points, [curve, curve, { ...curve, strength: 1 - i / 100 }], 1024, 1024)),
    classicCoons256Cpu: { done: quantile(classic, 0.5), p95: quantile(classic, 0.95) },
  };
  renderer.dispose();
  return result;
}

async function measure() {
  return {
    speed: await speed(),
    mesh: await quality(meshCandidates, meshScenes, meshAt),
    four: await quality(fourCandidates, fourScenes, fourAt),
  };
}

document.getElementById('run').onclick = async event => {
  event.target.disabled = true;
  document.getElementById('result').textContent = JSON.stringify(await measure(), null, 2);
  event.target.disabled = false;
};
showMesh('中心を大きく移動');
showFour('基準');
window.gradientLab = { showMesh, showFour, measure, meshScenes: Object.keys(meshScenes), fourScenes: Object.keys(fourScenes) };
