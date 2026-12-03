"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Edges } from "@react-three/drei";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { Exhibit, Gallery, StatueForm } from "@/lib/schema";
import { PALETTE } from "@/lib/ink";
import { floorCanvas, inscriptionCanvas, paintCanvas, plaqueCanvas, wallCanvas } from "@/lib/paintings";

// ---------- layout ----------

const HALL_W = 12;
const HALL_H = 7.5;
const SLOT = 6.5;
const EYE = 2.4;

type Placed = {
  ex: Exhibit;
  wing: number;
  index: number; // global order
  side: -1 | 1;
  pos: THREE.Vector3; // painting centre on the wall, or statue base
  view: { pos: THREE.Vector3; look: THREE.Vector3 };
};

type Layout = { placed: Placed[]; arches: { z: number; name: string }[]; endZ: number; portraitView: Placed["view"]; overview: Placed["view"] };

function layout(g: Gallery): Layout {
  const placed: Placed[] = [];
  const arches: Layout["arches"] = [];
  let z = -4;
  let idx = 0;
  g.wings.forEach((w, wi) => {
    arches.push({ z: z + 2, name: w.name });
    w.exhibits.forEach((ex, k) => {
      const side = (k % 2 === 0 ? -1 : 1) as -1 | 1;
      if (k % 2 === 0) z -= SLOT;
      const zz = z;
      if (ex.kind === "painting") {
        const pos = new THREE.Vector3(side * (HALL_W / 2 - 0.08), 3.4, zz);
        placed.push({
          ex,
          wing: wi,
          index: idx++,
          side,
          pos,
          view: { pos: new THREE.Vector3(-side * 1.3, EYE + 0.6, zz), look: pos.clone().add(new THREE.Vector3(0, -0.15, side * 1.5)) },
        });
      } else {
        const pos = new THREE.Vector3(side * 3.4, 0, zz);
        placed.push({
          ex,
          wing: wi,
          index: idx++,
          side,
          pos,
          view: { pos: new THREE.Vector3(side * 0.6, EYE + 0.5, zz + 4.6), look: new THREE.Vector3(side * 3.4 + 1.3, 2.0, zz) },
        });
      }
    });
    z -= SLOT * 0.75;
  });
  const endZ = z - SLOT * 0.6;
  return {
    placed,
    arches,
    endZ,
    portraitView: { pos: new THREE.Vector3(0, EYE + 0.8, endZ + 9), look: new THREE.Vector3(1.6, 3.4, endZ) },
    overview: { pos: new THREE.Vector3(0, 3.4, 9.5), look: new THREE.Vector3(0, 3.6, -20) },
  };
}

// ---------- materials ----------

function useToonRamp() {
  return useMemo(() => {
    const data = new Uint8Array([120, 120, 120, 255, 200, 200, 200, 255, 255, 255, 255, 255]);
    const t = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
    t.minFilter = t.magFilter = THREE.NearestFilter;
    t.needsUpdate = true;
    return t;
  }, []);
}

function canvasTex(c: HTMLCanvasElement, repeat?: [number, number]) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(...repeat);
  }
  return t;
}

const INK = PALETTE.ink;

function Inked({
  children,
  color = PALETTE.vellum,
  edges = 20,
  outline = 0,
  ramp,
  ...mesh
}: React.ComponentProps<"mesh"> & { color?: string; edges?: number; outline?: number; ramp: THREE.Texture }) {
  return (
    <mesh {...mesh}>
      {children}
      <meshToonMaterial color={color} gradientMap={ramp} />
      {edges > 0 && <Edges threshold={edges} color={INK} lineWidth={1.4} />}
      {outline > 0 && (
        <mesh scale={1 + outline} raycast={() => null}>
          {children}
          <meshBasicMaterial color={INK} side={THREE.BackSide} />
        </mesh>
      )}
    </mesh>
  );
}

// ---------- hall ----------

