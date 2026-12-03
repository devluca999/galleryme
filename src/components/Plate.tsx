"use client";

import { useCallback, useMemo, useState } from "react";
import type { Motif } from "@/lib/schema";
import { paintCanvas } from "@/lib/paintings";

/** An engraved plate from /public/plates, or a drawn one if the file isn't there. */
export default function Plate({ src, motif, seed, alt, className }: { src: string; motif: Motif; seed: string; alt: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  const url = useMemo(() => (failed ? paintCanvas(motif, seed).toDataURL("image/jpeg", 0.9) : src), [failed, motif, seed, src]);
  // The server-rendered <img> may have failed before React attached onError.
  const ref = useCallback((img: HTMLImageElement | null) => {
    if (img && img.complete && img.naturalWidth === 0) queueMicrotask(() => setFailed(true));
  }, []);
  // eslint-disable-next-line @next/next/no-img-element
  return <img ref={ref} src={url} alt={alt} className={className} onError={() => setFailed(true)} decoding="async" />;
}
