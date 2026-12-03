"use client";

import { useEffect, useRef, useState } from "react";
import type { CurateEvent, Gallery, StageId } from "@/lib/schema";
import type { Commission } from "./Intake";
import { blobToDataUrl } from "@/lib/store";
import Frame from "./Frame";

/** SVG plates become a 1024x1536 JPEG, so they store small and load like any other picture. */
async function rasterize(b: Blob): Promise<string> {
  if (!b.type.includes("svg")) return blobToDataUrl(b);
  const img = new Image();
  img.src = URL.createObjectURL(b);
  await img.decode();
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 1536;
  c.getContext("2d")!.drawImage(img, 0, 0, 1024, 1536);
  URL.revokeObjectURL(img.src);
  return c.toDataURL("image/jpeg", 0.9);
}

const STAGES: { id: StageId; label: string; doing: string }[] = [
  { id: "identity", label: "Solidifying identity", doing: "Engraving your portrait and opening your GitHub" },
  { id: "analysis", label: "Analyzing work", doing: "The curator is reading your résumé and projects" },
  { id: "gallery", label: "Creating gallery", doing: "Choosing what to hang" },
];

type Status = "waiting" | "active" | "done";

export default function Ritual({
  commission,
  onDone,
  onCancel,
}: {
  commission: Commission;
  onDone: (g: Gallery, plates: Record<string, string>) => void;
  onCancel: () => void;
}) {
  const [status, setStatus] = useState<Record<StageId, Status>>({ identity: "active", analysis: "waiting", gallery: "waiting" });
  const [notes, setNotes] = useState<Record<StageId, string>>({ identity: "", analysis: "", gallery: "" });
  const [thought, setThought] = useState("");
  const [count, setCount] = useState(0);
  const [plates, setPlates] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState("");
  const started = useRef(false);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const ac = new AbortController();
    (async () => {
      const fd = new FormData();
      fd.set("name", commission.name);
      fd.set("github", commission.github);
      fd.set("photo", commission.photo);
      if (commission.resume) fd.set("resume", commission.resume);
      let res: Response;
      try {
        res = await fetch("/api/curate", { method: "POST", body: fd, signal: ac.signal });
      } catch {
        return setError("GalleryMe's server didn't answer. Check your connection and try again.");
      }
      if (!res.ok || !res.body) {
        const j = await res.json().catch(() => ({}));
        return setError(j.error ?? `The server answered ${res.status}.`);
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const l of lines) {
          if (!l.trim()) continue;
          const ev = JSON.parse(l) as CurateEvent;
          if (ev.type === "stage") {
            setStatus((s) => ({ ...s, [ev.stage]: ev.status }));
            if (ev.note) setNotes((n) => ({ ...n, [ev.stage]: ev.note! }));
          } else if (ev.type === "note") setThought(ev.text);
          else if (ev.type === "count") setCount(ev.exhibits);
          else if (ev.type === "error") setError(ev.message);
          else if (ev.type === "gallery") paint(ev.gallery);
        }
      }
    })();

    // Engrave every painting's plate, four at a time. A plate that fails keeps its drawn fallback.
    async function paint(gallery: Gallery) {
      // projects with a real screenshot keep it; everything else gets an engraved plate
      const jobs = [...gallery.projects.filter((p) => !p.image), ...gallery.roles].filter((e) => e.scene);
      const out: Record<string, string> = {};
      let done = 0;
      setPlates({ done: 0, total: jobs.length });
      const queue = [...jobs];
      await Promise.all(
        Array.from({ length: Math.min(4, queue.length) }, async () => {
          for (let job = queue.shift(); job; job = queue.shift()) {
            try {
              const r = await fetch("/api/paint", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ scene: job.scene }),
                signal: ac.signal,
              });
              if (r.ok) out[job.id] = await rasterize(await r.blob());
            } catch {}
            setPlates({ done: ++done, total: jobs.length });
          }
        }),
      );
      if (ac.signal.aborted) return;
      setStatus((s) => ({ ...s, gallery: "done" }));
      const engraved = Object.keys(out).length;
      setNotes((n) => ({
        ...n,
        gallery: jobs.length === 0 ? "Ready" : engraved === jobs.length ? `${engraved} plates engraved` : `${engraved} of ${jobs.length} plates engraved, the rest drawn`,
      }));
      setTimeout(() => doneRef.current(gallery, out), 1100);
    }

    return () => ac.abort();
  }, [commission]);

  const doneCount = Object.values(status).filter((s) => s === "done").length;
  const reveal = Math.min(1, 0.18 + doneCount * 0.27 + (plates && plates.total ? (plates.done / plates.total) * 0.27 : status.gallery === "active" ? Math.min(0.1, count * 0.01) : 0));

  return (
    <main className="ritual">
      <span className="wordmark corner">GalleryMe</span>
      <div className="ritual-portrait">
        <Frame size="lg">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={commission.engraving} alt="" style={{ clipPath: `inset(0 0 ${(1 - reveal) * 100}% 0)` }} className="reveal" />
        </Frame>
      </div>

      <ol className="stages" aria-live="polite">
        {STAGES.map((s) => (
          <li key={s.id} className={`stage ${status[s.id]}`}>
            <span className="mark" aria-hidden="true" />
            <div>
              <span className="stage-label">{s.label}</span>
              <span className="stage-note">
                {status[s.id] === "done"
                  ? notes[s.id] || (s.id === "gallery" ? `${count} pieces hung` : "Done")
                  : status[s.id] === "active"
                    ? s.id === "gallery" && plates
                      ? `Engraving plates, ${plates.done} of ${plates.total} done`
                      : s.id === "gallery" && count > 0
                        ? `${count} ${count === 1 ? "piece" : "pieces"} chosen so far`
                        : s.doing
                    : ""}
              </span>
            </div>
          </li>
        ))}
      </ol>

      <p className="curator-note" key={thought}>
        {status.analysis === "active" && thought ? thought : " "}
      </p>

      {error && (
        <div className="ritual-error" role="alert">
          <p>{error}</p>
          <button className="btn ghost" onClick={onCancel}>
            Back to the form
          </button>
        </div>
      )}
    </main>
  );
}
