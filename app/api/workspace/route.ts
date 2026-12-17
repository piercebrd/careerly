import { command, Result, routeSchema, taskFor } from "@/lib/model";
import {
  identity,
  members,
  loadState,
  mutate,
  setKey,
  snapshot,
  unchanged,
} from "@/lib/store";
import { apply, lookup } from "@/lib/mutations";
import { extract, generate, score, verifyRoute } from "@/lib/ai";
import { batch, digest, discover } from "@/lib/automation";
import { body, origin, fail, reply } from "@/lib/http";
import { sendTicketAlert } from "@/lib/notify";
export const maxDuration = 120;
export async function GET(req: Request) {
  try {
    origin(req);
    const me = await identity();
    if (!me) return reply({ login: true }, 401);
    if (await unchanged(req.headers.get("x-revision")))
      return new Response(null, { status: 204 });
    return reply(await snapshot(me));
  } catch (e) {
    return fail(e);
  }
}
export async function POST(req: Request) {
  try {
    origin(req);
    const me = await identity();
    if (!me) return reply({ login: true }, 401);
    const raw = await body(req);
    const c = command.parse(raw);
    const { payload: s } = await loadState();
    const task = taskFor(c);
    if (task)
      verifyRoute(s, task, routeSchema.optional().parse(raw.expectedRoute));
    let result: Result = {};
    switch (c.type) {
      case "key":
        await setKey(me, c.provider, c.key);
        break;
      case "extract":
      case "parseJob":
        result = await extract(s, me, c.text, c.type === "extract");
        break;
      case "generate":
        result = { draft: await generate(s, me, c.value) };
        break;
      case "score":
        await score(s, me, lookup(s, c.id));
        break;
      case "discover": {
        const d = await discover(s, me);
        result = {
          message:
            d.message +
            " " +
            (await batch(d.ids, me, s.settings.routes.Évaluation)),
        };
        break;
      }
      case "digest":
        result = { message: await digest(s, me) };
        break;
      default:
        await mutate((state) => apply(state, c, me, members()));
        await sendTicketAlert(s, c, me);
    }
    return reply({ view: await snapshot(me), result });
  } catch (e) {
    return fail(e);
  }
}
