// A gallery travels inside its own link: the plan plus a small photo for the bust,
// compressed into the URL hash. Nothing is stored on a server.
import { GallerySchema, type Gallery } from "./schema";

function toB64url(bytes: Uint8Array) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function fromB64url(s: string) {
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}
async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream) {
  return new Uint8Array(await new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(stream)).arrayBuffer());
}

async function smallPhoto(photo: string): Promise<string> {
  const img = new Image();
  img.src = photo;
  await img.decode();
  const s = Math.min(1, 200 / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement("canvas");
  c.width = Math.round(img.naturalWidth * s);
  c.height = Math.round(img.naturalHeight * s);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.72);
}

export async function shareLink(gallery: Gallery, photo: string) {
  const payload = JSON.stringify({ v: 1, g: gallery, p: await smallPhoto(photo) });
  const packed = await pipe(new TextEncoder().encode(payload), new CompressionStream("deflate-raw"));
  return `${location.origin}/#g=${toB64url(packed)}`;
}

export async function readShare(hash: string): Promise<{ gallery: Gallery; photo: string } | null> {
  const m = hash.match(/^#g=([A-Za-z0-9_-]+)$/);
  if (!m) return null;
  try {
    const json = new TextDecoder().decode(await pipe(fromB64url(m[1]), new DecompressionStream("deflate-raw")));
    const data = JSON.parse(json);
    const g = GallerySchema.safeParse(data.g);
    if (!g.success || typeof data.p !== "string" || !data.p.startsWith("data:image/")) return null;
    return { gallery: g.data, photo: data.p };
  } catch {
    return null;
  }
}
