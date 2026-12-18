import { it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { apply } from "../lib/mutations";
import {
  duplicate,
  emptyJob,
  initial,
  jobSchema,
  Options,
  today,
} from "../lib/model";
import { decrypt, encrypt, members } from "../lib/store";
import { renderPdf } from "../lib/pdf";
import { extractText } from "unpdf";
const team = ["a@example.com", "b@example.com"];
const a = team[0],
  b = team[1];
const job = {
  ...emptyJob(),
  title: "Ingénieur",
  company: "Démo",
  url: "https://example.test/jobs/123?utm_source=x",
};
it("deduplicates across sources and blocks active content", () => {
  expect(
    duplicate(job, {
      ...job,
      title: "Engineer",
      url: "https://example.test/jobs/123",
    }),
  ).toBe(true);
  expect(
    jobSchema.safeParse({ ...job, url: "javascript:alert(1)" }).success,
  ).toBe(false);
});
it("keeps actors, version links and prevents stale changes", () => {
  const s = initial();
  apply(s, { type: "job", value: job }, a, team);
  apply(s, { type: "review", id: job.id }, b, team);
  expect(s.jobs[0]).toMatchObject({ addedBy: a, reviewedBy: b });
  expect(() =>
    apply(s, { type: "job", value: { ...job, rev: 1 } }, a, team),
  ).toThrow();
  const o: Options = {
    job: job.id,
    kind: "CV",
    language: "English",
    tone: "Direct",
    length: "Standard",
    layout: "ATS",
    recipient: "",
    persona: "RH",
  };
  for (const body of ["A", "B"])
    apply(s, { type: "document", value: { ...o, body } }, b, team);
  apply(
    s,
    {
      type: "job",
      value: { ...s.jobs[0], cv: s.docs[1].id, status: "Envoyée" },
    },
    a,
    team,
  );
  expect(s.docs.find((d) => d.id === s.jobs[0].cv)).toMatchObject({
    version: 1,
    body: "A",
    actor: b,
  });
  expect(() =>
    apply(
      s,
      { type: "job", value: { ...s.jobs[0], letter: s.docs[0].id } },
      b,
      team,
    ),
  ).toThrow();
  expect(() =>
    apply(
      s,
      {
        type: "ticket",
        value: {
          id: crypto.randomUUID(),
          rev: 0,
          owner: "stranger",
          due: today(),
          job: "",
          note: "",
          title: "Task",
          done: false,
        },
      },
      a,
      team,
    ),
  ).toThrow();
});
it("binds personal keys to an owner and provider", () => {
  vi.stubEnv("KEY_ENCRYPTION_SECRET", randomBytes(32).toString("base64"));
  const encoded = encrypt("dummy-key", a);
  expect(encoded).not.toContain("dummy-key");
  expect(decrypt(encoded, a)).toBe("dummy-key");
  expect(() => decrypt(encoded, b)).toThrow();
  vi.unstubAllEnvs();
});
it("requires two or three distinct users", () => {
  vi.stubEnv("ALLOWED_EMAILS", team.join(","));
  expect(members()).toEqual(team);
  vi.stubEnv("ALLOWED_EMAILS", team.join(",") + ",c@example.com,d@example.com");
  expect(() => members()).toThrow();
  vi.unstubAllEnvs();
});
it("applies the Supabase migration and denies direct reads", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      "create role anon;create role authenticated;create role service_role bypassrls;",
    );
    await db.exec(readFileSync("supabase/migrations/001_careerly.sql", "utf8"));
    await db.exec(
      "set role service_role;insert into careerly(name,payload) values('workspace','{}');reset role;set role authenticated",
    );
    await expect(db.query("select * from careerly")).rejects.toThrow(
      /permission denied/,
    );
  } finally {
    await db.close();
  }
});
it("exports selectable accented text", async () => {
  const buffer = await renderPdf({
    kind: "CV",
    layout: "Moderne",
    body: "Camille Martin\nEXPÉRIENCE\nIngénieure biomédicale",
  });
  const data = await extractText(new Uint8Array(buffer), { mergePages: true });
  expect(data.text).toContain("Ingénieure biomédicale");
});
it("imports only relevant jobs and tolerates a broken source", async () => {
  const { collect } = await import("../lib/sources");
  vi.stubEnv("GREENHOUSE_BOARDS", "demo");
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      url.includes("greenhouse")
        ? Response.json({
            jobs: [
              {
                title: "Ingénieur biomédical",
                company_name: "Demo",
                location: { name: "Paris" },
                content: "&lt;p&gt;CDI&lt;/p&gt;",
                absolute_url: "https://example.test/1",
              },
              { title: "Sales", absolute_url: "https://example.test/2" },
            ],
          })
        : new Response(null, { status: 503 }),
    ),
  );
  try {
    const result = await collect(initial().settings.searches);
    expect(result.errors).toContain("Remotive");
    expect(result.jobs).toHaveLength(1);
    expect(result.jobs[0]).toMatchObject({
      description: "CDI",
      company: "Demo",
    });
  } finally {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  }
});
it("reads the Adzuna employer and place from display_name", async () => {
  const { collect } = await import("../lib/sources");
  for (const key of ["ADZUNA_APP_ID", "ADZUNA_APP_KEY"])
    vi.stubEnv(key, "fixture");
  const result = (company: unknown, location: unknown, id: number) => ({
    title: "Ingénieur d'application F/H",
    company,
    location,
    description: "Ingénieur d'application biomédical, CDI à Paris.",
    redirect_url: "https://www.adzuna.fr/details/" + id,
  });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      url.startsWith("https://api.adzuna.com/")
        ? Response.json({
            results: [
              result(
                { __CLASS__: "Company", display_name: "BOW MEDICAL" },
                {
                  __CLASS__: "Location",
                  display_name: "Paris, Ile-de-France",
                  area: ["France", "Ile-de-France", "Paris"],
                },
                5993406221,
              ),
              result(
                { display_name: "Autre" },
                { area: ["France", "Ile-de-France", "Paris"] },
                2,
              ),
            ],
          })
        : new Response(null, { status: 503 }),
    ),
  );
  try {
    const { jobs } = await collect(initial().settings.searches);
    expect(jobs.map((j) => [j.company, j.location])).toEqual([
      ["BOW MEDICAL", "Paris, Ile-de-France"],
      ["Autre", "Paris"],
    ]);
  } finally {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  }
});
