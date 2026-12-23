import { z } from "zod";
import Parser from "rss-parser";
import { canonical, emptyJob, jobSchema, JobInput, Search, url } from "./model";
import { boards, posting, searchParams } from "./job-search";
import { rejection, titleFit } from "./matching";
import { sources } from "./store";
const env = process.env;
const list = (s?: string) =>
  s
    ?.split(",")
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 5) || [];
export const clean = (x?: string) =>
  String(x || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
async function read(endpoint: string, init?: RequestInit) {
  const r = await fetch(endpoint, {
    ...init,
    ...(endpoint.startsWith("https://remotive.com/")
      ? { next: { revalidate: 21600 } }
      : { cache: "no-store" as const }),
    signal: AbortSignal.timeout(9000),
    redirect: "error",
  });
  if (!r.ok) throw new Error("source");
  return r.status === 204 ? {} : r.json();
}
export const terms = (s: Search) =>
  s.roles
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 3);
function query(base: string, params: Record<string, string>) {
  const u = new URL(base);
  u.search = new URLSearchParams(params).toString();
  return u.href;
}
const str = z
  .string()
  .nullish()
  .transform((x) => x || "");
const location = z.object({ name: str }).nullish();
// Adzuna names both the employer and the place `display_name`, not `name`.
const adzunaCompany = z.object({ display_name: str }).nullish();
const adzunaLocation = z
  .object({ display_name: str, area: z.array(z.string()).catch([]) })
  .nullish();
