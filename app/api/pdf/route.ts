import { origin, reply, fail, body } from "@/lib/http";
import { identity } from "@/lib/store";
import { docSchema } from "@/lib/model";
import { renderPdf } from "@/lib/pdf";
export async function POST(req: Request) {
  try {
    origin(req);
    if (!(await identity())) return reply({}, 401);
    const pdf = await renderPdf(docSchema.parse(await body(req)));
    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (e) {
    return fail(e);
  }
}
