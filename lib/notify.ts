import type { Command, State } from "./model";

// Alerte par e-mail quand un ticket est confié à quelqu'un d'autre.
// Envoyée après l'enregistrement, jamais depuis une mutation (qui peut être rejouée).
// Sans RESEND_API_KEY ni RESEND_FROM, rien n'est envoyé.
export function ticketAlert(before: State, c: Command, actor: string) {
  if (c.type !== "ticket") return;
  const t = c.value,
    prev = before.tickets.find((x) => x.id === t.id);
  if (t.done || t.owner === actor || prev?.owner === t.owner) return;
  const job = t.job ? before.jobs.find((j) => j.id === t.job) : undefined;
  return {
    id: t.id,
    to: t.owner,
    subject: "Careerly · Nouveau ticket : " + t.title,
    text: [
      actor + " vous a confié un ticket dans Careerly.",
      "Ticket : " + t.title,
      "Échéance : " + t.due,
      job ? "Offre : " + job.company + " · " + job.title : "",
      t.note ? "Détails : " + t.note : "",
      process.env.APP_URL || "",
    ]
      .filter(Boolean)
      .join("\n\n"),
  };
}

export async function sendTicketAlert(
  before: State,
  c: Command,
  actor: string,
) {
  const alert = ticketAlert(before, c, actor);
  if (!alert || !process.env.RESEND_API_KEY || !process.env.RESEND_FROM)
    return false;
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + process.env.RESEND_API_KEY,
        "Idempotency-Key": "careerly-ticket-" + alert.id + "-" + alert.to,
      },
      body: JSON.stringify({
        from: process.env.RESEND_FROM,
        to: [alert.to],
        subject: alert.subject,
        text: alert.text,
      }),
      signal: AbortSignal.timeout(8000),
    });
    return r.ok;
  } catch {
    // Une alerte manquée ne doit jamais faire échouer l'enregistrement du ticket.
    return false;
  }
}
