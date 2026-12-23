import { useState } from "react";
import {
  ArrowRight,
  BriefcaseBusiness,
  CalendarDays,
  CheckCheck,
  ChevronRight,
  Compass,
  Layers3,
  RefreshCw,
  Search,
  Send,
  Star,
  TicketCheck,
} from "lucide-react";
import { canonical, Job, stages, today } from "@/lib/model";
import { reviewDecision } from "@/lib/matching";
import {
  AddJob,
  Avatar,
  Button,
  date,
  Empty,
  History,
  JobRow,
  Logo,
  newTicket,
  person,
  Plus,
  TicketRow,
  Title,
  useSpace,
} from "./shared";
import { Landscape } from "./landscape";
export const byScore = (a: Job, b: Job) =>
  (b.analysis?.score ?? -1) - (a.analysis?.score ?? -1);
export function Home() {
  const { me, state: s, go, open } = useSpace();
  const jobs = s.jobs,
    pending = jobs.filter((j) => j.status === stages[0]),
    top = pending.filter((j) => reviewDecision(j) !== "refused").sort(byScore);
  const tickets = s.tickets
    .filter((t) => !t.done)
    .sort((a, b) => a.due.localeCompare(b.due));
  const name = person(me).split(" ")[0];
  const stats = [
    [Compass, "Offres à étudier", pending.length, "Offres"],
    [
      Send,
      "Candidatures envoyées",
      jobs.filter((j) => stages.indexOf(j.status) >= 2).length,
      "Candidatures",
    ],
    [
      CalendarDays,
      "Entretiens en cours",
      jobs.filter((j) => j.status === "Entretien").length,
      "Candidatures",
    ],
    [TicketCheck, "Tickets ouverts", tickets.length, "Tickets"],
  ] as const;
  const picks = top.filter(
    (j) => (j.analysis?.score || 0) >= s.settings.threshold,
  ).length;
  const active = s.settings.searches.find((x) => x.active);
  return (
    <>
      <div className="hero">
        <Landscape />
        <div className="relative">
          <div className="eyebrow">
            {new Date().toLocaleDateString("fr-FR", {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
              timeZone: "Europe/Paris",
            })}
          </div>
          <h1>Bonjour, {name} !</h1>
          <p>
            {tickets.length
              ? tickets.length +
                " ticket" +
                (tickets.length > 1 ? "s" : "") +
                " à traiter"
              : "Aucun ticket en attente"}{" "}
            · {picks} {picks > 1 ? "offres recommandées" : "offre recommandée"}
          </p>
          <Button onClick={() => go("Offres")}>
            Explorer les offres <ArrowRight />
          </Button>
        </div>
      </div>
      <div className="stats">
        {stats.map(([Icon, label, count, page], i) => (
          <button key={label} onClick={() => go(page)}>
            <span className={"statIcon i" + i}>
              <Icon />
            </span>
            <div>
              <b>{count}</b>
              <small>{label}</small>
            </div>
          </button>
        ))}
      </div>
      <div className="cols">
        <section className="panel">
          <div className="between">
            <h2>Offres à la une</h2>
            <button className="link" onClick={() => go("Offres")}>
              Tout voir <ArrowRight />
            </button>
          </div>
          <button className="subtitle" onClick={() => go("Réglages")}>
            {active
              ? active.roles + " · " + active.location
              : "Définir ma recherche"}{" "}
            <ChevronRight />
          </button>
          {top.slice(0, 4).map((j) => (
            <JobRow key={j.id} j={j} />
          ))}
          {!top.length && (
            <Empty>
              <p>Ajoutez une offre ou lancez une recherche.</p>
              <AddJob />
            </Empty>
          )}
        </section>
        <section className="panel">
          <div className="between">
            <h2>À faire</h2>
            <button
              aria-label="Créer un ticket"
              className="icon box"
              onClick={() => open({ type: "ticket", value: newTicket(me) })}
            >
              <Plus />
            </button>
          </div>
          <p className="subtitle">Prochaines échéances</p>
          {tickets.slice(0, 4).map((t) => (
            <TicketRow key={t.id} t={t} />
          ))}
          {!tickets.length && <Empty>Vous êtes à jour.</Empty>}
          <button className="link mt-4" onClick={() => go("Tickets")}>
            Tous les tickets <ArrowRight />
          </button>
        </section>
      </div>
      <section className="panel">
        <div className="between">
          <h2>Activité récente</h2>
          <button className="link" onClick={() => go("Activité")}>
            Journal complet <ArrowRight />
          </button>
        </div>
        <History events={s.events.slice(0, 4)} />
      </section>
    </>
  );
}
export function Jobs() {
  const { state: s, send, busy, go } = useSpace(),
    [q, set] = useState(""),
    [mode, filter] = useState(0);
  const active = s.settings.searches.find((x) => x.active);
  const list = s.jobs
    .filter(
      (j) =>
        canonical(
          [j.title, j.company, j.description, j.location].join(" "),
        ).includes(canonical(q)) &&
        (!mode ||
          (j.status !== "Refusée" &&
            reviewDecision(j) !== "refused" &&
            (mode === 1
              ? (j.analysis?.score ?? -1) >= s.settings.threshold
              : !j.analysis))),
    )
    .sort(byScore);
  return (
    <>
      <Title
        title="Offres"
        sub="Importez une annonce ou explorez vos recherches actives."
      >
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => send({ type: "discover" })}
        >
          <RefreshCw />
          Rechercher
        </Button>
        <AddJob />
      </Title>
      <div className="actions">
        {s.settings.searches
          .filter((x) => x.active)
          .map((x) => (
            <button key={x.id} className="pill" onClick={() => go("Réglages")}>
              <Compass />
              {x.roles} · {x.location}
            </button>
          ))}
      </div>
      {active && (
        <div className="actions">
          <small>Rechercher aussi sur</small>
          <a
            target="_blank"
            rel="noreferrer"
            className="link"
            href={
              "https://www.linkedin.com/jobs/search/?" +
              new URLSearchParams({
                keywords: active.roles,
                location: active.location,
              })
            }
          >
            LinkedIn ↗
          </a>
          <a
            target="_blank"
            rel="noreferrer"
            className="link"
            href={
              "https://candidat.francetravail.fr/offres/recherche?" +
              new URLSearchParams({
                motsCles: active.roles,
                offresPartenaires: "true",
              })
            }
          >
            France Travail ↗
          </a>
          <a
            target="_blank"
            rel="noreferrer"
            className="link"
            href={
              "https://www.welcometothejungle.com/fr/jobs?" +
              new URLSearchParams({ query: active.roles })
            }
          >
            Welcome to the Jungle ↗
          </a>
        </div>
      )}
      <div className="panel">
        <div className="between wrap">
          <div className="search">
            <Search />
            <input
              placeholder="Poste, lieu, entreprise…"
              value={q}
              onChange={(e) => set(e.target.value)}
            />
          </div>
          <div className="tabs">
            {["Toutes", "Recommandées", "À évaluer"].map((m, i) => (
              <button
                key={m}
                className={i === mode ? "selected" : ""}
                onClick={() => filter(i)}
              >
                {i === 1 && <Star />}
                {m}
              </button>
            ))}
          </div>
        </div>
        {list.map((j) => (
          <JobRow key={j.id} j={j} />
        ))}
        {!list.length && <Empty>Aucune offre pour ces critères.</Empty>}
      </div>
    </>
  );
}
export function Board() {
  const { state: s, open, send, busy } = useSpace(),
    [drag, setDrag] = useState("");
  const sent = s.jobs.filter((j) => stages.indexOf(j.status) >= 2).length;
  const interviews = s.jobs.filter(
    (j) => j.status === "Entretien" || j.status === "Offre reçue",
  ).length;
  return (
    <>
      <Title
        title="Candidatures"
        sub="Déplacez une carte ou modifiez le statut depuis sa fiche."
      >
        <AddJob />
      </Title>
      <div className="actions">
        <span className="pill">
          <Layers3 />
          {s.jobs.length} offres
        </span>
        <span className="pill">
          <BriefcaseBusiness />
          {sent} envois
        </span>
        <span className="pill">
          <CheckCheck />
          {sent ? Math.round((interviews / sent) * 100) : 0} % en entretien ou
          avec offre
        </span>
      </div>
      <div className="board">
        {stages.map((status, i) => {
          const list = s.jobs.filter((j) => j.status === status);
          return (
            <section
              key={status}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const id = e.dataTransfer.getData("application/x-careerly-job");
                const j = s.jobs.find((j) => j.id === drag && j.id === id);
                if (j && j.status !== status && !busy)
                  send({ type: "job", value: { ...j, status } });
                setDrag("");
              }}
            >
              <h3>
                <span className={"dot d" + i} />
                {status}
                <small>{list.length}</small>
              </h3>
              {list.map((j) => (
                <button
                  className="card"
                  key={j.id}
                  draggable
                  onDragStart={(e) => {
                    setDrag(j.id);
                    e.dataTransfer.setData("application/x-careerly-job", j.id);
                  }}
                  onDragEnd={() => setDrag("")}
                  onClick={() => open({ type: "job", value: j })}
                >
                  <div className="actions">
                    <Logo company={j.company} />
                    {j.company}
                  </div>
                  <strong>{j.title}</strong>
                  <small>
                    {j.location} · {date(j.created)}
                  </small>
                  <div className="between">
                    <small>
                      {[
                        j.cv && "CV",
                        j.letter && "Lettre",
                        j.analysis && j.analysis.score + " %",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                    <Avatar name={j.actor} />
                  </div>
                </button>
              ))}
            </section>
          );
        })}
      </div>
    </>
  );
}
export function Tickets() {
  const { state, open, me } = useSpace(),
    [mode, set] = useState(0);
  const list = state.tickets
    .filter((t) =>
      mode === 0
        ? !t.done
        : mode === 1
          ? !t.done && t.owner === me
          : mode === 2
            ? !t.done && t.due <= today()
            : t.done,
    )
    .sort((a, b) => a.due.localeCompare(b.due));
  return (
    <>
      <Title
        title="Tickets"
        sub="Répartissez le travail et suivez chaque échéance."
      >
        <Button onClick={() => open({ type: "ticket", value: newTicket(me) })}>
          <Plus />
          Nouveau ticket
        </Button>
      </Title>
      <div className="panel">
        <div className="tabs">
          {["Ouverts", "Pour moi", "À échéance", "Terminés"].map((x, i) => (
            <button
              key={x}
              className={mode === i ? "selected" : ""}
              onClick={() => set(i)}
            >
              {x}
            </button>
          ))}
        </div>
        {list.map((t) => (
          <TicketRow key={t.id} t={t} />
        ))}
        {!list.length && <Empty>Aucun ticket dans cette liste.</Empty>}
      </div>
    </>
  );
}
export function Insights() {
  const { state, send, busy } = useSpace();
  return (
    <>
      <Title
        title="Veille du marché"
        sub="Tendances issues des offres collectées et des actualités disponibles."
      >
        <Button disabled={busy} onClick={() => send({ type: "digest" })}>
          <RefreshCw />
          Actualiser
        </Button>
      </Title>
      {state.digests.map((d) => (
        <section className="panel" key={d.at}>
          <h2>
            {date(d.at)} · {person(d.actor)}
          </h2>
          {d.matches && (
            <div className="stack row">
              <h3>Nouvelles offres pour votre profil</h3>
              <p>{d.coverage}</p>
              {d.matches.length === 0 && (
                <p>
                  Aucune nouvelle offre ne répond aux critères et au seuil
                  choisi.
                </p>
              )}
              {d.matches.map((m) => (
                <div key={m.url}>
                  <a
                    href={m.url}
                    className="link"
                    target="_blank"
                    rel="noreferrer"
                  >
                    {m.score} % · {m.title}
                  </a>
                  <p>{m.reason}</p>
                </div>
              ))}
            </div>
          )}
          <p className="prose">{d.body}</p>
          {d.links.map((x, i) => (
            <a
              key={i}
              className="link"
              target="_blank"
              rel="noreferrer"
              href={x.url}
            >
              [{i + 1}] {x.title}
            </a>
          ))}
        </section>
      ))}
      {!state.digests.length && <Empty>Lancez votre première synthèse.</Empty>}
    </>
  );
}
