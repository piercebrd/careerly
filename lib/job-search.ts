import { z } from "zod";
import { type Search } from "./model";
import { searchTitles } from "./matching";

export const boards = [
  { source: "LinkedIn", domains: ["linkedin.com"] },
  { source: "Welcome to the Jungle", domains: ["welcometothejungle.com"] },
  { source: "Indeed", domains: ["indeed.com"] },
  {
    source: "Sites employeurs",
    domains: [
      "jobs.ashbyhq.com",
      "jobs.lever.co",
      "job-boards.greenhouse.io",
      "boards.greenhouse.io",
      "jobs.smartrecruiters.com",
    ],
  },
];

const result = z.object({
  title: z.string().trim().min(1),
  url: z.string(),
  content: z.string().trim().min(1),
});

// Accept only individual postings. Never request a URL from search results.
export function posting(raw: unknown, board: (typeof boards)[number]) {
  const parsed = result.safeParse(raw);
  if (!parsed.success) return;
  const { title, content } = parsed.data;
  if (
    /no longer accepting applications|job (?:has )?expired|offre (?:a )?expirée|n.accepte plus (?:de |les )?candidatures|poste (?:est )?pourvu/i.test(
      title + " " + content,
    )
  )
    return;
  if (!URL.canParse(parsed.data.url)) return;
  const u = new URL(parsed.data.url);
  if (
    u.protocol !== "https:" ||
    u.username ||
    u.password ||
    u.port ||
    !board.domains.some((d) => u.hostname === d || u.hostname.endsWith("." + d))
  )
    return;
  const path = u.pathname;
  const id = u.searchParams.get("jk");
  u.search = "";
  u.hash = "";
  let company = "",
    location = "",
    role = title;
  switch (board.source) {
    case "Indeed":
      if (path !== "/viewjob" || !id || !/^[\w-]+$/.test(id)) return;
      u.searchParams.set("jk", id);
      role = title.replace(/\s*[-|]\s*Indeed(?:\.com)?$/i, "");
      break;
    case "LinkedIn": {
      if (!/^\/jobs\/view\/(?:[^/]+-)?\d+\/?$/.test(path)) return;
      const parts = title
        .replace(/\s*\|\s*LinkedIn.*$/i, "")
        .split(/ (?:chez|at) /);
      role = parts[0];
      if (parts[1]) [company, location = ""] = parts[1].split(/ [—–] /);
      break;
    }
    case "Welcome to the Jungle": {
      if (!/^\/[a-z-]+\/companies\/[^/]+\/jobs\/[^/]+\/?$/.test(path)) return;
      const parts = title.split(" - ");
      if (
        parts.length >= 3 &&
        /^(CDI|CDD|Stage|Alternance|Freelance|Permanent|Internship)/i.test(
          parts.at(-1)!,
        )
      ) {
        location = parts.pop()!.split(/ (?:à|in) /)[1] || "";
        company = parts.pop()!;
        role = parts.join(" - ");
      }
      break;
    }
    default:
      if (!/^\/[^/]+\/(?:jobs\/)?[\w-]*\d[\w-]*\/?$/.test(path)) return;
      [role, company = ""] = title.split(" @ ");
      company ||= path.split("/")[1];
  }
  return {
    title: role,
    company,
    location,
    description: title + " · " + content,
    url: u.href,
  };
}

export function searchParams(s: Search, domains: string[]) {
  return {
    query: [
      searchTitles(s.roles).join(" OR "),
      s.location,
      s.contract,
      s.remote,
    ]
      .filter(Boolean)
      .join(" ")
      .slice(0, 390),
    include_domains: domains,
    // Advanced snippets carry the location and pay that eligibility checks need.
    search_depth: "advanced",
    time_range: "week",
    max_results: 12,
  };
}