function Hall({ L, ramp, font }: { L: Layout; ramp: THREE.Texture; font: string }) {
  const length = -L.endZ + 12;
  const midZ = (L.endZ + 8) / 2;
  const floorTex = useMemo(() => canvasTex(floorCanvas(), [HALL_W / 3, length / 3]), [length]);
  const wallTex = useMemo(() => canvasTex(wallCanvas(), [length / 6, HALL_H / 6]), [length]);
  const inscriptions = useMemo(() => L.arches.map((a) => canvasTex(inscriptionCanvas(a.name, font))), [L, font]);

  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, midZ]}>
        <planeGeometry args={[HALL_W, length]} />
        <meshBasicMaterial map={floorTex} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[(s * HALL_W) / 2, HALL_H / 2, midZ]} rotation-y={(-s * Math.PI) / 2}>
          <planeGeometry args={[length, HALL_H]} />
          <meshBasicMaterial map={wallTex} />
        </mesh>
      ))}
      {/* cornice and skirting run the length of each wall */}
      {[-1, 1].map((s) =>
        [0.18, HALL_H - 0.2].map((y) => (
          <Inked key={`${s}-${y}`} ramp={ramp} position={[s * (HALL_W / 2 - 0.12), y, midZ]}>
            <boxGeometry args={[0.24, 0.36, length]} />
          </Inked>
        )),
      )}
      {/* arches between wings, with the wing's name cut into the lintel */}
      {L.arches.map((a, i) => (
        <group key={i} position={[0, 0, a.z]}>
          {[-1, 1].map((s) => (
            <group key={s}>
              <Inked ramp={ramp} position={[s * (HALL_W / 2 - 0.9), HALL_H / 2 - 0.4, 0]}>
                <boxGeometry args={[1.2, HALL_H - 0.8, 0.9]} />
              </Inked>
              <Inked ramp={ramp} position={[s * (HALL_W / 2 - 0.9), 0.2, 0]}>
                <boxGeometry args={[1.5, 0.4, 1.2]} />
              </Inked>
            </group>
          ))}
          <Inked ramp={ramp} position={[0, HALL_H - 0.5, 0]}>
            <boxGeometry args={[HALL_W, 1, 1]} />
          </Inked>
          <mesh position={[0, HALL_H - 0.5, 0.51]}>
            <planeGeometry args={[7, 0.875]} />
            <meshBasicMaterial map={inscriptions[i]} transparent />
          </mesh>
          <mesh position={[0, HALL_H - 1.0, 0]} rotation-z={0}>
            <torusGeometry args={[HALL_W / 2 - 1.5, 0.12, 6, 48, Math.PI]} />
            <meshToonMaterial color={PALETTE.vellum} gradientMap={ramp} />
          </mesh>
        </group>
      ))}
      {/* end wall */}
      <mesh position={[0, HALL_H / 2, L.endZ - 0.01]}>
        <planeGeometry args={[HALL_W, HALL_H]} />
        <meshBasicMaterial map={wallTex} />
      </mesh>
    </group>
  );
}

// ---------- exhibits ----------

function usePlate(src: string | undefined) {
  const [tex, setTex] = useState<THREE.Texture | null>(null);
  useEffect(() => {
    if (!src) return;
    let live = true;
    new THREE.TextureLoader().load(
      src,
      (t) => {
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 8;
        if (live) setTex(t);
      },
      undefined,
      () => {},
    );
    return () => {
      live = false;
    };
  }, [src]);
  return tex;
}

