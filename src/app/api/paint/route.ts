import Anthropic from "@anthropic-ai/sdk";

export const maxDuration = 300;

// Claude draws each plate as a vector engraving. One house style keeps a gallery looking like one hand.
const SYSTEM = `You are a master engraver drawing plates for a 16th-century illustrated treatise, working in SVG.
Return one complete SVG document and nothing else: no prose, no code fences.

The plate
- Root element: <svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1536" viewBox="0 0 1024 1536">.
- First child: a full-size rect filled #E8E0CB (vellum).
- Draw only with strokes in iron-gall ink #2B201A, plus at most a few faint construction lines in red chalk #9A3A24 at opacity 0.5. Fills only for the vellum ground or to knock out lines behind an object (fill #E8E0CB).
- No text, letters, numbers, signatures, people or faces. No <script>, <foreignObject>, <image>, external links or CSS.

How it should look
- One clear subject, centred, filling about two thirds of the plate, with bare paper around it. Strong silhouette first, then detail.
- Engraving technique: confident contour lines (stroke-width 2 to 3.5), finer interior lines (0.8 to 1.5), and shading built from parallel hatching and cross-hatching. Define hatching with <pattern> elements (lines at 45 and 135 degrees, spacing 5 to 9) applied through clipped shapes, so shadows are dense and the lit side stays open.
- Give it depth: a ground line or floor in perspective, cast shadows done in hatching, a little atmospheric recession.
- Draw like a craftsman, not a diagram. Every surface that turns from the light carries hatching; every object has thickness, bevels, rivets, grain or mouldings. Curves use <path d="..."> with C and Q commands, stroke-linecap round.
- Aim for 120 to 180 elements: spend them on hatching and texture rather than on many separate objects. Keep the SVG compact: reuse patterns and use one path for many hatch strokes where you can.
- Finish with a double ruled border inset 40 and 52 from the edge.`;

const MODEL = process.env.PAINT_MODEL ?? "claude-opus-5-5";

function clean(svg: string) {
  const start = svg.indexOf("<svg"),
    end = svg.lastIndexOf("</svg>");
  if (start < 0 || end < 0) return null;
  return (
    svg
      .slice(start, end + 6)
      // belt and braces: plates are shown as images, but strip anything active anyway
      .replace(/<script[\s\S]*?<\/script>/gi, "")
      .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "")
      .replace(/\son\w+\s*=\s*(["']).*?\1/gi, "")
      .replace(/(href\s*=\s*["'])(?!#)[^"']*(["'])/gi, "$1#$2")
  );
}

export async function POST(req: Request) {
  const { scene } = (await req.json().catch(() => ({}))) as { scene?: string };
  if (!scene || typeof scene !== "string" || scene.length > 600) {
    return Response.json({ error: "Send a scene of 600 characters or fewer." }, { status: 400 });
  }
  if (!process.env.ANTHROPIC_API_KEY) return Response.json({ error: "No API key on this server." }, { status: 500 });
  try {
    const msg = await new Anthropic().messages.stream({
      model: MODEL,
      max_tokens: 32000,
      output_config: { effort: "low" },
      system: SYSTEM,
      messages: [{ role: "user", content: `Engrave this plate: ${scene}` }],
    }).finalMessage();
    if (msg.stop_reason === "refusal") return Response.json({ error: "Declined." }, { status: 422 });
    const text = msg.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    const svg = clean(text);
    if (!svg) return Response.json({ error: "No drawing came back." }, { status: 502 });
    return new Response(svg, { headers: { "Content-Type": "image/svg+xml; charset=utf-8", "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("paint failed:", err instanceof Error ? err.message.slice(0, 300) : err);
    return Response.json({ error: "The engraver couldn't finish this plate." }, { status: 502 });
  }
}
