"use client";
import { useEffect, useRef, useState } from "react";
import {
  Activity,
  Bell,
  BriefcaseBusiness,
  Compass,
  FileText,
  House,
  LogOut,
  Menu,
  Moon,
  Newspaper,
  Settings2,
  Sun,
  TicketCheck,
  UserRound,
  UsersRound,
  X,
} from "lucide-react";
import { Command, Result, taskFor, today, View } from "@/lib/model";
import {
  Avatar,
  Button,
  History,
  Modal,
  Page,
  person,
  Title,
  Workspace,
  AddJob,
} from "@/components/shared";
import { Home, Jobs, Board, Tickets, Insights } from "@/components/boards";
import { ContactForm, JobForm, TicketForm } from "@/components/forms";
import {
  CareerProfile,
  Documents,
  Network,
  Studio,
} from "@/components/documents";
import { Settings } from "@/components/settings";
import { Landscape } from "@/components/landscape";
const pages = {
  Accueil: Home,
  Offres: Jobs,
  Candidatures: Board,
  Tickets,
  Documents,
  Réseau: Network,
  Profil: CareerProfile,
  Veille: Insights,
  Réglages: Settings,
  Activité: Home,
};
const navigation = [
  ["Accueil", House],
  ["Offres", Compass],
  ["Candidatures", BriefcaseBusiness],
  ["Tickets", TicketCheck],
  ["Profil", UserRound],
  ["Documents", FileText],
  ["Réseau", UsersRound],
  ["Veille", Newspaper],
  ["Activité", Activity],
  ["Réglages", Settings2],
] as const;
function Brand() {
  return (
    <span className="brand">
      <svg viewBox="0 0 40 40">
        <path
          fill="currentColor"
          d="M5 30C0 13 10 5 20 3c1 15-3 21-15 27zm3 5c6-18 17-22 31-20-4 16-14 21-31 20"
        />
      </svg>
      Careerly
    </span>
  );
}
async function auth(action: string, email?: string) {
  const r = await fetch("/api/auth", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, email }),
  });
  const data = await r.json();
  if (!r.ok) throw Error(data.error || "Connexion impossible.");
  if (data.url) location.assign(data.url);
  if (action === "logout") location.replace("/");
}
function Login({ error }: { error: string }) {
  const [email, set] = useState(""),
    [message, show] = useState("");
  async function start(method: string) {
    try {
      await auth(method, email);
      if (method === "link")
        show(
          "Si votre adresse est autorisée, ouvrez le lien reçu dans ce navigateur.",
        );
    } catch {
      show(
        "Connexion impossible. Vérifiez la configuration ou réessayez plus tard.",
      );
    }
  }
  return (
    <div className="login">
      <Landscape />
      <form
        className="panel stack relative"
        onSubmit={(e) => {
          e.preventDefault();
          start("link");
        }}
      >
        <Brand />
        <h1>Espace privé</h1>
        {error ? (
          <p>{error}</p>
        ) : (
          <>
            <Button variant="outline" onClick={() => start("google")}>
              Continuer avec Google
            </Button>
            <label>
              Adresse e-mail
              <input
                required
                type="email"
                value={email}
                onChange={(e) => set(e.target.value)}
              />
            </label>
            <Button type="submit">Recevoir un lien de connexion</Button>
            <small>Accès réservé aux membres invités.</small>
            {message && <p>{message}</p>}
          </>
        )}
      </form>
    </div>
  );
}
export default function App() {
  const [view, show] = useState<View>(),
    [login, ask] = useState(false),
    [error, fail] = useState(""),
    [page, set] = useState<Page>("Accueil"),
    [modal, open] = useState<Modal | null>(null),
    [busy, wait] = useState(false),
    [toast, say] = useState(""),
    [dark, theme] = useState(false),
    [menu, toggle] = useState(false);
  const revision = useRef(-1);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  function notify(s: string) {
    if (timer.current) clearTimeout(timer.current);
    say(s);
    timer.current = setTimeout(() => say(""), 5500);
  }
  function go(p: Page) {
    set(p);
    toggle(false);
    window.scrollTo(0, 0);
  }
  useEffect(() => {
    let live = true;
    async function refresh() {
      try {
        const r = await fetch("/api/workspace", {
          cache: "no-store",
          headers: { "x-revision": String(revision.current) },
        });
        if (r.status === 204) {
          fail("");
          return;
        }
        const d = await r.json();
        if (!live) return;
        if (r.status === 401) {
          revision.current = -1;
          show(undefined);
          ask(true);
          return;
        }
        if (!r.ok) {
          fail(d.error);
          return;
        }
        revision.current = d.revision;
        show((old) =>
          old && old.me === d.me && old.revision >= d.revision ? old : d,
        );
        fail("");
      } catch {
        if (live)
          fail("Connexion interrompue. Nouvelle tentative automatique.");
      }
    }
    const start = setTimeout(() => {
      theme(localStorage.getItem("theme") === "dark");
      refresh();
      if (location.search.includes("denied"))
        notify("Compte non autorisé ou lien expiré.");
    }, 0);
    const interval = setInterval(() => {
      if (!document.hidden) refresh();
    }, 18000);
    return () => {
      live = false;
      clearInterval(interval);
      clearTimeout(start);
    };
  }, []);
  async function send(c: Command): Promise<Result | undefined> {
    if (busy) return;
    wait(true);
    try {
      const task = taskFor(c);
      const r = await fetch("/api/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          task ? { ...c, expectedRoute: view?.state.settings.routes[task] } : c,
        ),
      });
      const data = await r.json();
      if (r.status === 401) {
        location.reload();
        return;
      }
      if (!r.ok) {
        notify(data.error);
        return;
      }
      revision.current = Math.max(revision.current, data.view.revision);
      show((old) =>
        old && old.me === data.view.me && old.revision > data.view.revision
          ? old
          : data.view,
      );
      notify(data.result.message || "Modifications enregistrées.");
      return data.result;
    } catch {
      notify("Connexion interrompue. Vérifiez la dernière modification.");
    } finally {
      wait(false);
    }
  }
  const popup = (toast || busy) && (
    <button role="status" className="toast" onClick={() => say("")}>
      {busy ? "Traitement en cours…" : toast}
    </button>
  );
  if (!view)
    return (
      <>
        {login || error ? (
          <Login error={error} />
        ) : (
          <div className="login">
            <Brand />
          </div>
        )}
        {popup}
      </>
    );
  const { me, state: s, members, demo } = view;
  const due = s.tickets.filter((t) => !t.done && t.due <= today()).length;
  const Content = pages[page];
  return (
    <Workspace.Provider value={{ ...view, send, busy, go, open, notify }}>
      <div className={"shell " + (dark ? "dark" : "")}>
        {menu && (
          <button
            aria-label="Fermer la navigation"
            className="shade"
            onClick={() => toggle(false)}
          />
        )}
        <aside className={menu ? "visible" : ""}>
          <div className="between">
            <Brand />
            <button className="mobile icon" onClick={() => toggle(false)}>
              <X />
            </button>
          </div>
          <nav>
            {navigation.map(([p, Icon], i) => (
              <div key={p}>
                {(i === 0 || i === 4 || i === 8) && (
                  <div className="eyebrow">
                    {i === 0
                      ? "Espace de travail"
                      : i === 4
                        ? "Ressources"
                        : "Équipe"}
                  </div>
                )}
                <button
                  onClick={() => go(p)}
                  className={page === p ? "active" : ""}
                >
                  <Icon />
                  {p}
                  {p === "Tickets" && !!due && (
                    <span className="count">{due}</span>
                  )}
                </button>
              </div>
            ))}
          </nav>
          <div className="user">
            <Avatar name={me} />
            <button className="grow" onClick={() => go("Réglages")}>
              <strong>{person(me)}</strong>
              <small>{demo ? "Démo locale" : "Espace privé"}</small>
            </button>
            {!demo && (
              <button
                aria-label="Déconnexion"
                className="icon"
                onClick={() =>
                  auth("logout").catch(() => notify("Déconnexion impossible."))
                }
              >
                <LogOut />
              </button>
            )}
          </div>
        </aside>
        <div className="main">
          <header>
            <div className="actions">
              <button
                aria-label="Menu"
                className="icon mobile"
                onClick={() => toggle(true)}
              >
                <Menu />
              </button>
              <span className="crumb">
                Mon espace <span>/</span>
              </span>
              <strong>{page}</strong>
            </div>
            <div className="actions">
              <button
                className="icon"
                aria-label="Changer le thème"
                onClick={() => {
                  localStorage.setItem("theme", dark ? "light" : "dark");
                  theme(!dark);
                }}
              >
                {dark ? <Sun /> : <Moon />}
              </button>
              <button
                className="icon relative"
                aria-label="Notifications"
                onClick={() => go(due ? "Tickets" : "Activité")}
              >
                <Bell />
                {!!due && <i />}
              </button>
              <div className="avatars">
                {members.map((m) => (
                  <Avatar key={m} name={m} />
                ))}
              </div>
              <AddJob />
            </div>
          </header>
          <main>
            {error && <p role="alert">{error}</p>}
            {page === "Activité" ? (
              <>
                <Title
                  title="Activité"
                  sub="Historique des actions de toute l’équipe."
                />
                <div className="panel">
                  <History events={s.events} />
                </div>
              </>
            ) : (
              <Content />
            )}
          </main>
        </div>
        {modal?.type === "job" && <JobForm value={modal.value} />}
        {modal?.type === "ticket" && <TicketForm value={modal.value} />}
        {modal?.type === "contact" && <ContactForm value={modal.value} />}
        {modal?.type === "studio" && (
          <Studio value={modal.value} doc={modal.doc} />
        )}
        {popup}
      </div>
    </Workspace.Provider>
  );
}
