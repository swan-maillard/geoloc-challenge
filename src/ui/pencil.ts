// Loops drawn by hand. Each one goes round a bit more than once and never closes neatly.
export function loop(width: number, height: number, seed = 1): string {
  const cx = width / 2;
  const cy = height / 2;
  const points: [number, number][] = [];
  const turns = 1.18;
  const n = 22;
  const wobble = (i: number) => Math.sin(i * 1.7 + seed * 2.3) * 0.022 + Math.sin(i * 0.6 + seed) * 0.03;
  for (let i = 0; i <= n; i++) {
    const a = -2.2 + (i / n) * turns * Math.PI * 2;
    const r = 0.9 + wobble(i) + (i / n) * 0.055;
    points.push([cx + Math.cos(a) * (cx - 3) * r, cy + Math.sin(a) * (cy - 3) * r]);
  }
  let d = `M${points[0].map((v) => v.toFixed(1)).join(" ")}`;
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i];
    const [nx, ny] = points[i + 1];
    d += `Q${x.toFixed(1)} ${y.toFixed(1)} ${((x + nx) / 2).toFixed(1)} ${((y + ny) / 2).toFixed(1)}`;
  }
  return d;
}

export function loopSvg(width: number, height: number, seed: number, className: string): string {
  return `<svg class="${className}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="${loop(width, height, seed)}"/></svg>`;
}