function Painting({ p, ramp, font, active, plate, onPick }: { p: Placed; ramp: THREE.Texture; font: string; active: boolean; plate?: string; onPick: () => void }) {
  const drawn = useMemo(() => canvasTex(paintCanvas(p.ex.motif, p.ex.id)), [p.ex.motif, p.ex.id]);
  const engraved = usePlate(plate);
  const art = engraved ?? drawn;
  const plaque = useMemo(() => canvasTex(plaqueCanvas(p.ex.title, p.ex.year, font)), [p.ex.title, p.ex.year, font]);
  const [hover, setHover] = useState(false);
  const w = 2.6,
    h = 3.9;
  useEffect(() => {
    document.body.style.cursor = hover ? "pointer" : "";
    return () => {
      document.body.style.cursor = "";
    };
  }, [hover]);
  return (
    <group position={p.pos} rotation-y={(-p.side * Math.PI) / 2}>
      <group
        onClick={(e) => {
          e.stopPropagation();
          onPick();
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHover(true);
        }}
        onPointerOut={() => setHover(false)}
      >
        <Inked ramp={ramp} color={active || hover ? "#D2B266" : PALETTE.gilt} position={[0, 0, 0.04]} edges={1}>
          <boxGeometry args={[w + 0.42, h + 0.42, 0.14]} />
        </Inked>
        <Inked ramp={ramp} color={PALETTE.gilt} position={[0, 0, 0.1]} edges={1}>
          <boxGeometry args={[w + 0.12, h + 0.12, 0.08]} />
        </Inked>
        <mesh position={[0, 0, 0.145]}>
          <planeGeometry args={[w, h]} />
          <meshBasicMaterial map={art} />
        </mesh>
      </group>
      <mesh position={[0, -h / 2 - 0.55, 0.03]}>
        <planeGeometry args={[1.3, 0.51]} />
        <meshBasicMaterial map={plaque} />
      </mesh>
    </group>
  );
}

function StatueShape({ form, ramp }: { form: StatueForm; ramp: THREE.Texture }) {
  const lathe = useMemo(() => {
    const pts = (arr: [number, number][]) => arr.map(([x, y]) => new THREE.Vector2(x, y));
    if (form === "urn")
      return new THREE.LatheGeometry(
        pts([[0, 0], [0.32, 0], [0.34, 0.08], [0.18, 0.18], [0.2, 0.3], [0.48, 0.62], [0.52, 0.9], [0.4, 1.12], [0.26, 1.22], [0.34, 1.3], [0.3, 1.36], [0, 1.36]]),
        28,
      );
    if (form === "bust")
      return new THREE.LatheGeometry(pts([[0, 0], [0.3, 0], [0.3, 0.1], [0.14, 0.2], [0.16, 0.3], [0.56, 0.44], [0.6, 0.62], [0.5, 0.8], [0.2, 0.9], [0.14, 1.04], [0, 1.04]]), 28);
    return null;
  }, [form]);

  switch (form) {
    case "bust":
      return (
        <group>
          <Inked ramp={ramp} edges={14} outline={0.05}>
            <primitive object={lathe!} attach="geometry" />
          </Inked>
          <Inked ramp={ramp} edges={0} outline={0.05} position={[0, 1.42, 0]} scale={[0.32, 0.4, 0.34]}>
            <sphereGeometry args={[1, 32, 24]} />
          </Inked>
          <Inked ramp={ramp} edges={0} outline={0.05} position={[0, 1.36, 0.3]} scale={[0.06, 0.12, 0.07]}>
            <sphereGeometry args={[1, 12, 8]} />
          </Inked>
        </group>
      );
    case "urn":
      return (
        <Inked ramp={ramp} edges={14} outline={0.05}>
          <primitive object={lathe!} attach="geometry" />
        </Inked>
      );
    case "laurel":
      return (
        <group position={[0, 0.9, 0]}>
          <Inked ramp={ramp} edges={0} outline={0.05} rotation-x={0}>
            <torusGeometry args={[0.6, 0.05, 8, 48, Math.PI * 1.7]} />
          </Inked>
          {Array.from({ length: 22 }, (_, i) => {
            const a = Math.PI * 0.15 + (i / 22) * Math.PI * 1.7;
            return (
              <Inked
                key={i}
                ramp={ramp}
                edges={0}
                outline={0.12}
                color={PALETTE.verdigris}
                position={[Math.cos(a + Math.PI / 2) * 0.64, Math.sin(a + Math.PI / 2) * 0.64, 0]}
                rotation-z={a + Math.PI / 2 + (i % 2 ? 0.6 : -0.6)}
                scale={[0.16, 0.06, 0.03]}
              >
                <sphereGeometry args={[1, 10, 8]} />
              </Inked>
            );
          })}
        </group>
      );
    case "obelisk":
      return (
        <group>
          <Inked ramp={ramp} position={[0, 1.1, 0]}>
            <cylinderGeometry args={[0.18, 0.3, 2.2, 4, 1]} />
          </Inked>
          <Inked ramp={ramp} position={[0, 2.35, 0]}>
            <coneGeometry args={[0.18, 0.3, 4]} />
          </Inked>
        </group>
      );
    case "column":
      return (
        <group>
          <Inked ramp={ramp} position={[0, 1.1, 0]} edges={0} outline={0.05}>
            <cylinderGeometry args={[0.26, 0.3, 2.2, 16, 1]} />
          </Inked>
          <Inked ramp={ramp} position={[0, 2.28, 0]}>
            <boxGeometry args={[0.8, 0.16, 0.8]} />
          </Inked>
        </group>
      );
    case "sphere":
    default:
      return (
        <group position={[0, 0.75, 0]}>
          <Inked ramp={ramp} edges={0} outline={0.05}>
            <sphereGeometry args={[0.6, 32, 24]} />
          </Inked>
          {[0, Math.PI / 3, -Math.PI / 3].map((r, i) => (
            <mesh key={i} rotation={[Math.PI / 2, r, 0]}>
              <torusGeometry args={[0.7, 0.015, 6, 64]} />
              <meshBasicMaterial color={PALETTE.sanguine} />
            </mesh>
          ))}
        </group>
      );
  }
}

