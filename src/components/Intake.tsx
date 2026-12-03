"use client";

import { useEffect, useRef, useState } from "react";
import { cartoonify, engrave, makeCanvas } from "@/lib/ink";
import Frame from "./Frame";
import Plate from "./Plate";

export type Commission = {
  name: string;
  github: string;
  resume: File | null;
  photo: string; // small JPEG data URL for the curator
  engraving: string; // the engraved portrait
};

type Props = {
  savedName: string | null;
  onCommission: (c: Commission) => void;
  onOpenSaved: () => void;
  onSample: () => void;
};

function toPortrait(src: CanvasImageSource, w: number, h: number) {
  const toon = cartoonify(src, w, h);
  const engraving = engrave(toon, toon.width, toon.height).toDataURL("image/jpeg", 0.9);
  const s = Math.min(1, 640 / Math.max(w, h));
  const small = makeCanvas(Math.round(w * s), Math.round(h * s));
  small.getContext("2d")!.drawImage(src, 0, 0, small.width, small.height);
  return { engraving, photo: small.toDataURL("image/jpeg", 0.82) };
}

const SAMPLE_PLATES = [
  { src: "/plates/sample-tally.jpg", motif: "machine" as const, seed: "tally", title: "The Ledger That Balanced Itself", sub: "A double-entry ledger library, 2023" },
  { src: "/plates/sample-atlas.jpg", motif: "map" as const, seed: "atlas", title: "A Map of Every Path a Payment Takes", sub: "An on-call tracing tool, 2022" },
  { src: "/plates/sample-office.jpg", motif: "architecture" as const, seed: "office-staff", title: "The Architect at Her Drafting Table", sub: "Staff engineer, 2022 to now" },
];

