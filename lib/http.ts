import { Problem } from "./model";
import { demo } from "./store";
import { ZodError } from "zod";
export const reply = (v: unknown, status = 200) =>
  Response.json(v, {
    status,
    headers: { "cache-control": "private, no-store" },
  });
export function fail(e: unknown) {
  if (e instanceof Problem) return reply({ error: e.message }, 400);
  if (e instanceof ZodError || e instanceof SyntaxError)
    return reply({ error: "Données invalides ou incomplètes." }, 422);
  return reply(
    { error: "Opération impossible. Vérifiez la configuration serveur." },
    500,
  );
}
export function origin(req: Request) {
  if (
    demo() &&
    !/^127\.0\.0\.1(:\d+)?$|^localhost(:\d+)?$/.test(
      req.headers.get("host") || "",
    )
  )
    throw new Problem("Mode local uniquement.");
  const base = demo()
    ? new URL(req.url).protocol + "//" + req.headers.get("host")
    : new URL(process.env.APP_URL!).origin;
  if (req.method === "POST" && req.headers.get("origin") !== base)
    throw new Problem("Origine non autorisée.");
  return base;
}
export async function body(req: Request, max = 300000) {
  const size = Number(req.headers.get("content-length"));
  if (size > max) throw new Problem("Taille de la requête invalide.");
  const raw = await req.text();
  if (Buffer.byteLength(raw) > max) throw new Problem("Requête trop grande.");
  return JSON.parse(raw);
}