function Statue({ p, ramp, font, active, onPick }: { p: Placed; ramp: THREE.Texture; font: string; active: boolean; onPick: () => void }) {
  const plaque = useMemo(() => canvasTex(plaqueCanvas(p.ex.title, p.ex.year, font)), [p.ex.title, p.ex.year, font]);
  const ref = useRef<THREE.Group>(null);
  const [hover, setHover] = useState(false);
  useEffect(() => {
    document.body.style.cursor = hover ? "pointer" : "";
  }, [hover]);
  useFrame((_, dt) => {
    if (ref.current && (active || hover)) ref.current.rotation.y += dt * 0.35;
  });
  return (
    <group position={p.pos} rotation-y={(-p.side * Math.PI) / 2}>
      <group
        onClick={(e) => {
          e.stopPropagation();
          onPick();
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHover(true);
        }}
        onPointerOut={() => setHover(false)}
      >
        {/* plinth */}
        <Inked ramp={ramp} position={[0, 0.06, 0]}>
          <boxGeometry args={[1.5, 0.12, 1.5]} />
        </Inked>
        <Inked ramp={ramp} position={[0, 0.62, 0]}>
          <boxGeometry args={[1.1, 1.0, 1.1]} />
        </Inked>
        <Inked ramp={ramp} position={[0, 1.18, 0]}>
          <boxGeometry args={[1.3, 0.12, 1.3]} />
        </Inked>
        <group ref={ref} position={[0, 1.24, 0]}>
          <StatueShape form={p.ex.form} ramp={ramp} />
        </group>
      </group>
      <mesh position={[0, 0.66, 0.555]}>
        <planeGeometry args={[1.0, 0.39]} />
        <meshBasicMaterial map={plaque} />
      </mesh>
    </group>
  );
}

