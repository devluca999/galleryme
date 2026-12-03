import type { Metadata } from "next";
import { IM_Fell_English, Instrument_Sans } from "next/font/google";
import "./globals.css";

const fell = IM_Fell_English({
  variable: "--font-fell",
  weight: "400",
  style: ["normal", "italic"],
  subsets: ["latin"],
});

const sans = Instrument_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "GalleryMe — your work, hung as a gallery",
  description: "Turn a portrait, a résumé and a GitHub profile into a walkable gallery of your work.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${fell.variable} ${sans.variable}`}>
      <body>
        {children}
        <svg className="grain" aria-hidden="true">
          <filter id="grain-filter">
            <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="3" stitchTiles="stitch" />
            <feColorMatrix values="0 0 0 0 0.17  0 0 0 0 0.12  0 0 0 0 0.1  0 0 0 0.55 0" />
          </filter>
          <rect width="100%" height="100%" filter="url(#grain-filter)" />
        </svg>
      </body>
    </html>
  );
}
