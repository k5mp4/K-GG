import './gradientHandles.css';

// Shared visual tokens. Geometry and hit testing stay in the individual editors.
export const handleTheme = {
  radius: 6,
  armWidth: 2.5,
  tip: {
    width: 12,
    height: 12,
    borderRadius: '50%',
    background: '#fff',
    boxShadow: '0 1px 4px #0006',
    cursor: 'grab',
  },
};

export function pointStyle(selected: boolean, background: string) {
  const size = handleTheme.radius * 2;
  return {
    width: size,
    height: size,
    borderRadius: '50%',
    background,
    border: '2px solid white',
    boxShadow: selected ? '0 0 0 2px #6366ff, 0 1px 5px #0006' : '0 1px 4px #0006',
  };
}
