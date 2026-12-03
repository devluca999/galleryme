"use client";

import { useEffect, useRef, useState } from "react";
import { engrave, makeCanvas } from "@/lib/ink";
import type { Gallery } from "@/lib/schema";
import Frame from "./Frame";

export type Commission = {
  name: string;
  github: string;
  resume: File | null;
  photo: string; // small JPEG data URL for the curator
  engraving: string; // the engraved portrait
};

type Props = {
  saved: { gallery: Gallery; portrait: string } | null;
  onCommission: (c: Commission) => void;
  onOpenSaved: () => void;
  onSample: () => void;
};

function toPortrait(src: CanvasImageSource, w: number, h: number) {
  const engraving = engrave(src, w, h).toDataURL("image/jpeg", 0.9);
  const s = Math.min(1, 640 / Math.max(w, h));
  const small = makeCanvas(Math.round(w * s), Math.round(h * s));
  small.getContext("2d")!.drawImage(src, 0, 0, small.width, small.height);
  return { engraving, photo: small.toDataURL("image/jpeg", 0.82) };
}

export default function Intake({ saved, onCommission, onOpenSaved, onSample }: Props) {
  const [portrait, setPortrait] = useState<{ engraving: string; photo: string } | null>(null);
  const [camera, setCamera] = useState(false);
  const [resume, setResume] = useState<File | null>(null);
  const [github, setGithub] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => () => streamRef.current?.getTracks().forEach((t) => t.stop()), []);

  async function openCamera() {
    setError("");
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: 960 } });
      streamRef.current = s;
      setCamera(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = s;
          videoRef.current.play();
        }
      });
    } catch {
      setError("The camera couldn't be opened. Allow camera access in the browser, or upload a photo instead.");
    }
  }

  function closeCamera() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCamera(false);
  }

  function snap() {
    const v = videoRef.current;
    if (!v) return;
    const c = makeCanvas(v.videoWidth, v.videoHeight);
    const ctx = c.getContext("2d")!;
    ctx.translate(c.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(v, 0, 0);
    setPortrait(toPortrait(c, c.width, c.height));
    closeCamera();
  }

  function pickPhoto(file: File) {
    if (!file.type.startsWith("image/")) return setError("That file isn't an image. Choose a JPG, PNG or WebP photo.");
    const img = new Image();
    img.onload = () => {
      setPortrait(toPortrait(img, img.naturalWidth, img.naturalHeight));
      URL.revokeObjectURL(img.src);
    };
    img.src = URL.createObjectURL(file);
  }

  function pickResume(file: File) {
    const ok = /\.(pdf|txt|md)$/i.test(file.name);
    if (!ok) return setError("Résumés can be PDF, TXT or Markdown.");
    setError("");
    setResume(file);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!portrait) return setError("Add a portrait first. Upload a photo or take one.");
    if (!resume && !github.trim()) return setError("Add a résumé or a GitHub username so there's work to hang.");
    onCommission({ name: name.trim(), github: github.trim(), resume, ...portrait });
  }

  return (
    <main className="intake">
      <header className="intake-head">
        <span className="wordmark">GalleryMe</span>
        {saved && (
          <button className="link" onClick={onOpenSaved}>
            Return to {saved.gallery.sitter.name}&rsquo;s gallery
          </button>
        )}
      </header>

      <section className="hero">
        <h1>Your work, hung in a gallery.</h1>
        <p className="lede">
          Add a portrait, your résumé and your GitHub. GalleryMe reads them, chooses your strongest work, and builds a
          gallery you can walk through: projects hang as paintings, honours stand on plinths.
        </p>
        <button className="link sample" onClick={onSample}>
          Walk through a sample gallery
        </button>
      </section>

      <form className="sheet" onSubmit={submit}>
        <fieldset className="step portrait-step">
          <legend>
            <span className="numeral">I.</span> Portrait
          </legend>
          <div className="portrait-row">
            <Frame>
              {camera ? (
                <video ref={videoRef} className="mirror" playsInline muted />
              ) : portrait ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={portrait.engraving} alt="Your portrait, engraved" />
              ) : (
                <span className="frame-empty">Your likeness hangs here</span>
              )}
            </Frame>
            <div className="portrait-actions">
              {camera ? (
                <>
                  <button type="button" className="btn" onClick={snap}>
                    Take the photo
                  </button>
                  <button type="button" className="link" onClick={closeCamera}>
                    Cancel
                  </button>
                </>
              ) : (
                <>
                  <label className="btn ghost">
                    {portrait ? "Choose another photo" : "Upload a photo"}
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={(e) => e.target.files?.[0] && pickPhoto(e.target.files[0])}
                    />
                  </label>
                  <button type="button" className="btn ghost" onClick={openCamera}>
                    Use the camera
                  </button>
                </>
              )}
              <p className="hint">The photo becomes an engraving. It&rsquo;s used once to set the portrait and isn&rsquo;t stored.</p>
            </div>
          </div>
        </fieldset>

        <fieldset className="step">
          <legend>
            <span className="numeral">II.</span> Résumé
          </legend>
          <label
            className={`drop ${dragging ? "over" : ""} ${resume ? "filled" : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const f = e.dataTransfer.files[0];
              if (f) pickResume(f);
            }}
          >
            <input type="file" accept=".pdf,.txt,.md" hidden onChange={(e) => e.target.files?.[0] && pickResume(e.target.files[0])} />
            {resume ? (
              <>
                <strong>{resume.name}</strong>
                <span>{Math.max(1, Math.round(resume.size / 1024))} KB. Drop another file to replace it.</span>
              </>
            ) : (
              <>
                <strong>Drop your résumé or CV here</strong>
                <span>PDF, TXT or Markdown, or click to choose a file</span>
              </>
            )}
          </label>
        </fieldset>

        <fieldset className="step">
          <legend>
            <span className="numeral">III.</span> GitHub
          </legend>
          <div className="fields">
            <label className="field">
              <span>GitHub username</span>
              <input
                value={github}
                onChange={(e) => setGithub(e.target.value)}
                placeholder="octocat"
                autoComplete="off"
                spellCheck={false}
              />
            </label>
            <label className="field">
              <span>Your name, as it should appear</span>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Optional" autoComplete="name" />
            </label>
          </div>
        </fieldset>

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="btn primary" type="submit">
          Build my gallery
        </button>
      </form>
    </main>
  );
}
