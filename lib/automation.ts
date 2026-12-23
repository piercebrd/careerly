import {
  matcher,
  dailyCandidates,
  recommendations,
  reviewDecision,
  titleFit,
} from "./matching";
import { ask, rank, score, verifyRoute } from "./ai";
import { add, lookup, reviewDay, reviewPendingJobs } from "./mutations";
import { ModelRoute, State, Problem, today, Job, monthCount } from "./model";
import { collect, news } from "./sources";
import { getKey, loadState, members, mutate } from "./store";
const now = () => new Date().toISOString();
export async function discover(s: State, actor: string, scheduled = false) {
  const searches = s.settings.searches.filter((x) => x.active);
  if (!searches.length)
    throw new Problem("Activez une recherche dans Réglages.");
  const { jobs, errors, total, tally } = await collect(searches, scheduled);
  const match = matcher(s);
  const stamp = { actor, at: now() };
  const accepted = jobs.filter((job) => reviewDecision(job) !== "refused");
  const ranked = accepted
    .map((job) => ({
      job,
      priority: scheduled
        ? (match(job)?.score ?? 0)
        : Math.max(
            ...searches.map((x) =>
              rank(job, x, s.profile.skills, s.settings.weights),
            ),
          ),
    }))
    // Quality over quantity: only postings that clear the bar are kept.
    .filter((x) => x.priority >= (scheduled ? 1 : 50))
    .sort((a, b) => b.priority - a.priority);
  const kept = new Set(ranked.map((x) => x.job));
  const weak = accepted.filter((job) => !kept.has(job));
  const offTitle = weak.filter(
    (job) => !searches.some((x) => titleFit(job, x)),
  ).length;
  let count = 0,
    known = 0,
    capped = 0;
  await mutate((current) => {
    if (
      scheduled &&
      (current.profileRev !== s.profileRev ||
        current.settingsRev !== s.settingsRev)
    )
      throw new Problem("Profil ou critères modifiés pendant la recherche.");
    count = known = capped = 0;
    for (const [i, { job }] of ranked.entries()) {
      if (count >= 10) {
        capped = ranked.length - i;
        break;
      }
      if (add(current, job, stamp)) count++;
      else known++;
    }
    current.events.unshift({
      ...stamp,
      title:
        "Recherche · " +
        count +
        " ajout(s)" +
        (errors.length ? " · Indisponible : " + errors.join(", ") : ""),
    });
  });
  // Every posting received is accounted for, so an empty report explains itself.
  const rejected = (
    [
      [tally.location, "hors zone"],
      [tally.title + offTitle, "intitulé différent"],
      [tally.pay, "salaire ou niveau trop élevé"],
      [jobs.length - accepted.length, "hors sujet ou employeur exclu"],
      [weak.length - offTitle, "critères ou CV insuffisants"],
      [known, "déjà enregistrée(s) ou en double"],
      [capped, "au-delà de la limite de 10"],
      [tally.unusable, "page inexploitable ou expirée"],
    ] as const
  )
    .filter(([n]) => n)
    .map(([n, label]) => n + " " + label);
  const breakdown =
    tally.found +
    " annonce(s) reçue(s)" +
    (rejected.length ? ", écartées : " + rejected.join(", ") : "") +
    ". ";
  const ids = scheduled ? [] : shortlist((await loadState()).payload);
  return {
    ids,
    message:
      count +
      " offre(s) ajoutée(s). " +
      breakdown +
      (errors.length
        ? "Sources en erreur : " + errors.join(", ")
        : total
          ? ""
          : "Aucune source."),
  };
}
export async function batch(
  ids: string[],
  actor: string,
  expected?: ModelRoute,
) {
  const { payload: s } = await loadState();
  if (!ids.length) return "";
  if (expected) verifyRoute(s, "Évaluation", expected);
  if (!(await getKey(actor, s.settings.routes["Évaluation"].provider)))
    return "Évaluation en attente de clé API.";
  let n = 0;
  await Promise.all(
    ids
      .slice(0, Math.max(0, s.settings.limit - monthCount(s).length))
      .map(async (id) => {
        try {
          await score(s, actor, lookup(s, id));
          n++;
        } catch {
          /* surfaced below */
        }
      }),
  );
  const message = n + " offre(s) évaluée(s) sur " + ids.length + ".";
  if (n !== ids.length)
    await mutate((c) =>
      c.events.unshift({
        actor,
        at: now(),
        title: message + " Vérifiez le plafond et la clé API.",
      }),
    );
  return message;
}
export function summarize(jobs: Job[]) {
  const recent = jobs.filter(
    (j) => Date.now() - Date.parse(j.created) < 7 * 86400000,
  );
  const prev = jobs.filter((j) => {
    const t = Date.now() - Date.parse(j.created);
    return t >= 7 * 86400000 && t < 14 * 86400000;
  });
  const skills = [
    "Python",
    "SQL",
    "ISO 13485",
    "R&D",
    "Excel",
    "Java",
    "anglais",
    "GMP",
    "Power BI",
    "MATLAB",
    "C++",
    "gestion de projet",
    "validation",
    "qualité",
    "IA",
    "MDR",
    "SAP",
    "React",
    "cloud",
  ];
  const counts = skills
    .map((k) => ({
      k,
      n: recent.filter((j) =>
        (" " + j.description + " ").toLowerCase().includes(k.toLowerCase()),
      ).length,
    }))
    .filter((x) => x.n)
    .sort((a, b) => b.n - a.n)
    .slice(0, 8);
  return [
    "Sur 7 jours · " +
      recent.length +
      " offre(s) collectée(s), contre " +
      prev.length +
      " la semaine précédente.",
    "Entreprises · " +
      ([...new Set(recent.map((j) => j.company))].slice(0, 10).join(", ") ||
        "Aucune"),
    "Compétences citées · " +
      (counts.map((x) => x.k + " (" + x.n + ")").join(", ") ||
        "Données insuffisantes"),
    "Salaires publiés · " +
      (recent
        .filter((j) => j.salary)
        .slice(0, 6)
        .map((j) => j.company + " " + j.salary)
        .join(" / ") || "Non renseignés"),
  ].join("\n\n");
}
export async function digest(
  s: State,
  actor: string,
  dailyReport?: { date: string; coverage: string },
) {
  const q = s.settings.searches
    .filter((x) => x.active)
    .map((x) => x.roles + " " + x.location)
    .join(", ");
  let warning = "";
  const articles = await news("Marché emploi recrutements " + q).catch(() => {
    warning = " Actualités indisponibles.";
    return [];
  });
  let body = summarize(s.jobs);
  if (await getKey(actor, s.settings.routes.Veille.provider)) {
    try {
      body +=
        "\n\n" +
        (await ask(
          s,
          actor,
          "Veille",
          "Rédige une synthèse concise. Relève les compétences, salaires avec unité, entreprises et tendances en précisant les limites de l’échantillon. Cite les actualités par numéro si disponibles.",
          {
            q,
            summary: body,
            articles,
            offers: s.jobs
              .slice(0, 25)
              .map((j) => [
                j.title,
                j.company,
                j.salary,
                j.description.slice(0, 900),
              ]),
          },
        ));
    } catch {
      warning += " Synthèse IA indisponible.";
    }
  }
  const at = now();
  await mutate((c) => {
    c.digests.unshift({
      ...(dailyReport && {
        matches: recommendations(c, dailyReport.date),
        coverage: dailyReport.coverage,
      }),
      actor,
      at,
      body,
      links: articles.map(({ title, url }) => ({ title, url })),
    });
    c.digests = c.digests.slice(0, 60);
    c.events.unshift({
      actor,
      at,
      title: "Veille actualisée." + warning,
    });
  });
  return "Veille actualisée." + warning;
}
export async function daily(
  step: (
    name: string,
    run: () => Promise<void | string>,
  ) => Promise<unknown> = async (_, fn) => fn(),
) {
  const { payload: s } = await loadState(),
    actor = "Careerly",
    date = today();
  if (!s.settings.automation) return;
  if (reviewDay(date) && s.lastReviewRun !== date) {
    await step("revue des offres", async () => {
      const stamp = { actor, at: now() };
      await mutate((current) => reviewPendingJobs(current, stamp));
    });
  }
  if (s.lastRun === date) return;
  const reportForToday = (state: State) =>
    state.digests.find(
      (d) => d.actor === actor && d.matches && today(new Date(d.at)) === date,
    );
  // A failed email can be retried without another search or another AI bill.
  if (!reportForToday(s)) {
    const coverage = await step("collecte", async () => {
      if (!s.settings.searches.some((x) => x.active))
        return "Aucune recherche active.";
      const p = s.profile;
      if (
        ![
          p.title,
          p.skills,
          p.summary,
          p.projects,
          p.experience,
          p.education,
        ].some((x) => x.trim())
      )
        return "Enregistrez votre CV dans Profil pour recevoir des offres.";
      const result = await discover(s, actor, true);
      return (
        result.message +
        (process.env.TAVILY_API_KEY
          ? ""
          : " Recherche multisite désactivée (clé Tavily absente).")
      );
    });
    await step("tri", async () => {
      const { payload } = await loadState();
      const ids = dailyCandidates(payload, date)
        .filter((x) => !x.job.analysis)
        .slice(0, 5)
        .map((x) => x.job.id);
      await batch(ids, actor);
    });
    await step("veille", async () => {
      await digest((await loadState()).payload, actor, {
        date,
        coverage: typeof coverage === "string" ? coverage : "",
      });
    });
  }
  await step("notification", async () => {
    const { payload } = await loadState();
    const due = payload.tickets.filter((t) => !t.done && t.due <= date);
    if (
      payload.settings.email &&
      process.env.RESEND_API_KEY &&
      process.env.RESEND_FROM
    ) {
      const report = reportForToday(payload);
      if (!report) throw new Error("Rapport quotidien introuvable.");
      const matches = report.matches || [];
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + process.env.RESEND_API_KEY,
          "Idempotency-Key": "careerly-" + date,
        },
        body: JSON.stringify({
          from: process.env.RESEND_FROM,
          to: members(),
          subject: "Careerly · Votre veille du " + date,
          text: [
            "Nouvelles offres pour votre profil",
            report.coverage,
            ...(matches.length
              ? matches.map(
                  (m) =>
                    m.score +
                    " % · " +
                    m.title +
                    "\n" +
                    m.reason +
                    "\n" +
                    m.url,
                )
              : [
                  "Aucune nouvelle offre ne répond aux critères et au seuil choisi.",
                ]),
            report.body,
            ...report.links.map((x) => x.url),
            ...due.map((t) => t.due + " · " + t.title + " · " + t.owner),
            process.env.APP_URL,
          ].join("\n\n"),
        }),
      });
      if (!r.ok) throw Error("Resend");
    }
    await mutate((c) => {
      c.lastRun = date;
      c.events.unshift({
        actor,
        at: now(),
        title: "Point quotidien · " + due.length + " ticket(s) à traiter",
      });
    });
  });
}

export function shortlist(s: State) {
  const active = s.settings.searches.filter((x) => x.active);
  if (!active.length) return [];
  const priority = (j: Job) =>
    Math.max(
      ...active.map((x) => rank(j, x, s.profile.skills, s.settings.weights)),
    );
  return s.jobs
    .filter(
      (j) =>
        !j.analysis &&
        j.status === "À étudier" &&
        reviewDecision(j) !== "refused",
    )
    .sort((a, b) => priority(b) - priority(a))
    .slice(0, 5)
    .map((j) => j.id);
}
