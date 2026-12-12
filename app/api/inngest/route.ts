import { Inngest } from "inngest";
import { serve } from "inngest/next";
import { daily } from "@/lib/automation";
const client = new Inngest({ id: "careerly" });
const morning = client.createFunction(
  {
    id: "matin",
    triggers: [{ cron: "TZ=Europe/Paris 0 8 * * *" }],
    concurrency: 1,
    retries: 2,
  },
  async ({ step }) => {
    if (!process.env.INNGEST_SIGNING_KEY) return;
    await daily((name, run) => step.run(name, run));
  },
);
export const maxDuration = 120;
export const { GET, POST, PUT } = serve({ client, functions: [morning] });
