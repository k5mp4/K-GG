import { expect, it } from 'vitest';
import { normalizeMeshGradientConfig } from '../types/gradient';
import { evaluateMeshCell } from './meshGradientField';
import { subdivideMesh } from './subdivideMesh';

it('preserves curved patches on both sides of an internal edge', () => {
  const mesh = normalizeMeshGradientConfig({rows:2, columns:3});
  mesh.edgeHandles.vertical[0][1][0] = [.8,.25];
  mesh.edgeHandles.horizontal[1][0][1] = [.3,.6];
  const next = subdivideMesh(mesh);
  expect([next.rows,next.columns]).toEqual([3,5]);
  for (let r=0;r<2;r++) for(let c=0;c<4;c++){
    const old = evaluateMeshCell(mesh,0,Math.floor(c/2),(c%2+.38)/2,(r+.73)/2);
    const p = evaluateMeshCell(next,r,c,.38,.73);
    expect(p[0]).toBeCloseTo(old[0],9);
    expect(p[1]).toBeCloseTo(old[1],9);
  }
});

it('averages direct colors and respects grid limits',()=>{
  const mesh=normalizeMeshGradientConfig({colorMode:'direct',pointColors:['#000000','#ff0000','#00ff00','#0000ff']});
  expect(subdivideMesh(mesh).pointColors?.[4]).toBe('#404040');
  const full=normalizeMeshGradientConfig({rows:5,columns:2});
  expect(subdivideMesh(full)).toBe(full);
});
