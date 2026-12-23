import {
  Command,
  duplicate,
  Job,
  JobInput,
  Problem,
  State,
  Stamp,
  today,
} from "./model";
import { reviewDecision } from "./matching";

export function reviewDay(date: string) {
  const weekday = new Date(date + "T00:00:00Z").getUTCDay();
  return weekday === 1 || weekday === 4;
}

export function reviewPendingJobs(s: State, stamp: Stamp) {
  const date = today(new Date(stamp.at));
  if (!s.settings.automation || !reviewDay(date) || s.lastReviewRun === date)
    return;
  let verified = 0,
    refused = 0;
  for (const job of s.jobs) {
    if (job.status !== "À étudier") continue;
    const decision = reviewDecision(job);
    let title: string;
    if (decision === "refused") {
      job.status = "Refusée";
      title = "À étudier → Refusée";
      refused++;
    } else if (decision === "verified" && !job.reviewedBy) {
      job.reviewedBy = stamp.actor;
      title = "Offre vérifiée";
      verified++;
    } else continue;
    job.rev++;
    Object.assign(job, stamp);
    s.events.unshift({
      ...stamp,
      title: title + " · " + job.company,
      ref: job.id,
    });
  }
  s.lastReviewRun = date;
  s.events.unshift({
    ...stamp,
    title: `Tri des offres · ${verified} vérifiée(s) · ${refused} refusée(s)`,
  });
}
export function lookup(s: State, id: string) {
  const j = s.jobs.find((j) => j.id === id);
  if (!j) throw new Problem("Offre introuvable.");
  return j;
}
function check(a: number, b: number) {
  if (a !== b)
    throw new Problem(
      "Cette fiche a été modifiée. Rouvrez-la avant de continuer.",
    );
}
export function add(s: State, v: JobInput, stamp: Stamp) {
  if (s.jobs.some((j) => duplicate(v, j))) return false;
  s.jobs.unshift({
    ...v,
    ...stamp,
    rev: 1,
    created: stamp.at,
    addedBy: stamp.actor,
  });
  s.events.unshift({
    ...stamp,
    title: "Offre ajoutée · " + v.company + " · " + v.title,
    ref: v.id,
  });
  return true;
}
export function apply(s: State, c: Command, actor: string, members: string[]) {
  const stamp = { actor, at: new Date().toISOString() };
  const log = (title: string, ref?: string, comment?: string) =>
    s.events.unshift({ ...stamp, title, ref, comment });
  switch (c.type) {
    case "job": {
      const v = c.value,
        old = s.jobs.find((j) => j.id === v.id);
      check(v.rev, old?.rev || 0);
      for (const [kind, id] of [
        ["CV", v.cv],
        ["Lettre", v.letter],
      ])
        if (
          id &&
          !s.docs.some((d) => d.job === v.id && d.kind === kind && d.id === id)
        )
          throw new Problem("Version de document invalide.");
      if (!old) {
        if (!add(s, v, stamp)) throw new Problem("Offre déjà enregistrée.");
        break;
      }
      if (s.jobs.some((j) => j !== old && duplicate(j, v)))
        throw new Problem("Cette offre existe déjà.");
      const changed = old.status !== v.status;
      const next: Job = { ...old, ...v, ...stamp, rev: v.rev + 1 };
      if (old.description !== v.description || old.title !== v.title) {
        delete next.analysis;
        delete next.scoredBy;
      }
      log(
        (changed ? old.status + " → " + v.status : "Offre modifiée") +
          " · " +
          v.company,
        v.id,
      );
      Object.assign(old, next);
      if (!next.analysis) {
        delete old.analysis;
        delete old.scoredBy;
      }
      break;
    }
    case "review": {
      const j = lookup(s, c.id);
      j.reviewedBy = actor;
      j.rev++;
      Object.assign(j, stamp);
      log("Offre vérifiée · " + j.company, j.id);
      break;
    }
    case "profile":
      check(c.rev, s.profileRev);
      s.profile = c.value;
      s.profileRev++;
      log("Profil modifié");
      break;
    case "routes":
      check(c.rev, s.settingsRev);
      s.settings.routes = c.value;
      s.settingsRev++;
      log("Modèles IA modifiés");
      break;
    case "settings":
      check(c.rev, s.settingsRev);
      s.settings = c.value;
      s.settingsRev++;
      log("Préférences modifiées");
      break;
    case "contact":
    case "ticket": {
      const v = c.value;
      if (v.job) lookup(s, v.job);
      if ("owner" in v && !members.includes(v.owner))
        throw new Problem("Responsable invalide.");
      const list = c.type === "ticket" ? s.tickets : s.contacts,
        prev = list.find((x) => x.id === v.id);
      check(v.rev, prev?.rev || 0);
      const item = { ...v, ...stamp, rev: v.rev + 1 };
      if (prev) Object.assign(prev, item);
      else if ("owner" in item) s.tickets.unshift(item);
      else s.contacts.unshift(item);
      log(
        "owner" in v
          ? "Ticket " +
              (v.done ? "terminé" : prev ? "modifié" : "créé") +
              " · " +
              v.title
          : "Contact " + (prev ? "modifié" : "ajouté") + " · " + v.name,
        v.job || v.id,
      );
      break;
    }
    case "document": {
      const v = c.value,
        j = lookup(s, v.job),
        id = crypto.randomUUID(),
        version =
          s.docs.filter((d) => d.job === j.id && d.kind === v.kind).length + 1;
      if (v.kind === "Réseau" && v.body.split("\n\n")[0].length >= 300)
        throw new Problem("Invitation limitée à 299 caractères.");
      s.docs.unshift({ ...v, ...stamp, id, version });
      log(v.kind + " v" + version + " enregistré · " + j.company, id);
      break;
    }
    case "comment": {
      if (
        ![...s.jobs, ...s.docs, ...s.tickets, ...s.contacts].some(
          (x) => x.id === c.id,
        )
      )
        throw new Problem("Fiche introuvable.");
      log("Commentaire ajouté", c.id, c.body);
      break;
    }
    default:
      throw new Problem("Action inconnue.");
  }
}
