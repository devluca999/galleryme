import * as z from "zod";

export const MOTIFS = [
  "orrery",
  "machine",
  "architecture",
  "tree",
  "waves",
  "constellation",
  "map",
  "anatomy",
  "still_life",
  "city",
] as const;

export const STATUE_FORMS = ["bust", "laurel", "obelisk", "urn", "column", "sphere"] as const;

export const ExhibitSchema = z.object({
  id: z.string().describe("Short kebab-case id, unique in the gallery"),
  kind: z.enum(["painting", "statue"]).describe("Paintings for works and roles; statues for honours, awards and milestones"),
  motif: z.enum(MOTIFS).describe("Engraving motif for a painting. Pick the one that best fits the work"),
  form: z.enum(STATUE_FORMS).describe("Sculpture form for a statue"),
  title: z.string().describe("Evocative gallery title in the manner of an old master, e.g. 'The Ledger That Balanced Itself'"),
  subject: z.string().describe("The plain, real name of the project, role or honour"),
  year: z.string().describe("Year or range, e.g. '2023' or '2019 to 2022'. An empty string if the inputs don't say"),
  medium: z.string().describe("The real stack or discipline, phrased like a medium, e.g. 'Rust and WebAssembly'"),
  description: z.string().describe("Two or three plain sentences on what it is and why it matters"),
  highlights: z.array(z.string()).describe("Two to four concrete facts: numbers, outcomes, scope"),
  scene: z
    .string()
    .describe(
      "For paintings: what the engraving shows, 25 to 50 words. One concrete visual allegory of the work built from objects, machines, architecture, instruments or landscape. Describe composition and objects only. No people, no faces, no text, no logos, no screens or UI. For statues: an empty string",
    ),
  link: z.string().describe("A real URL from the inputs, or an empty string"),
  source: z.enum(["github", "resume", "both"]),
});

export const WingSchema = z.object({
  name: z.string().describe("Wing name, e.g. 'The Works', 'The Offices', 'The Honours'"),
  epigraph: z.string().describe("One short line describing what hangs in this wing"),
  exhibits: z.array(ExhibitSchema),
});

export const GallerySchema = z.object({
  sitter: z.object({
    name: z.string(),
    role: z.string().describe("Current or most recent role, plainly"),
    epithet: z.string().describe("A short honorific in the old manner, e.g. 'Builder of Quiet Systems'"),
    statement: z.string().describe("Curator's opening statement, three sentences at most, third person"),
    portraitNote: z.string().describe("One sentence on the portrait's composition and mood. Never comment on body, age, race or attractiveness"),
  }),
  wings: z.array(WingSchema),
});

export type Exhibit = z.infer<typeof ExhibitSchema>;
export type Wing = z.infer<typeof WingSchema>;
export type Gallery = z.infer<typeof GallerySchema>;
export type Motif = (typeof MOTIFS)[number];
export type StatueForm = (typeof STATUE_FORMS)[number];

export type StageId = "identity" | "analysis" | "gallery";

export type CurateEvent =
  | { type: "stage"; stage: StageId; status: "active" | "done"; note?: string }
  | { type: "note"; text: string }
  | { type: "count"; exhibits: number }
  | { type: "gallery"; gallery: Gallery }
  | { type: "error"; message: string };
