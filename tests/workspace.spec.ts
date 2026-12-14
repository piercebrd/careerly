import { test, expect } from "@playwright/test";
test("workspace, tickets, document export, comments and mobile navigation", async ({
  page,
}, info) => {
  const stamp = String(Date.now()).slice(-7);
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.goto("/");
  await expect(
    page.getByText("Bonjour, Camille", { exact: false }),
  ).toBeVisible({ timeout: 40000 });
  await page.screenshot({ path: info.outputPath("home.png") });
  await button("Créer un ticket").click();
  await page.getByLabel("Titre", { exact: true }).fill("Test " + stamp);
  await page.getByLabel("Échéance").fill("2031-02-14");
  await page.getByLabel("Responsable").selectOption({ index: 1 });
  await button("Enregistrer le ticket").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.reload();
  await page.locator("nav").getByText("Tickets").click();
  await page.getByText("Test " + stamp).click();
  await expect(page.getByLabel("Échéance")).toHaveValue("2031-02-14");
  await button("Fermer").click();
  await button("Ajouter une offre").click();
  await page.getByLabel("Poste *").fill("Offre " + stamp);
  await page.getByLabel("Entreprise *").fill("Test");
  await button("Enregistrer l’offre").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.locator("nav").getByText("Offres").click();
  await page.getByText("Offre " + stamp).click();
  await page.getByPlaceholder("Écrire un commentaire…").fill("Avis favorable");
  await button("Publier").click();
  await expect(page.getByText(/Avis favorable/)).toBeVisible();
  await button("CV").click();
  await page.getByRole("combobox", { name: "Langue" }).selectOption("English");
  await page.getByLabel("Éditeur").fill("Test Person\nEXPERIENCE\nEngineering");
  const download = page.waitForEvent("download", { timeout: 20000 });
  await button("Exporter en PDF").click();
  expect((await download).suggestedFilename()).toContain(".pdf");
  await button("Enregistrer une version").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByText("Offre " + stamp).click();
  await page.getByLabel("CV utilisé").selectOption({ index: 1 });
  await page.getByLabel("Étape").selectOption("Envoyée");
  await button("Enregistrer les modifications").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await button("Candidatures").click();
  await expect(
    page
      .locator(".board section")
      .filter({ hasText: "Envoyée" })
      .getByText("Offre " + stamp),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await button("Menu").click();
  await button("Accueil").click();
  await page.screenshot({ path: info.outputPath("mobile.png") });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});
test("rejects untrusted origins, secrets and unauthenticated cron", async ({
  request,
}) => {
  expect((await request.get("/api/cron")).status()).toBe(401);
  expect(
    (
      await request.post("/api/workspace", {
        headers: { origin: "https://example.test" },
        data: { type: "digest" },
      })
    ).status(),
  ).toBe(400);
  const data = await (await request.get("/api/workspace")).json();
  expect(data.keys.OpenAI).toEqual({ personal: false, shared: false });
});
test("profile, search settings, no-key market digest and session persistence", async ({
  page,
}) => {
  await page.goto("/");
  const nav = (label: string) =>
    page.locator("nav").getByText(label, { exact: true }).click();
  await nav("Profil");
  await page.getByLabel("Ville").fill("Rouen");
  await page.getByRole("button", { name: "Enregistrer le profil" }).click();
  await expect(page.getByRole("status")).toBeVisible();
  await nav("Réglages");
  await page.getByLabel("Ville ou zone").fill("Normandie");
  await page
    .getByRole("button", { name: "Enregistrer les réglages" })
    .first()
    .click();
  await expect
    .poll(
      async () =>
        (await (await page.request.get("/api/workspace")).json()).state.settings
          .searches[0].location,
    )
    .toBe("Normandie");
  await page.reload();
  await expect(page.getByText(/biomédical · Normandie/)).toBeVisible();
  await nav("Profil");
  await expect(page.getByLabel("Ville")).toHaveValue("Rouen");
  await nav("Veille");
  await page.getByRole("button", { name: "Actualiser" }).click();
  await expect(page.getByText(/Sur 7 jours/)).toBeVisible();
});
test("drag and drop changes the stage and records an actor", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator("nav").getByText("Candidatures").click();
  const card = page.locator(".card").filter({ hasText: "Novalys" });
  const target = page
    .locator(".board section")
    .filter({ hasText: "Prête à envoyer" });
  await card.dragTo(target.getByRole("heading"), { steps: 12 });
  await expect(target.getByText("Novalys")).toBeVisible();
  await page.locator("nav").getByText("Activité").click();
  await expect(page.locator(".event").first()).toContainText(
    "Camille · À étudier → Prête à envoyer · Novalys",
  );
});

