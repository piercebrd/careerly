import { z } from "zod";
export const stages = [
  "À étudier",
  "Prête à envoyer",
  "Envoyée",
  "Entretien",
  "Offre reçue",
  "Refusée",
] as const;
export const tasks = [
  "Évaluation",
  "CV",
  "Lettre",
  "Réseau",
  "Entretien",
  "Veille",
  "Import",
] as const;
export const vendors = ["OpenAI", "Anthropic"] as const;
export type Vendor = (typeof vendors)[number];
export type Task = (typeof tasks)[number];
const text = z.string().trim().max(800),
  required = text.min(1),
  long = z.string().trim().max(24000);
export const url = z.union([
  z.literal(""),
  z.url({ protocol: /^https?$/ }).max(3000),
]);
export const id = z.uuid();
export const day = z.iso.date();
export const profileSchema = z.object({
  name: text,
  email: text,
  phone: text,
  city: text,
  title: text,
  summary: long,
  experience: long,
  projects: long,
  skills: long,
  education: long,
  metrics: long,
  languages: long,
});
export type Profile = z.infer<typeof profileSchema>;
export const profileLabels: Record<keyof Profile, string> = {
  name: "Nom complet",
  email: "E-mail",
  phone: "Téléphone",
  city: "Ville",
  title: "Titre professionnel",
  summary: "Présentation",
  experience: "Expériences",
  projects: "Projets",
  skills: "Compétences",
  education: "Formation",
  metrics: "Résultats chiffrés",
  languages: "Langues",
};
export const blankProfile = profileSchema.parse(
  Object.fromEntries(Object.keys(profileLabels).map((k) => [k, ""])),
);
// Absent in searches saved before these criteria existed: read them through criteria().
export const searchDefaults = {
  maxSalary: "60k",
  excludeTitles:
    "software engineer, software developer, ingénieur logiciel, développeur, développeuse, developer, full stack, fullstack, backend, back end, frontend, front end, devops",
};
export const searchSchema = z.object({
  id,
  roles: required,
  location: required,
  country: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z]{2}$/),
  contract: text,
  remote: text,
  salary: text,
  avoid: text,
  maxSalary: text.default(searchDefaults.maxSalary),
  excludeTitles: text.default(searchDefaults.excludeTitles),
  active: z.boolean(),
});
export type Search = z.infer<typeof searchSchema>;
export const newSearch = (): Search => ({
  id: crypto.randomUUID(),
  roles: "Ingénieur biomédical",
  location: "Paris",
  country: "fr",
  contract: "",
  remote: "",
  salary: "",
  avoid: "",
  ...searchDefaults,
  active: true,
});
export const criteria = (s: Search) => ({
  maxSalary: s.maxSalary ?? searchDefaults.maxSalary,
  excludeTitles: s.excludeTitles ?? searchDefaults.excludeTitles,
});
export const routeSchema = z.object({
  provider: z.enum(vendors),
  model: z
    .string()
    .trim()
    .regex(/^[\w.:-]{1,100}$/),
});
export type ModelRoute = z.infer<typeof routeSchema>;
export const routesSchema = z.record(z.enum(tasks), routeSchema);
export function defaultRoute(task: Task, provider: Vendor): ModelRoute {
  if (provider === "OpenAI") return { provider, model: "gpt-5.4-mini" };
  const writing = ["CV", "Lettre", "Entretien"].includes(task);
  return {
    provider,
    model: writing ? "claude-sonnet-5-5" : "claude-haiku-5-5",
  };
}
export function sameRoute(a: ModelRoute, b: ModelRoute) {
  return a.provider === b.provider && a.model === b.model;
}
export const settingsSchema = z.object({
  searches: z.array(searchSchema).min(1).max(5),
  routes: routesSchema,
  threshold: z.int().min(0).max(100),
  weights: z.tuple([
    z.int().min(1).max(10),
    z.int().min(1).max(10),
    z.int().min(1).max(10),
  ]),
  automation: z.boolean(),
  email: z.boolean(),
  limit: z.int().min(0).max(5000),
  priceIn: z.number().min(0).max(500),
  priceOut: z.number().min(0).max(1000),
});
export type Settings = z.infer<typeof settingsSchema>;
export const defaults = (): Settings =>
  settingsSchema.parse({
    searches: [newSearch()],
    routes: Object.fromEntries(
      tasks.map((t) => [t, defaultRoute(t, "OpenAI")]),
    ),
    threshold: 75,
    weights: [5, 3, 2],
    automation: true,
    email: false,
    limit: 300,
    priceIn: 1,
    priceOut: 5,
  });
const entity = z.object({ id, rev: z.int().nonnegative() });
const link = z.union([id, z.literal("")]);
export const scoreSchema = z.object({
  score: z.int().min(0).max(100),
  pros: z.array(required).max(5),
  cons: z.array(required).max(5),
});
export const jobSchema = entity.extend({
  title: required,
  company: required,
  location: text,
  url,
  description: long,
  context: long,
  salary: text,
  source: required,
  status: z.enum(stages),
  cv: link,
  letter: link,
});
export type JobInput = z.infer<typeof jobSchema>;
export const emptyJob = (): JobInput => ({
  id: crypto.randomUUID(),
  rev: 0,
  title: "",
  company: "",
  location: "",
  url: "",
  description: "",
  context: "",
  salary: "",
  source: "Manuel",
  status: stages[0],
  cv: "",
  letter: "",
});
export type Stamp = { actor: string; at: string };
export type Job = JobInput &
  Stamp & {
    created: string;
    addedBy: string;
    reviewedBy?: string;
    analysis?: z.infer<typeof scoreSchema>;
    scoredBy?: string;
    analysisProfileRev?: number;
    analysisSettingsRev?: number;
  };
