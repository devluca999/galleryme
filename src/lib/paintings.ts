import type { Motif } from "./schema";
import { PALETTE, hatchCircle, hatchRect, makeCanvas, paper, pen, rng } from "./ink";

type Ctx = CanvasRenderingContext2D;
type R = () => number;

const W = 512,
  H = 768;

function gear(ctx: Ctx, cx: number, cy: number, rad: number, teeth: number, rot: number) {
  ctx.beginPath();
  for (let i = 0; i <= teeth * 4; i++) {
    const a = rot + (i / (teeth * 4)) * Math.PI * 2;
    const rr = i % 4 < 2 ? rad : rad * 0.86;
    ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, rad * 0.62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, rad * 0.14, 0, Math.PI * 2);
  ctx.stroke();
  for (let s = 0; s < 5; s++) {
    const a = rot + (s / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * rad * 0.14, cy + Math.sin(a) * rad * 0.14);
    ctx.lineTo(cx + Math.cos(a) * rad * 0.62, cy + Math.sin(a) * rad * 0.62);
    ctx.stroke();
  }
  ctx.save();
  ctx.lineWidth = 0.6;
  hatchCircle(ctx, cx, cy, rad * 0.62, 4, 0.8);
  ctx.restore();
}

const motifs: Record<Motif, (ctx: Ctx, r: R) => void> = {
  orrery(ctx, r) {
    const cx = W / 2,
      cy = H * 0.46;
    ctx.lineWidth = 1.2;
    for (let i = 1; i <= 5; i++) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, 40 * i + 10, (40 * i + 10) * 0.42, -0.18, 0, Math.PI * 2);
      ctx.stroke();
      const a = r() * Math.PI * 2;
      const px = cx + Math.cos(a) * (40 * i + 10) * Math.cos(-0.18) - Math.sin(a) * (40 * i + 10) * 0.42 * Math.sin(-0.18);
      const py = cy + Math.cos(a) * (40 * i + 10) * Math.sin(-0.18) + Math.sin(a) * (40 * i + 10) * 0.42 * Math.cos(-0.18);
      const pr = 6 + r() * 12;
      ctx.fillStyle = PALETTE.vellum;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.lineWidth = 0.6;
      hatchCircle(ctx, px, py, pr, 2.5);
      ctx.lineWidth = 1.2;
    }
    ctx.beginPath();
    ctx.arc(cx, cy, 26, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.vellum;
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = PALETTE.sanguine;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      pen(ctx, [[cx + Math.cos(a) * 32, cy + Math.sin(a) * 32], [cx + Math.cos(a) * (44 + (i % 2) * 10), cy + Math.sin(a) * (44 + (i % 2) * 10)]], r);
    }
    ctx.strokeStyle = PALETTE.ink;
    // stand
    pen(ctx, [[cx, cy + 26], [cx, H - 90]], r);
    pen(ctx, [[cx - 70, H - 80], [cx + 70, H - 80]], r);
    pen(ctx, [[cx - 40, H - 90], [cx + 40, H - 90]], r);
  },

  machine(ctx, r) {
    ctx.lineWidth = 1.3;
    const g = [
      [W * 0.38, H * 0.4, 92, 16],
      [W * 0.68, H * 0.32, 58, 11],
      [W * 0.62, H * 0.62, 74, 13],
      [W * 0.3, H * 0.7, 46, 9],
    ];
    g.forEach(([x, y, rad, t]) => gear(ctx, x, y, rad, t, r() * 2));
    ctx.strokeStyle = PALETTE.sanguine;
    ctx.lineWidth = 0.8;
    pen(ctx, [[40, H * 0.86], [W - 40, H * 0.86]], r);
    for (let x = 60; x < W - 40; x += 30) pen(ctx, [[x, H * 0.86 - 6], [x, H * 0.86 + 6]], r);
  },

  architecture(ctx, r) {
    const vx = W / 2,
      vy = H * 0.45;
    ctx.lineWidth = 0.8;
    for (let i = -10; i <= 10; i++) pen(ctx, [[vx + i * 60, H], [vx, vy]], r, 0.3);
    for (let k = 0; k < 9; k++) {
      const y = vy + (H - vy) * Math.pow(k / 8, 1.8);
      pen(ctx, [[0, y], [W, y]], r, 0.3);
    }
    ctx.lineWidth = 1.4;
    for (let k = 0; k < 6; k++) {
      const s = Math.pow(0.72, k);
      const hw = 210 * s,
        top = vy - 260 * s,
        base = vy + 190 * s;
      ctx.beginPath();
      ctx.moveTo(vx - hw, base);
      ctx.lineTo(vx - hw, top + hw);
      ctx.arc(vx, top + hw, hw, Math.PI, 0);
      ctx.lineTo(vx + hw, base);
      ctx.stroke();
      ctx.save();
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.rect(vx - hw - 26 * s, top, 26 * s, base - top);
      ctx.clip();
      hatchRect(ctx, vx - hw - 26 * s, top, 26 * s, base - top, 3, 1.2);
      ctx.restore();
    }
  },

  tree(ctx, r) {
    ctx.lineCap = "round";
    const branch = (x: number, y: number, len: number, a: number, d: number) => {
      const x2 = x + Math.cos(a) * len,
        y2 = y + Math.sin(a) * len;
      ctx.lineWidth = Math.max(0.5, d * 1.6);
      pen(ctx, [[x, y], [x2, y2]], r, 0.8);
      if (d <= 0) {
        ctx.save();
        ctx.strokeStyle = PALETTE.verdigris;
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.ellipse(x2, y2, 4, 2, a, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        return;
      }
      const n = 2 + (r() > 0.6 ? 1 : 0);
      for (let i = 0; i < n; i++) branch(x2, y2, len * (0.66 + r() * 0.12), a + (r() - 0.5) * 1.3, d - 1);
    };
    branch(W / 2, H - 70, 120, -Math.PI / 2, 7);
    ctx.lineWidth = 1;
    for (let i = 0; i < 6; i++) pen(ctx, [[W / 2 - 90 + i * 30, H - 66], [W / 2 - 110 + i * 40, H - 40]], r);
  },

  waves(ctx, r) {
    ctx.lineWidth = 1;
    for (let row = 0; row < 14; row++) {
      const y0 = 140 + row * 34;
      const amp = 10 + row * 2.2;
      const phase = r() * 6;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 4) {
        const y = y0 + Math.sin(x * 0.03 + phase) * amp + Math.sin(x * 0.011 + row) * amp * 0.6;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.save();
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 6) {
        const y = y0 + Math.sin(x * 0.03 + phase) * amp + Math.sin(x * 0.011 + row) * amp * 0.6;
        if (Math.cos(x * 0.03 + phase) > 0.2) {
          ctx.moveTo(x, y + 3);
          ctx.lineTo(x - 4, y + 12);
        }
      }
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = PALETTE.sanguine;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(W * 0.72, 90, 34, 0, Math.PI * 2);
    ctx.stroke();
  },

  constellation(ctx, r) {
    const cx = W / 2,
      cy = H / 2;
    ctx.lineWidth = 1;
    for (const rad of [200, 170]) {
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      const l = i % 6 === 0 ? 14 : 6;
      pen(ctx, [[cx + Math.cos(a) * 200, cy + Math.sin(a) * 200], [cx + Math.cos(a) * (200 - l), cy + Math.sin(a) * (200 - l)]], r, 0.2);
    }
    const stars: [number, number][] = [];
    for (let i = 0; i < 11; i++) {
      const a = r() * Math.PI * 2,
        d = r() * 150;
      stars.push([cx + Math.cos(a) * d, cy + Math.sin(a) * d]);
    }
    ctx.strokeStyle = PALETTE.sanguine;
    ctx.lineWidth = 0.9;
    for (let i = 1; i < stars.length; i++) pen(ctx, [stars[i - 1], stars[i]], r);
    ctx.fillStyle = PALETTE.ink;
    ctx.strokeStyle = PALETTE.ink;
    stars.forEach(([x, y]) => {
      ctx.beginPath();
      ctx.arc(x, y, 3 + r() * 3, 0, Math.PI * 2);
      ctx.fill();
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + 0.4;
        pen(ctx, [[x, y], [x + Math.cos(a) * 12, y + Math.sin(a) * 12]], r, 0.2);
      }
    });
  },

  map(ctx, r) {
    ctx.lineWidth = 0.5;
    for (let x = 0; x < W; x += 64) pen(ctx, [[x, 0], [x, H]], r, 0.2);
    for (let y = 0; y < H; y += 64) pen(ctx, [[0, y], [W, y]], r, 0.2);
    const cx = W * 0.62,
      cy = H * 0.3;
    ctx.strokeStyle = PALETTE.sanguine;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      pen(ctx, [[cx, cy], [cx + Math.cos(a) * 700, cy + Math.sin(a) * 700]], r, 0.2);
    }
    ctx.strokeStyle = PALETTE.ink;
    // coastline
    ctx.lineWidth = 1.5;
    const pts: [number, number][] = [];
    for (let i = 0; i <= 80; i++) {
      const a = (i / 80) * Math.PI * 2;
      const rad = 150 + Math.sin(a * 3 + r()) * 30 + Math.sin(a * 7) * 14 + (r() - 0.5) * 10;
      pts.push([W * 0.42 + Math.cos(a) * rad, H * 0.6 + Math.sin(a) * rad * 0.8]);
    }
    ctx.fillStyle = PALETTE.vellumDeep;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 0.5;
    for (let k = 1; k < 4; k++) {
      ctx.beginPath();
      pts.forEach(([x, y], i) => {
        const px = W * 0.42 + (x - W * 0.42) * (1 + k * 0.05),
          py = H * 0.6 + (y - H * 0.6) * (1 + k * 0.05);
        if (i) ctx.lineTo(px, py);
        else ctx.moveTo(px, py);
      });
      ctx.stroke();
    }
    // compass
    ctx.lineWidth = 1.2;
    ctx.fillStyle = PALETTE.vellum;
    ctx.beginPath();
    ctx.arc(cx, cy, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, cy - 46);
    ctx.lineTo(cx + 8, cy);
    ctx.lineTo(cx, cy + 46);
    ctx.lineTo(cx - 8, cy);
    ctx.closePath();
    ctx.stroke();
  },

  anatomy(ctx, r) {
    const cx = W / 2,
      cy = H * 0.5;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(cx, cy, 190, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeRect(cx - 160, cy - 170, 320, 330);
    ctx.lineWidth = 0.6;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      pen(ctx, [[cx, cy], [cx + Math.cos(a) * 190, cy + Math.sin(a) * 190]], r, 0.3);
    }
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(cx, cy - 120, 22, 28, 0, 0, Math.PI * 2);
    ctx.stroke();
    pen(ctx, [[cx, cy - 92], [cx, cy + 40]], r);
    pen(ctx, [[cx - 160, cy - 60], [cx + 160, cy - 60]], r);
    pen(ctx, [[cx, cy + 40], [cx - 90, cy + 160]], r);
    pen(ctx, [[cx, cy + 40], [cx + 90, cy + 160]], r);
  },

  still_life(ctx, r) {
    const table = H * 0.68;
    ctx.lineWidth = 1.3;
    pen(ctx, [[0, table], [W, table]], r);
    ctx.save();
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.rect(0, table, W, H - table);
    ctx.clip();
    hatchRect(ctx, 0, table, W, H - table, 4, 0.3);
    ctx.restore();
    const vessel = (cx: number, base: number, h: number, wdt: number) => {
      const prof = (t: number) => wdt * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, t * 1.1)) * (1 - t * 0.4)) + (t > 0.85 ? wdt * 0.2 : 0);
      ctx.beginPath();
      for (let t = 0; t <= 1; t += 0.02) ctx.lineTo(cx - prof(t), base - t * h);
      for (let t = 1; t >= 0; t -= 0.02) ctx.lineTo(cx + prof(t), base - t * h);
      ctx.closePath();
      ctx.fillStyle = PALETTE.vellum;
      ctx.fill();
      ctx.stroke();
      ctx.save();
      ctx.clip();
      ctx.lineWidth = 0.5;
      hatchRect(ctx, cx, base - h, wdt, h, 3, 1.4);
      ctx.restore();
    };
    vessel(W * 0.3, table + 6, 220, 60);
    vessel(W * 0.6, table + 10, 150, 54);
    ctx.fillStyle = PALETTE.vellum;
    ctx.strokeStyle = PALETTE.sanguine;
    for (let i = 0; i < 3; i++) {
      const x = W * 0.74 + i * 34,
        y = table - 2 - (i % 2) * 22;
      ctx.beginPath();
      ctx.arc(x, y, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      hatchCircle(ctx, x, y, 18, 3);
    }
    ctx.strokeStyle = PALETTE.ink;
  },

  city(ctx, r) {
    const ground = H * 0.78;
    ctx.lineWidth = 1.1;
    let x = 10;
    while (x < W - 20) {
      const w = 30 + r() * 50,
        h = 80 + r() * 260;
      ctx.fillStyle = PALETTE.vellum;
      ctx.fillRect(x, ground - h, w, h);
      ctx.strokeRect(x, ground - h, w, h);
      if (r() > 0.6) {
        ctx.beginPath();
        ctx.arc(x + w / 2, ground - h, w / 2, Math.PI, 0);
        ctx.fill();
        ctx.stroke();
      } else if (r() > 0.5) {
        ctx.beginPath();
        ctx.moveTo(x, ground - h);
        ctx.lineTo(x + w / 2, ground - h - 50);
        ctx.lineTo(x + w, ground - h);
        ctx.fill();
        ctx.stroke();
      }
      ctx.save();
      ctx.beginPath();
      ctx.rect(x + w * 0.6, ground - h, w * 0.4, h);
      ctx.clip();
      ctx.lineWidth = 0.5;
      hatchRect(ctx, x + w * 0.6, ground - h, w * 0.4, h, 3, 1.1);
      ctx.restore();
      for (let wy = ground - h + 14; wy < ground - 10; wy += 22) ctx.strokeRect(x + 8, wy, 6, 10);
      x += w + 4 + r() * 10;
    }
    ctx.lineWidth = 1.4;
    pen(ctx, [[0, ground], [W, ground]], r);
    ctx.strokeStyle = PALETTE.sanguine;
    ctx.lineWidth = 0.6;
    for (let i = 0; i < 10; i++) pen(ctx, [[0, ground + 12 + i * 12], [W, ground + 12 + i * 12]], r, 1.5);
    ctx.strokeStyle = PALETTE.ink;
  },
};