test("CV upload fills the profile without AI and saves reviewed fields", async ({
  page,
}) => {
  await page.goto("/");
  const profile = page.locator("nav").getByText("Profil", { exact: true });
  await profile.click();
  const pdf = await page.request.post("/api/pdf", {
    headers: { origin: new URL(page.url()).origin },
    data: {
      kind: "CV",
      job: crypto.randomUUID(),
      language: "Français",
      tone: "Direct",
      length: "Court",
      persona: "Test",
      recipient: "",
      layout: "ATS",
      body: "Alex Martin\nAnalyste\nalex@example.org • 06 12 34 56 78 • Lille\nCOMPÉTENCES\nSQL et Python",
    },
  });
  expect(pdf.ok()).toBeTruthy();
  await page.getByLabel("Projets").fill("Projet à conserver");
  await page.getByText("Importer un CV", { exact: false }).click();
  await page.locator('input[type="file"]').setInputFiles({
    name: "test.pdf",
    mimeType: "application/pdf",
    buffer: await pdf.body(),
  });
  await expect(page.getByLabel("Texte à vérifier")).toHaveValue(/Alex Martin/);
  await expect(page.getByLabel("Nom complet")).toHaveValue("Alex Martin");
  await expect(page.getByLabel("Ville")).toHaveValue("Lille");
  await expect(page.getByRole("textbox", { name: "Compétences" })).toHaveValue(
    "SQL et Python",
  );
  await page.getByLabel("Titre professionnel").fill("Analyste senior");
  await page.getByRole("button", { name: "Enregistrer le profil" }).click();
  await expect(page.getByRole("status")).toHaveText(
    "Modifications enregistrées.",
  );
  await page.reload();
  await profile.click();
  await expect(page.getByLabel("Titre professionnel")).toHaveValue(
    "Analyste senior",
  );
  await expect(page.getByLabel("E-mail", { exact: true })).toHaveValue(
    "alex@example.org",
  );
  await expect(page.getByLabel("Projets")).toHaveValue("Projet à conserver");
});

test("Veille displays daily CV matches separately from news and older reports", async ({
  page,
}) => {
  await page.route("**/api/workspace", async (route) => {
    const response = await route.fetch();
    if (response.status() !== 200) return route.fulfill({ response });
    const view = await response.json();
    view.state.digests = [
      {
        actor: "Careerly",
        at: "2026-12-12T07:00:00Z",
        body: "Marché du jour",
        links: [{ title: "Actualités", url: "https://example.test/news" }],
        coverage: "1 offre ajoutée",
        matches: [
          {
            title: "Analyste · Entreprise · LinkedIn",
            score: 89,
            reason: "Estimation locale · Python",
            url: "https://example.test/job",
          },
        ],
      },
      {
        actor: "Careerly",
        at: "2026-12-11T07:00:00Z",
        body: "Synthèse précédente",
        links: [],
      },
    ];
    await route.fulfill({ response, json: view });
  });
  await page.goto("/");
  await page.locator("nav").getByText("Veille").click();
  await expect(
    page.getByRole("link", { name: /89 % · Analyste/ }),
  ).toHaveAttribute("href", "https://example.test/job");
  await expect(page.getByText("Estimation locale · Python")).toBeVisible();
  await expect(page.getByRole("link", { name: /Actualités/ })).toHaveAttribute(
    "href",
    "https://example.test/news",
  );
  await expect(page.getByText("Synthèse précédente")).toBeVisible();
});