export const ticketSchema = entity.extend({
  title: required,
  due: day,
  owner: required,
  done: z.boolean(),
  job: link,
  note: long,
});
export type Ticket = z.infer<typeof ticketSchema> & Stamp;
export const contactSchema = entity.extend({
  company: required,
  name: required,
  role: required,
  url,
  notes: long,
  job: link,
  stage: z.enum(["À contacter", "Contacté", "Réponse", "À relancer"]),
});
export type Contact = z.infer<typeof contactSchema> & Stamp;
export const kinds = ["CV", "Lettre", "Réseau", "Entretien"] as const;
export const options = z.object({
  kind: z.enum(kinds),
  job: id,
  language: z.enum(["Français", "English"]),
  tone: z.enum(["Direct", "Chaleureux", "Formel"]),
  length: z.enum(["Court", "Standard", "Long"]),
  persona: required,
  recipient: text,
  layout: z.enum(["ATS", "Moderne"]),
});
export type Options = z.infer<typeof options>;
export const docSchema = options.extend({ body: long.min(1) });
export type Doc = z.infer<typeof docSchema> &
  Stamp & { id: string; version: number };
export type Digest = Stamp & {
  matches?: { title: string; url: string; score: number; reason: string }[];
  coverage?: string;
  body: string;
  links: { title: string; url: string }[];
};
export type Activity = Stamp & {
  title: string;
  ref?: string;
  comment?: string;
};
export type State = {
  profile: Profile;
  profileRev: number;
  settings: Settings;
  settingsRev: number;
  jobs: Job[];
  docs: Doc[];
  tickets: Ticket[];
  contacts: Contact[];
  events: Activity[];
  digests: Digest[];
  usage: (Stamp & {
    task: Task;
    provider?: Vendor;
    model: string;
    input: number;
    output: number;
    failed: boolean;
  })[];
  lastRun?: string;
  lastReviewRun?: string;
};
export function today(d = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" }).format(
    d,
  );
}
export const initial = (): State => ({
  profile: blankProfile,
  profileRev: 0,
  settings: defaults(),
  settingsRev: 0,
  jobs: [],
  docs: [],
  tickets: [],
  contacts: [],
  events: [],
  digests: [],
  usage: [],
});
export type View = {
  state: State;
  me: string;
  members: string[];
  demo: boolean;
  keys: Record<Vendor, { personal: boolean; shared: boolean }>;
  sources: string[];
  revision: number;
};
export const command = z.discriminatedUnion("type", [
  z.object({ type: z.literal("job"), value: jobSchema }),
  z.object({ type: z.literal("review"), id }),
  z.object({ type: z.literal("profile"), value: profileSchema, rev: z.int() }),
  z.object({
    type: z.literal("settings"),
    value: settingsSchema,
    rev: z.int(),
  }),
  z.object({ type: z.literal("routes"), value: routesSchema, rev: z.int() }),
  z.object({ type: z.literal("ticket"), value: ticketSchema }),
  z.object({ type: z.literal("contact"), value: contactSchema }),
  z.object({ type: z.literal("document"), value: docSchema }),
  z.object({ type: z.literal("comment"), id, body: required }),
  z.object({
    type: z.literal("key"),
    provider: z.enum(vendors),
    key: z.union([z.literal(""), z.string().trim().min(12).max(512)]),
  }),
  z.object({ type: z.literal("score"), id }),
  z.object({ type: z.literal("generate"), value: options }),
  z.object({ type: z.literal("discover") }),
  z.object({ type: z.literal("digest") }),
  z.object({ type: z.literal("extract"), text: long.min(1) }),
  z.object({ type: z.literal("parseJob"), text: long.min(1) }),
]);
export type Command = z.infer<typeof command>;
export function taskFor(c: Command): Task | undefined {
  switch (c.type) {
    case "score":
    case "discover":
      return "Évaluation";
    case "digest":
      return "Veille";
    case "generate":
      return c.value.kind;
    case "extract":
    case "parseJob":
      return "Import";
  }
}
export type Result = {
  message?: string;
  draft?: string;
  profile?: Profile;
  job?: Partial<JobInput>;
};
export class Problem extends Error {}
export function canonical(s: string) {
  return s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
export function duplicate(a: JobInput, b: JobInput) {
  const clean = (s: string) => {
    const u = new URL(s);
    return (
      u.host +
      u.pathname.replace(/\/$/, "") +
      (u.searchParams.get("jk") ||
        u.searchParams.get("id") ||
        u.searchParams.get("currentJobId") ||
        "")
    );
  };
  return (
    !!(a.url && b.url && clean(a.url) === clean(b.url)) ||
    (["title", "company", "location"] as const).every(
      (k) => canonical(a[k]) === canonical(b[k]),
    )
  );
}
export function monthCount(s: State) {
  return s.usage.filter(
    (u) => today(new Date(u.at)).slice(0, 7) === today().slice(0, 7),
  );
}