export type Tally = {
  found: number;
  unusable: number;
  title: number;
  location: number;
  pay: number;
};
const array = <T extends z.ZodType>(item: T) => z.array(item).catch([]);
export async function collect(searches: Search[], daily = false) {
  const jobs: JobInput[] = [],
    errors = new Set<string>(),
    runs: Promise<void>[] = [],
    tally: Tally = { found: 0, unusable: 0, title: 0, location: 0, pay: 0 };
  function run(name: string, fn: () => Promise<void>) {
    runs.push(
      fn().catch(() => {
        errors.add(name);
      }),
    );
  }
  function offer(
    source: string,
    title: string,
    company: string,
    place: string,
    description: string,
    link: string,
    salary = "",
    filter = false,
  ) {
    tally.found++;
    const v = jobSchema.safeParse({
      ...emptyJob(),
      title: clean(title),
      company: clean(company) || "Entreprise à préciser",
      location: place,
      description: clean(description).slice(0, 22000),
      url: link,
      salary,
      source,
    });
    if (!v.success) {
      tally.unusable++;
      return;
    }
    // Location, pay cap and excluded titles hold for every source.
    const reasons = searches.map((s) => rejection(v.data, s));
    if (reasons.every((x) => x)) {
      tally[reasons[0]!]++;
      return;
    }
    if (
      filter &&
      !searches.some(
        (s) =>
          titleFit(v.data, s) ||
          terms(s).some((t) =>
            canonical(t)
              .split(" ")
              .filter((x) => x.length > 3)
              .some((x) => canonical(title).includes(x)),
          ),
      )
    ) {
      tally.title++;
      return;
    }
    jobs.push(v.data);
  }
  const enabled = sources();
  if (daily && env.TAVILY_API_KEY) {
    for (const search of searches) {
      for (const board of boards) {
        run(board.source, async () => {
          const data = await tavily(searchParams(search, board.domains));
          for (const raw of z
            .object({ results: z.array(z.unknown()) })
            .parse(data).results) {
            const j = posting(raw, board);
            if (j)
              offer(
                board.source,
                j.title,
                j.company,
                j.location,
                j.description,
                j.url,
              );
            else {
              tally.found++;
              tally.unusable++;
            }
          }
        });
      }
    }
  }
  let token: Promise<string> | undefined;
  function ftToken() {
    return (token ??= read(
      "https://entreprise.francetravail.fr/connexion/oauth2/access_token?realm=/partenaire",
      {
        method: "POST",
        body: new URLSearchParams({
          grant_type: "client_credentials",
          client_id: env.FT_CLIENT_ID!,
          client_secret: env.FT_CLIENT_SECRET!,
          scope: "api_offresdemploiv2 o2dsoffre",
        }),
      },
    ).then(
      (x) => z.object({ access_token: z.string() }).parse(x).access_token,
    ));
  }
  for (const s of searches)
    for (const role of terms(s)) {
      if (!daily && enabled.includes("Adzuna"))
        run("Adzuna", async () => {
          const data = await read(
            query(
              "https://api.adzuna.com/v1/api/jobs/" + s.country + "/search/1",
              {
                what: role,
                where: s.location,
                app_id: env.ADZUNA_APP_ID!,
                app_key: env.ADZUNA_APP_KEY!,
                results_per_page: "15",
                sort_by: "date",
              },
            ),
          );
          for (const j of z
            .object({
              results: z.array(
                z.object({
                  title: str,
                  company: adzunaCompany,
                  location: adzunaLocation,
                  description: str,
                  redirect_url: str,
                  salary_min: z.number().nullish(),
                  salary_max: z.number().nullish(),
                }),
              ),
            })
            .parse(data).results)
            offer(
              "Adzuna",
              j.title,
              j.company?.display_name || "",
              // Fall back on the most precise area, e.g. ["France", "Ile-de-France", "Paris"].
              j.location?.display_name || j.location?.area.at(-1) || "",
              j.description,
              j.redirect_url,
              [j.salary_min, j.salary_max].filter(Boolean).join(" – "),
            );
        });
      if (s.country === "fr" && enabled.includes("France Travail"))
        run("France Travail", async () => {
          const data = await read(
            query(
              "https://api.francetravail.io/partenaire/offresdemploi/v2/offres/search",
              {
                motsCles: role,
                range: "0-49",
                sort: "1",
                ...(canonical(s.location) === "paris" && { region: "11" }),
              },
            ),
            { headers: { Authorization: "Bearer " + (await ftToken()) } },
          );
          const label = z.object({ libelle: str }).nullish();
          for (const j of z
            .object({
              resultats: z
                .array(
                  z.object({
                    id: str,
                    intitule: str,
                    entreprise: z.object({ nom: str }).nullish(),
                    lieuTravail: label,
                    description: str,
                    salaire: label,
                  }),
                )
                .optional(),
            })
            .parse(data).resultats || [])
            offer(
              "France Travail",
              j.intitule,
              j.entreprise?.nom || "",
              j.lieuTravail?.libelle || "",
              j.description,
              "https://candidat.francetravail.fr/offres/recherche/detail/" +
                j.id,
              j.salaire?.libelle,
            );
        });
    }
  if (searches.length)
    run("Remotive", async () => {
      const data = await read(
        query("https://remotive.com/api/remote-jobs", {
          search: terms(searches[0])[0] || searches[0].roles,
          limit: "15",
        }),
      );
      for (const j of z
        .object({
          jobs: z.array(
            z.object({
              title: str,
              company_name: str,
              candidate_required_location: str,
              description: str,
              url: str,
              salary: str,
            }),
          ),
        })
        .parse(data).jobs)
        offer(
          "Remotive",
          j.title,
          j.company_name,
          j.candidate_required_location,
          j.description,
          j.url,
          j.salary,
        );
    });
  for (const board of list(env.GREENHOUSE_BOARDS))
    run("Greenhouse", async () => {
      const data = await read(
        "https://boards-api.greenhouse.io/v1/boards/" +
          encodeURIComponent(board) +
          "/jobs?content=true",
      );
      for (const j of z
        .object({
          jobs: z.array(
            z.object({
              title: str,
              company_name: str,
              location,
              content: str,
              absolute_url: str,
            }),
          ),
        })
        .parse(data).jobs)
        offer(
          "Greenhouse",
          j.title,
          j.company_name || board,
          j.location?.name || "",
          j.content.replaceAll("&lt;", "<").replaceAll("&gt;", ">"),
          j.absolute_url,
          "",
          true,
        );
    });
  for (const board of list(env.LEVER_BOARDS))
    run("Lever", async () => {
      const data = await read(
        "https://api.lever.co/v0/postings/" +
          encodeURIComponent(board) +
          "?mode=json",
      );
      for (const j of z
        .array(
          z.object({
            text: str,
            categories: z.object({ location: str }),
            descriptionPlain: str,
            hostedUrl: str,
          }),
        )
        .parse(data))
        offer(
          "Lever",
          j.text,
          board,
          j.categories.location,
          j.descriptionPlain,
          j.hostedUrl,
          "",
          true,
        );
    });
  for (const feed of list(env.RSS_FEEDS))
    run("RSS", async () => {
      if (new URL(feed).protocol !== "https:") throw Error();
      const res = await fetch(feed, {
        redirect: "error",
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) throw Error();
      for (const j of (
        await new Parser().parseString(await res.text())
      ).items.slice(0, 50))
        offer(
          "RSS",
          j.title || "",
          j.creator || "",
          "",
          j.contentSnippet || "",
          j.link || "",
          "",
          true,
        );
    });
  await Promise.all(runs);
  return { jobs, errors: [...errors], total: runs.length, tally };
}
function tavily(params: Record<string, unknown>) {
  return read("https://api.tavily.com/search", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + env.TAVILY_API_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(params),
  });
}
export async function news(q: string) {
  if (!env.TAVILY_API_KEY) return [];
  const data = await tavily({
    query: q.slice(0, 390),
    max_results: 4,
    topic: "news",
    time_range: "week",
  });
  return z
    .object({ results: array(z.object({ title: str, url, content: str })) })
    .parse(data)
    .results.map((r) => ({ ...r, content: r.content.slice(0, 900) }));
}
