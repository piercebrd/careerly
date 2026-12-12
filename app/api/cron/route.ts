import { daily } from "@/lib/automation";
export const maxDuration = 240;
export async function GET(req: Request) {
  if (
    !process.env.CRON_SECRET ||
    req.headers.get("authorization") !== "Bearer " + process.env.CRON_SECRET
  )
    return new Response(null, { status: 401 });
  if (!process.env.INNGEST_SIGNING_KEY) await daily();
  return Response.json({ ok: true });
}
