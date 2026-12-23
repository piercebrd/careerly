import {
  canonical,
  criteria,
  type JobInput,
  type Search,
  type State,
  today,
} from "./model";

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

const excludedEmployers =
  /\b(inserm|institut national de la sante et de la recherche medicale|ge health care|ge healthcare|gehealthcare)\b/;

export function excludedEmployer(
  job: Pick<JobInput, "company" | "title" | "url">,
) {
  // Some indexed postings leave the company blank and identify it in the title or URL.
  const url = URL.canParse(job.url) ? new URL(job.url) : undefined;
  return excludedEmployers.test(
    canonical([job.company, job.title, url?.hostname, url?.pathname].join(" ")),
  );
}

const medical =
  /\b(biomedical\w*|medtech|medical\w*|medecine|sante|health(?:care)?|health tech|clinique\w*|clinical\w*|hospital\w*|hopita\w*|pharma\w*|imagerie|diagnostic\w*|dispositifs? medicaux|medical devices?)\b/;
const relevantTitle =
  /\b(biomedical\w*|bio medical\w*|recherche clinique|clinical research|clinical trials?|essais? cliniques?|attache\w* de recherche clinique|clinical (?:project|study|data|trial|application\w*)|chef\w* de projet clinique|sante numerique|e sante|digital health|health tech|healthtech|medtech|(?:ia|ai|intelligence artificielle) (?:en |in |for )?(?:sante|health\w*|medical\w*)|ingenier\w* clinique|clinical engineer\w*)\b/;
const applications =
  /\b(ingenieur\w* (?:d |des? )?applications?|(?:field )?applications? (?:engineer\w*|specialist\w*)|specialiste (?:d |des? )?applications?)\b/;
const nursing = /\b(infirmier\w*|nurse\w*|nursing|aides? soignant\w*)\b/;
const sales =
  /\b(commercia\w*|sales|business develop\w*|account manager\w*|charge\w* d affaires|technico commercial\w*)\b/;
const unrelated =
  /\b(comptable\w*|accountant\w*|audit financ\w*|banqu\w*|banking|immobilier|real estate|restauration|restaurant|serveur\w*|cuisinier\w*|recruteur\w*|recruiter\w*|ressources humaines|human resources|retail|logistique|logistics|automobile|automotive|construction|btp)\b/;

export function reviewDecision(
  job: JobInput,
): "verified" | "refused" | undefined {
  if (
    excludedEmployer(job) ||
    canonical(job.source) === "remotive" ||
    (URL.canParse(job.url) &&
      /(^|\.)remotive\.com$/.test(new URL(job.url).hostname))
  )
    return "refused";
  const title = normalize(job.title);
  const content = normalize(
    [job.title, job.company, job.description].join(" "),
  );
  const medicalContext = medical.test(content);
  if (nursing.test(title)) return "refused";
  if (sales.test(title)) return medicalContext ? "verified" : "refused";
  if (relevantTitle.test(title)) return "verified";
  if (applications.test(title)) {
    return !medicalContext && unrelated.test(content) ? "refused" : "verified";
  }
  if (unrelated.test(title)) return "refused";
  if (
    medicalContext &&
    /\b(ingenieur\w*|engineer\w*|research\w*|chercheur\w*|data|scientist\w*|qualite|quality|regulatory|reglementaire|validation|consultant\w*|projet|project|product|produit|analyst\w*|specialist\w*|coordinateur\w*|coordinator\w*)\b/.test(
      title,
    )
  )
    return "verified";
  if (!medicalContext && unrelated.test(content)) return "refused";
}

const list = (s: string) =>
  s
    .split(",")
    .map((x) => normalize(x))
    .filter(Boolean);