export function paintCanvas(motif: Motif, seed: string, S = 2): HTMLCanvasElement {
  const c = makeCanvas(W * S, H * S);
  const ctx = c.getContext("2d")!;
  ctx.scale(S, S);
  const r = rng(seed);
  paper(ctx, W, H, r);
  ctx.strokeStyle = PALETTE.ink;
  ctx.fillStyle = PALETTE.ink;
  ctx.lineJoin = "round";
  (motifs[motif] ?? motifs.constellation)(ctx, r);
  // inner ruled border, as on a print
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, W - 36, H - 36);
  ctx.lineWidth = 0.6;
  ctx.strokeRect(26, 26, W - 52, H - 52);
  return c;
}

/** Wraps text onto a canvas line by line. */
export function wrap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, lh: number) {
  const words = text.split(" ");
  let lineStr = "";
  for (const w of words) {
    const test = lineStr ? lineStr + " " + w : w;
    if (ctx.measureText(test).width > maxW && lineStr) {
      ctx.fillText(lineStr, x, y);
      lineStr = w;
      y += lh;
    } else lineStr = test;
  }
  if (lineStr) ctx.fillText(lineStr, x, y);
  return y;
}

export function plaqueCanvas(title: string, sub: string, fontFamily: string): HTMLCanvasElement {
  const c = makeCanvas(1024, 400);
  const ctx = c.getContext("2d")!;
  ctx.scale(2, 2);
  paper(ctx, 512, 200, rng(title), PALETTE.vellum);
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2;
  ctx.strokeRect(6, 6, 500, 188);
  ctx.fillStyle = PALETTE.ink;
  ctx.textAlign = "center";
  ctx.font = `italic 34px ${fontFamily}`;
  const y = wrap(ctx, title, 256, 66, 460, 38);
  ctx.font = `22px ${fontFamily}`;
  ctx.fillStyle = PALETTE.sanguine;
  ctx.fillText(sub, 256, Math.min(176, y + 44));
  return c;
}

