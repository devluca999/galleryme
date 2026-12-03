import * as THREE from "three";

/**
 * Carves a portrait in high relief from a photo: an oval dome gives the head its mass,
 * local contrast in the photo cuts the features, and the ground outside the oval stays flat.
 * Bright areas stand forward (cheeks, brow, nose), dark areas recede (eyes, mouth, hair shadow).
 */
export function carveRelief(src: CanvasImageSource, sw: number, sh: number, width = 2.2, height = 2.75, depth = 0.55) {
  const GW = 120,
    GH = 150;
  const c = document.createElement("canvas");
  c.width = GW;
  c.height = GH;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  const scale = Math.max(GW / sw, GH / sh);
  ctx.filter = "grayscale(1) contrast(1.15)";
  ctx.drawImage(src, (GW - sw * scale) / 2, (GH - sh * scale) / 2, sw * scale, sh * scale);
  const raw = ctx.getImageData(0, 0, GW, GH).data;
  const lum = new Float32Array(GW * GH);
  for (let i = 0; i < GW * GH; i++) lum[i] = raw[i * 4] / 255;

  const blur = (a: Float32Array, r: number) => {
    const tmp = new Float32Array(a.length),
      out = new Float32Array(a.length);
    for (let y = 0; y < GH; y++)
      for (let x = 0; x < GW; x++) {
        let s = 0,
          n = 0;
        for (let k = -r; k <= r; k++) {
          const xx = Math.min(GW - 1, Math.max(0, x + k));
          s += a[y * GW + xx];
          n++;
        }
        tmp[y * GW + x] = s / n;
      }
    for (let y = 0; y < GH; y++)
      for (let x = 0; x < GW; x++) {
        let s = 0,
          n = 0;
        for (let k = -r; k <= r; k++) {
          const yy = Math.min(GH - 1, Math.max(0, y + k));
          s += tmp[yy * GW + x];
          n++;
        }
        out[y * GW + x] = s / n;
      }
    return out;
  };
  const fine = blur(lum, 1);
  const broad = blur(lum, 9);

  const field = new Float32Array(GW * GH);
  for (let y = 0; y < GH; y++)
    for (let x = 0; x < GW; x++) {
      const u = x / (GW - 1),
        v = y / (GH - 1);
      const dx = (u - 0.5) / 0.4,
        dy = (v - 0.46) / 0.46;
      const r2 = dx * dx + dy * dy;
      const dome = r2 < 1 ? Math.sqrt(1 - r2) : 0;
      const edge = Math.min(1, Math.max(0, (1 - Math.sqrt(r2)) / 0.12)); // soft rim
      const i = y * GW + x;
      const detail = (fine[i] - broad[i]) * 1.6 + (broad[i] - 0.5) * 0.35;
      field[i] = edge * (dome * 0.62 + detail * 0.38 * dome + 0.06);
    }
  const smooth = blur(field, 1);

  const geo = new THREE.PlaneGeometry(width, height, GW - 1, GH - 1);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = i % GW,
      y = Math.floor(i / GW);
    pos.setZ(i, Math.max(0, smooth[y * GW + x]) * depth);
  }
  geo.computeVertexNormals();
  return geo;
}
