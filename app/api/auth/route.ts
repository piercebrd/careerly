import { auth, identity, members } from "@/lib/store";
import { origin, reply, fail, body } from "@/lib/http";
import { z } from "zod";
export async function POST(req: Request) {
  try {
    const base = origin(req),
      client = await auth(),
      redirectTo = base + "/api/auth";
    const data = z
      .discriminatedUnion("action", [
        z.object({ action: z.literal("logout") }),
        z.object({ action: z.literal("google") }),
        z.object({ action: z.literal("link"), email: z.email() }),
      ])
      .parse(await body(req));
    if (data.action === "logout") {
      await client.auth.signOut({ scope: "local" });
      return reply({});
    }
    if (data.action === "google") {
      const { data, error } = await client.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo },
      });
      if (error) throw error;
      return reply({ url: data.url });
    }
    if (members().includes(data.email.toLowerCase())) {
      const { error } = await client.auth.signInWithOtp({
        email: data.email,
        options: { shouldCreateUser: false, emailRedirectTo: redirectTo },
      });
      if (error)
        return reply(
          {
            error:
              "Envoi impossible. Vérifiez le compte et le délai entre deux envois.",
          },
          400,
        );
    }
    return reply({});
  } catch (e) {
    return fail(e);
  }
}
export async function GET(req: Request) {
  const code = new URL(req.url).searchParams.get("code"),
    client = await auth();
  if (
    code &&
    !(await client.auth.exchangeCodeForSession(code)).error &&
    (await identity())
  )
    return Response.redirect(new URL("/", process.env.APP_URL));
  await client.auth.signOut({ scope: "local" });
  return Response.redirect(new URL("/?denied=1", process.env.APP_URL));
}