export function inscriptionCanvas(text: string, fontFamily: string): HTMLCanvasElement {
  const c = makeCanvas(2048, 256);
  const ctx = c.getContext("2d")!;
  ctx.scale(2, 2);
  ctx.fillStyle = PALETTE.ink;
  ctx.textAlign = "center";
  ctx.font = `64px ${fontFamily}`;
  ctx.fillText(text.toUpperCase().split("").join(" "), 512, 84);
  return c;
}

/** Floor: inlaid tiles drawn in pen, with a meander border. */
export function floorCanvas(): HTMLCanvasElement {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext("2d")!;
  const r = rng("floor");
  paper(ctx, 512, 512, r, PALETTE.vellumDeep);
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2;
  ctx.strokeRect(0, 0, 512, 512);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(512, 512);
  ctx.moveTo(512, 0);
  ctx.lineTo(0, 512);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(256, 40);
  ctx.lineTo(472, 256);
  ctx.lineTo(256, 472);
  ctx.lineTo(40, 256);
  ctx.closePath();
  ctx.stroke();
  ctx.save();
  ctx.clip();
  ctx.lineWidth = 0.5;
  ctx.globalAlpha = 0.5;
  hatchRect(ctx, 0, 0, 512, 512, 7, 0.785);
  ctx.restore();
  return c;
}

export function wallCanvas(): HTMLCanvasElement {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext("2d")!;
  const r = rng("wall");
  paper(ctx, 512, 512, r);
  ctx.strokeStyle = PALETTE.ink;
  ctx.globalAlpha = 0.18;
  ctx.lineWidth = 0.6;
  // ashlar coursing
  for (let y = 0; y < 512; y += 64) {
    pen(ctx, [[0, y], [512, y]], r, 0.6);
    const off = (y / 64) % 2 ? 128 : 0;
    for (let x = off; x < 512; x += 256) pen(ctx, [[x, y], [x, y + 64]], r, 0.6);
  }
  return c;
}
