import {
  Document,
  Page,
  Text,
  renderToBuffer,
  Font,
} from "@react-pdf/renderer";
import { heading } from "./documents";
import type { Doc } from "./model";
Font.registerHyphenationCallback((word) => [word]);
export async function renderPdf({
  kind,
  layout,
  body,
}: Pick<Doc, "kind" | "layout" | "body">) {
  const modern = layout === "Moderne";
  return renderToBuffer(
    <Document title={kind}>
      <Page
        size="A4"
        style={{
          padding: 48,
          fontFamily: "Helvetica",
          fontSize: 10.6,
          lineHeight: 1.45,
          color: "#1e2926",
        }}
      >
        {body.split("\n").map((raw, i) => {
          const line = raw
            .replace(/[\u202f\u00a0]/g, " ")
            // Aucun tiret cadratin dans un document envoyé.
            .replace(/\s*—\s*/g, " - ")
            .replace(/[^\u0000-\u00ffŒœ€‘’“”•–…]/g, "");
          const first = !i && kind === "CV",
            head = heading(line) || first;
          return (
            <Text
              key={i}
              minPresenceAhead={head ? 30 : 0}
              style={{
                fontFamily: head ? "Helvetica-Bold" : "Helvetica",
                fontSize: first ? 22 : head ? 12 : 10.6,
                color: modern && head ? "#18594b" : "#192621",
                paddingTop: head && i ? 6 : 0,
                paddingBottom: head ? 4 : 1,
                borderBottomWidth: modern && head ? 1 : 0,
                borderBottomColor: "#91b5a3",
                marginBottom: modern && head ? 5 : 0,
              }}
            >
              {line || " "}
            </Text>
          );
        })}
      </Page>
    </Document>,
  );
}
