import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { initial, type State, type Vendor } from "../lib/model";
import { demoState } from "../lib/demo";
import { score, extract } from "../lib/ai";
import { providerProblem } from "../lib/provider-error";

let state: State;
const actor = "test@example.test";
vi.mock("../lib/store", () => ({
  getKey: async () => "fixture-key",
  mutate: async (fn: (s: State) => void) => fn(state),
}));
beforeEach(() => {
  state = demoState();
  state.settings.routes.Évaluation = {
    provider: "OpenAI",
    model: "gpt-5.4-mini",
  };
  state.settings.routes.Import = {
    provider: "Anthropic",
    model: "claude-haiku-5-5",
  };
});
afterEach(() => vi.unstubAllGlobals());
it.each([
  ["OpenAI", 401, "invalid_api_key", "Authentification refusée"],
  ["OpenAI", 429, "insufficient_quota", "facturation API"],
  ["OpenAI", 429, "rate_limit_exceeded", "Limite de requêtes"],
  ["OpenAI", 404, "model_not_found", "Modèle introuvable"],
  ["Anthropic", 400, "invalid_request_error", "facturation API"],
  ["Anthropic", 402, "billing_error", "facturation API"],
  ["Anthropic", 403, "permission_error", "Accès refusé"],
  ["Anthropic", 529, "overloaded_error", "temporairement indisponible"],
] as const)(
  "classifies %s %i %s through the SDK",
  async (provider: Vendor, status, code, expected) => {
    const message =
      (status === 400 ? "Your credit balance is too low. " : "") +
      "private data fixture-key";
    const request = vi.fn(async () =>
      Response.json(
        { type: "error", error: { message, type: code, code } },
        { status },
      ),
    );
    vi.stubGlobal("fetch", request);
    const result =
      provider === "OpenAI"
        ? score(state, actor, state.jobs[0])
        : extract(state, actor, "Ingénieur Lyon", false);
    await expect(result).rejects.toThrow(expected);
    await expect(result).rejects.toThrow(provider + " (" + status + ")");
    await expect(result).rejects.not.toThrow("private data");
    expect(request).toHaveBeenCalledTimes(1);
    expect(state.usage[0].failed).toBe(true);
  },
);
it("separates timeouts from authentication failures", () => {
  expect(
    providerProblem("OpenAI", new DOMException("private", "TimeoutError"))
      .message,
  ).toContain("Délai");
});
it("extracts a synthetic job from an Anthropic response", async () => {
  const job = {
    title: "Ingénieur",
    company: "Exemple",
    location: "Lyon",
    salary: "45k",
    description: "CDI",
  };
  vi.stubGlobal("fetch", async () =>
    Response.json({
      id: "msg_test",
      type: "message",
      role: "assistant",
      model: "claude-haiku-5-5",
      content: [{ type: "text", text: JSON.stringify(job) }],
      stop_reason: "end_turn",
      stop_sequence: null,
      usage: { input_tokens: 100, output_tokens: 55 },
    }),
  );
  expect((await extract(state, actor, "Ingénieur Lyon", false)).job).toEqual(
    job,
  );
  expect(state.usage[0].failed).toBe(false);
});
it("saves a synthetic OpenAI score", async () => {
  state = initialWithJob();
  const analysis = { score: 86, pros: ["Formation"], cons: ["Mobilité"] };
  vi.stubGlobal("fetch", async () =>
    Response.json({
      id: "resp_test",
      object: "response",
      created_at: 1700000000,
      model: "gpt-5.4-mini",
      status: "completed",
      output: [
        {
          id: "msg_test",
          type: "message",
          status: "completed",
          role: "assistant",
          content: [
            {
              type: "output_text",
              text: JSON.stringify(analysis),
              annotations: [],
            },
          ],
        },
      ],
      usage: { input_tokens: 100, output_tokens: 50, total_tokens: 150 },
    }),
  );
  await score(state, actor, state.jobs[0]);
  expect(state.jobs[0].analysis).toEqual(analysis);
  expect(state.usage[0].failed).toBe(false);
});
function initialWithJob() {
  return {
    ...initial(),
    settings: state.settings,
    jobs: [{ ...state.jobs[0], analysis: undefined }],
  };
}
