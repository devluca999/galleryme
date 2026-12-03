import { gateway, generateImage } from "ai";

export const maxDuration = 120;

// One house style for every plate, so a gallery reads as the work of one engraver.
const STYLE = `A Renaissance copperplate engraving, plate from a 16th-century illustrated treatise.
Fine burin lines, dense cross-hatching for shadow, stippled mid-tones, crisp contour lines, the hand of a master engraver.
Brown-black iron-gall ink on warm aged vellum, a few faint red-chalk construction lines.
Single centred subject with generous margins of bare paper. Museum quality, very high detail.
No text, no letters, no numbers, no signature, no border, no frame, no people, no faces.`;

const MODEL = process.env.PAINT_MODEL ?? "openai/gpt-image-2";

export async function POST(req: Request) {
  const { scene } = (await req.json().catch(() => ({}))) as { scene?: string };
  if (!scene || typeof scene !== "string" || scene.length > 600) {
    return Response.json({ error: "Send a scene of 600 characters or fewer." }, { status: 400 });
  }
  try {
    const { image } = await generateImage({
      model: gateway.imageModel(MODEL),
      prompt: `${STYLE}\n\nSubject: ${scene}`,
      size: "1024x1536",
      providerOptions: { openai: { quality: "high", output_format: "jpeg", output_compression: 88 } },
    });
    return new Response(Buffer.from(image.uint8Array), {
      headers: { "Content-Type": image.mediaType, "Cache-Control": "no-store" },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    // The client falls back to a drawn plate on any failure; the reason is for the logs.
    console.error("paint failed:", msg.slice(0, 300));
    return Response.json({ error: "The engraver couldn't finish this plate." }, { status: 502 });
  }
}
