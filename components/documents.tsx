import { readCv } from "@/lib/cv";
import { useState } from "react";
import {
  ArrowUpRight,
  Copy,
  Download,
  FileText,
  Plus,
  Sparkles,
} from "lucide-react";
import { Doc, kinds, Options, profileLabels, Profile } from "@/lib/model";
import { heading, template, manualPrompt } from "@/lib/documents";
import {
  AddJob,
  Button,
  ProviderLabel,
  Comments,
  date,
  Empty,
  Field,
  JobSelect,
  ModalFrame,
  newContact,
  person,
  studio,
  Title,
  useSpace,
} from "./shared";
export function Documents() {
  const { state, open } = useSpace();
  const [filter, set] = useState("");
  return (
    <>
      <Title
        title="Documents"
        sub="Chaque enregistrement conserve une version distincte."
      >
        {state.jobs.length ? (
          <Button onClick={() => open(studio(filter || state.jobs[0].id))}>
            <Plus />
            Nouveau document
          </Button>
        ) : (
          <AddJob />
        )}
      </Title>
      <div className="panel">
        <JobSelect value={filter} on={set} optional />
        {state.docs
          .filter((d) => !filter || d.job === filter)
          .map((d) => {
            const j = state.jobs.find((x) => x.id === d.job);
            return (
              <button
                className="jobRow"
                key={d.id}
                onClick={() => open({ type: "studio", value: d, doc: d })}
              >
                <FileText />
                <span className="grow">
                  <strong>
                    {d.kind} v{d.version} · {j?.company} · {d.language}
                  </strong>
                  <small>
                    {j?.title} · {person(d.actor)} · {date(d.at)}
                  </small>
                </span>
                {(j?.cv === d.id || j?.letter === d.id) && (
                  <span className="score">Utilisé</span>
                )}
              </button>
            );
          })}
        {!state.docs.some((x) => !filter || x.job === filter) && (
          <Empty>
            Créez un CV, une lettre, une invitation ou une fiche d’entretien à
            partir d’une offre.
          </Empty>
        )}
      </div>
    </>
  );
}
export function Studio({ value, doc }: { value: Options; doc?: Doc }) {
  const { state, send, open, busy, notify } = useSpace();
  const [o, set] = useState(value),
    [body, edit] = useState(doc?.body || template(value, state.profile));
  const j = state.jobs.find((x) => x.id === o.job)!;
  const [note, ...follow] = body.split("\n\n");
  const network = o.kind === "Réseau";
  function change(delta: Partial<Options>) {
    const next = { ...o, ...delta };
    if (
      (delta.job || delta.kind) &&
      body &&
      body !== template(o, state.profile) &&
      !window.confirm("Changer de document et remplacer le brouillon actuel ?")
    )
      return;
    if (
      delta.kind ||
      delta.job ||
      (delta.language && body === template(o, state.profile))
    )
      edit(template(next, state.profile));
    set(next);
  }
  async function pdf() {
    try {
      const r = await fetch("/api/pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...o, body }),
      });
      if (!r.ok) throw Error();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(await r.blob());
      a.download = "Careerly-" + o.kind + "-" + j.company + ".pdf";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    } catch {
      notify("Export PDF impossible. Vérifiez le contenu.");
    }
  }
  function copy(text: string) {
    navigator.clipboard
      .writeText(text)
      .then(() => notify("Texte copié."))
      .catch(() => notify("Accès au presse-papiers refusé."));
  }
  return (
    <ModalFrame
      wide
      title={
        doc ? doc.kind + " · version " + doc.version : "Studio de rédaction"
      }
    >
      <div className="grid2">
        <JobSelect value={o.job} on={(job) => change({ job })} />
        <Field
          label="Document"
          value={o.kind}
          on={(kind) => change({ kind: kind as Options["kind"] })}
          choices={kinds}
        />
      </div>
      <div className="grid2">
        <Field
          label="Langue"
          value={o.language}
          on={(language) =>
            change({ language: language as Options["language"] })
          }
          choices={["Français", "English"]}
        />
        <Field
          label="Mise en page"
          value={o.layout}
          on={(layout) => change({ layout: layout as Options["layout"] })}
          choices={["ATS", "Moderne"]}
        />
        {(network || o.kind === "Lettre") && (
          <>
            <Field
              label="Ton"
              value={o.tone}
              on={(tone) => change({ tone: tone as Options["tone"] })}
              choices={["Direct", "Chaleureux", "Formel"]}
            />
            <Field
              label="Longueur"
              value={o.length}
              on={(length) => change({ length: length as Options["length"] })}
              choices={["Court", "Standard", "Long"]}
            />
          </>
        )}
        {network && (
          <>
            <Field
              label="Destinataire"
              value={o.recipient}
              on={(recipient) => change({ recipient })}
            />
            <Field
              label="Fonction"
              value={o.persona}
              on={(persona) => change({ persona })}
            />
          </>
        )}
      </div>
      <div className="between wrap">
        <p>
          Vérifiez les faits et la langue avant envoi. L’IA utilise l’offre et
          le profil. <ProviderLabel task={o.kind} />
        </p>
        <Button
          variant="outline"
          disabled={busy}
          onClick={async () => {
            if (
              body &&
              body !== template(o, state.profile) &&
              !confirm("Remplacer le brouillon actuel ?")
            )
              return;
            const r = await send({ type: "generate", value: o });
            if (r?.draft) edit(r.draft);
          }}
        >
          <Sparkles />
          Générer avec l’IA
        </Button>
      </div>
      <details>
        <summary>Utiliser mon compte ChatGPT ou Claude sans clé API</summary>
        <p>
          Copiez la consigne, vérifiez les informations du profil et de l’offre
          avant de les partager, puis collez la réponse dans l’éditeur. Le nom,
          le téléphone et l’adresse e-mail du profil sont omis.
        </p>
        <Button
          variant="outline"
          onClick={() => copy(manualPrompt(o, state.profile, j))}
        >
          <Copy />
          Copier la consigne
        </Button>
      </details>
      <div className="grid2 studio">
        <label>
          Éditeur
          <textarea
            rows={16}
            maxLength={24000}
            value={body}
            placeholder={
              network
                ? "Invitation puis ligne vide et message de suivi…"
                : "Rédigez ici ou générez une proposition…"
            }
            onChange={(e) => edit(e.target.value)}
          />
        </label>
        <div>
          <small>Aperçu · {o.layout}</small>
          <div className={"paper " + (o.layout === "Moderne" ? "modern" : "")}>
            {body.split("\n").map((l, i) => (
              <div
                className={
                  !i && o.kind === "CV" ? "name" : heading(l) ? "heading" : ""
                }
                key={i}
              >
                {l || " "}
              </div>
            ))}
          </div>
        </div>
      </div>
      {network && (
        <div className="actions">
          <span>{note.length}/299 caractères</span>
          <Button
            variant="outline"
            disabled={!note || note.length >= 300}
            onClick={() => copy(note)}
          >
            Copier l’invitation
          </Button>
          <Button
            variant="outline"
            disabled={!follow.length}
            onClick={() => copy(follow.join("\n\n"))}
          >
            Copier le suivi
          </Button>
        </div>
      )}
      <div className="actions">
        <Button
          disabled={busy || !body.trim() || (network && note.length >= 300)}
          onClick={async () => {
            if (await send({ type: "document", value: { ...o, body } }))
              open(null);
          }}
        >
          Enregistrer une version
        </Button>
        <Button variant="outline" disabled={!body} onClick={() => copy(body)}>
          <Copy />
          Copier
        </Button>
        <Button variant="outline" disabled={!body} onClick={pdf}>
          <Download />
          Exporter en PDF
        </Button>
      </div>
      {doc && <Comments id={doc.id} />}
    </ModalFrame>
  );
}
export function CareerProfile() {
  const { state, send, busy, notify } = useSpace();
  const [p, set] = useState(state.profile),
    [rev, version] = useState(state.profileRev),
    [text, raw] = useState(""),
    [loading, wait] = useState(false);
  function fill(fields: Partial<Profile>) {
    const values = Object.entries(fields).filter(([, value]) => value.trim());
    if (!values.length) {
      notify("Aucun champ reconnu. Vérifiez le texte ou utilisez l’IA.");
      return;
    }
    set((current) => ({ ...current, ...Object.fromEntries(values) }));
    notify("Vérifiez les champs puis cliquez sur « Enregistrer le profil ».");
  }
  async function upload(file: File) {
    const data = new FormData();
    data.append("file", file);
    wait(true);
    try {
      const r = await fetch("/api/import", { method: "POST", body: data });
      const v = await r.json();
      if (v.text) {
        raw(v.text);
        fill(readCv(v.text));
      } else notify(v.error || "Import impossible.");
    } catch {
      notify("Import impossible.");
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <Title
        title="Profil de référence"
        sub="Ces informations servent de base aux documents et aux évaluations."
      >
        <Button
          disabled={busy || loading}
          onClick={async () => {
            if (await send({ type: "profile", value: p, rev }))
              version(rev + 1);
          }}
        >
          Enregistrer le profil
        </Button>
      </Title>
      <details className="panel">
        <summary>Importer un CV · PDF ou DOCX</summary>
        <div className="stack mt-4">
          <p>
            PDF texte ou DOCX de 4 Mo maximum. Les champs reconnus sont
            préremplis sans IA. Vérifiez-les puis cliquez sur « Enregistrer le
            profil ». L’extraction IA transmet le texte au fournisseur choisi.
          </p>
          <ProviderLabel task="Import" />
          <input
            type="file"
            accept=".pdf,.docx"
            disabled={loading || busy}
            onChange={(e) => {
              if (e.target.files?.[0]) upload(e.target.files[0]);
              e.target.value = "";
            }}
          />
          <Field label="Texte à vérifier" rows={6} value={text} on={raw} />
          <Button
            disabled={busy || loading || !text}
            onClick={async () => {
              const r = await send({ type: "extract", text });
              if (r?.profile) fill(r.profile);
            }}
          >
            <Sparkles />
            Remplir avec l’IA
          </Button>
        </div>
      </details>
      <section className="panel grid2">
        {(Object.keys(profileLabels) as (keyof Profile)[]).map((k, i) => (
          <Field
            key={k}
            label={profileLabels[k]}
            rows={i >= 5 ? 5 : undefined}
            disabled={loading || busy}
            value={p[k]}
            on={(x) => set({ ...p, [k]: x })}
          />
        ))}
      </section>
    </>
  );
}
export function Network() {
  const { open, state } = useSpace(),
    [id, set] = useState(state.jobs[0]?.id || ""),
    [target, type] = useState("");
  const j = state.jobs.find((x) => x.id === id),
    company = j?.company || target;
  return (
    <>
      <Title
        title="Réseau"
        sub="Identifiez les bons interlocuteurs et préparez vos messages."
      >
        <Button
          onClick={() =>
            open({ type: "contact", value: { ...newContact(j), company } })
          }
        >
          <Plus />
          Nouveau contact
        </Button>
      </Title>
      <section className="panel">
        <div className="grid2">
          <JobSelect optional value={id} on={set} />
          <Field
            label="Ou entreprise cible"
            value={target}
            on={(x) => {
              type(x);
              set("");
            }}
          />
        </div>
        {company &&
          [
            "Responsable recrutement",
            "Talent Acquisition",
            "Team Lead " + (j?.title || ""),
          ].map((role) => {
            const query = '"' + company + '" ' + role;
            return (
              <div className="between wrap row" key={role}>
                <strong>{role}</strong>
                <div className="actions">
                  <a
                    className="link"
                    target="_blank"
                    rel="noreferrer"
                    href={
                      "https://www.linkedin.com/search/results/people/?keywords=" +
                      encodeURIComponent(query)
                    }
                  >
                    LinkedIn <ArrowUpRight />
                  </a>
                  <a
                    className="link"
                    target="_blank"
                    rel="noreferrer"
                    href={
                      "https://www.google.com/search?q=" +
                      encodeURIComponent("site:linkedin.com/in/ " + query)
                    }
                  >
                    Google <ArrowUpRight />
                  </a>
                  {j && (
                    <Button
                      variant="outline"
                      onClick={() => open(studio(j.id, "Réseau", "", role))}
                    >
                      Rédiger
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
      </section>
      <div className="panel">
        <h2>Contacts</h2>
        {state.contacts.map((c) => (
          <div className="between wrap row" key={c.id}>
            <button onClick={() => open({ type: "contact", value: c })}>
              <strong>
                {c.name} · {c.company}
              </strong>
              <small>
                {c.role} · {c.stage}
              </small>
            </button>
            {c.url && (
              <a href={c.url} className="link" target="_blank" rel="noreferrer">
                Profil <ArrowUpRight />
              </a>
            )}
            {c.job && (
              <Button
                variant="outline"
                onClick={() => open(studio(c.job, "Réseau", c.name, c.role))}
              >
                Rédiger
              </Button>
            )}
          </div>
        ))}
        {!state.contacts.length && <Empty>Ajoutez un premier contact.</Empty>}
      </div>
    </>
  );
}