function Portrait({ L, src, ramp, onPick }: { L: Layout; src: string; ramp: THREE.Texture; onPick: () => void }) {
  const [tex, setTex] = useState<THREE.Texture | null>(null);
  useEffect(() => {
    const t = new THREE.TextureLoader().load(src, () => setTex(t));
    t.colorSpace = THREE.SRGBColorSpace;
  }, [src]);
  const w = 3.6,
    h = 4.5;
  return (
    <group position={[0, 3.6, L.endZ + 0.05]} onClick={(e) => (e.stopPropagation(), onPick())}>
      <Inked ramp={ramp} color={PALETTE.gilt} position={[0, 0, 0.06]} edges={1}>
        <boxGeometry args={[w + 0.7, h + 0.7, 0.2]} />
      </Inked>
      <Inked ramp={ramp} color={PALETTE.gilt} position={[0, 0, 0.16]} edges={1}>
        <boxGeometry args={[w + 0.2, h + 0.2, 0.1]} />
      </Inked>
      {tex && (
        <mesh position={[0, 0, 0.215]}>
          <planeGeometry args={[w, h]} />
          <meshBasicMaterial map={tex} />
        </mesh>
      )}
    </group>
  );
}

// ---------- camera ----------

function Rig({ target }: { target: { pos: THREE.Vector3; look: THREE.Vector3 } }) {
  const { camera, pointer } = useThree();
  const look = useRef(target.look.clone());
  useFrame((_, dt) => {
    const k = 1 - Math.pow(0.0015, dt);
    const sway = new THREE.Vector3(pointer.x * 0.35, pointer.y * 0.2, 0);
    camera.position.lerp(target.pos.clone().add(sway), k);
    look.current.lerp(target.look, k);
    camera.lookAt(look.current);
  });
  return null;
}

// ---------- shell ----------

