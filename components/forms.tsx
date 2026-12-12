import { useState } from "react";
import { ArrowUpRight, CheckCheck, Plus, Sparkles } from "lucide-react";
import { JobInput, Ticket, Contact, stages, kinds } from "@/lib/model";
import {
  Button,
  ProviderLabel,
  Comments,
  Field,
  JobSelect,
  ModalFrame,
  newTicket,
  person,
  studio,
  useSpace,
  date,
  newContact,
} from "./shared";
export function JobForm({ value }: { value: JobInput }) {
  const { state, send, busy, open, me } = useSpace(),
    [v, set] = useState(value);
  const j = state.jobs.find((x) => x.id === value.id);
  const f = (k: keyof JobInput, label: string, rows?: number) => (
    <Field
      label={label}
      value={String(v[k])}
      on={(x) => set({ ...v, [k]: x })}
      rows={rows}
      required={k === "title" || k === "company"}
      type={k === "url" ? "url" : "text"}
    />
  );
  const changed = JSON.stringify(v) !== JSON.stringify(value);
  return (
    <ModalFrame title={j ? j.company + " · Offre" : "Ajouter une offre"}>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await send({ type: "job", value: v })) open(null);
        }}
      >
        {j && (
          <div className="between wrap">
            <small>
              Ajout par {person(j.addedBy)} · {date(j.created)}
              <br />
              Dernière modification par {person(j.actor)}
            </small>
            <Button
              variant="outline"
              disabled={busy || changed}
              onClick={async () => {
                if (await send({ type: "review", id: j.id })) open(null);
              }}
            >
              <CheckCheck />
              {j.reviewedBy
                ? "Vérifiée par " + person(j.reviewedBy)
                : "Marquer comme vérifiée"}
            </Button>
          </div>
        )}
        {!j && (
          <p>
            Collez le lien et le texte de l’annonce ou d’une alerte e-mail. Pour
            LinkedIn, copiez la description depuis votre navigateur.
          </p>
        )}
        {f("url", "Lien de l’annonce")}
        {j?.url && (
          <a href={j.url} target="_blank" rel="noreferrer" className="link">
            Voir sur {j.source}
            <ArrowUpRight />
          </a>
        )}
        {f("description", "Description de l’offre", 5)}
        {!j && <ProviderLabel task="Import" />}
        {!j && (
          <Button
            variant="outline"
            disabled={busy || !v.description.trim()}
            onClick={async () => {
              const r = await send({ type: "parseJob", text: v.description });
              const found = Object.entries(r?.job || {}).filter(
                ([, x]) => typeof x === "string" && x.trim(),
              );
              if (found.length) set({ ...v, ...Object.fromEntries(found) });
            }}
          >
            <Sparkles />
            Préremplir avec l’IA
          </Button>
        )}
        <div className="grid2">
          {f("title", "Poste *")}
          {f("company", "Entreprise *")}
          {f("location", "Localisation")}
          {f("salary", "Rémunération")}
        </div>
        {f("context", "Contexte de l’entreprise", 2)}
        <Field
          label="Étape"
          choices={stages}
          value={v.status}
          on={(x) => set({ ...v, status: x as JobInput["status"] })}
        />
        {j && (
          <div className="grid2">
            {(["cv", "letter"] as const).map((k) => (
              <label key={k}>
                {k === "cv" ? "CV utilisé" : "Lettre utilisée"}
                <select
                  value={v[k]}
                  onChange={(e) => set({ ...v, [k]: e.target.value })}
                >
                  <option value="">Aucune version</option>
                  {state.docs
                    .filter(
                      (d) =>
                        d.job === j.id &&
                        d.kind === (k === "cv" ? "CV" : "Lettre"),
                    )
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        v{d.version} · {d.language} · {date(d.at)}
                      </option>
                    ))}
                </select>
              </label>
            ))}
          </div>
        )}
        <Button type="submit" disabled={busy}>
          {j ? "Enregistrer les modifications" : "Enregistrer l’offre"}
        </Button>
      </form>
      {j && (
        <>
          <section>
            <div className="between">
              <h3>
                Compatibilité {j.analysis && "· " + j.analysis.score + " %"}
              </h3>
              <Button
                variant="outline"
                disabled={busy || changed}
                onClick={() => send({ type: "score", id: j.id })}
              >
                <Sparkles />
                Évaluer
              </Button>
            </div>
            <ProviderLabel task="Évaluation" />
            {changed && <p>Enregistrez avant de poursuivre.</p>}
            {j.analysis && (
              <>
                <p>
                  <b>Atouts</b> · {j.analysis.pros.join(" · ")}
                </p>
                <p>
                  <b>À vérifier</b> · {j.analysis.cons.join(" · ")}
                </p>
                <small>Dernière évaluation · {j.scoredBy}</small>
              </>
            )}
          </section>
          <div className="actions">
            {kinds.map((k) => (
              <Button
                variant="outline"
                key={k}
                disabled={changed}
                onClick={() => open(studio(j.id, k))}
              >
                {k}
              </Button>
            ))}
            <Button
              variant="outline"
              disabled={changed}
              onClick={() =>
                open({ type: "ticket", value: newTicket(me, j.id) })
              }
            >
              <Plus />
              Ticket
            </Button>
            <Button
              variant="outline"
              disabled={changed}
              onClick={() => open({ type: "contact", value: newContact(j) })}
            >
              <Plus />
              Contact
            </Button>
          </div>
          {state.docs
            .filter((x) => x.job === j.id)
            .map((d) => (
              <button
                className="link"
                key={d.id}
                onClick={() => open({ type: "studio", value: d, doc: d })}
              >
                {d.kind} v{d.version} · {date(d.at)} · {person(d.actor)}
              </button>
            ))}
          <Comments id={j.id} />
        </>
      )}
    </ModalFrame>
  );
}
export function TicketForm({ value }: { value: Ticket }) {
  const { send, busy, members, open } = useSpace(),
    [v, set] = useState(value);
  return (
    <ModalFrame title={v.rev ? "Modifier le ticket" : "Nouveau ticket"}>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await send({ type: "ticket", value: v })) open(null);
        }}
      >
        <Field
          label="Titre"
          required
          value={v.title}
          on={(title) => set({ ...v, title })}
        />
        <div className="grid2">
          <Field
            type="date"
            required
            label="Échéance"
            value={v.due}
            on={(due) => set({ ...v, due })}
          />
          <Field
            label="Responsable"
            choices={members}
            value={v.owner}
            on={(owner) => set({ ...v, owner })}
          />
        </div>
        <JobSelect optional value={v.job} on={(job) => set({ ...v, job })} />
        <Field
          rows={4}
          label="Détails"
          value={v.note}
          on={(note) => set({ ...v, note })}
        />
        <label className="toggle">
          <input
            type="checkbox"
            checked={v.done}
            onChange={(e) => set({ ...v, done: e.target.checked })}
          />
          Terminé
        </label>
        <Button type="submit" disabled={busy}>
          Enregistrer le ticket
        </Button>
      </form>
      {!!v.rev && (
        <>
          <small>
            Dernière modification par {person(v.actor)} · {date(v.at)}
          </small>
          <Comments id={v.id} />
        </>
      )}
    </ModalFrame>
  );
}
export function ContactForm({ value }: { value: Contact }) {
  const { send, busy, open } = useSpace(),
    [v, set] = useState(value);
  return (
    <ModalFrame title={v.rev ? "Modifier le contact" : "Nouveau contact"}>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await send({ type: "contact", value: v })) open(null);
        }}
      >
        <Field
          label="Nom"
          required
          value={v.name}
          on={(name) => set({ ...v, name })}
        />
        <Field
          label="Entreprise"
          required
          value={v.company}
          on={(company) => set({ ...v, company })}
        />
        <Field
          label="Fonction"
          required
          value={v.role}
          on={(role) => set({ ...v, role })}
        />
        <Field
          label="Profil LinkedIn"
          type="url"
          value={v.url}
          on={(url) => set({ ...v, url })}
        />
        <JobSelect optional value={v.job} on={(job) => set({ ...v, job })} />
        <Field
          choices={["À contacter", "Contacté", "Réponse", "À relancer"]}
          label="Statut"
          value={v.stage}
          on={(x) => set({ ...v, stage: x as Contact["stage"] })}
        />
        <Field
          rows={4}
          label="Notes"
          value={v.notes}
          on={(notes) => set({ ...v, notes })}
        />
        <Button type="submit" disabled={busy}>
          Enregistrer le contact
        </Button>
      </form>
      {!!v.rev && <Comments id={v.id} />}
    </ModalFrame>
  );
}
