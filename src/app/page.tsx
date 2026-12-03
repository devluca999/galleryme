"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import Intake, { type Commission } from "@/components/Intake";
import Ritual from "@/components/Ritual";
import type { Gallery } from "@/lib/schema";
import { SAMPLE_GALLERY } from "@/lib/sample";
import { engrave, placeholderSitter } from "@/lib/ink";

const GalleryView = dynamic(() => import("@/components/GalleryView"), { ssr: false });

type Phase =
  | { name: "intake" }
  | { name: "ritual"; commission: Commission }
  | { name: "gallery"; gallery: Gallery; portrait: string; sample: boolean };

const SAVE_KEY = "galleryme:last";

export default function Home() {
  const [phase, setPhase] = useState<Phase>({ name: "intake" });
  const [saved, setSaved] = useState<{ gallery: Gallery; portrait: string } | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) setSaved(JSON.parse(raw));
    } catch {}
  }, []);

  if (phase.name === "ritual") {
    return (
      <Ritual
        commission={phase.commission}
        onDone={(gallery) => {
          const portrait = phase.commission.engraving;
          try {
            localStorage.setItem(SAVE_KEY, JSON.stringify({ gallery, portrait }));
          } catch {}
          setSaved({ gallery, portrait });
          setPhase({ name: "gallery", gallery, portrait, sample: false });
        }}
        onCancel={() => setPhase({ name: "intake" })}
      />
    );
  }

  if (phase.name === "gallery") {
    return (
      <GalleryView
        gallery={phase.gallery}
        portrait={phase.portrait}
        sample={phase.sample}
        onLeave={() => setPhase({ name: "intake" })}
      />
    );
  }

  return (
    <Intake
      saved={saved}
      onCommission={(c) => setPhase({ name: "ritual", commission: c })}
      onOpenSaved={() => saved && setPhase({ name: "gallery", ...saved, sample: false })}
      onSample={() => {
        const src = placeholderSitter();
        const portrait = engrave(src, src.width, src.height).toDataURL("image/jpeg", 0.9);
        setPhase({ name: "gallery", gallery: SAMPLE_GALLERY, portrait, sample: true });
      }}
    />
  );
}
