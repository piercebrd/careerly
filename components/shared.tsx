import { createContext, useContext, useState, ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  X,
  ArrowUpRight,
  Plus,
  ChevronRight,
  Check,
  MessageSquare,
} from "lucide-react";
import {
  Command,
  Task,
  View,
  Result,
  Job,
  JobInput,
  Ticket,
  Contact,
  Options,
  Doc,
  Activity,
  today,
  emptyJob,
  kinds,
} from "@/lib/model";
import { Button } from "./ui/button";
export { Button, Plus };
export type Page =
  | "Accueil"
  | "Offres"
  | "Candidatures"
  | "Tickets"
  | "Documents"
  | "Réseau"
  | "Veille"
  | "Activité"
  | "Réglages"
  | "Profil";
export type Modal =
  | { type: "job"; value: JobInput }
  | { type: "ticket"; value: Ticket }
  | { type: "contact"; value: Contact }
  | { type: "studio"; value: Options; doc?: Doc };
type Context = View & {
  go: (p: Page) => void;
  open: (m: Modal | null) => void;
  send: (c: Command) => Promise<Result | undefined>;
  busy: boolean;
  notify: (s: string) => void;
};
export const Workspace = createContext<Context>(null!);
export const useSpace = () => useContext(Workspace);
export const person = (name: string) =>
  name
    .split("@")[0]
    .split(/[._-]/)
    .map((s) => s.slice(0, 1).toUpperCase() + s.slice(1))
    .join(" ");
export const date = (s: string) =>
  new Date(s.length === 10 ? s + "T12:00:00Z" : s).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
    timeZone: "Europe/Paris",
  });
