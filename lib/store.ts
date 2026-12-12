import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { z } from "zod";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";
import { initial, Problem, State, Vendor, View, vendors } from "./model";
import { demoState, testers } from "./demo";
export const demo = () =>
  process.env.NODE_ENV === "development" &&
  !process.env.VERCEL &&
  !process.env.SUPABASE_URL;
export function members() {
  if (demo()) return testers;
  return z
    .array(z.email())
    .min(2)
    .max(3)
    .parse([
      ...new Set(
        (process.env.ALLOWED_EMAILS || "")
          .toLowerCase()
          .split(",")
          .map((s) => s.trim()),
      ),
    ]);
}
export const admin = () =>
  createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
export async function auth() {
  const jar = await cookies();
  return createServerClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => jar.getAll(),
        setAll: (values) =>
          values.forEach(({ name, value, options }) =>
            jar.set(name, value, options),
          ),
      },
    },
  );
}
export async function identity() {
  if (demo()) return testers[0];
  if (!process.env.SUPABASE_URL)
    throw new Problem(
      "Déploiement incomplet. Configurez Supabase et les comptes autorisés.",
    );
  const {
    data: { user },
  } = await (await auth()).auth.getUser();
  const email = user?.email?.toLowerCase();
  return email && user?.email_confirmed_at && members().includes(email)
    ? email
    : null;
}
export function localDb() {
  mkdirSync(".local", { recursive: true });
  const sqlite = process.getBuiltinModule(
    "node:sqlite",
  ) as typeof import("node:sqlite");
  const db = new sqlite.DatabaseSync(
    process.env.E2E
      ? "./.local/test-" + Number(process.env.E2E) + ".db"
      : "./.local/careerly.db",
  );
  db.exec(
    "PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS records (name TEXT PRIMARY KEY, revision INTEGER, payload TEXT)",
  );
  return db;
}
type Row<T> = { payload: T; revision: number };
async function read<T>(name: string, seed: () => T): Promise<Row<T>> {
  if (demo()) {
    const db = localDb();
    try {
      let row = db.prepare("select * from records where name=?").get(name);
      if (!row) {
        db.prepare("insert or ignore into records values (?,0,?)").run(
          name,
          JSON.stringify(seed()),
        );
        row = db.prepare("select * from records where name=?").get(name);
      }
      return {
        payload: JSON.parse(String(row!.payload)),
        revision: Number(row!.revision),
      };
    } finally {
      db.close();
    }
  }
  const table = admin().from("careerly");
  const { data, error } = await table
    .select("payload,revision")
    .eq("name", name)
    .maybeSingle();
  if (error)
    throw new Problem("Base indisponible. Vérifiez la migration Supabase.");
  if (data) return data;
  const { error: e } = await table.insert({ name, payload: seed() });
  if (e && e.code !== "23505") throw new Error("insert");
  const result = await table
    .select("payload,revision")
    .eq("name", name)
    .single();
  if (!result.data) throw new Error("read");
  return result.data;
}
async function change<T>(name: string, seed: () => T, fn: (v: T) => void) {
  for (let i = 0; i < 5; i++) {
    const { payload, revision } = await read(name, seed);
    fn(payload);
    if (demo()) {
      const db = localDb();
      try {
        if (
          db
            .prepare(
              "update records set revision=revision+1,payload=? where name=? and revision=?",
            )
            .run(JSON.stringify(payload), name, revision).changes
        )
          return;
      } finally {
        db.close();
      }
    } else {
      const { error, data } = await admin()
        .from("careerly")
        .update({ payload, revision: revision + 1 })
        .eq("name", name)
        .eq("revision", revision)
        .select("revision");
      if (error) throw new Error("update");
      if (data.length) return;
    }
  }
  throw new Problem("Modifications simultanées. Réessayez.");
}
const seed = () => (demo() ? demoState() : initial());
export const loadState = () => read("workspace", seed);
export const mutate = (fn: (s: State) => void) => change("workspace", seed, fn);
type Vault = Partial<Record<Vendor, string>>;
function master() {
  const key = Buffer.from(process.env.KEY_ENCRYPTION_SECRET || "", "base64");
  if (key.length !== 32)
    throw new Problem("Clé de chiffrement serveur absente ou invalide.");
  return key;
}
export function encrypt(raw: string, context: string) {
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", master(), iv);
  cipher.setAAD(Buffer.from(context));
  return Buffer.concat([
    iv,
    cipher.update(raw, "utf8"),
    cipher.final(),
    cipher.getAuthTag(),
  ]).toString("base64");
}
export function decrypt(encoded: string, context: string) {
  const b = Buffer.from(encoded, "base64"),
    cipher = createDecipheriv("aes-256-gcm", master(), b.subarray(0, 12));
  cipher.setAAD(Buffer.from(context));
  cipher.setAuthTag(b.subarray(-16));
  return Buffer.concat([
    cipher.update(b.subarray(12, -16)),
    cipher.final(),
  ]).toString();
}
export const setKey = (owner: string, p: Vendor, key: string) =>
  change<Vault>(
    "vault:" + owner,
    () => ({}),
    (v) => {
      if (key) v[p] = encrypt(key, owner + p);
      else delete v[p];
    },
  );
const shared = (p: Vendor) =>
  p === "OpenAI" ? process.env.OPENAI_API_KEY : process.env.ANTHROPIC_API_KEY;
const vault = async (owner: string) =>
  (await read<Vault>("vault:" + owner, () => ({}))).payload;
export async function getKey(owner: string, p: Vendor) {
  const value = owner === "Careerly" ? undefined : (await vault(owner))[p];
  return value ? decrypt(value, owner + p) : shared(p);
}
export function sources() {
  const env = process.env;
  return [
    "Remotive",
    env.ADZUNA_APP_ID && env.ADZUNA_APP_KEY && "Adzuna",
    env.FT_CLIENT_ID && env.FT_CLIENT_SECRET && "France Travail",
    env.GREENHOUSE_BOARDS && "Greenhouse",
    env.LEVER_BOARDS && "Lever",
    env.RSS_FEEDS && "RSS",
    env.TAVILY_API_KEY && "Tavily",
    env.RESEND_API_KEY && env.RESEND_FROM && "Resend",
  ].filter((s): s is string => !!s);
}
export async function snapshot(me: string): Promise<View> {
  const [{ payload: state, revision }, keys] = await Promise.all([
    loadState(),
    vault(me),
  ]);
  return {
    state,
    revision,
    me,
    members: members(),
    demo: demo(),
    sources: sources(),
    keys: Object.fromEntries(
      vendors.map((p) => [p, { personal: !!keys[p], shared: !!shared(p) }]),
    ) as View["keys"],
  };
}

export async function unchanged(revision: string | null) {
  if (demo() || !revision || !/^\d+$/.test(revision)) return false;
  const { data } = await admin()
    .from("careerly")
    .select("revision")
    .eq("name", "workspace")
    .maybeSingle();
  return !!data && data.revision === Number(revision);
}
