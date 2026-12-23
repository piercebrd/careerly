import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { initial, type State, today, emptyJob, newSearch } from "../lib/model";
import { daily } from "../lib/automation";
import { matcher, recommendations } from "../lib/matching";

let state: State;
vi.mock("../lib/store", () => ({
  getKey: async () => undefined,
  sources: () => ["Adzuna", "Tavily", "Remotive"],
  members: () => ["team@example.test"],
  loadState: async () => ({ payload: structuredClone(state) }),
  mutate: async (fn: (s: State) => void) => fn(state),
}));
const listings: Record<string, string> = {
  "linkedin.com": "https://fr.linkedin.com/jobs/view/analyste-123456?trk=abc",
  "indeed.com": "https://fr.indeed.com/viewjob?jk=test123&ref=xyz",
  "welcometothejungle.com":
    "https://www.welcometothejungle.com/fr/companies/demo/jobs/analyste_paris",
  "jobs.ashbyhq.com": "https://jobs.ashbyhq.com/demo/1234-abcd",
};
let sent: string;
let queries: string[];
beforeEach(() => {
  state = initial();
  state.profile = {
    ...state.profile,
    name: "Private Name",
    email: "private@example.test",
    skills: "Python SQL Tableau",
    experience: "Private employer",
    title: "Data Analyst",
  };
  Object.assign(state.settings.searches[0], {
    roles: "Data Analyst, Développeur",
    location: "Paris",
    contract: "CDI",
    avoid: "senior",
  });
  state.settings.email = true;
  sent = "";
  queries = [];
  for (const key of ["TAVILY_API_KEY", "RESEND_API_KEY", "RESEND_FROM"])
    vi.stubEnv(key, "fixture");
  for (const key of ["GREENHOUSE_BOARDS", "LEVER_BOARDS", "RSS_FEEDS"])
    vi.stubEnv(key, "");
  vi.stubGlobal(
    "fetch",
    vi.fn(async (endpoint: string, init: RequestInit) => {
      if (endpoint.startsWith("https://remotive.com/"))
        return Response.json({ jobs: [] });
      const body = JSON.parse(String(init.body));
      if (endpoint === "https://api.resend.com/emails") {
        sent = body.text;
        return Response.json({});
      }
      queries.push(endpoint + " " + init.body);
      const domain = body.include_domains?.[0];
      if (!domain) return Response.json({ results: [] });
      const item = {
        url: listings[domain],
        title: "Data Analyst - " + domain,
        content: "Paris CDI Python SQL Tableau",
      };
      return Response.json({
        results: [
          item,
          item,
          { ...item, url: "https://malicious.test/jobs/view/123" },
          { ...item, url: "https://fr.linkedin.com/jobs/search/" },
          {
            ...item,
            title: "Data Analyst Senior",
            url: "https://fr.linkedin.com/jobs/view/123",
          },
          {
            ...item,
            content: "Offre expirée",
            url: "https://fr.linkedin.com/jobs/view/456",
          },
          {
            ...item,
            title: "Assistant RH",
            url: "https://fr.linkedin.com/jobs/view/789",
          },
          {
            ...item,
            title: "Data Analyst chez Inserm — Paris",
            url: "https://fr.linkedin.com/jobs/view/801",
          },
          {
            ...item,
            title: "Data Analyst chez GE HealthCare — Paris",
            url: "https://fr.linkedin.com/jobs/view/802",
          },
        ],
      });
    }),
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
it("reviews the pending backlog on Mondays and Thursdays, once per date", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-21T07:00:00Z"));
  state.settings.searches[0].active = false;
  const at = "2026-12-01T10:00:00Z";
  const fixture = (
    title: string,
    company = "Demo",
    description = "",
    source = "Manuel",
  ) => ({
    ...emptyJob(),
    title,
    company,
    description,
    source,
    actor: "member@example.test",
    addedBy: "member@example.test",
    at,
    created: at,
    rev: 1,
  });
  const matches = [
    fixture("Ingénieure biomédicale"),
    fixture("Clinical Research Associate"),
    fixture("Cheffe de projet e-santé"),
    fixture("Data scientist", "Demo", "IA appliquée à l'imagerie médicale"),
    fixture("Ingénieur d’application"),
    fixture("Technico-commercial", "Demo", "Vente de dispositifs médicaux"),
  ];
  const rejected = [
    fixture("Ingénieur biomédical", "Demo", "", "Remotive"),
    fixture("Infirmière", "Demo", "Recherche clinique"),
    fixture("Account Manager", "Demo", "Logiciels de comptabilité"),
    fixture("Attachée de recherche clinique", "INSERM U123"),
    fixture("Application Specialist", "GE HealthCare France"),
  ];
  const uncertain = fixture("Chef de projet");
  const sent = { ...fixture("Infirmier"), status: "Envoyée" as const };
  const alreadyVerified = {
    ...fixture("Ingénieur biomédical"),
    reviewedBy: "member@example.test",
  };
  state.jobs = [...matches, ...rejected, uncertain, sent, alreadyVerified];
  await daily();
  expect(state.lastReviewRun).toBe("2026-12-21");
  for (const job of matches)
    expect(job).toMatchObject({
      reviewedBy: "Careerly",
      status: "À étudier",
      rev: 2,
      actor: "Careerly",
    });
  for (const job of rejected)
    expect(job).toMatchObject({ status: "Refusée", rev: 2, actor: "Careerly" });
  expect(uncertain).toMatchObject({ status: "À étudier", rev: 1 });
  expect(sent).toMatchObject({ status: "Envoyée", rev: 1 });
  expect(alreadyVerified).toMatchObject({
    reviewedBy: "member@example.test",
    rev: 1,
  });
  expect(
    state.events.filter((e) => e.title.startsWith("Tri des offres")),
  ).toHaveLength(1);
  await daily();
  expect(
    state.events.filter((e) => e.title.startsWith("Tri des offres")),
  ).toHaveLength(1);
  const later = fixture("Clinical engineer");
  state.jobs.push(later);
  vi.setSystemTime(new Date("2026-12-22T07:00:00Z"));
  await daily();
  expect(later.rev).toBe(1);
  expect(state.lastReviewRun).toBe("2026-12-21");
  vi.setSystemTime(new Date("2026-12-24T07:00:00Z"));
  await daily();
  expect(later).toMatchObject({ reviewedBy: "Careerly", rev: 2 });
  expect(state.lastReviewRun).toBe("2026-12-24");
});

it("never recommends excluded employers or explicit off-topic postings", async () => {
  const { reviewDecision } = await import("../lib/matching");
  const fixture = (company: string, url: string, source = "Manuel") => ({
    ...emptyJob(),
    title: "Data Analyst",
    company,
    url,
    source,
    description: "Paris CDI Python SQL Tableau",
    created: new Date().toISOString(),
    at: new Date().toISOString(),
    addedBy: "Careerly",
    actor: "Careerly",
    rev: 1,
  });
  const excluded = [
    fixture(
      "Institut national de la santé et de la recherche médicale",
      "https://example.test/1",
    ),
    fixture("GE HEALTHCARE", "https://example.test/2"),
    fixture("Entreprise à préciser", "https://jobs.lever.co/inserm/123"),
    fixture(
      "Entreprise à préciser",
      "https://careers.gehealthcare.com/jobs/123",
    ),
    fixture("Demo", "https://example.test/3", "Remotive"),
  ];
  for (const job of excluded) expect(reviewDecision(job)).toBe("refused");
  state.jobs = [...excluded, fixture("Demo", "https://example.test/4")];
  expect(recommendations(state, today())).toHaveLength(1);
  expect(recommendations(state, today())[0].url).toBe("https://example.test/4");
});
it("discovers distinct public postings and sends the same CV matches once", async () => {
  await daily();
  await daily();
  expect(state.lastRun).toBe(today());
  expect(state.digests).toHaveLength(1);
  expect(state.jobs).toHaveLength(4);
  expect(state.digests[0].matches).toHaveLength(4);
  for (const url of Object.values(listings))
    expect(sent).toContain(url.split(/[&?]trk=|&ref=/)[0]);
  expect(sent).toContain("python");
  expect(sent).not.toContain("trk=");
  expect(queries).toHaveLength(5);
  expect(queries.join(" ")).not.toMatch(/private|adzuna|python/i);
  expect(queries.filter((q) => q.includes("include_domains"))).toHaveLength(4);
  expect(vi.mocked(fetch)).toHaveBeenCalledTimes(7);
  state.jobs[0].analysisProfileRev = state.profileRev;
  state.jobs[0].analysisSettingsRev = state.settingsRev;
  state.jobs[0].analysis = { score: 25, pros: [], cons: ["Insuffisant"] };
  expect(recommendations(state, today())).toHaveLength(3);
  state.jobs[1].status = "Refusée";
  state.jobs[2].created = "2000-01-01T00:00:00Z";
  expect(recommendations(state, today())).toHaveLength(1);
});
it("skips excluded roles, unrelated CVs, wrong contracts and below-threshold matches", async () => {
  const job = {
    ...emptyJob(),
    title: "Data Analyst",
    description: "CDI Paris SQL",
    url: "https://example.test/1",
  };
  const match = matcher(state);
  expect(match({ ...job, description: "Paris CDI" })).toBeUndefined();
  expect(match({ ...job, title: "Data Analyst senior" })).toBeUndefined();
  expect(match({ ...job, description: "Paris Stage SQL" })).toBeUndefined();
  expect(
    match({ ...job, description: "CDI Paris NoSQL", title: "Développeur" }),
  ).toBeUndefined();
  state.profile = { ...initial().profile, skills: "Comptabilité audit" };
  await daily();
  expect(state.jobs).toHaveLength(0);
  expect(sent).toContain("Aucune nouvelle offre");
});
it("reports outages and does not fall back to Adzuna", async () => {
  vi.stubEnv("TAVILY_API_KEY", "");
  vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 503 }));
  await daily();
  expect(sent).toContain("Tavily absente");
  expect(sent).toContain("Remotive");
  expect(queries).toHaveLength(0);
});
it("keeps daily tasks off when automation is disabled", async () => {
  state.settings.automation = false;
  await daily();
  expect(fetch).not.toHaveBeenCalled();
});
it("reuses the daily report when retrying a failed notification", async () => {
  const send = vi.mocked(fetch).getMockImplementation()!;
  vi.mocked(fetch).mockImplementation(async (url, options) => {
    if (String(url).includes("api.resend.com"))
      return new Response(null, { status: 503 });
    return send(url, options);
  });
  await expect(daily()).rejects.toThrow("Resend");
  expect(state.lastRun).not.toBe(today());
  vi.mocked(fetch).mockImplementation(send);
  await daily();
  expect(queries).toHaveLength(5);
  expect(state.digests).toHaveLength(1);
  expect(sent).toContain("python");
});
it("keeps only Paris area postings under the pay cap and drops excluded titles", async () => {
  const { eligible, publishedPay, salaryCap } = await import("../lib/matching");
  const search = { ...newSearch(), roles: "Data Analyst" };
  const job = {
    ...emptyJob(),
    title: "Data Analyst",
    location: "Paris 8e",
    description: "CDI",
  };
  expect(salaryCap("60k")).toBe(60000);
  expect(salaryCap("60 000 €")).toBe(60000);
  expect(eligible(job, search)).toBe(true);
  // Location
  expect(eligible({ ...job, location: "Lyon" }, search)).toBe(false);
  expect(eligible({ ...job, location: "Île-de-France" }, search)).toBe(true);
  for (const location of [
    "Boulogne-Billancourt",
    "Massy, Essonne",
    "92 - NANTERRE",
    "94800 Villejuif",
    "La Défense",
  ])
    expect(eligible({ ...job, location }, search)).toBe(true);
  for (const location of ["Boulogne-sur-Mer", "69 - LYON 03", "Lille 59000"])
    expect(eligible({ ...job, location }, search)).toBe(false);
  expect(
    eligible(
      { ...job, location: "", description: "Secteur de la défense, à Lyon" },
      search,
    ),
  ).toBe(false);
  // Other cities stay strict.
  expect(
    eligible({ ...job, location: "Massy" }, { ...search, location: "Lyon" }),
  ).toBe(false);
  expect(eligible({ ...job, location: "" }, search)).toBe(false);
  expect(
    eligible(
      { ...job, location: "", description: "Poste basé à Paris" },
      search,
    ),
  ).toBe(true);
  // Pay
  expect(eligible({ ...job, salary: "65–75 k€" }, search)).toBe(false);
  expect(eligible({ ...job, salary: "50–65 k€" }, search)).toBe(true);
  expect(eligible({ ...job, salary: "70000 – 80000" }, search)).toBe(false);
  expect(
    eligible(
      { ...job, description: "Rémunération : 70 000 € brut annuel" },
      search,
    ),
  ).toBe(false);
  expect(
    eligible({ ...job, description: "Salaire : 4 800 € brut/mois" }, search),
  ).toBe(true);
  expect(
    eligible(
      { ...job, description: "Salaire selon profil, jusqu'à 70k€" },
      search,
    ),
  ).toBe(true);
  expect(publishedPay({ salary: "", description: "Un CA de 500 k€." })).toEqual(
    [],
  );
  expect(
    publishedPay({ salary: "Mensuel de 2500.0 Euros", description: "" }),
  ).toEqual([30000]);
  expect(eligible({ ...job, title: "Head of Data" }, search)).toBe(false);
  // Titles
  for (const title of [
    "Software Engineer",
    "Ingénieure logiciel embarqué",
    "Développeur Python",
    "Backend Engineer",
  ])
    expect(eligible({ ...job, title }, search)).toBe(false);
  // Searches saved before these criteria existed get the same defaults.
  const legacy = { ...search } as Partial<typeof search>;
  delete legacy.maxSalary;
  delete legacy.excludeTitles;
  expect(
    eligible({ ...job, title: "Software Engineer" }, legacy as typeof search),
  ).toBe(false);
  // A blank cap or list turns the criterion off.
  expect(
    eligible(
      { ...job, title: "Software Engineer", salary: "90k" },
      { ...search, maxSalary: "", excludeTitles: "" },
    ),
  ).toBe(true);
});
it("matches English and neighbouring healthcare titles for a biomedical search", async () => {
  const { titleFit } = await import("../lib/matching");
  const search = newSearch();
  const fit = (title: string, description = "Dispositifs médicaux") =>
    titleFit({ ...emptyJob(), title, description }, search);
  expect(fit("Ingénieure biomédicale")).toBe(1);
  expect(fit("Biomedical Engineer")).toBe(1);
  for (const title of [
    "Ingénieur d'Application TAVI",
    "Attachée de recherche clinique",
    "Regulatory Affairs Specialist",
    "Ingénieur Vérification et Validation",
  ])
    expect(fit(title)).toBe(0.8);
  expect(fit("Ingénieur validation", "Secteur automobile")).toBe(0);
  for (const title of ["Clinical Research Sales Manager", "Comptable"])
    expect(fit(title)).toBe(0);
  state.profile.skills = "Dispositifs médicaux, ISO 13485, imagerie, Python";
  state.settings.searches = [search];
  const job = {
    ...emptyJob(),
    title: "Ingénieur d'Application TAVI",
    location: "Île-de-France",
    description: "Dispositifs médicaux, imagerie, ISO 13485",
    url: "https://example.test/tavi",
  };
  expect(matcher(state)(job)?.score).toBeGreaterThanOrEqual(75);
});
it("explains in the report why postings were set aside", async () => {
  await daily();
  // 9 results from each of 4 boards. Every one is added or explained.
  const { coverage } = state.digests[0];
  expect(coverage).toContain("4 offre(s) ajoutée(s). 36 annonce(s) reçue(s)");
  const [, rejected] = coverage!.split("écartées : ");
  const counts = [...rejected.matchAll(/(?:^|, )(\d+) /g)].map((m) => +m[1]);
  expect(counts.reduce((a, b) => a + b, 0)).toBe(32);
  expect(sent).toContain(coverage!.trim());
});
