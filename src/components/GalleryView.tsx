"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Edges } from "@react-three/drei";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { Gallery, Honour, Motif, Project, Role, StatueForm } from "@/lib/schema";
import { PALETTE, cartoonify, engravePrint } from "@/lib/ink";
import { floorCanvas, inscriptionCanvas, paintCanvas, plaqueCanvas, wallCanvas } from "@/lib/paintings";
import { carveRelief } from "@/lib/relief";
import { shareLink } from "@/lib/share";

// ---------- plan ----------
// A rotunda holds the bust and the honours. North opens onto the Hall of Works (projects),
// east onto The Offices (jobs and education). Halls are built in local space running down -z.

const R = 9; // rotunda radius
const HALL_W = 10;
const HALL_H = 7.5;
const SLOT = 6.5;
const EYE = 2.5;
const DOOR = Math.asin(HALL_W / 2 / R); // half-angle of a doorway in the rotunda wall
const UP = new THREE.Vector3(0, 1, 0);
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

type View = { pos: THREE.Vector3; look: THREE.Vector3 };
type RoomId = "rotunda" | "works" | "offices";
type Frame = { origin: THREE.Vector3; rotY: number };

const FRAMES: Record<"works" | "offices", Frame> = {
  works: { origin: V(0, 0, -R * Math.cos(DOOR)), rotY: 0 },
  offices: { origin: V(R * Math.cos(DOOR), 0, 0), rotY: -Math.PI / 2 },
};
const toWorld = (p: THREE.Vector3, f: Frame) => p.clone().applyAxisAngle(UP, f.rotY).add(f.origin);
const viewToWorld = (v: View, f: Frame): View => ({ pos: toWorld(v.pos, f), look: toWorld(v.look, f) });

type Hung = { id: string; title: string; caption: string; motif: Motif; side: -1 | 1; local: THREE.Vector3; view: View };
type Stood = { honour: Honour; pos: THREE.Vector3; rotY: number; view: View };

export type Stop =
  | { room: "works"; i: number; item: Project }
  | { room: "offices"; i: number; item: Role }
  | { room: "rotunda"; i: number; item: Honour };

function hang<T extends { id: string; title: string; motif: Motif }>(items: T[], caption: (t: T) => string) {
  const hung: Hung[] = items.map((it, k) => {
    const side = (k % 2 === 0 ? -1 : 1) as -1 | 1;
    const z = -4 - Math.floor(k / 2) * SLOT;
    const local = V(side * (HALL_W / 2 - 0.08), 3.4, z);
    // the camera stands across the hall; the look point shifts so the plate sits left of the placard
    const view = { pos: V(-side * 2.3, EYE + 0.5, z), look: local.clone().add(V(0, -0.15, side * 1.7)) };
    return { id: it.id, title: it.title, caption: caption(it), motif: it.motif, side, local, view };
  });
  const length = Math.ceil(items.length / 2) * SLOT + 5;
  return { hung, length };
}

function honourRing(honours: Honour[]): Stood[] {
  // flank the bust first, then work round towards the entrance
  const angles = [Math.PI - 0.62, Math.PI + 0.62, Math.PI + 1.15, Math.PI + 1.75, Math.PI + 2.35, 0.95];
  return honours.slice(0, angles.length).map((honour, k) => {
    const a = angles[k];
    const pos = V(6.6 * Math.sin(a), 0, 6.6 * Math.cos(a));
    const rotY = Math.atan2(-pos.x, -pos.z);
    const cam = pos.clone().multiplyScalar(0.28).add(V(0, EYE + 0.4, 0));
    const fwd = pos.clone().sub(cam).setY(0).normalize();
    const right = new THREE.Vector3().crossVectors(fwd, UP).normalize();
    return { honour, pos, rotY, view: { pos: cam, look: pos.clone().add(V(0, 1.9, 0)).add(right.multiplyScalar(1.3)) } };
  });
}