// "60k", "60 000 €" or "60000" → 60000. Zero when the cap is blank or unreadable.
export function salaryCap(text: string) {
  const m = text
    .replace(/(\d)[\s.,'\u00a0\u202f](?=\d{3}\b)/g, "$1")
    .match(/(\d+(?:[.,]\d+)?)\s*(k)?/i);
  if (!m) return 0;
  const n = parseFloat(m[1].replace(",", "."));
  return m[2] || n < 1000 ? n * 1000 : n;
}

// Annual amounts published for the job. Monthly pay counts twelve times.
// In descriptions, only figures next to a pay keyword and with a unit count,
// so revenues, budgets and postcodes are ignored. "Up to" figures are maxima.
export function publishedPay(j: Pick<JobInput, "salary" | "description">) {
  const windows: [string, boolean][] = [[j.salary, true]];
  for (const m of j.description.matchAll(
    /salaire|r[ée]mun[ée]ration|salary|package|brut annuel|fourchette|compensation/gi,
  ))
    windows.push([j.description.slice(m.index, m.index + 100), false]);
  const pay: number[] = [];
  for (const [raw, structured] of windows) {
    const text = raw
      .replace(/(\d)[\s.,'\u00a0\u202f](?=\d{3}\b)/g, "$1")
      // "45-55 k€" → "45k - 55 k€", so both bounds carry the unit.
      .replace(
        /(\d+(?:[.,]\d+)?)\s*(?:-|–|—|à|a|to)\s*(?=\d+(?:[.,]\d+)?\s*k(?![a-z]))/gi,
        "$1k - ",
      );
    const monthlyLabel = /^\s*mensuel/i.test(text);
    for (const m of text.matchAll(
      /(jusqu.{0,4}|up to |max\w*\.? )?(\d+(?:[.,]\d+)?)\s*(k(?![a-z])|€|eur\w*)?\s*(?:€|eur\w*)?\s*(?:brut\s*)?(\/\s*mois|par mois|mensuel|per month|\/\s*month)?/gi,
    )) {
      const [, upTo, digits, unit, monthly] = m;
      if (upTo || (!unit && !structured)) continue;
      let n = parseFloat(digits.replace(",", "."));
      if (/^k/i.test(unit || "")) n *= 1000;
      if ((monthly || monthlyLabel) && n >= 1000 && n < 15000) n *= 12;
      if (n >= 15000 && n <= 300000) pay.push(n);
    }
  }
  return pay;
}

// A search on Paris covers Île-de-France: many employers publish the region or a suburb.
const parisArea = [
  "paris",
  "ile de france",
  "hauts de seine",
  "seine saint denis",
  "val de marne",
  "val d oise",
  "seine et marne",
  "yvelines",
  "essonne",
  "boulogne billancourt",
  "issy les moulineaux",
  "levallois perret",
  "neuilly sur seine",
  "courbevoie",
  "puteaux",
  "nanterre",
  "rueil malmaison",
  "suresnes",
  "gennevilliers",
  "asnieres sur seine",
  "montrouge",
  "malakoff",
  "clamart",
  "meudon",
  "le plessis robinson",
  "velizy villacoublay",
  "guyancourt",
  "versailles",
  "saint quentin en yvelines",
  "gif sur yvette",
  "palaiseau",
  "saclay",
  "orsay",
  "les ulis",
  "massy",
  "rungis",
  "villejuif",
  "creteil",
  "ivry sur seine",
  "vitry sur seine",
  "maisons alfort",
  "vincennes",
  "aubervilliers",
  "pantin",
  "bobigny",
  "aulnay sous bois",
  "noisy le grand",
  "marne la vallee",
  "cergy",
  "argenteuil",
];
// Too ambiguous for free text, but clear enough in a location field.
const parisPlaces = [
  "la defense",
  "clichy",
  "colombes",
  "chatillon",
  "antony",
  "bagneux",
  "velizy",
  "montreuil",
  "saint ouen",
  "gentilly",
  "evry",
  "evry courcouronnes",
  "melun",
  "meaux",
  "poissy",
];

// Without a location field, the posting itself has to name the zone.
export function inZone(
  j: Pick<JobInput, "title" | "description" | "location">,
  location: string,
) {
  const zone = normalize(location);
  if (!zone || zone === "france") return true;
  const place = normalize(j.location);
  const text = place || normalize(j.title + " " + j.description.slice(0, 4000));
  if (contains(text, zone)) return true;
  if (zone !== "paris" && zone !== "ile de france") return false;
  return (
    parisArea.some((x) => contains(text, x)) ||
    (!!place &&
      (parisPlaces.some((x) => contains(place, x)) ||
        // "92 - Ville" or a postcode such as 92100.
        /^(75|77|78|91|92|93|94|95)\b|\b(75|77|78|91|92|93|94|95)\d{3}\b/.test(
          place,
        )))
  );
}

const biomedical =
  /\b(ingenieur\w* (?:en )?(?:genie )?biomedical\w*|(?:biomedical|clinical) engineer\w*|ingenierie biomedicale|genie biomedical)\b/;
// French and English titles of the same job.
const families = [
  biomedical,
  applications,
  /\b(recherche clinique|clinical research|essais? cliniques?|clinical trials?|clinical (?:project|study)|chef\w* de projet clinique)\b/,
  /\b(affaires reglementaires|regulatory affairs|charge\w* (?:des? )?reglementaire)\b/,
  /\b(ingenieur\w* (?:verification (?:et )?)?validation|(?:verification (?:and )?)?validation engineer\w*)\b/,
];

// 1 for the searched job, less for a partial or neighbouring title, 0 otherwise.
export function titleFit(
  j: Pick<JobInput, "title" | "description" | "location" | "company">,
  search: Search,
) {
  const title = normalize(j.title);
  const corpus = normalize([j.title, j.description, j.location].join(" "));
  const tokens = new Set(words(corpus));
  const comparable = !sales.test(title) && !nursing.test(title);
  const medicalContext = medical.test(corpus + " " + normalize(j.company));
  const fit = Math.max(
    ...search.roles.split(",").map((r) => {
      const role = normalize(r);
      if (comparable) {
        if (families.some((f) => f.test(role) && f.test(title))) return 1;
        // A biomedical search also covers neighbouring jobs in healthcare.
        if (
          biomedical.test(role) &&
          medicalContext &&
          families.some((f) => f.test(title))
        )
          return 0.8;
      }
      const terms = words(r);
      if (!terms.length || !terms.some((t) => contains(title, t))) return 0;
      const focus = specific(r);
      if (focus.length && !focus.some((t) => tokens.has(t))) return 0;
      return (
        terms.reduce(
          (sum, t) => sum + (contains(title, t) ? 1 : tokens.has(t) ? 0.6 : 0),
          0,
        ) / terms.length
      );
    }),
  );
  return fit < 0.6 ? 0 : fit;
}

// Titles added to indexed searches so neighbouring jobs are found at all.
export function searchTitles(roles: string) {
  const titles = roles
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 3);
  if (titles.some((r) => biomedical.test(normalize(r))))
    titles.push(
      "Biomedical Engineer",
      "Ingénieur d'application dispositifs médicaux",
      "Recherche clinique",
      "Affaires réglementaires",
    );
  return [...new Map(titles.map((t) => [normalize(t), t])).values()];
}

const senior =
  /\b(directeur|directrice|director|head of|vp|vice president|chief|cto|cfo|coo|ceo|principal|staff)\b/;

// Hard criteria. A posting that fails any of them is never stored or suggested.
export function rejection(
  j: Pick<JobInput, "title" | "description" | "location" | "salary">,
  search: Search,
): "title" | "location" | "pay" | undefined {
  const { maxSalary, excludeTitles } = criteria(search);
  const title = normalize(j.title);
  if (list(excludeTitles).some((x) => contains(title, x))) return "title";
  if (!inZone(j, search.location)) return "location";
  const cap = salaryCap(maxSalary);
  if (cap) {
    const pay = publishedPay(j);
    if (pay.length && Math.min(...pay) > cap) return "pay";
    // Executive titles almost always pay above a modest cap.
    if (cap < 80000 && senior.test(title)) return "pay";
  }
}
export const eligible = (j: Parameters<typeof rejection>[0], search: Search) =>
  !rejection(j, search);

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
      if (!eligible(j, search)) continue;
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
      const local = inZone(j, search.location);
      const role = titleFit(j, search);
      if (!role) continue;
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
        job.status !== "À étudier" ||
        reviewDecision(job) === "refused"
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
