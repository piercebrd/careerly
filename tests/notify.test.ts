import { afterEach, expect, it, vi } from "vitest";
import { initial, today, type Command } from "../lib/model";
import { sendTicketAlert, ticketAlert } from "../lib/notify";

const a = "a@example.test",
  b = "b@example.test";
const ticket = (owner: string, done = false): Command => ({
  type: "ticket",
  value: {
    id: "11111111-1111-4111-8111-111111111111",
    rev: 0,
    title: "Trier les offres",
    due: today(),
    owner,
    done,
    job: "",
    note: "Deux fois par semaine",
  },
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("alerts only the new owner of an open ticket assigned by someone else", () => {
  const s = initial();
  expect(ticketAlert(s, ticket(b), a)).toMatchObject({
    to: b,
    subject: "Careerly · Nouveau ticket : Trier les offres",
  });
  expect(ticketAlert(s, ticket(a), a)).toBeUndefined();
  expect(ticketAlert(s, ticket(b, true), a)).toBeUndefined();
  const c = ticket(b);
  if (c.type !== "ticket") throw Error();
  s.tickets.push({ ...c.value, rev: 1, at: "", actor: a } as never);
  expect(ticketAlert(s, ticket(b), a)).toBeUndefined();
});

it("sends through Resend when configured and never throws", async () => {
  const s = initial();
  const fetch = vi.fn(async () => new Response("{}"));
  vi.stubGlobal("fetch", fetch);
  expect(await sendTicketAlert(s, ticket(b), a)).toBe(false);
  expect(fetch).not.toHaveBeenCalled();
  vi.stubEnv("RESEND_API_KEY", "test-key");
  vi.stubEnv("RESEND_FROM", "alertes@example.test");
  expect(await sendTicketAlert(s, ticket(b), a)).toBe(true);
  const body = JSON.parse(
    (fetch.mock.calls[0] as unknown as [string, RequestInit])[1].body as string,
  );
  expect(body.to).toEqual([b]);
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      throw new Error("network");
    }),
  );
  expect(await sendTicketAlert(s, ticket(b), a)).toBe(false);
});