function plan(g: Gallery) {
  const works = hang(g.projects, (p) => p.year || p.subject);
  const offices = hang(g.roles, (r) => [r.org, r.year].filter(Boolean).join(", "));
  const ring = honourRing(g.honours);
  const stops: Stop[] = [
    ...g.projects.map((item, i) => ({ room: "works" as const, i, item })),
    ...g.roles.map((item, i) => ({ room: "offices" as const, i, item })),
    ...ring.map((s, i) => ({ room: "rotunda" as const, i, item: s.honour })),
  ];
  const viewOf = (s: Stop): View =>
    s.room === "works" ? viewToWorld(works.hung[s.i].view, FRAMES.works) : s.room === "offices" ? viewToWorld(offices.hung[s.i].view, FRAMES.offices) : ring[s.i].view;
  const door = (room: "works" | "offices"): View => viewToWorld({ pos: V(0, EYE, 1.5), look: V(0, EYE, -8) }, FRAMES[room]);
  return {
    works,
    offices,
    ring,
    stops,
    viewOf,
    door,
    arrival: { pos: V(0.3, EYE + 0.6, 8.4), look: V(-2.5, 2.9, 0) } as View,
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
const MARBLE = "#EFE9DC";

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

function usePointer(onPick: () => void) {
  const [hover, setHover] = useState(false);
  useEffect(() => {
    if (!hover) return;
    document.body.style.cursor = "pointer";
    return () => {
      document.body.style.cursor = "";
    };
  }, [hover]);
  const handlers = {
    onClick: (e: { stopPropagation: () => void }) => {
      e.stopPropagation();
      onPick();
    },
    onPointerOver: (e: { stopPropagation: () => void }) => {
      e.stopPropagation();
      setHover(true);
    },
    onPointerOut: () => setHover(false),
  };
  return { hover, handlers };
}

// ---------- rooms ----------

function Hall({ frame, length, name, ramp, font }: { frame: Frame; length: number; name: string; ramp: THREE.Texture; font: string }) {
  const floorTex = useMemo(() => canvasTex(floorCanvas(), [HALL_W / 3, length / 3]), [length]);
  const wallTex = useMemo(() => canvasTex(wallCanvas(), [length / 6, HALL_H / 6]), [length]);
  const endTex = useMemo(() => canvasTex(wallCanvas(), [HALL_W / 6, HALL_H / 6]), []);
  const title = useMemo(() => canvasTex(inscriptionCanvas(name, font)), [name, font]);
  const mid = -length / 2;
  return (
    <group position={frame.origin} rotation-y={frame.rotY}>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.002, mid]}>
        <planeGeometry args={[HALL_W, length]} />
        <meshBasicMaterial map={floorTex} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[(s * HALL_W) / 2, HALL_H / 2, mid]} rotation-y={(-s * Math.PI) / 2}>
          <planeGeometry args={[length, HALL_H]} />
          <meshBasicMaterial map={wallTex} />
        </mesh>
      ))}
      {[-1, 1].map((s) =>
        [0.18, HALL_H - 0.2].map((y) => (
          <Inked key={`${s}-${y}`} ramp={ramp} position={[s * (HALL_W / 2 - 0.12), y, mid]}>
            <boxGeometry args={[0.24, 0.36, length]} />
          </Inked>
        )),
      )}
      <mesh position={[0, HALL_H / 2, -length]}>
        <planeGeometry args={[HALL_W, HALL_H]} />
        <meshBasicMaterial map={endTex} />
      </mesh>
      <mesh position={[0, HALL_H - 1.1, -length + 0.02]}>
        <planeGeometry args={[7, 0.875]} />
        <meshBasicMaterial map={title} transparent />
      </mesh>
    </group>
  );
}

function arcWall(thetaStart: number, thetaLength: number) {
  return new THREE.CylinderGeometry(R, R, HALL_H, 64, 1, true, thetaStart, thetaLength);
}