export function Avatar({ name }: { name: string }) {
  return (
    <span title={name} className={"avatar a" + (name.charCodeAt(0) % 4)}>
      {person(name)
        .split(" ")
        .map((w) => w[0])
        .join("")
        .slice(0, 2)}
    </span>
  );
}
export function Title({
  title,
  sub,
  children,
}: {
  title: string;
  sub?: string;
  children?: ReactNode;
}) {
  return (
    <div className="title">
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      <div className="actions">{children}</div>
    </div>
  );
}
export function ModalFrame({
  title,
  wide,
  children,
}: {
  title: string;
  wide?: boolean;
  children: ReactNode;
}) {
  const { open } = useSpace();
  return (
    <Dialog.Root
      open
      onOpenChange={(v) => {
        if (!v) open(null);
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content
          aria-describedby={undefined}
          className={"modal " + (wide ? "wide" : "")}
          onOpenAutoFocus={(e) => e.preventDefault()}
          onPointerDownOutside={(e) => e.preventDefault()}
        >
          <div className="modalHead">
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close aria-label="Fermer" className="icon">
              <X />
            </Dialog.Close>
          </div>
          <div className="modalBody">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function Field({
  label,
  value,
  on,
  choices,
  rows,
  placeholder,
  type = "text",
  disabled = false,
  required = false,
}: {
  label: string;
  value: string;
  on: (v: string) => void;
  choices?: readonly string[];
  rows?: number;
  placeholder?: string;
  type?: string;
  disabled?: boolean;
  required?: boolean;
}) {
  const props = {
    disabled,
    value,
    required,
    placeholder,
    onChange: (
      e: React.ChangeEvent<
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      >,
    ) => on(e.target.value),
  };
  return (
    <label>
      {label}
      {choices ? (
        <select {...props}>
          {choices.map((x) => (
            <option key={x} value={x}>
              {x}
            </option>
          ))}
        </select>
      ) : rows ? (
        <textarea {...props} rows={rows} />
      ) : (
        <input {...props} type={type} />
      )}
    </label>
  );
}
export function ProviderLabel({ task }: { task: Task }) {
  const { state, keys } = useSpace();
  const { provider, model } = state.settings.routes[task];
  const key = keys[provider];
  return (
    <small>
      Fournisseur · <b>{provider}</b> · {model} ·{" "}
      {key.personal
        ? "Clé personnelle"
        : key.shared
          ? "Clé partagée"
          : "Sans clé"}
    </small>
  );
}
export function JobSelect({
  value,
  on,
  optional,
}: {
  value: string;
  on: (x: string) => void;
  optional?: boolean;
}) {
  const { state } = useSpace();
  return (
    <label>
      Offre associée
      <select value={value} onChange={(e) => on(e.target.value)}>
        {optional && <option value="">Aucune</option>}
        {state.jobs.map((j) => (
          <option key={j.id} value={j.id}>
            {j.company} · {j.title}
          </option>
        ))}
      </select>
    </label>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}
export const newTicket = (owner: string, job = ""): Ticket => ({
  id: crypto.randomUUID(),
  title: "",
  owner,
  due: today(),
  done: false,
  rev: 0,
  job,
  note: "",
  at: "",
  actor: "",
});
export const newContact = (j?: JobInput): Contact => ({
  id: crypto.randomUUID(),
  job: j?.id || "",
  rev: 0,
  name: "",
  role: "Responsable du recrutement",
  company: j?.company || "",
  url: "",
  notes: "",
  stage: "À contacter",
  at: "",
  actor: "",
});
export const studio = (
  job: string,
  kind: (typeof kinds)[number] = "CV",
  recipient = "",
  persona = "Responsable du recrutement",
): Modal => ({
  type: "studio",
  value: {
    job,
    kind,
    language: "Français",
    tone: "Direct",
    length: "Standard",
    layout: "ATS",
    recipient,
    persona,
  },
});
export function AddJob() {
  const { open } = useSpace();
  return (
    <Button onClick={() => open({ type: "job", value: emptyJob() })}>
      <Plus />
      Ajouter une offre
    </Button>
  );
}
export function Logo({ company }: { company: string }) {
  return (
    <span
      className={"company c" + ((company.charCodeAt(0) + company.length) % 6)}
    >
      {company.slice(0, 1)}
    </span>
  );
}
export function JobRow({ j }: { j: Job }) {
  const { open } = useSpace();
  return (
    <button className="jobRow" onClick={() => open({ type: "job", value: j })}>
      <Logo company={j.company} />
      <span className="grow">
        <strong>{j.title}</strong>
        <small>
          {j.company} · {j.location || "Lieu à préciser"}
          {j.source === "Remotive" || j.source === "Adzuna"
            ? " · " + j.source
            : ""}
          {j.salary ? " · " + j.salary : ""}
        </small>
      </span>
      {j.analysis && (
        <span className={"score " + (j.analysis.score < 75 ? "mid" : "")}>
          {j.analysis.score} %
        </span>
      )}
      <ChevronRight className="muted" />
    </button>
  );
}
export function TicketRow({ t }: { t: Ticket }) {
  const { open, send, busy } = useSpace();
  return (
    <div className="ticketRow">
      <button
        aria-label={t.done ? "Rouvrir" : "Terminer"}
        className={"check " + (t.done ? "checked" : "")}
        disabled={busy}
        onClick={() => send({ type: "ticket", value: { ...t, done: !t.done } })}
      >
        {t.done && <Check size={13} />}
      </button>
      <button
        className="grow"
        onClick={() => open({ type: "ticket", value: t })}
      >
        <strong className={t.done ? "line-through" : ""}>{t.title}</strong>
        <small className={!t.done && t.due <= today() ? "urgent" : ""}>
          {t.due === today() ? "Aujourd’hui" : date(t.due)} · {person(t.owner)}
        </small>
      </button>
      <Avatar name={t.owner} />
    </div>
  );
}
export function History({ events }: { events: Activity[] }) {
  const { state, open } = useSpace();
  return events.length ? (
    events.map((e, i) => {
      const j = state.jobs.find((x) => x.id === e.ref),
        d = state.docs.find((x) => x.id === e.ref),
        t = state.tickets.find((x) => x.id === e.ref),
        c = state.contacts.find((x) => x.id === e.ref);
      const m: Modal | null = j
        ? { type: "job", value: j }
        : d
          ? { type: "studio", value: d, doc: d }
          : t
            ? { type: "ticket", value: t }
            : c
              ? { type: "contact", value: c }
              : null;
      return (
        <button disabled={!m} key={i} className="event" onClick={() => open(m)}>
          <Avatar name={e.actor} />
          <span className="grow">
            <strong>{person(e.actor)}</strong> · {e.title}
            {e.comment && <small>{e.comment}</small>}
          </span>
          <small>
            {date(e.at)} ·{" "}
            {new Date(e.at).toLocaleTimeString("fr-FR", {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </small>
          {m && <ArrowUpRight />}
        </button>
      );
    })
  ) : (
    <Empty>Aucune activité.</Empty>
  );
}
export function Comments({ id }: { id: string }) {
  const { send, state, busy } = useSpace(),
    [text, set] = useState("");
  return (
    <section>
      <h3>
        <MessageSquare />
        Discussion
      </h3>
      {state.events
        .filter((e) => e.comment && e.ref === id)
        .map((e, i) => (
          <p key={i}>
            <b>{person(e.actor)}</b> · {e.comment}
          </p>
        ))}
      <div className="actions">
        <input
          className="grow"
          placeholder="Écrire un commentaire…"
          value={text}
          onChange={(e) => set(e.target.value)}
        />
        <Button
          variant="outline"
          disabled={busy || !text.trim()}
          onClick={async () => {
            if (await send({ type: "comment", id, body: text })) set("");
          }}
        >
          Publier
        </Button>
      </div>
    </section>
  );
}
