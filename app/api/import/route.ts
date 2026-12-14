import { origin, reply, fail } from "@/lib/http";
import { identity } from "@/lib/store";
import { Problem } from "@/lib/model";
export async function POST(req: Request) {
  try {
    origin(req);
    if (!(await identity())) return reply({}, 401);
    const size = Number(req.headers.get("content-length"));
    if (size > 4100000)
      throw new Problem("Fichier trop volumineux (4 Mo maximum).");
    const file = (await req.formData()).get("file");
    if (!(file instanceof File) || file.size > 4000000)
      throw new Problem("Fichier requis.");
    const b = Buffer.from(await file.arrayBuffer());
    let text = "";
    if (b.subarray(0, 5).toString() === "%PDF-") {
      const { extractTextItems } = await import("unpdf");
      const { items } = await extractTextItems(new Uint8Array(b));
      // Some PDF writers move the baseline without marking a line break.
      text = items
        .map((page) =>
          page
            .map((item, index) => {
              const previous = page[index - 1];
              const newline =
                previous &&
                (previous.hasEOL ||
                  Math.abs(previous.y - item.y) >
                    Math.max(2, item.fontSize * 0.6));
              return (newline ? "\n" : "") + item.str;
            })
            .join(""),
        )
        .join("\n");
    } else if (
      b.subarray(0, 2).toString() === "PK" &&
      file.name.toLowerCase().endsWith(".docx")
    ) {
      const mammoth = await import("mammoth");
      text = (await mammoth.extractRawText({ buffer: b })).value;
    }
    if (!text.trim())
      throw new Problem("Utilisez un PDF texte ou un DOCX lisible.");
    return reply({ text: text.trim().slice(0, 24000) });
  } catch (e) {
    return fail(e);
  }
}