function Rotunda({ ramp, font, rooms }: { ramp: THREE.Texture; font: string; rooms: { works: boolean; offices: boolean } }) {
  const floorTex = useMemo(() => canvasTex(floorCanvas(), [6, 6]), []);
  const wallTex = useMemo(() => canvasTex(wallCanvas(), [9, HALL_H / 6]), []);
  const doors = [
    ...(rooms.works ? [{ theta: Math.PI, name: "The Works" }] : []),
    ...(rooms.offices ? [{ theta: Math.PI / 2, name: "The Offices" }] : []),
  ];
  const arcs = useMemo(() => {
    const gaps = doors.map((d) => d.theta).sort((a, b) => a - b);
    if (gaps.length === 0) return [arcWall(0, Math.PI * 2)];
    const out: THREE.CylinderGeometry[] = [];
    for (let i = 0; i < gaps.length; i++) {
      const start = gaps[i] + DOOR;
      const end = (i + 1 < gaps.length ? gaps[i + 1] : gaps[0] + Math.PI * 2) - DOOR;
      out.push(arcWall(start, end - start));
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rooms.works, rooms.offices]);
  const labels = useMemo(() => doors.map((d) => canvasTex(inscriptionCanvas(d.name, font))), [font, doors.length]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <group>
      <mesh rotation-x={-Math.PI / 2}>
        <circleGeometry args={[R, 96]} />
        <meshBasicMaterial map={floorTex} />
      </mesh>
      {arcs.map((g, i) => (
        <mesh key={i} geometry={g} position={[0, HALL_H / 2, 0]}>
          <meshBasicMaterial map={wallTex} side={THREE.BackSide} />
        </mesh>
      ))}
      {[0.2, HALL_H - 0.2].map((y) => (
        <mesh key={y} position={[0, y, 0]} rotation-x={Math.PI / 2}>
          <torusGeometry args={[R - 0.12, 0.16, 8, 128]} />
          <meshToonMaterial color={PALETTE.vellum} gradientMap={ramp} />
        </mesh>
      ))}
      {doors.map((d, i) => {
        const x = Math.sin(d.theta) * (R - 0.1),
          z = Math.cos(d.theta) * (R - 0.1);
        return (
          <group key={d.name} position={[x, 0, z]} rotation-y={Math.atan2(-x, -z) + Math.PI}>
            <Inked ramp={ramp} position={[0, HALL_H - 0.55, 0]}>
              <boxGeometry args={[HALL_W, 1.1, 0.6]} />
            </Inked>
            {[-1, 1].map((s) => (
              <Inked key={s} ramp={ramp} position={[(s * HALL_W) / 2, HALL_H / 2, 0]}>
                <boxGeometry args={[0.7, HALL_H, 0.9]} />
              </Inked>
            ))}
            <mesh position={[0, HALL_H - 0.55, 0.31]} rotation-y={Math.PI}>
              <planeGeometry args={[6.4, 0.8]} />
              <meshBasicMaterial map={labels[i]} transparent />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

// ---------- pieces ----------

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

function Painting({ h, frame, ramp, font, active, plate, onPick }: { h: Hung; frame: Frame; ramp: THREE.Texture; font: string; active: boolean; plate?: string; onPick: () => void }) {
  const drawn = useMemo(() => canvasTex(paintCanvas(h.motif, h.id)), [h.motif, h.id]);
  const engraved = usePlate(plate);
  const art = engraved ?? drawn;
  const plaque = useMemo(() => canvasTex(plaqueCanvas(h.title, h.caption, font)), [h.title, h.caption, font]);
  const { hover, handlers } = usePointer(onPick);
  const w = 2.6,
    ht = 3.9;
  return (
    <group position={frame.origin} rotation-y={frame.rotY}>
      <group position={h.local} rotation-y={(-h.side * Math.PI) / 2}>
        <group {...handlers}>
          <Inked ramp={ramp} color={active || hover ? "#D2B266" : PALETTE.gilt} position={[0, 0, 0.04]} edges={1}>
            <boxGeometry args={[w + 0.42, ht + 0.42, 0.14]} />
          </Inked>
          <Inked ramp={ramp} color={PALETTE.gilt} position={[0, 0, 0.1]} edges={1}>
            <boxGeometry args={[w + 0.12, ht + 0.12, 0.08]} />
          </Inked>
          <mesh position={[0, 0, 0.145]}>
            <planeGeometry args={[w, ht]} />
            <meshBasicMaterial map={art} />
          </mesh>
        </group>
        <mesh position={[0, -ht / 2 - 0.55, 0.03]}>
          <planeGeometry args={[1.3, 0.51]} />
          <meshBasicMaterial map={plaque} />
        </mesh>
      </group>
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

function Statue({ s, ramp, font, active, onPick }: { s: Stood; ramp: THREE.Texture; font: string; active: boolean; onPick: () => void }) {
  const plaque = useMemo(() => canvasTex(plaqueCanvas(s.honour.title, s.honour.year || s.honour.subject, font)), [s.honour, font]);
  const ref = useRef<THREE.Group>(null);
  const { hover, handlers } = usePointer(onPick);
  useFrame((_, dt) => {
    if (ref.current && (active || hover)) ref.current.rotation.y += dt * 0.35;
  });
  return (
    <group position={s.pos} rotation-y={s.rotY}>
      <group {...handlers}>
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
          <StatueShape form={s.honour.form} ramp={ramp} />
        </group>
      </group>
      <mesh position={[0, 0.66, 0.555]}>
        <planeGeometry args={[1.0, 0.39]} />
        <meshBasicMaterial map={plaque} />
      </mesh>
    </group>
  );
}

/** The sitter, carved in high relief from their photo, on a pedestal at the centre of the rotunda. */
function Bust({ photo, name, ramp, font, onPick }: { photo: string; name: string; ramp: THREE.Texture; font: string; onPick: () => void }) {
  const [geo, setGeo] = useState<THREE.BufferGeometry | null>(null);
  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      const toon = cartoonify(img, img.naturalWidth, img.naturalHeight, 360);
      setGeo(carveRelief(toon, toon.width, toon.height));
    };
    img.src = photo;
  }, [photo]);
  const nameplate = useMemo(() => canvasTex(inscriptionCanvas(name, font)), [name, font]);
  const { handlers } = usePointer(onPick);
  return (
    <group {...handlers}>
      {/* pedestal */}
      <Inked ramp={ramp} position={[0, 0.08, 0]}>
        <boxGeometry args={[2.4, 0.16, 1.5]} />
      </Inked>
      <Inked ramp={ramp} position={[0, 0.85, 0]}>
        <boxGeometry args={[1.9, 1.4, 1.1]} />
      </Inked>
      <Inked ramp={ramp} position={[0, 1.62, 0]}>
        <boxGeometry args={[2.2, 0.14, 1.3]} />
      </Inked>
      <mesh position={[0, 0.95, 0.556]}>
        <planeGeometry args={[1.8, 0.225]} />
        <meshBasicMaterial map={nameplate} transparent />
      </mesh>
      {/* the stele and its carved portrait */}
      <mesh position={[0, 3.1, -0.2]}>
        <boxGeometry args={[2.6, 3.05, 0.3]} />
        <meshStandardMaterial color={MARBLE} roughness={0.7} />
        <Edges threshold={20} color={INK} lineWidth={1.4} />
      </mesh>
      {geo && (
        <mesh geometry={geo} position={[0, 3.1, -0.05]}>
          <meshStandardMaterial color={MARBLE} roughness={0.55} />
        </mesh>
      )}
    </group>
  );
}

/** Engraves the real images the curator found (README screenshots, homepage previews) for projects without a plate. */
function useFoundImages(gallery: Gallery, plates: Record<string, string>) {
  const [found, setFound] = useState<Record<string, string>>({});
  useEffect(() => {
    let live = true;
    const todo = gallery.projects.filter((p) => p.image && !plates[p.id]);
    const queue = [...todo];
    const worker = async () => {
      for (let p = queue.shift(); p && live; p = queue.shift()) {
        try {
          const res = await fetch(`/api/img?url=${encodeURIComponent(p.image)}`);
          if (!res.ok) continue;
          const bmp = await createImageBitmap(await res.blob());
          if (bmp.width < 200 || bmp.height < 120) continue; // icons and logos read badly as prints
          const url = engravePrint(bmp, bmp.width, bmp.height).toDataURL("image/jpeg", 0.88);
          const id = p.id;
          if (live) setFound((f) => ({ ...f, [id]: url }));
        } catch {}
      }
    };
    Promise.all([worker(), worker(), worker()]);
    return () => {
      live = false;
    };
  }, [gallery, plates]);
  return useMemo(() => ({ ...found, ...plates }), [found, plates]);
}

/** SVG plates become a 1024x1536 JPEG, so they store small and load like any other picture. */
async function rasterize(b: Blob): Promise<string> {
  if (!b.type.includes("svg")) {
    return await new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result));
      r.onerror = () => rej(r.error);
      r.readAsDataURL(b);
    });
  }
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

const MAX_PLATES = 12; // bounds the cost of one gallery

/** Engraves plates in the background while the visitor walks around; each one swaps in when it's ready. */
function useEngraving(gallery: Gallery, plates: Record<string, string>, enabled: boolean, onPlate: (id: string, url: string) => void) {
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const started = useRef(false);
  const cb = useRef(onPlate);
  useEffect(() => {
    cb.current = onPlate;
  });
  useEffect(() => {
    if (!enabled || started.current) return;
    started.current = true;
    const jobs = [...gallery.projects.filter((p) => !p.image), ...gallery.roles].filter((e) => e.scene && !plates[e.id]).slice(0, MAX_PLATES);
    if (jobs.length === 0) return;
    let done = 0;
    queueMicrotask(() => setProgress({ done: 0, total: jobs.length }));
    const queue = [...jobs];
    const worker = async () => {
      for (let job = queue.shift(); job; job = queue.shift()) {
        try {
          const r = await fetch("/api/paint", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ scene: job.scene }) });
          if (r.ok) cb.current(job.id, await rasterize(await r.blob()));
        } catch {}
        setProgress({ done: ++done, total: jobs.length });
      }
    };
    Promise.all(Array.from({ length: 6 }, worker));
  }, [enabled, gallery, plates]);
  return progress;
}

