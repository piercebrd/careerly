import { useState } from "react";
import {
  monthCount,
  newSearch,
  Search,
  tasks,
  Vendor,
  vendors,
} from "@/lib/model";
import { Avatar, Button, Field, Plus, Title, useSpace } from "./shared";
function Key({ provider }: { provider: Vendor }) {
  const { send, keys, busy } = useSpace(),
    [key, set] = useState("");
  async function save(value: string) {
    if (await send({ type: "key", provider, key: value })) set("");
  }
  return (
    <div className="actions row">
      <div className="grow">
        <Field
          type="password"
          label={
            provider +
            " · " +
            (keys[provider].personal
              ? "Clé personnelle"
              : keys[provider].shared
                ? "Clé partagée"
                : "Sans clé")
          }
          value={key}
          on={set}
          placeholder="Saisir une clé personnelle"
        />
      </div>
      <Button
        variant="outline"
        disabled={busy || key.length < 12}
        onClick={() => save(key)}
      >
        Définir
      </Button>
      {keys[provider].personal && (
        <Button variant="ghost" disabled={busy} onClick={() => save("")}>
          Retirer
        </Button>
      )}
    </div>
  );
}
export function Settings() {
  const { state, send, busy, members, sources } = useSpace(),
    [s, set] = useState(state.settings),
    [rev, version] = useState(state.settingsRev);
  const usage = monthCount(state);
  const estimated =
    usage.reduce((a, x) => a + x.input * s.priceIn + x.output * s.priceOut, 0) /
    1e6;
  const update = (id: string, v: Partial<Search>) =>
    set({
      ...s,
      searches: s.searches.map((x) => (x.id === id ? { ...x, ...v } : x)),
    });
  const save = (
    <Button
      disabled={busy}
      onClick={async () => {
        if (await send({ type: "settings", value: s, rev })) version(rev + 1);
      }}
    >
      Enregistrer les réglages
    </Button>
  );
  return (
    <>
      <Title
        title="Réglages"
        sub="Les préférences de recherche et les modèles sont partagés."
      >
        {save}
      </Title>
      <div className="panel stack">
        <h2>Équipe</h2>
        {members.map((m) => (
          <div key={m} className="actions">
            <Avatar name={m} />
            {m}
          </div>
        ))}
      </div>
      <section className="panel stack">
        <div className="between wrap">
          <h2>Recherches</h2>
          <Button
            variant="outline"
            disabled={s.searches.length >= 5}
            onClick={() =>
              set({ ...s, searches: [...s.searches, newSearch()] })
            }
          >
            <Plus />
            Ajouter
          </Button>
        </div>
        {s.searches.map((x, i) => (
          <div className="stack row" key={x.id}>
            <div className="between">
              <label className="toggle">
                <input
                  type="checkbox"
                  checked={x.active}
                  onChange={(e) => update(x.id, { active: e.target.checked })}
                />
                Recherche {i + 1} active
              </label>
              {s.searches.length > 1 && (
                <Button
                  variant="ghost"
                  onClick={() =>
                    set({
                      ...s,
                      searches: s.searches.filter((y) => y.id !== x.id),
                    })
                  }
                >
                  Retirer
                </Button>
              )}
            </div>
            <div className="grid2">
              {(
                [
                  "roles",
                  "location",
                  "country",
                  "contract",
                  "remote",
                  "salary",
                  "avoid",
                ] as const
              ).map((k, i) => (
                <Field
                  key={k}
                  label={
                    [
                      "Postes (jusqu’à trois, séparés par des virgules)",
                      "Ville ou zone",
                      "Code pays (fr, gb…)",
                      "Contrat et niveau",
                      "Télétravail",
                      "Salaire souhaité",
                      "Mots à exclure",
                    ][i]
                  }
                  value={x[k]}
                  on={(v) => update(x.id, { [k]: v })}
                />
              ))}
            </div>
          </div>
        ))}
        <h3>Critères de sélection</h3>
        <div className="grid2">
          <Field
            type="number"
            label="Seuil de recommandation (%)"
            value={String(s.threshold)}
            on={(v) => set({ ...s, threshold: +v })}
          />
          {s.weights.map((w, i) => (
            <Field
              key={i}
              label={["Métier", "Compétences", "Conditions"][i] + " (1–10)"}
              value={String(w)}
              type="number"
              on={(v) => {
                const weights = structuredClone(s.weights);
                weights[i] = +v;
                set({ ...s, weights });
              }}
            />
          ))}
        </div>
        <p>Sources configurées · {sources.join(", ")}</p>
        <label className="toggle">
          <input
            type="checkbox"
            checked={s.automation}
            onChange={(e) => set({ ...s, automation: e.target.checked })}
          />
          Recherche, évaluation et synthèse quotidiennes
        </label>
        <label className="toggle">
          <input
            type="checkbox"
            checked={s.email}
            onChange={(e) => set({ ...s, email: e.target.checked })}
          />
          Envoyer le résumé à l’équipe via Resend
        </label>
        {save}
      </section>
      <section className="panel stack">
        <h2>Clés API personnelles</h2>
        <p>
          Une clé personnelle est chiffrée et prioritaire pour vos demandes. Les
          tâches planifiées utilisent uniquement les clés partagées du serveur.
        </p>
        {vendors.map((p) => (
          <Key provider={p} key={p} />
        ))}
      </section>
      <section className="panel stack">
        <h2>Modèles et consommation</h2>
        <p>
          {usage.length} appels ce mois-ci ·{" "}
          {usage.filter((x) => x.failed).length} en attente ou en échec ·{" "}
          {estimated.toFixed(3)} € estimés selon vos tarifs moyens.
        </p>
        <div className="grid2">
          {(["limit", "priceIn", "priceOut"] as const).map((k, i) => (
            <Field
              key={k}
              type="number"
              label={
                [
                  "Plafond mensuel d’appels IA",
                  "Entrée (€/million de jetons)",
                  "Sortie (€/million de jetons)",
                ][i]
              }
              value={String(s[k])}
              on={(v) => set({ ...s, [k]: +v })}
            />
          ))}
        </div>
        {tasks.map((t) => {
          const r = s.routes[t];
          return (
            <div className="grid2" key={t}>
              <Field
                label={
                  t +
                  " · " +
                  usage.filter((u) => u.task === t).length +
                  " appel(s)"
                }
                value={r.provider}
                choices={vendors}
                on={(p) =>
                  set({
                    ...s,
                    routes: {
                      ...s.routes,
                      [t]: {
                        provider: p as Vendor,
                        model:
                          p === "OpenAI" ? "gpt-4.1-mini" : "claude-sonnet-4-6",
                      },
                    },
                  })
                }
              />
              <Field
                label="Identifiant du modèle"
                value={r.model}
                on={(model) =>
                  set({ ...s, routes: { ...s.routes, [t]: { ...r, model } } })
                }
              />
            </div>
          );
        })}
        {save}
      </section>
    </>
  );
}