export default function GalleryView({
  gallery,
  portrait,
  plates,
  sample,
  onLeave,
}: {
  gallery: Gallery;
  portrait: string;
  plates: Record<string, string>;
  sample: boolean;
  onLeave: () => void;
}) {
  const L = useMemo(() => layout(gallery), [gallery]);
  const [sel, setSel] = useState<number>(-1); // -1 overview, n exhibit, L.placed.length = portrait
  const [catalogue, setCatalogue] = useState(false);
  const [font, setFont] = useState("");

  useEffect(() => {
    const fam = getComputedStyle(document.documentElement).getPropertyValue("--font-fell").trim() || "serif";
    Promise.all([document.fonts.load(`34px ${fam}`), document.fonts.load(`italic 34px ${fam}`)]).finally(() => setFont(fam));
  }, []);

  const last = L.placed.length;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      if (e.key === "ArrowRight" || e.key === "ArrowDown") setSel((s) => Math.min(last, s + 1));
      if (e.key === "ArrowLeft" || e.key === "ArrowUp") setSel((s) => Math.max(-1, s - 1));
      if (e.key === "Escape") setSel(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [last]);

  const target = sel === -1 ? L.overview : sel === last ? L.portraitView : L.placed[sel].view;
  const current = sel >= 0 && sel < last ? L.placed[sel] : null;
  const ramp = useToonRamp();

  return (
    <main className="gallery">
      <Canvas
        className="scene"
        camera={{ fov: 55, position: [0, 4.2, 10], near: 0.1, far: 200 }}
        dpr={[1, 2]}
        gl={{ antialias: true }}
        onPointerMissed={() => setSel(-1)}
      >
        <color attach="background" args={[PALETTE.vellum]} />
        <fog attach="fog" args={[PALETTE.vellum, 14, 52]} />
        <ambientLight intensity={1.6} />
        <directionalLight position={[4, 10, 6]} intensity={1.4} />
        <Suspense fallback={null}>
          {font && (
            <>
              <Hall L={L} ramp={ramp} font={font} />
              {L.placed.map((p) =>
                p.ex.kind === "painting" ? (
                  <Painting key={p.ex.id + p.index} p={p} ramp={ramp} font={font} active={sel === p.index} plate={plates[p.ex.id]} onPick={() => setSel(p.index)} />
                ) : (
                  <Statue key={p.ex.id + p.index} p={p} ramp={ramp} font={font} active={sel === p.index} onPick={() => setSel(p.index)} />
                ),
              )}
              <Portrait L={L} src={portrait} ramp={ramp} onPick={() => setSel(last)} />
            </>
          )}
        </Suspense>
        <Rig target={target} />
      </Canvas>

      <header className="gallery-head">
        <button className="wordmark link-plain" onClick={onLeave} aria-label="Leave the gallery">
          GalleryMe
        </button>
        <div className="sitter">
          <h1>{gallery.sitter.name}</h1>
          <p>{gallery.sitter.epithet}</p>
        </div>
        <button className="btn ghost small" onClick={() => setCatalogue((c) => !c)} aria-expanded={catalogue}>
          {catalogue ? "Close the catalogue" : "Catalogue"}
        </button>
      </header>

      {sample && <p className="sample-flag">A sample gallery. Iris Calder is fictional.</p>}

      {sel === -1 && (
        <div className="welcome">
          <p className="statement">{gallery.sitter.statement}</p>
          <button className="btn primary" onClick={() => setSel(0)}>
            Start the tour
          </button>
          <p className="hint">Click a painting or statue to read about it. The arrow keys move between pieces.</p>
        </div>
      )}

      {catalogue && (
        <nav className="catalogue" aria-label="Catalogue">
          {gallery.wings.map((w, wi) => (
            <section key={wi}>
              <h2>{w.name}</h2>
              <p className="epigraph">{w.epigraph}</p>
              <ul>
                {L.placed
                  .filter((p) => p.wing === wi)
                  .map((p) => (
                    <li key={p.index}>
                      <button className={sel === p.index ? "on" : ""} onClick={() => setSel(p.index)}>
                        <span className="cat-title">{p.ex.title}</span>
                        <span className="cat-sub">{p.ex.subject}</span>
                      </button>
                    </li>
                  ))}
              </ul>
            </section>
          ))}
          <section>
            <h2>The Sitter</h2>
            <ul>
              <li>
                <button className={sel === last ? "on" : ""} onClick={() => setSel(last)}>
                  <span className="cat-title">Portrait of {gallery.sitter.name}</span>
                  <span className="cat-sub">{gallery.sitter.role}</span>
                </button>
              </li>
            </ul>
          </section>
        </nav>
      )}

      {current && (
        <aside className="placard" key={current.index} aria-live="polite">
          <p className="placard-wing">{gallery.wings[current.wing].name}</p>
          <h2>{current.ex.title}</h2>
          <p className="placard-subject">
            {current.ex.year ? `${current.ex.subject}, ${current.ex.year}` : current.ex.subject}
          </p>
          <p className="placard-medium">{current.ex.medium}</p>
          <p className="placard-desc">{current.ex.description}</p>
          {current.ex.highlights.length > 0 && (
            <ul className="placard-highlights">
              {current.ex.highlights.map((h, i) => (
                <li key={i}>{h}</li>
              ))}
            </ul>
          )}
          {current.ex.link && (
            <a className="btn ghost small" href={current.ex.link} target="_blank" rel="noreferrer">
              Open the project
            </a>
          )}
        </aside>
      )}

      {sel === last && (
        <aside className="placard" aria-live="polite">
          <p className="placard-wing">The Sitter</p>
          <h2>Portrait of {gallery.sitter.name}</h2>
          <p className="placard-subject">{gallery.sitter.role}</p>
          <p className="placard-desc">{gallery.sitter.statement}</p>
          <p className="placard-medium">{gallery.sitter.portraitNote}</p>
        </aside>
      )}

      {sel !== -1 && (
        <div className="tour">
          <button className="btn ghost small" onClick={() => setSel((s) => Math.max(-1, s - 1))}>
            Previous
          </button>
          <span className="tour-count">
            {sel === last ? "Portrait" : `${sel + 1} of ${last}`}
          </span>
          <button className="btn ghost small" onClick={() => setSel((s) => Math.min(last, s + 1))} disabled={sel === last}>
            Next
          </button>
          <button className="link" onClick={() => setSel(-1)}>
            Back to the hall
          </button>
        </div>
      )}
    </main>
  );
}