// ---------- camera ----------

/** Walks the camera through each view in turn: through a doorway first when the room changes. */
function Rig({ path }: { path: View[] }) {
  const { camera, pointer } = useThree();
  const look = useRef(path[path.length - 1].look.clone());
  const step = useRef(0);
  const last = useRef(path);
  useFrame((_, dt) => {
    if (last.current !== path) {
      last.current = path;
      step.current = 0;
    }
    const target = path[Math.min(step.current, path.length - 1)];
    const final = step.current >= path.length - 1;
    const k = 1 - Math.pow(final ? 0.0015 : 0.0004, dt);
    const sway = final ? V(pointer.x * 0.3, pointer.y * 0.15, 0) : V(0, 0, 0);
    camera.position.lerp(target.pos.clone().add(sway), k);
    look.current.lerp(target.look, k);
    camera.lookAt(look.current);
    if (!final && camera.position.distanceTo(target.pos) < 0.8) step.current++;
  });
  return null;
}

// ---------- shell ----------

const ROOM_NAME: Record<RoomId, string> = { works: "The Works", offices: "The Offices", rotunda: "The Honours" };
const NOUN: Record<RoomId, string> = { works: "Project", offices: "Role", rotunda: "Honour" };

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

export default function GalleryView({
  gallery,
  photo,
  plates,
  sample,
  shared,
  onLeave,
  onPlate,
}: {
  gallery: Gallery;
  photo: string;
  plates: Record<string, string>;
  sample: boolean;
  shared: boolean;
  onLeave: () => void;
  onPlate?: (id: string, url: string) => void;
}) {
  const [shareState, setShareState] = useState<"idle" | "copied" | "failed">("idle");
  async function share() {
    try {
      const link = await shareLink(gallery, photo);
      await navigator.clipboard.writeText(link);
      setShareState("copied");
    } catch {
      setShareState("failed");
    }
    setTimeout(() => setShareState("idle"), 2600);
  }
  const P = useMemo(() => plan(gallery), [gallery]);
  const [sel, setSel] = useState<number | null>(null); // null: standing before the bust
  const [path, setPath] = useState<View[]>([P.arrival]);
  const [catalogue, setCatalogue] = useState(false);
  const [font, setFont] = useState("");
  const ramp = useToonRamp();
  const [fresh, setFresh] = useState<Record<string, string>>({});
  const progress = useEngraving(gallery, plates, !sample && !shared, (id, url) => {
    setFresh((f) => ({ ...f, [id]: url }));
    onPlate?.(id, url);
  });
  const known = useMemo(() => ({ ...plates, ...fresh }), [plates, fresh]);
  const allPlates = useFoundImages(gallery, known);

  useEffect(() => {
    const fam = getComputedStyle(document.documentElement).getPropertyValue("--font-fell").trim() || "serif";
    Promise.all([document.fonts.load(`34px ${fam}`), document.fonts.load(`italic 34px ${fam}`)]).finally(() => setFont(fam));
  }, []);

  const roomOf = (i: number | null): RoomId => (i === null ? "rotunda" : P.stops[i].room);

  function go(next: number | null) {
    const from = roomOf(sel);
    const to = roomOf(next);
    const route: View[] = [];
    if (from !== to) {
      if (from !== "rotunda") route.push(P.door(from));
      if (to !== "rotunda") route.push(P.door(to));
    }
    route.push(next === null ? P.arrival : P.viewOf(P.stops[next]));
    setPath(route);
    setSel(next);
    setCatalogue(false);
  }

  const first = (room: RoomId) => {
    const i = P.stops.findIndex((s) => s.room === room);
    return i < 0 ? null : i;
  };
  const current = sel === null ? null : P.stops[sel];
  const inRoom = current ? P.stops.filter((s) => s.room === current.room) : [];
  const roomTotal = inRoom.length;

  function step(d: 1 | -1) {
    if (sel === null || !current) return;
    const n = sel + d;
    if (n >= 0 && n < P.stops.length && P.stops[n].room === current.room) go(n);
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      if (e.key === "ArrowRight" || e.key === "ArrowDown") step(1);
      if (e.key === "ArrowLeft" || e.key === "ArrowUp") step(-1);
      if (e.key === "Escape") go(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const fromGithub = gallery.projects.filter((p) => p.source !== "resume").length;
  const fromResume = gallery.projects.length - fromGithub;
  const jobs = gallery.roles.filter((r) => r.kind === "job").length;
  const schooling = gallery.roles.length - jobs;
  const worksStart = first("works");
  const officesStart = first("offices");
  const honoursStart = first("rotunda");
  const atRoomEnd = current && current.i === roomTotal - 1;

  return (
    <main className="gallery">
      <Canvas className="scene" camera={{ fov: 52, position: [0, 4, 14], near: 0.1, far: 220 }} dpr={[1, 2]} gl={{ antialias: true }}>
        <color attach="background" args={[PALETTE.vellum]} />
        <fog attach="fog" args={[PALETTE.vellum, 16, 58]} />
        <ambientLight intensity={1.5} />
        <directionalLight position={[4, 10, 6]} intensity={1.2} />
        {/* raking light across the relief so the carving reads */}
        <directionalLight position={[-5, 7, 5]} intensity={2.2} />
        <Suspense fallback={null}>
          {font && (
            <>
              <Rotunda ramp={ramp} font={font} rooms={{ works: gallery.projects.length > 0, offices: gallery.roles.length > 0 }} />
              <Bust photo={photo} name={gallery.sitter.name} ramp={ramp} font={font} onPick={() => go(null)} />
              {P.ring.map((s, i) => {
                const idx = P.stops.findIndex((st) => st.room === "rotunda" && st.i === i);
                return <Statue key={s.honour.id + i} s={s} ramp={ramp} font={font} active={sel === idx} onPick={() => go(idx)} />;
              })}
              {gallery.projects.length > 0 && <Hall frame={FRAMES.works} length={P.works.length} name="The Works" ramp={ramp} font={font} />}
              {gallery.roles.length > 0 && <Hall frame={FRAMES.offices} length={P.offices.length} name="The Offices" ramp={ramp} font={font} />}
              {P.works.hung.map((h, i) => {
                const idx = P.stops.findIndex((st) => st.room === "works" && st.i === i);
                return <Painting key={h.id + i} h={h} frame={FRAMES.works} ramp={ramp} font={font} active={sel === idx} plate={allPlates[h.id]} onPick={() => go(idx)} />;
              })}
              {P.offices.hung.map((h, i) => {
                const idx = P.stops.findIndex((st) => st.room === "offices" && st.i === i);
                return <Painting key={h.id + i} h={h} frame={FRAMES.offices} ramp={ramp} font={font} active={sel === idx} plate={allPlates[h.id]} onPick={() => go(idx)} />;
              })}
            </>
          )}
        </Suspense>
        <Rig path={path} />
      </Canvas>

      <header className="gallery-head">
        <button className="wordmark link-plain" onClick={onLeave} aria-label="Leave the gallery">
          GalleryMe
        </button>
        <div className="sitter" />
        <button className="btn ghost small" onClick={share} aria-live="polite">
          {shareState === "copied" ? "Link copied" : shareState === "failed" ? "Couldn't copy the link" : "Copy share link"}
        </button>
        <button className="btn ghost small" onClick={() => setCatalogue((c) => !c)} aria-expanded={catalogue}>
          {catalogue ? "Close the catalogue" : "Catalogue"}
        </button>
      </header>

      {sample && <p className="sample-flag">A sample gallery. Iris Calder is fictional.</p>}
      {progress && progress.done < progress.total && (
        <p className="engraving-chip" aria-live="polite">
          Engraving plates, {progress.done} of {progress.total} done. Paintings update as they finish.
        </p>
      )}
      {shared && (
        <p className="sample-flag">
          A gallery shared with you. <button className="link" onClick={onLeave}>Make your own</button>
        </p>
      )}

      {sel === null && !catalogue && (
        <section className="arrival" aria-label={`About ${gallery.sitter.name}`}>
          <p className="arrival-epithet">{gallery.sitter.epithet}</p>
          <h1>{gallery.sitter.name}</h1>
          <p className="arrival-role">{gallery.sitter.role}</p>
          <p className="arrival-statement">{gallery.sitter.statement}</p>
          <dl className="arrival-counts">
            {gallery.projects.length > 0 && (
              <div>
                <dt>{plural(gallery.projects.length, "project", "projects")}</dt>
                <dd>
                  {fromGithub && fromResume
                    ? `${fromGithub} from GitHub, ${fromResume} from the résumé`
                    : fromGithub
                      ? "from GitHub"
                      : "from the résumé"}
                </dd>
              </div>
            )}
            {gallery.roles.length > 0 && (
              <div>
                <dt>{plural(gallery.roles.length, "role", "roles")}</dt>
                <dd>{[jobs && plural(jobs, "job", "jobs"), schooling && `${schooling} in education and other posts`].filter(Boolean).join(", ")}</dd>
              </div>
            )}
            {gallery.honours.length > 0 && (
              <div>
                <dt>{plural(gallery.honours.length, "honour", "honours")}</dt>
                <dd>standing in this room</dd>
              </div>
            )}
          </dl>
          <div className="arrival-actions">
            {worksStart !== null && (
              <button className="btn primary" onClick={() => go(worksStart)}>
                Start the tour
              </button>
            )}
            {officesStart !== null && (
              <button className="btn ghost" onClick={() => go(officesStart)}>
                Visit the Offices
              </button>
            )}
            {honoursStart !== null && (
              <button className="link" onClick={() => go(honoursStart)}>
                See the honours
              </button>
            )}
          </div>
          <p className="hint">The bust is carved from {sample ? "a stand-in photo" : shared ? "their photo" : "your photo"}. Click any piece to walk to it.</p>
        </section>
      )}

      {catalogue && (
        <nav className="catalogue" aria-label="Catalogue">
          <section>
            <h2>The Rotunda</h2>
            <ul>
              <li>
                <button className={sel === null ? "on" : ""} onClick={() => go(null)}>
                  <span className="cat-title">Bust of {gallery.sitter.name}</span>
                  <span className="cat-sub">{gallery.sitter.role}</span>
                </button>
              </li>
              {P.stops.map((s, i) =>
                s.room === "rotunda" ? (
                  <li key={i}>
                    <button className={sel === i ? "on" : ""} onClick={() => go(i)}>
                      <span className="cat-title">{s.item.title}</span>
                      <span className="cat-sub">{s.item.subject}</span>
                    </button>
                  </li>
                ) : null,
              )}
            </ul>
          </section>
          {(["works", "offices"] as const).map((room) =>
            P.stops.some((s) => s.room === room) ? (
              <section key={room}>
                <h2>{ROOM_NAME[room]}</h2>
                <ul>
                  {P.stops.map((s, i) =>
                    s.room === room ? (
                      <li key={i}>
                        <button className={sel === i ? "on" : ""} onClick={() => go(i)}>
                          <span className="cat-title">{s.item.title}</span>
                          <span className="cat-sub">{s.room === "works" ? s.item.subject : s.room === "offices" ? `${s.item.position}, ${s.item.org}` : ""}</span>
                        </button>
                      </li>
                    ) : null,
                  )}
                </ul>
              </section>
            ) : null,
          )}
        </nav>
      )}

      {current && (
        <>
          <p className="counter" aria-live="polite">
            <span className="counter-room">{ROOM_NAME[current.room]}</span>
            {NOUN[current.room]} {current.i + 1} of {roomTotal}
          </p>
          <aside className="placard" key={sel}>
            {current.room === "works" && (
              <>
                <h2>{current.item.title}</h2>
                <p className="placard-subject">{current.item.year ? `${current.item.subject}, ${current.item.year}` : current.item.subject}</p>
                <p className="placard-medium">
                  {current.item.medium}. {current.item.source === "resume" ? "From the résumé." : current.item.source === "both" ? "On GitHub and the résumé." : "From GitHub."}
                </p>
                <p className="placard-desc">{current.item.description}</p>
                {current.item.highlights.length > 0 && (
                  <ul className="placard-highlights">
                    {current.item.highlights.map((h, i) => (
                      <li key={i}>{h}</li>
                    ))}
                  </ul>
                )}
                {current.item.link && (
                  <a className="btn ghost small" href={current.item.link} target="_blank" rel="noreferrer">
                    Open the project
                  </a>
                )}
              </>
            )}
            {current.room === "offices" && (
              <>
                <h2>{current.item.title}</h2>
                <p className="placard-subject">
                  {current.item.position}, {current.item.org}
                </p>
                {current.item.year && <p className="placard-medium">{current.item.year}</p>}
                <p className="placard-desc">{current.item.summary}</p>
                {current.item.highlights.length > 0 && (
                  <ul className="placard-highlights">
                    {current.item.highlights.map((h, i) => (
                      <li key={i}>{h}</li>
                    ))}
                  </ul>
                )}
              </>
            )}
            {current.room === "rotunda" && (
              <>
                <h2>{current.item.title}</h2>
                <p className="placard-subject">{current.item.year ? `${current.item.subject}, ${current.item.year}` : current.item.subject}</p>
                <p className="placard-desc">{current.item.description}</p>
              </>
            )}
          </aside>
          <div className="tour">
            <button className="btn ghost small" onClick={() => step(-1)} disabled={current.i === 0}>
              Previous
            </button>
            {atRoomEnd && current.room === "works" && officesStart !== null ? (
              <button className="btn primary small" onClick={() => go(officesStart)}>
                Visit the Offices
              </button>
            ) : atRoomEnd ? (
              <button className="btn primary small" onClick={() => go(null)}>
                Back to the bust
              </button>
            ) : (
              <button className="btn ghost small" onClick={() => step(1)}>
                Next
              </button>
            )}
            {!atRoomEnd && (
              <button className="link" onClick={() => go(null)}>
                Back to the bust
              </button>
            )}
          </div>
        </>
      )}
    </main>
  );
}
