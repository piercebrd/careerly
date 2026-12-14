import { canonical, type JobInput, type State, today } from "./model";

const common = new Set(
  "des les une dans sur pour avec par aux mes ses leur est ces nous vous plus cette du qui que dont tous sein sans comme avoir avez fait faire mise place support and the with from for our your years ans experience travail equipe projet projets project projects gestion management manager chef ingenieur engineer senior junior cdi cdd stage alternance formation france paris anglais francais skills competences".split(
    " ",
  ),
);
const normalize = (s: string) =>
  canonical(
    s
      .replace(/c\+\+/gi, "cplusplus")
      .replace(/c#/gi, "csharp")
      .replace(/\.net\b/gi, "dotnet"),
  ).replace(/\b(ingenieur|developpeur|biomedical)e\b/g, "$1");
const words = (s: string) => [
  ...new Set(
    normalize(s)
      .split(" ")
      .filter(
        (t) =>
          t.length > 2 ||
          ["ai", "ia", "ux", "ui", "bi", "rh", "qa", "go"].includes(t),
      ),
  ),
];
const specific = (s: string) => words(s).filter((t) => !common.has(t));
const contains = (text: string, value: string) =>
  !!value && (" " + text + " ").includes(" " + value + " ");

export function matcher(s: State) {
  const { profile, settings } = s;
  const skills = specific(profile.skills);
  const evidence = new Set([
    ...skills,
    ...specific(
      [
        profile.title,
        profile.experience,
        profile.projects,
        profile.summary,
        profile.education,
      ].join(" "),
    ),
  ]);
  const searches = settings.searches.filter((x) => x.active);
  const [a, b, c] = settings.weights;

  return (j: JobInput) => {
    const title = normalize(j.title);
    const corpus = normalize([j.title, j.description, j.location].join(" "));
    const tokens = new Set(words(corpus));
    const hits = [...evidence].filter((t) => tokens.has(t) && !/^\d+$/.test(t));
    // A matching title by itself says little about a candidate’s qualifications.
    const supporting = hits.filter((t) => !contains(title, t));
    if (!supporting.some((t) => skills.includes(t)) && supporting.length < 2)
      return;
    if (!hits.length || !j.url) return;
    let best = 0;
    for (const search of searches) {
      if (search.avoid.split(",").some((x) => contains(corpus, normalize(x))))
        continue;
      const contract = normalize(search.contract);
      if (
        contains(contract, "cdi") &&
        !contains(corpus, "cdi") &&
        /\b(cdd|stage|alternance|internship|apprentissage|freelance)\b/.test(
          corpus,
        )
      )
        continue;
      const zone = normalize(search.location);
      const local = contains(corpus, zone);
      if (!local && j.location && zone !== "france" && !search.remote) continue;
      const role = Math.max(
        ...search.roles.split(",").map((r) => {
          const terms = words(r);
          if (!terms.length || !terms.some((t) => contains(title, t))) return 0;
          const focus = specific(r);
          if (focus.length && !focus.some((t) => tokens.has(t))) return 0;
          return (
            terms.reduce(
              (sum, t) =>
                sum + (contains(title, t) ? 1 : tokens.has(t) ? 0.6 : 0),
              0,
            ) / terms.length
          );
        }),
      );
      if (role < 0.6) continue;
      const alignment = Math.min(
        1,
        supporting.length / Math.min(4, evidence.size),
      );
      const conditions = [local ? 1 : 0.5];
      for (const constraint of [contract, normalize(search.remote)]) {
        if (constraint) conditions.push(contains(corpus, constraint) ? 1 : 0);
      }
      const fit = conditions.reduce((sum, v) => sum + v, 0) / conditions.length;
      best = Math.max(
        best,
        Math.round((100 * (a * role + b * alignment + c * fit)) / (a + b + c)),
      );
    }
    if (!best) return;
    return {
      score: best,
      hits: [...new Set([...supporting, ...hits])].slice(0, 5),
    };
  };
}

export function dailyCandidates(s: State, date: string) {
  const match = matcher(s);
  return s.jobs
    .flatMap((job) => {
      if (
        job.addedBy !== "Careerly" ||
        today(new Date(job.created)) !== date ||
        job.status !== "À étudier"
      )
        return [];
      const fit = match(job);
      return fit ? [{ job, ...fit }] : [];
    })
    .sort((x, y) => y.score - x.score);
}

export function recommendations(s: State, date: string) {
  return dailyCandidates(s, date)
    .flatMap(({ job, score, hits }) => {
      const ai =
        job.analysisProfileRev === s.profileRev &&
        job.analysisSettingsRev === s.settingsRev
          ? job.analysis
          : undefined;
      const value = ai?.score ?? score;
      if (value < s.settings.threshold) return [];
      return [
        {
          title: [job.title, job.company, job.location, job.source]
            .filter(Boolean)
            .join(" · "),
          url: job.url,
          score: value,
          reason: [
            ai ? "Évaluation IA" : "Estimation locale",
            "Termes du CV en commun : " + hits.join(", "),
            ai?.pros[0],
            ai?.cons[0] && "À vérifier : " + ai.cons[0],
          ]
            .filter(Boolean)
            .join(" · "),
        },
      ];
    })
    .sort((x, y) => y.score - x.score)
    .slice(0, 5);
}
