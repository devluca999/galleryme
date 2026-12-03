"use client";

import { useEffect, useRef, useState } from "react";
import type { Motif } from "@/lib/schema";
import { paintCanvas } from "@/lib/paintings";

/** An engraved plate from /public/plates, or a drawn one if the file isn't there. */
export default function Plate({ src, motif, seed, alt, className }: { src: string; motif: Motif; seed: string; alt: string; className?: string }) {
  const [url, setUrl] = useState(src);
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    // The server-rendered <img> may have failed before React attached onError.
    const img = ref.current;
    if (img && img.complete && img.naturalWidth === 0) setFailed(true);
  }, []);
  useEffect(() => {
    if (failed) setUrl(paintCanvas(motif, seed).toDataURL("image/jpeg", 0.9));
  }, [failed, motif, seed]);
  // eslint-disable-next-line @next/next/no-img-element
  return <img ref={ref} src={url} alt={alt} className={className} onError={() => setFailed(true)} decoding="async" />;
}
