/** Value shown next to a canvas handle while it is dragged. */
export function HandleLabel({ x, y, zoom = 1, text }: { x: number; y: number; zoom?: number; text: string }) {
  return (
    <text
      className="gradient-handle-label"
      x={x}
      y={y}
      fontSize={12 / zoom}
      strokeWidth={4 / zoom}
      textAnchor="middle"
      dominantBaseline="middle"
    >
      {text}
    </text>
  );
}
