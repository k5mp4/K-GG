export type Target = { x: number; y: number; index: number };

export function enclosedAnchors(targets: Target[], x: number, y: number, u: number, v: number, keep: number[]) {
  const hits = targets.filter(p => (p.x - x) * (p.x - u) <= 0 && (p.y - y) * (p.y - v) <= 0);
  return [...new Set([...keep, ...hits.map(p => p.index)])];
}
