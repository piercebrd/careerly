import { emptyJob, initial, today, State, Job } from "./model";
export const testers = ["camille@example.test", "alex@example.test"];
export function demoState(): State {
  const s = initial(),
    actor = testers[0],
    at = new Date().toISOString();
  s.profile = {
    ...s.profile,
    name: "Camille Martin",
    city: "Lyon",
    title: "Ingénieure biomédicale",
    skills: "Python, analyse de données, dispositifs médicaux, ISO 13485",
    experience:
      "Stage en ingénierie clinique • 2025\nÉvaluation de dispositifs médicaux et suivi des essais.",
    languages: "Français, anglais",
  };
  s.jobs = (
    [
      ["Ingénieure R&D biomédicale", "Novalys", "Lyon", "CDI", 94, 0],
      ["Cheffe de projet clinique", "Orbéa Santé", "Paris", "Hybride", 89, 0],
      ["Ingénieure qualité logiciel", "Kinetik", "Grenoble", "CDI", 82, 0],
      ["Ingénieure IA santé", "Aster Labs", "Paris", "Hybride", 80, 3],
      ["Spécialiste applications", "Alvéol", "Lyon", "CDI", 79, 2],
      ["Ingénieure validation", "Céleste", "Nantes", "CDD", 77, 1],
      ["Ingénieure produit", "Vitale", "Lille", "CDI", 71, 2],
      ["Ingénieure essais", "Lumen", "Lyon", "CDD", 67, 0],
    ] as const
  ).map(([title, company, location, contract, score, i], n): Job => ({
    ...emptyJob(),
    title,
    company,
    location,
    rev: 1,
    actor,
    at,
    created: new Date(Date.now() - 86400000 * n).toISOString(),
    addedBy: testers[n % 2],
    status: (["À étudier", "Prête à envoyer", "Envoyée", "Entretien"] as const)[
      i
    ],
    source: "Exemple",
    salary: n % 2 ? "" : "40–48 k€",
    description:
      contract +
      " • " +
      location +
      "\nContribuer à la validation de dispositifs médicaux et travailler avec les équipes cliniques. Compétences recherchées : Python, ISO 13485 et anglais.",
    analysis: {
      score,
      pros: [
        "Expérience en milieu clinique",
        "Compétences techniques pertinentes",
      ],
      cons: ["Niveau de séniorité à confirmer"],
    },
    scoredBy: "Exemple",
  }));
  s.tickets = [
    "Préparer l’entretien Aster Labs",
    "Relancer Alvéol",
    "Adapter le CV pour Novalys",
  ].map((title, i) => ({
    title,
    owner: testers[i % 2],
    due: today(new Date(Date.now() + i * 86400000)),
    job: s.jobs[[3, 4, 0][i]].id,
    note: "",
    done: false,
    rev: 1,
    actor,
    at,
    id: crypto.randomUUID(),
  }));
  s.events = s.jobs.map((j) => ({
    actor: j.addedBy,
    at: j.created,
    title: "Offre ajoutée · " + j.company,
    ref: j.id,
  }));
  return s;
}
