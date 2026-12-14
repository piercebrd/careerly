import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { initial, type State, today, emptyJob } from "../lib/model";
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
        ],
      });
    }),
  );
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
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
