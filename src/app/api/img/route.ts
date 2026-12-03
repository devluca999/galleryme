// Fetches a public image so the browser can engrave it on a canvas (which needs same-origin pixels).

const PRIVATE = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.|\[?::1\]?|\[?f[cd])/i;
const MAX = 8_000_000;

export async function GET(req: Request) {
  const raw = new URL(req.url).searchParams.get("url") ?? "";
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return new Response("Bad url", { status: 400 });
  }
  if (!/^https?:$/.test(url.protocol) || PRIVATE.test(url.hostname)) return new Response("Not allowed", { status: 400 });
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000), headers: { "User-Agent": "galleryme" }, redirect: "follow" });
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !/^image\/(png|jpe?g|webp|gif|avif)/i.test(type)) return new Response("Not an image", { status: 415 });
    const len = Number(res.headers.get("content-length") ?? 0);
    if (len > MAX) return new Response("Too large", { status: 413 });
    const buf = await res.arrayBuffer();
    if (buf.byteLength > MAX) return new Response("Too large", { status: 413 });
    return new Response(buf, { headers: { "Content-Type": type, "Cache-Control": "public, max-age=86400" } });
  } catch {
    return new Response("Fetch failed", { status: 502 });
  }
}
