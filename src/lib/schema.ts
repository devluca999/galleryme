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

const scene = z
  .string()
  .describe(
    "What the engraving shows, 25 to 50 words. One concrete visual allegory built from objects, machines, buildings, instruments or landscape. Composition and objects only. No people, no faces, no text, no logos, no screens or UI",
  );
const motif = z.enum(MOTIFS).describe("The drawn motif used if the engraving can't be made. Pick the closest");
const year = z.string().describe("Year or range, e.g. '2023' or '2019 to 2022'. An empty string if the inputs don't say");

export const ProjectSchema = z.object({
  id: z.string().describe("Short kebab-case id, unique in the gallery"),
  title: z.string().describe("Gallery title in the manner of an old painting that still hints at the work, e.g. 'The Ledger That Balanced Itself'"),
  subject: z.string().describe("The real name of the project or repository"),
  year,
  medium: z.string().describe("The real stack, phrased like a medium, e.g. 'Rust and WebAssembly'"),
  description: z.string().describe("Two or three plain sentences on what it is and why it matters"),
  highlights: z.array(z.string()).describe("Two to four concrete facts: numbers, outcomes, scope"),
  scene,
  motif,
  link: z.string().describe("A real URL from the inputs, or an empty string"),
  image: z.string().describe("One image URL for this project copied exactly from the GitHub digest (the repo's images list or the portfolio images), or an empty string. Never make one up"),
  source: z.enum(["github", "resume", "both"]).describe("Where this project was found"),
});

export const RoleSchema = z.object({
  id: z.string().describe("Short kebab-case id, unique in the gallery"),
  kind: z.enum(["job", "education", "other"]),
  title: z.string().describe("Gallery title in the manner of an old painting, e.g. 'The Architect at Her Drafting Table'"),
  position: z.string().describe("The real job title, degree or position"),
  org: z.string().describe("The real employer, school or organisation"),
  year,
  summary: z.string().describe("Two plain sentences on what they did there"),
  highlights: z.array(z.string()).describe("Two to four concrete facts from the résumé"),
  scene,
  motif,
});

export const HonourSchema = z.object({
  id: z.string().describe("Short kebab-case id, unique in the gallery"),
  title: z.string().describe("Statue title, e.g. 'The Laurel of Reliability'"),
  subject: z.string().describe("The real award, talk, paper, certification or milestone"),
  year,
  description: z.string().describe("One or two plain sentences"),
  form: z.enum(STATUE_FORMS).describe("The sculpture that stands for it"),
});

export const GallerySchema = z.object({
  sitter: z.object({
    name: z.string(),
    role: z.string().describe("Current or most recent role, plainly"),
    epithet: z.string().describe("A short honorific in the old manner, e.g. 'Builder of Quiet Systems'"),
    statement: z.string().describe("Two or three sentences, third person, on what this person makes and how"),
    portraitNote: z.string().describe("One sentence on the portrait's composition, light and mood. Never the person's body, age, race or looks"),
  }),
  projects: z.array(ProjectSchema).describe("Every project worth showing, from GitHub and the résumé, strongest first"),
  roles: z.array(RoleSchema).describe("Jobs, then education and other positions from the résumé, most recent first"),
  honours: z.array(HonourSchema),
});

export type Project = z.infer<typeof ProjectSchema>;
export type Role = z.infer<typeof RoleSchema>;
export type Honour = z.infer<typeof HonourSchema>;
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