export default function Intake({ savedName, onCommission, onOpenSaved, onSample }: Props) {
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

  // Coming back from "Sign in with GitHub"
  const [connected, setConnected] = useState("");
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const gh = q.get("gh"),
      err = q.get("gh_error");
    if (!gh && !err) return;
    history.replaceState(null, "", "/#commission");
    queueMicrotask(() => {
      if (gh) {
        setGithub(gh);
        setConnected(gh);
      } else
        setError(
          err === "setup"
            ? "GitHub sign-in isn't switched on yet. Type your username instead."
            : "GitHub sign-in didn't finish. Try again, or type your username.",
        );
    });
  }, []);

  async function openCamera() {
    setError("");
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: 1280 } });
      streamRef.current = s;
      setCamera(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = s;
          videoRef.current.play();
        }
      });
    } catch {
      setError("The camera didn't open. Allow camera access in your browser, or upload a photo instead.");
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
    if (!file.type.startsWith("image/")) return setError("That file isn't a photo. Choose a JPG, PNG or WebP.");
    setError("");
    const img = new Image();
    img.onload = () => {
      setPortrait(toPortrait(img, img.naturalWidth, img.naturalHeight));
      URL.revokeObjectURL(img.src);
    };
    img.src = URL.createObjectURL(file);
  }

  function pickResume(file: File) {
    if (!/\.(pdf|txt|md)$/i.test(file.name)) return setError("Your résumé needs to be a PDF, a text file or Markdown.");
    setError("");
    setResume(file);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!portrait) return setError("Add a photo first. It becomes the portrait at the end of your gallery.");
    if (!resume && !github.trim()) return setError("Add a résumé or a GitHub username, so there's work to hang.");
    onCommission({ name: name.trim(), github: github.trim(), resume, ...portrait });
  }

  return (
    <div className="landing">
      <a className="skip" href="#commission">
        Skip to the form
      </a>
      <header className="landing-head wrap">
        <span className="wordmark">GalleryMe</span>
        <nav aria-label="Main">
          {savedName && (
            <button className="link" onClick={onOpenSaved}>
              Open {savedName}&rsquo;s gallery
            </button>
          )}
          <button className="link" onClick={onSample}>
            See a sample gallery
          </button>
        </nav>
      </header>

      <main>
        <section className="hero wrap" data-enter>
          <div className="hero-copy">
            <h1>Your work, hung in a gallery.</h1>
            <p className="lede">
              GalleryMe reads your résumé and GitHub and builds a 3D gallery of your career. Every project is engraved
              as a painting, every honour stands as a statue, and your portrait hangs at the end of the hall.
            </p>
            <div className="hero-actions">
              <a className="btn primary" href="#commission">
                Build my gallery
              </a>
              <button className="btn ghost" onClick={onSample}>
                Walk through a sample
              </button>
            </div>
          </div>
          <figure className="hero-plate">
            <Plate src="/plates/frontispiece.jpg" motif="architecture" seed="frontispiece" alt="An engraving of a long gallery hall with arches, paintings and statues on plinths" />
          </figure>
        </section>

        <section className="plates wrap" aria-labelledby="plates-h">
          <div className="plates-head">
            <h2 id="plates-h">One résumé, a wall of plates</h2>
            <p>
              Each piece is engraved for the work it stands for. These three come from the sample gallery of a fictional
              payments engineer.
            </p>
          </div>
          <ul className="plate-row">
            {SAMPLE_PLATES.map((p) => (
              <li key={p.seed}>
                <div className="plate-frame">
                  <Plate src={p.src} motif={p.motif} seed={p.seed} alt="" />
                </div>
                <p className="plaque-title">{p.title}</p>
                <p className="plaque-sub">{p.sub}</p>
              </li>
            ))}
          </ul>
        </section>

        <section id="commission" className="commission wrap" aria-labelledby="commission-h">
          <div className="commission-intro">
            <h2 id="commission-h">Start your gallery</h2>
            <p>
              Three things, then about two minutes while the curator reads and the engraver works. Your gallery stays in
              this browser.
            </p>
          </div>

          <form className="sheet" onSubmit={submit} noValidate>
            <fieldset className="step">
              <legend>
                <span className="numeral">I.</span> Your portrait
              </legend>
              <div className="portrait-row">
                <Frame>
                  {camera ? (
                    <video ref={videoRef} className="mirror" playsInline muted />
                  ) : portrait ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={portrait.engraving} alt="Your photo as an engraving" className="engrave-in" key={portrait.engraving.length} />
                  ) : (
                    <span className="frame-empty">Your portrait hangs here</span>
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
                        <input type="file" accept="image/*" className="visually-hidden" onChange={(e) => e.target.files?.[0] && pickPhoto(e.target.files[0])} />
                      </label>
                      <button type="button" className="btn ghost" onClick={openCamera}>
                        Use your camera
                      </button>
                    </>
                  )}
                  <p className="hint">
                    The engraving is made here in your browser. A small copy of the photo goes to the curator once, to
                    describe the portrait. GalleryMe doesn&rsquo;t keep it.
                  </p>
                </div>
              </div>
            </fieldset>

            <fieldset className="step">
              <legend>
                <span className="numeral">II.</span> Your résumé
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
                <input type="file" accept=".pdf,.txt,.md" className="visually-hidden" onChange={(e) => e.target.files?.[0] && pickResume(e.target.files[0])} />
                {resume ? (
                  <>
                    <strong>{resume.name}</strong>
                    <span>{Math.max(1, Math.round(resume.size / 1024))} KB. Drop another file to replace it.</span>
                  </>
                ) : (
                  <>
                    <strong>Drop your résumé here, or click to choose it</strong>
                    <span>PDF, text or Markdown</span>
                  </>
                )}
              </label>
            </fieldset>

            <fieldset className="step">
              <legend>
                <span className="numeral">III.</span> Your GitHub
              </legend>
              <div className="fields">
                <div className="gh-connect">
                  <a className="btn ghost" href="/api/github/login">
                    {connected ? `Connected as @${connected}` : "Sign in with GitHub"}
                  </a>
                  <span className="hint">Only reads your username and public repositories.</span>
                </div>
                <label className="field">
                  <span>{connected ? "GitHub username" : "Or type your GitHub username"}</span>
                  <input
                    value={github}
                    onChange={(e) => {
                      setGithub(e.target.value);
                      setConnected("");
                    }}
                    placeholder="octocat"
                    autoComplete="off"
                    spellCheck={false}
                  />
                </label>
                <label className="field">
                  <span>Your name as it should appear (optional)</span>
                  <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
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
        </section>
      </main>

      <footer className="landing-foot wrap">
        <span className="wordmark small">GalleryMe</span>
        <span>Curated by Claude. Plates engraved by an image model. Built for the Fable build day, December 2026.</span>
      </footer>
    </div>
  );
}
