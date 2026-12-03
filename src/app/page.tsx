"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import Intake, { type Commission } from "@/components/Intake";
import Ritual from "@/components/Ritual";
import { SAMPLE_GALLERY } from "@/lib/sample";
import { placeholderSitter } from "@/lib/ink";
import { loadLast, saveLast, type Saved } from "@/lib/store";
import { readShare } from "@/lib/share";

const GalleryView = dynamic(() => import("@/components/GalleryView"), { ssr: false });

// Engraved plates for the sample gallery, when the files exist in /public/plates.
const SAMPLE_PLATES: Record<string, string> = {
  tally: "/plates/sample-tally.jpg",
  "slow-river": "/plates/sample-slow-river.jpg",
  atlas: "/plates/sample-atlas.jpg",
  orrery: "/plates/sample-orrery.jpg",
  meridian: "/plates/sample-office.jpg",
  harbor: "/plates/sample-city.jpg",
};

type Phase =
  | { name: "intake" }
  | { name: "ritual"; commission: Commission }
  | ({ name: "gallery"; sample: boolean; shared?: boolean } & Saved);

export default function Home() {
  const [phase, setPhase] = useState<Phase>({ name: "intake" });
  const [saved, setSaved] = useState<Saved | null>(null);

  useEffect(() => {
    readShare(location.hash).then((shared) => {
      if (shared) setPhase({ name: "gallery", sample: false, shared: true, gallery: shared.gallery, photo: shared.photo, plates: {} });
    });
  }, []);

  useEffect(() => {
    loadLast().then((s) => setSaved(s && Array.isArray(s.gallery?.projects) && s.photo ? s : null));
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [phase.name]);

  if (phase.name === "ritual") {
    return (
      <Ritual
        commission={phase.commission}
        onDone={(gallery, plates) => {
          const s: Saved = { gallery, plates, photo: phase.commission.photo };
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
        photo={phase.photo}
        plates={phase.plates}
        sample={phase.sample}
        shared={!!phase.shared}
        onPlate={(id, url) => {
          if (phase.sample || phase.shared) return;
          setPhase((ph) => {
            if (ph.name !== "gallery") return ph;
            const next = { ...ph, plates: { ...ph.plates, [id]: url } };
            saveLast({ gallery: next.gallery, photo: next.photo, plates: next.plates }).catch(() => {});
            return next;
          });
        }}
        onLeave={() => {
          if (location.hash) history.replaceState(null, "", "/");
          setPhase({ name: "intake" });
        }}
      />
    );
  }

  return (
    <Intake
      savedName={saved?.gallery.sitter.name ?? null}
      onCommission={(c) => setPhase({ name: "ritual", commission: c })}
      onOpenSaved={() => saved && setPhase({ name: "gallery", sample: false, ...saved })}
      onSample={() => {
        const open = (photo: string) =>
          setPhase({ name: "gallery", sample: true, gallery: SAMPLE_GALLERY, photo, plates: SAMPLE_PLATES });
        const img = new Image();
        img.onload = () => open(img.src);
        img.onerror = () => open(placeholderSitter().toDataURL("image/jpeg", 0.9));
        img.src = "/plates/sample-sitter.jpg";
      }}
    />
  );
}
