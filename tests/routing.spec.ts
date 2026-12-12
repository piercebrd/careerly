import { test, expect } from "@playwright/test";
test("provider changes persist independently of an invalid search, including after reload", async ({
  page,
}) => {
  await page.goto("/");
  const nav = (label: string) =>
    page.locator("nav").getByText(label, { exact: true }).click();
  const provider = page.getByRole("combobox", { name: /^Évaluation/ });
  await nav("Réglages");
  const save = page
    .getByRole("button", { name: "Enregistrer les réglages" })
    .last();
  await page.getByLabel("Code pays").fill("invalid");
  const before = await provider.inputValue();
  if (before === "Anthropic") {
    await provider.selectOption("OpenAI");
    await expect(provider).toHaveValue("OpenAI");
  }
  await provider.selectOption("Anthropic");
  await expect(provider).toHaveValue("Anthropic");
  await expect(page.getByText(/Évaluation active/)).toContainText("Anthropic");
  await save.click();
  await expect(page.getByText(/Réglages non enregistrés/).last()).toContainText(
    "code pays",
  );
  await page.reload();
  await nav("Réglages");
  await expect(provider).toHaveValue("Anthropic");
  const custom = page.getByLabel("Identifiant du modèle · Évaluation");
  await custom.fill("claude-custom-model");
  await page.getByRole("button", { name: "Enregistrer les modèles" }).click();
  await expect(page.getByText(/Évaluation active/)).toContainText(
    "claude-custom-model",
  );
  await page
    .getByRole("button", { name: "Utiliser Anthropic partout" })
    .click();
  await expect(
    page.getByRole("button", { name: "Anthropic pour toutes les tâches" }),
  ).toBeVisible();
  await page.reload();
  await nav("Offres");
  await page.getByText("Ingénieure R&D biomédicale").click();
  await expect(page.getByText(/Fournisseur ·/)).toContainText(
    "Anthropic · claude-custom-model",
  );
  const score = page.waitForRequest(
    (r) => r.method() === "POST" && r.url().endsWith("/api/workspace"),
  );
  await page.getByRole("button", { name: "Évaluer" }).click();
  expect((await score).postDataJSON().expectedRoute).toEqual({
    provider: "Anthropic",
    model: "claude-custom-model",
  });
  await expect(page.getByRole("status", { includeHidden: true })).toContainText(
    "clé API Anthropic",
  );
  await page.getByRole("button", { name: "Fermer" }).click();
  await nav("Réglages");
  const view = await (await page.request.get("/api/workspace")).json();
  for (const entry of Object.values(view.state.settings.routes))
    expect(entry).toMatchObject({ provider: "Anthropic" });
  await provider.selectOption("OpenAI");
  await expect(provider).toHaveValue("OpenAI");
  const stale = await page.request.post("/api/workspace", {
    headers: { origin: new URL(page.url()).origin },
    data: {
      type: "score",
      id: view.state.jobs[0].id,
      expectedRoute: view.state.settings.routes.Évaluation,
    },
  });
  expect(stale.status()).toBe(400);
  expect((await stale.json()).error).toContain("Actualisez");
  await nav("Offres");
  await page.getByText("Ingénieure R&D biomédicale").click();
  await page.getByRole("button", { name: "Évaluer" }).click();
  await expect(page.getByRole("status", { includeHidden: true })).toContainText(
    "clé API OpenAI",
  );
});
