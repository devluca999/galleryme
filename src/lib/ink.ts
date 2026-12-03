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
export function engrave(src: CanvasImageSource, sw: number, sh: number, W = 1040, H = 1300, vignette = true): HTMLCanvasElement {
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
    const v = vignette ? Math.min(1, Math.max(0, (Math.hypot(dx, dy) - 0.78) / 0.22)) : 0;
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

/** A stand-in sitter for the sample gallery: a softly lit classical head, drawn so the relief carves a face. */
export function placeholderSitter(): HTMLCanvasElement {
  const W = 320,
    H = 400;
  const c = makeCanvas(W, H);
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#3a3a3a";
  ctx.fillRect(0, 0, W, H);
  const blob = (x: number, y: number, rx: number, ry: number, inner: string, outer: string, rot = 0) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(-rx * 0.15, -rx * 0.2, rx * 0.05, 0, 0, rx);
    g.addColorStop(0, inner);
    g.addColorStop(1, outer);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  ctx.filter = "blur(3px)";
  blob(160, 395, 150, 70, "#9a9a9a", "#4a4a4a"); // shoulders
  blob(160, 300, 42, 70, "#a8a8a8", "#5a5a5a"); // neck
  blob(158, 120, 86, 70, "#5c5c5c", "#2e2e2e"); // hair mass
  blob(160, 185, 68, 92, "#f0f0f0", "#8a8a8a"); // face
  blob(160, 128, 58, 24, "#e8e8e8", "#b0b0b0"); // brow
  for (const s of [-1, 1]) {
    blob(160 + s * 27, 168, 17, 10, "#6a6a6a", "#9a9a9a"); // eye sockets
    blob(160 + s * 27, 168, 6, 5, "#3a3a3a", "#5a5a5a"); // eyes
    blob(160 + s * 40, 205, 20, 18, "#f6f6f6", "#c8c8c8"); // cheekbones
  }
  blob(160, 196, 9, 30, "#ffffff", "#d0d0d0"); // nose ridge
  blob(160, 222, 15, 6, "#7a7a7a", "#b8b8b8"); // nostrils
  blob(160, 245, 24, 6, "#5a5a5a", "#9a9a9a"); // mouth
  blob(160, 262, 20, 8, "#e0e0e0", "#b4b4b4"); // lower lip
  blob(160, 290, 30, 14, "#eeeeee", "#a8a8a8"); // chin
  ctx.filter = "none";
  return c;
}

/** A found picture (a screenshot, a diagram) engraved and mounted on a vellum plate, 2:3. */
export function engravePrint(src: CanvasImageSource, sw: number, sh: number): HTMLCanvasElement {
  const W = 1024,
    H = 1536;
  const out = makeCanvas(W, H);
  const ctx = out.getContext("2d")!;
  paper(ctx, W, H, rng("print"));
  const maxW = 860,
    maxH = 1180;
  const s = Math.min(maxW / sw, maxH / sh);
  const w = Math.round(sw * s),
    h = Math.round(sh * s);
  const x = (W - w) / 2,
    y = Math.round((H - h) / 2 - 30);
  const plate = engrave(src, sw, sh, w, h, false);
  ctx.globalCompositeOperation = "multiply";
  ctx.drawImage(plate, x, y);
  ctx.globalCompositeOperation = "source-over";
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 3;
  ctx.strokeRect(x - 14, y - 14, w + 28, h + 28);
  ctx.lineWidth = 1;
  ctx.strokeRect(x - 24, y - 24, w + 48, h + 48);
  ctx.lineWidth = 4;
  ctx.strokeRect(36, 36, W - 72, H - 72);
  ctx.lineWidth = 1.2;
  ctx.strokeRect(50, 50, W - 100, H - 100);
  return out;
}

/**
 * Flattens a photo into a cartoon before the Renaissance treatment: smoothed tones posterised
 * into a few bands, with bold outlines where edges are strong. Returns a greyscale canvas.
 */
export function cartoonify(src: CanvasImageSource, sw: number, sh: number, maxSide = 720): HTMLCanvasElement {
  const s = Math.min(1, maxSide / Math.max(sw, sh));
  const W = Math.round(sw * s),
    H = Math.round(sh * s);
  const c = makeCanvas(W, H);
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.filter = "grayscale(1) contrast(1.1) blur(2.2px)";
  ctx.drawImage(src, 0, 0, W, H);
  ctx.filter = "none";
  const img = ctx.getImageData(0, 0, W, H);
  const d = img.data;
  const L = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) L[i] = d[i * 4] / 255;

  const at = (x: number, y: number) => L[Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x))];
  const LEVELS = 5;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      // Sobel edge strength on the smoothed image
      const gx = at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1);
      const gy = at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1);
      const edge = Math.hypot(gx, gy);
      const l = at(x, y);
      // soft posterise: snap towards the nearest band, keeping a little of the gradient
      const band = Math.round(l * (LEVELS - 1)) / (LEVELS - 1);
      let v = band * 0.8 + l * 0.2;
      if (edge > 0.38) v = Math.min(v, 0.12 + (0.6 - Math.min(0.6, edge)) * 0.4);
      const o = (y * W + x) * 4;
      d[o] = d[o + 1] = d[o + 2] = Math.round(v * 255);
    }
  ctx.putImageData(img, 0, 0);
  return c;
}
