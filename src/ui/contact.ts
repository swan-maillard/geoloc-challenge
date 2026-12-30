import { findPois } from "../analysis/staypoints.ts";
import type { Fix } from "../data/generate.ts";

// The picture on a frame of film: someone's whole week, drawn as one line.
export function drawWeek(canvas: HTMLCanvasElement, fixes: Fix[]): void {
  const width = 132;
  const height = 114;
  canvas.width = width * 2;
  canvas.height = height * 2;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(2, 2);
  const shade = ctx.createLinearGradient(0, 0, width, height);
  shade.addColorStop(0, "#75736e");
  shade.addColorStop(1, "#4b4946");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, width, height);

  const squeeze = Math.cos((45.76 * Math.PI) / 180);
  const xs = fixes.map((f) => f.lon * squeeze);
  const ys = fixes.map((f) => -f.lat);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const scale = Math.min((width - 26) / (x1 - x0), (height - 48) / (y1 - y0));
  const ox = (width - (x1 - x0) * scale) / 2;
  const oy = 10 + (height - 46 - (y1 - y0) * scale) / 2;
  const px = (f: { lat: number; lon: number }) => ox + (f.lon * squeeze - x0) * scale;
  const py = (f: { lat: number; lon: number }) => oy + (-f.lat - y0) * scale;

  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 1;
  ctx.lineJoin = "round";
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  fixes.forEach((f, i) => {
    if (i === 0) ctx.moveTo(px(f), py(f));
    else ctx.lineTo(px(f), py(f));
  });
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#fff";
  for (const poi of findPois(fixes)) {
    ctx.beginPath();
    ctx.arc(px(poi), py(poi), 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
}
