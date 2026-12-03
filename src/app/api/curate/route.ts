import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { GallerySchema, type CurateEvent } from "@/lib/schema";
import { fetchGithub, GithubError, type GithubDigest } from "@/lib/github";

export const maxDuration = 300;

const MODEL = "claude-fable-5-2";

const SYSTEM = `You are the curator of a private gallery that hangs one person's working life as art.
You receive some of: their résumé, a digest of their public GitHub, and their portrait photo.
Turn what is really there into a gallery plan.

Rules:
- Only use facts present in the inputs. Never invent employers, numbers, awards or links. If a highlight would need a number you don't have, describe the work instead.
- Make two or three wings. Typical: "The Works" (projects, mostly from GitHub and the résumé), "The Offices" (roles and positions held), "The Honours" (awards, talks, publications, certifications, notable milestones). Skip a wing if there's nothing for it.
- Six to fourteen exhibits in total. Choose the strongest; fewer good pieces beat many weak ones.
- Paintings for works and roles, statues for honours and milestones. Every exhibit carries both a motif and a form; the one that doesn't apply to its kind is ignored.
- Titles are evocative, in the manner of old master paintings, but should hint at what the work actually is. The subject field carries the plain real name.
- Description and highlights are plain, specific and readable by a recruiter. No flattery, no filler.
- The link is a URL that appears in the inputs (repo or homepage), else an empty string.
- The portrait note speaks only to composition, light and mood.`;

function line(ev: CurateEvent) {
  return JSON.stringify(ev) + "\n";
}

export async function POST(req: Request) {
  const form = await req.formData();
  const name = String(form.get("name") ?? "").trim();
  const github = String(form.get("github") ?? "").trim();
  const resume = form.get("resume");
  const photo = String(form.get("photo") ?? "");

  if (!github && !(resume instanceof File)) {
    return Response.json({ error: "Add a résumé or a GitHub username so there's work to hang." }, { status: 400 });
  }
  if (!process.env.ANTHROPIC_API_KEY) {
    return Response.json(
      { error: "ANTHROPIC_API_KEY isn't set. Add it to .env.local and restart the dev server." },
      { status: 500 },
    );
  }

  const stream = new ReadableStream({
    async start(controller) {
      const send = (ev: CurateEvent) => controller.enqueue(new TextEncoder().encode(line(ev)));
      try {
        // 1. Identity: the portrait and the GitHub profile.
        send({ type: "stage", stage: "identity", status: "active" });
        let digest: GithubDigest | null = null;
        if (github) {
          digest = await fetchGithub(github);
          send({
            type: "stage",
            stage: "identity",
            status: "done",
            note: `${digest.name ?? digest.login}, ${digest.publicRepos} public repositories`,
          });
        } else {
          send({ type: "stage", stage: "identity", status: "done", note: name || "Portrait received" });
        }

        // 2. Analysis: Claude reads everything.
        send({ type: "stage", stage: "analysis", status: "active" });
        const content: Anthropic.Beta.BetaContentBlockParam[] = [];
        if (resume instanceof File && resume.size > 0) {
          if (resume.size > 15_000_000) throw new Error("That résumé is over 15 MB. Export a smaller PDF.");
          const bytes = Buffer.from(await resume.arrayBuffer());
          if (resume.type === "application/pdf" || resume.name.toLowerCase().endsWith(".pdf")) {
            content.push({
              type: "document",
              source: { type: "base64", media_type: "application/pdf", data: bytes.toString("base64") },
              title: "Résumé",
            });
          } else {
            content.push({ type: "text", text: `<resume>\n${bytes.toString("utf8").slice(0, 60_000)}\n</resume>` });
          }
        }
        const m = photo.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
        if (m) {
          content.push({
            type: "image",
            source: { type: "base64", media_type: m[1] as "image/jpeg" | "image/png" | "image/webp", data: m[2] },
          });
        }
        if (digest) content.push({ type: "text", text: `<github>\n${JSON.stringify(digest, null, 1)}\n</github>` });
        content.push({
          type: "text",
          text: `${name ? `The sitter's name is ${name}. ` : ""}Plan the gallery.`,
        });

        let composing = false;
        let thought = "";
        const ms = new Anthropic().beta.messages.stream({
          model: MODEL,
          max_tokens: 32000,
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          thinking: { type: "adaptive", display: "summarized" },
          output_config: { effort: "medium", format: betaZodOutputFormat(GallerySchema) },
          system: SYSTEM,
          messages: [{ role: "user", content }],
        });

        ms.on("thinking", (delta) => {
          thought += delta;
          const parts = thought.split(/\n+/);
          if (parts.length > 1) {
            for (const p of parts.slice(0, -1)) {
              const t = p.replace(/[*#_`]/g, "").trim();
              if (t.length > 12) send({ type: "note", text: t.slice(0, 160) });
            }
            thought = parts[parts.length - 1];
          }
        });
        ms.on("text", (_delta, snapshot) => {
          if (!composing) {
            composing = true;
            send({ type: "stage", stage: "analysis", status: "done" });
            send({ type: "stage", stage: "gallery", status: "active" });
          }
          const n = (snapshot.match(/"kind"\s*:/g) ?? []).length;
          send({ type: "count", exhibits: n });
        });

        const final = await ms.finalMessage();
        if (final.stop_reason === "refusal") throw new Error("The curator declined these inputs. Try a different résumé or photo.");
        if (final.stop_reason === "max_tokens") throw new Error("The plan ran too long. Try again with fewer inputs.");

        const text = final.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
        const parsed = GallerySchema.safeParse(JSON.parse(text));
        if (!parsed.success) throw new Error("The gallery plan came back malformed. Try again.");

        if (!composing) send({ type: "stage", stage: "analysis", status: "done" });
        send({ type: "stage", stage: "gallery", status: "done" });
        send({ type: "gallery", gallery: parsed.data });
      } catch (err) {
        let message = "Something went wrong while curating.";
        if (err instanceof GithubError) message = err.message;
        else if (err instanceof Anthropic.AuthenticationError) message = "The Anthropic API key was rejected. Check ANTHROPIC_API_KEY.";
        else if (err instanceof Anthropic.RateLimitError) message = "The API rate limit was hit. Wait a minute and try again.";
        else if (err instanceof Anthropic.APIError) message = `The Claude API answered ${err.status}: ${err.message}`;
        else if (err instanceof Error) message = err.message;
        send({ type: "error", message });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}
