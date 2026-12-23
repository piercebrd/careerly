import { useState } from "react";
import {
  defaultRoute,
  routesSchema,
  sameRoute,
  settingsSchema,
  searchDefaults,
  type Settings as Preferences,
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
    [rev, version] = useState(state.settingsRev),
    [routeError, setRouteError] = useState(""),
    [formError, setFormError] = useState("");
  const outdated = state.settingsRev !== rev;
  const saved = state.settings.routes;
  const modelEdited = tasks.some((t) => !sameRoute(s.routes[t], saved[t]));
  const claudeOnly = tasks.every((t) => saved[t].provider === "Anthropic");
  async function saveRoutes(
    next: Preferences["routes"],
    changed = tasks.slice(),
  ) {
    if (busy || outdated) return;
    setRouteError("");
    const parsed = routesSchema.safeParse(next);
    if (!parsed.success) {
      setRouteError(
        "Identifiant de modèle invalide pour « " +
          parsed.error.issues[0].path[0].toString() +
          " ».",
      );
      return;
    }
    const result = await send({ type: "routes", value: parsed.data, rev });
    if (!result) {
      setRouteError(
        "Enregistrement des modèles non confirmé. Actualisez la page pour vérifier le fournisseur actif.",
      );
      return;
    }
    set((prev) => {
      const routes = { ...prev.routes };
      for (const task of changed) routes[task] = parsed.data[task];
      return { ...prev, routes };
    });
    version(rev + 1);
  }
  async function saveSettings() {
    setFormError("");
    const parsed = settingsSchema.safeParse(s);
    if (!parsed.success) {
      const [group, index, field] = parsed.error.issues[0].path;
      const label =
        group === "searches"
          ? "Recherche " +
            (Number(index) + 1) +
            " · " +
            ({
              roles: "poste requis",
              country: "code pays à deux lettres",
              location: "ville ou zone requise",
            }[String(field)] || "champ invalide")
          : group === "routes"
            ? "Identifiant du modèle pour « " + String(index) + " »"
            : group === "weights"
              ? "Importance des critères (1 à 10)"
              : group === "threshold"
                ? "Seuil (0 à 100 %)"
                : "Plafond ou tarifs IA";
      setFormError("Réglages non enregistrés. " + label + ".");
      return;
    }
    if (await send({ type: "settings", value: parsed.data, rev })) {
      set(parsed.data);
      version(rev + 1);
      setRouteError("");
    } else
      setFormError(
        "Réglages non enregistrés. Vérifiez la connexion et actualisez la page.",
      );
  }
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
    <>
      {formError && <p role="alert">{formError}</p>}
      {outdated && (
        <p role="alert">
          Les réglages ont changé dans une autre session. Actualisez la page
          avant de continuer.
        </p>
      )}
      <Button disabled={busy || outdated} onClick={saveSettings}>
        Enregistrer les réglages
      </Button>
    </>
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
                  "maxSalary",
                  "excludeTitles",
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
                      "Salaire maximum (offres au-delà ignorées, ex. 60k)",
                      "Intitulés exclus (séparés par des virgules)",
                    ][i]
                  }
                  value={
                    x[k] ??
                    searchDefaults[k as keyof typeof searchDefaults] ??
                    ""
                  }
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
        <p>
          {sources.includes("Tavily")
            ? "La veille quotidienne recherche les annonces publiques sur LinkedIn, Welcome to the Jungle, Indeed et les sites employeurs via Tavily."
            : "Ajoutez TAVILY_API_KEY sur le serveur pour inclure LinkedIn, Welcome to the Jungle, Indeed et les sites employeurs dans la veille quotidienne."}{" "}
          Adzuna reste réservé aux recherches manuelles.
        </p>
        <p>
          Chaque matin, jusqu’à cinq nouvelles offres correspondant au profil
          enregistré et au seuil choisi apparaissent dans Veille. Sans
          évaluation IA, le score est une estimation locale.
        </p>
        <label className="toggle">
          <input
            type="checkbox"
            checked={s.automation}
            onChange={(e) => set({ ...s, automation: e.target.checked })}
          />
          Recherche, évaluation et synthèse quotidiennes · tri des offres le
          lundi et le jeudi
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
        <h3>Fournisseurs et modèles</h3>
        <p>
          Le choix du fournisseur est enregistré immédiatement pour l’équipe.
          Les identifiants modifiés manuellement doivent être enregistrés.
        </p>
        <div className="actions">
          <Button
            variant="outline"
            disabled={busy || outdated || claudeOnly}
            onClick={() => {
              const next = { ...saved };
              const changed = tasks.filter(
                (t) => saved[t].provider !== "Anthropic",
              );
              for (const t of changed) next[t] = defaultRoute(t, "Anthropic");
              void saveRoutes(next, changed);
            }}
          >
            {claudeOnly
              ? "Anthropic pour toutes les tâches"
              : "Utiliser Anthropic partout"}
          </Button>
        </div>
        <p>
          Évaluation active · <b>{saved.Évaluation.provider}</b> ·{" "}
          {saved.Évaluation.model}
        </p>
        {routeError && <p role="alert">{routeError}</p>}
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
                value={saved[t].provider}
                disabled={busy || outdated}
                choices={vendors}
                on={(p) =>
                  void saveRoutes(
                    { ...saved, [t]: defaultRoute(t, p as Vendor) },
                    [t],
                  )
                }
              />
              <Field
                label={"Identifiant du modèle · " + t}
                disabled={busy || outdated}
                value={outdated ? saved[t].model : r.model}
                on={(model) =>
                  set({ ...s, routes: { ...s.routes, [t]: { ...r, model } } })
                }
              />
            </div>
          );
        })}
        {modelEdited && !outdated && (
          <div className="actions">
            <span>Identifiants modifiés, en attente d’enregistrement.</span>
            <Button disabled={busy} onClick={() => saveRoutes(s.routes)}>
              Enregistrer les modèles
            </Button>
          </div>
        )}
        {save}
      </section>
    </>
  );
}
