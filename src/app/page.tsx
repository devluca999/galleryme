"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import Intake, { type Commission } from "@/components/Intake";
import Ritual from "@/components/Ritual";
import { SAMPLE_GALLERY } from "@/lib/sample";
import { engrave, placeholderSitter } from "@/lib/ink";
import { loadLast, saveLast, type Saved } from "@/lib/store";

const GalleryView = dynamic(() => import("@/components/GalleryView"), { ssr: false });

// Engraved plates for the sample gallery, when the files exist in /public/plates.
const SAMPLE_PLATES: Record<string, string> = {
  tally: "/plates/sample-tally.jpg",
  "slow-river": "/plates/sample-slow-river.jpg",
  atlas: "/plates/sample-atlas.jpg",
  orrery: "/plates/sample-orrery.jpg",
  "office-staff": "/plates/sample-office.jpg",
  "office-senior": "/plates/sample-city.jpg",
};

type Phase =
  | { name: "intake" }
  | { name: "ritual"; commission: Commission }
  | ({ name: "gallery"; sample: boolean } & Saved);

export default function Home() {
  const [phase, setPhase] = useState<Phase>({ name: "intake" });
  const [saved, setSaved] = useState<Saved | null>(null);

  useEffect(() => {
    loadLast().then(setSaved);
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [phase.name]);

  if (phase.name === "ritual") {
    return (
      <Ritual
        commission={phase.commission}
        onDone={(gallery, plates) => {
          const s: Saved = { gallery, plates, portrait: phase.commission.engraving };
          saveLast(s).catch(() => {});
          setSaved(s);
          setPhase({ name: "gallery", sample: false, ...s });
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
        plates={phase.plates}
        sample={phase.sample}
        onLeave={() => setPhase({ name: "intake" })}
      />
    );
  }

  return (
    <Intake
      savedName={saved?.gallery.sitter.name ?? null}
      onCommission={(c) => setPhase({ name: "ritual", commission: c })}
      onOpenSaved={() => saved && setPhase({ name: "gallery", sample: false, ...saved })}
      onSample={() => {
        const open = (portrait: string) =>
          setPhase({ name: "gallery", sample: true, gallery: SAMPLE_GALLERY, portrait, plates: SAMPLE_PLATES });
        const img = new Image();
        img.onload = () => open(img.src);
        img.onerror = () => {
          const src = placeholderSitter();
          open(engrave(src, src.width, src.height).toDataURL("image/jpeg", 0.9));
        };
        img.src = "/plates/sample-portrait.jpg";
      }}
    />
  );
}
