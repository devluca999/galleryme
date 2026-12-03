// Everything here draws on 2D canvases in iron-gall ink on vellum.

export const PALETTE = {
  vellum: "#E8E0CB",
  vellumDeep: "#DCD1B6",
  ink: "#2B201A",
  sanguine: "#9A3A24",
  verdigris: "#4E6E61",
  gilt: "#B8954E",
};

export function rng(seedStr: string) {
  let h = 1779033703 ^ seedStr.length;
  for (let i = 0; i < seedStr.length; i++) {
    h = Math.imul(h ^ seedStr.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

export function makeCanvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

/** Faint paper fibres and foxing, so flat fills read as a sheet. */
export function paper(ctx: CanvasRenderingContext2D, w: number, h: number, r: () => number, base = PALETTE.vellum) {
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.globalAlpha = 0.05;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 0.6;
  for (let i = 0; i < (w * h) / 900; i++) {
    const x = r() * w,
      y = r() * h,
      a = r() * Math.PI;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * 6, y + Math.sin(a) * 6);
    ctx.stroke();
  }
  ctx.globalAlpha = 0.07;
  for (let i = 0; i < 6; i++) {
    const g = ctx.createRadialGradient(r() * w, r() * h, 0, r() * w, r() * h, 40 + r() * 80);
    g.addColorStop(0, "#8a6a3a");
    g.addColorStop(1, "rgba(138,106,58,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
}

/** A slightly wavering pen line. */
export function pen(ctx: CanvasRenderingContext2D, pts: [number, number][], r: () => number, wobble = 0.6) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => {
    const jx = (r() - 0.5) * wobble,
      jy = (r() - 0.5) * wobble;
    if (i === 0) ctx.moveTo(x + jx, y + jy);
    else ctx.lineTo(x + jx, y + jy);
  });
  ctx.stroke();
}

/** Parallel hatching inside whatever clip path the caller has set. */
export function hatchRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, gap: number, angle: number) {
  const d = Math.hypot(w, h);
  const cx = x + w / 2,
    cy = y + h / 2;
  const ca = Math.cos(angle),
    sa = Math.sin(angle);
  ctx.beginPath();
  for (let t = -d / 2; t < d / 2; t += gap) {
    const px = cx - sa * t,
      py = cy + ca * t;
    ctx.moveTo(px - ca * d, py - sa * d);
    ctx.lineTo(px + ca * d, py + sa * d);
  }
  ctx.stroke();
}

export function hatchCircle(ctx: CanvasRenderingContext2D, cx: number, cy: number, rad: number, gap = 4, angle = -0.7) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, rad, 0, Math.PI * 2);
  ctx.clip();
  // shade the lower-right half by offsetting a second clip circle
  ctx.beginPath();
  ctx.rect(cx - rad, cy - rad, rad * 2, rad * 2);
  ctx.arc(cx - rad * 0.35, cy - rad * 0.35, rad * 1.05, 0, Math.PI * 2, true);
  ctx.clip("evenodd");
  hatchRect(ctx, cx - rad, cy - rad, rad * 2, rad * 2, gap, angle);
  ctx.restore();
}

/**
 * Turns a photo into a line engraving: horizontal burin lines that swell where the
 * image is dark, with cross-hatching in the deepest shadows and an oval vignette.
 */
export function engrave(src: CanvasImageSource, sw: number, sh: number, W = 1040, H = 1300): HTMLCanvasElement {
  const r = rng("engrave");
  const SW = 320,
    SH = 400;
  const k = W / 480; // line scale relative to the original 480px plate
  const sample = makeCanvas(SW, SH);
  const sctx = sample.getContext("2d", { willReadFrequently: true })!;
  const scale = Math.max(SW / sw, SH / sh);
  sctx.filter = "grayscale(1) contrast(1.35) blur(0.6px)";
  sctx.drawImage(src, (SW - sw * scale) / 2, (SH - sh * scale) / 2, sw * scale, sh * scale);
  const data = sctx.getImageData(0, 0, SW, SH).data;
  const lum = (x: number, y: number) => {
    const ix = Math.min(SW - 1, Math.max(0, Math.round((x / W) * (SW - 1))));
    const iy = Math.min(SH - 1, Math.max(0, Math.round((y / H) * (SH - 1))));
    const l = data[(iy * SW + ix) * 4] / 255;
    // oval vignette fades toward paper
    const dx = (x - W / 2) / (W * 0.46),
      dy = (y - H * 0.48) / (H * 0.5);
    const v = Math.min(1, Math.max(0, (Math.hypot(dx, dy) - 0.78) / 0.22));
    return l + (1 - l) * v;
  };

  const out = makeCanvas(W, H);
  const ctx = out.getContext("2d")!;
  paper(ctx, W, H, r);
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineCap = "round";

  const gap = 3.6 * k;
  for (let y = gap; y < H; y += gap) {
    let prev: [number, number] | null = null;
    for (let x = 0; x <= W; x += 2 * k) {
      const l = lum(x, y);
      const yy = y + Math.sin((x / k) * 0.045 + (y / k) * 0.01) * 0.9 * k + (0.5 - l) * 1.6 * k;
      const w = Math.pow(1 - l, 1.2) * 3.3 * k;
      if (prev && w > 0.15) {
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(prev[0], prev[1]);
        ctx.lineTo(x, yy);
        ctx.stroke();
      }
      prev = [x, yy];
    }
  }
  // cross-hatching in the shadows
  ctx.lineWidth = 0.55 * k;
  for (let t = -H; t < W + H; t += 4 * k) {
    let drawing = false;
    ctx.beginPath();
    for (let s = 0; s < H; s += 3 * k) {
      const x = t + s * 0.8,
        y = s;
      if (x < 0 || x > W) continue;
      const dark = lum(x, y) < 0.32;
      if (dark && !drawing) {
        ctx.moveTo(x, y);
        drawing = true;
      } else if (dark) ctx.lineTo(x, y);
      else drawing = false;
    }
    ctx.stroke();
  }
  return out;
}

/** A stand-in sitter for the sample gallery: a classical head-and-shoulders form. */
export function placeholderSitter(): HTMLCanvasElement {
  const c = makeCanvas(320, 400);
  const ctx = c.getContext("2d")!;
  const g = ctx.createLinearGradient(0, 0, 320, 400);
  g.addColorStop(0, "#f2f2f2");
  g.addColorStop(1, "#bdbdbd");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 320, 400);
  // shoulders
  const sg = ctx.createRadialGradient(130, 330, 10, 160, 380, 200);
  sg.addColorStop(0, "#6a6a6a");
  sg.addColorStop(1, "#1e1e1e");
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.ellipse(160, 420, 150, 110, 0, Math.PI, 0);
  ctx.fill();
  // neck
  ctx.fillStyle = "#7d7d7d";
  ctx.fillRect(132, 240, 56, 80);
  // head
  const hg = ctx.createRadialGradient(140, 160, 10, 160, 180, 90);
  hg.addColorStop(0, "#d9d9d9");
  hg.addColorStop(0.7, "#8c8c8c");
  hg.addColorStop(1, "#4a4a4a");
  ctx.fillStyle = hg;
  ctx.beginPath();
  ctx.ellipse(160, 175, 66, 86, 0, 0, Math.PI * 2);
  ctx.fill();
  // hair
  ctx.fillStyle = "#2a2a2a";
  ctx.beginPath();
  ctx.ellipse(162, 128, 74, 52, -0.1, Math.PI, Math.PI * 2.05);
  ctx.fill();
  return c;
}
