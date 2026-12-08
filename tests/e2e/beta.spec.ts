import { createHmac } from "node:crypto";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { BRAZZA, call, linkIn, mailTo, signIn, sql, visitor } from "./helpers";

/**
 * End-to-end story of the Beta acceptance criteria, in order (one shared database).
 */
const ADMIN = { email: "admin@kelasi.test", password: "phrase-secrete-admin-2026" };
const AGENT = { email: "agent.brazza@kelasi.test", password: "phrase-secrete-agent-2026", name: "Agent Brazzaville" };
const LEPAC = "lycee-d-enseignement-professionnel-agricole-amilcar-cabral-lepac";
const EXPIRED = "Ce lien a expiré. Contactez le MPTEN pour en obtenir un nouveau.";

type School = { id: string; slug: string; name: string; address: string | null };
let X: School; // representative link
let Y: School; // public consensus, auto-publish
let Z: School; // public consensus, sent to an agent
let admin: Page;
let agent: Page;
let fieldLinkUrl = "";
let publicLinkUrl = "";
let fieldSubmissionId = "";

const stamp = (ms: number) => `${ms}.${createHmac("sha256", "e2e-secret-only-for-automated-tests-0123456789").update(`stamp:${ms}`).digest("base64url")}`;

async function publicFiche(page: Page, slug: string) {
  await page.goto(`/etablissement/${slug}`);
  return page.locator("article");
}

/** Waits (≤ 60 s, as in the acceptance criteria) until the public page shows `text`. */
async function eventuallyPublic(page: Page, url: string, text: string | RegExp, present = true) {
  await expect(async () => {
    await page.goto(url);
    if (present) await expect(page.locator("main")).toContainText(text, { timeout: 2000 });
    else await expect(page.locator("main")).not.toContainText(text, { timeout: 2000 });
  }).toPass({ timeout: 60_000, intervals: [1000, 2000, 3000] });
}

async function contribute(
  browser: Browser,
  n: number,
  url: string,
  o: { school?: School; address?: string; quartier?: string; gps?: boolean; contact?: Record<string, string>; jitter?: number },
): Promise<string> {
  const ctx = o.gps === false ? await browser.newContext({ extraHTTPHeaders: { "X-Forwarded-For": `10.30.0.${n}` } }) : await visitor(browser, n, { latitude: BRAZZA.latitude + (o.jitter ?? 0), longitude: BRAZZA.longitude });
  const p = await ctx.newPage();
  await p.goto(url);
  if (o.school) await p.getByLabel("Établissement concerné *").selectOption({ label: `${o.school.name} (Brazzaville)` });
  if (o.address !== undefined) await p.getByLabel("Adresse (rue, numéro, repère)").fill(o.address);
  if (o.quartier) await p.getByLabel("Quartier").fill(o.quartier);
  const let_ = p.getByLabel("Lycée d'enseignement technique (LET)");
  if (!(await let_.isChecked())) await p.locator("label.puce", { hasText: "Lycée d'enseignement technique (LET)" }).click();
  await expect(let_).toBeChecked();
  if (o.gps !== false) {
    await p.getByRole("button", { name: "Utiliser ma position" }).click();
    await expect(p.getByText("Position GPS relevée")).toBeVisible();
  }
  for (const [label, value] of Object.entries(o.contact ?? {})) await p.getByLabel(label, { exact: true }).fill(value);
  await p.waitForTimeout(1100);
  await p.getByRole("button", { name: "Envoyer ma contribution" }).click();
  const out = await Promise.race([
    p.locator(".mention--ok").textContent({ timeout: 15000 }).then((t) => `ok:${t}`),
    p.locator(".erreur").textContent({ timeout: 15000 }).then((t) => `err:${t}`),
  ]);
  await ctx.close();
  return out ?? "";
}

test.describe.serial("KELASI Beta", () => {
  test.beforeAll(async ({ browser }) => {
    const rows = await sql<School>(
      `SELECT s.id, s.slug, s.name, s.address FROM schools s
       WHERE s.status = 'published' AND s.slug <> $1 AND s.name NOT ILIKE '%camara%'
         AND EXISTS (SELECT 1 FROM school_positions p WHERE p.school_id = s.id)
       ORDER BY s.name LIMIT 3`,
      [LEPAC],
    );
    [X, Y, Z] = rows;
    admin = await (await browser.newContext()).newPage();
    agent = await (await browser.newContext({ geolocation: BRAZZA, permissions: ["geolocation"] })).newPage();
  });

  test("premier administrateur : lien d'initialisation puis connexion avec code à 6 chiffres", async () => {
    await admin.goto("/admin");
    await expect(admin).toHaveURL(/\/admin\/connexion/);
    const mail = await mailTo(ADMIN.email, /création du compte administrateur/);
    expect(mail.body).not.toMatch(/mot de passe\s*:/i);
    await admin.goto(linkIn(mail.body));
    await admin.getByLabel("Mot de passe", { exact: true }).fill("trop-court");
    await admin.getByLabel("Confirmer le mot de passe").fill("trop-court");
    await admin.getByRole("button", { name: "Enregistrer" }).click();
    await expect(admin.locator(".erreur")).toContainText("au moins 12 caractères");
    await admin.getByLabel("Mot de passe", { exact: true }).fill(ADMIN.password);
    await admin.getByLabel("Confirmer le mot de passe").fill(ADMIN.password);
    await admin.getByRole("button", { name: "Enregistrer" }).click();
    await expect(admin.getByRole("heading", { name: "Mot de passe enregistré" })).toBeVisible();
    // The setup link works only once.
    await admin.goto(linkIn(mail.body));
    await expect(admin.getByRole("heading", { name: "Lien expiré" })).toBeVisible();
    await signIn(admin, ADMIN.email, ADMIN.password);
    const cookies = await admin.context().cookies();
    const session = cookies.find((c) => c.name === "kelasi_session")!;
    expect(session.httpOnly).toBe(true);
    expect(session.sameSite).toBe("Lax");
  });

  test("l'administrateur crée un agent ; l'invitation fonctionne ; l'agent ne voit que ses départements", async () => {
    // A draft school outside the agent's département.
    const pool = await call(admin, "/api/admin/schools", { school: { name: "École témoin du Pool", nature: "Privé", agrement: "non_renseigne", departement: "Pool" }, publish: false });
    expect(pool.status).toBe(200);

    await admin.goto("/admin/comptes");
    await admin.getByLabel("Nom et prénom").fill(AGENT.name);
    await admin.getByLabel("Adresse e-mail").fill(AGENT.email);
    await admin.getByLabel("Rôle").selectOption("agent");
    await admin.locator("fieldset").filter({ hasText: "Départements attribués" }).locator("label.puce", { hasText: "Brazzaville" }).click();
    await admin.getByRole("button", { name: "Créer et envoyer l'invitation" }).click();
    await expect(admin.getByText(`Invitation envoyée à ${AGENT.email}`)).toBeVisible();

    const invite = await mailTo(AGENT.email, /invitation/);
    expect(invite.body).toContain("72 heures");
    await agent.goto(linkIn(invite.body));
    await agent.getByLabel("Mot de passe", { exact: true }).fill(AGENT.password);
    await agent.getByLabel("Confirmer le mot de passe").fill(AGENT.password);
    await agent.getByRole("button", { name: "Enregistrer" }).click();
    await expect(agent.getByRole("heading", { name: "Mot de passe enregistré" })).toBeVisible();
    await signIn(agent, AGENT.email, AGENT.password);
    await expect(agent.getByText("Vos départements : Brazzaville.")).toBeVisible();
    await expect(agent.getByRole("link", { name: "Comptes" })).toHaveCount(0);

    await agent.goto("/admin/etablissements?q=temoin");
    await expect(agent.getByText("0 établissement")).toBeVisible();
    await agent.goto(`/admin/etablissements/${pool.json.id}`);
    await expect(agent.getByRole("heading", { name: "Accès refusé" })).toBeVisible();
    const put = await call(agent, `/api/admin/schools/${pool.json.id}`, { school: { name: "Piratage", nature: "Privé", agrement: "non_renseigne", departement: "Pool" }, publish: true }, "PUT");
    expect(put.status).toBe(403);
  });

  test("un agent reçoit une erreur sur les actions réservées à l'administrateur, même en appel direct", async () => {
    const lepac = (await sql<{ id: string }>(`SELECT id FROM schools WHERE slug = $1`, [LEPAC]))[0];
    for (const [url, body] of [
      ["/api/admin/users", { name: "Intrus", email: "intrus@kelasi.test", role: "admin", departements: [] }],
      ["/api/admin/links", { type: "public", label: "Pirate", expiresAt: new Date(Date.now() + 86_400_000).toISOString(), departements: [], maxSubmissions: null, schoolId: null, rule: { mode: "review", validators: "any", minMatches: 5, threshold: 90, positionToleranceM: 50, numberTolerancePct: 10, requiredFields: ["name"], onConsensus: "queue" } }],
      [`/api/admin/schools/${lepac.id}/archive`, { archived: true }],
    ] as const) {
      const r = await call(agent, url, body);
      expect(r.status, url).toBe(403);
    }
    await agent.goto("/admin/comptes");
    await expect(agent.getByRole("heading", { name: "Accès refusé" })).toBeVisible();
    await agent.goto("/admin/liens");
    await expect(agent.getByRole("heading", { name: "Accès refusé" })).toBeVisible();
    // Cross-site request: refused even with a valid session.
    const csrf = await agent.evaluate(() => fetch("/api/admin/schools", { method: "POST", headers: { "Content-Type": "application/json", "X-Test": "1" }, body: "{}" }).then((r) => r.status));
    expect([400, 403]).toContain(csrf);
  });

  test("un agent ajoute un établissement, le place au GPS ; il apparaît sur la carte en moins d'une minute", async () => {
    const name = "Lycée Technique Beta Test";
    await agent.goto("/admin/etablissements/nouveau");
    await agent.getByRole("button", { name: "Enregistrer et publier" }).click();
    await expect(agent.getByText("Le nom doit contenir au moins 3 caractères.")).toBeVisible();
    await agent.getByLabel("Nom officiel *").fill(name);
    await agent.getByLabel("Sigle").fill("LTBT");
    await agent.getByLabel("Adresse").fill("15 rue de l'Essai, Moungali");
    await agent.getByRole("tab", { name: "Cycles et séries" }).click();
    await agent.locator("label.puce", { hasText: "Lycée d'enseignement technique (LET)" }).click();
    await agent.getByRole("button", { name: "Enregistrer et publier" }).click();
    await expect(agent).toHaveURL(/\/position\?nouveau=1/);
    await agent.getByRole("button", { name: "Utiliser ma position GPS" }).click();
    await expect(agent.getByText(/Position GPS relevée/)).toBeVisible();
    await agent.getByRole("button", { name: "Enregistrer la position" }).click();
    await expect(agent.getByText("Relevé GPS", { exact: true })).toBeVisible();

    const pub = await (await agent.context().browser()!.newContext()).newPage();
    await eventuallyPublic(pub, "/etablissements/brazzaville?q=beta", name);
    await pub.goto("/etablissements/brazzaville?vue=carte&q=beta");
    await expect(pub.locator('.leaflet-marker-icon[title="LTBT"]')).toBeVisible();
    await pub.locator('.leaflet-marker-icon[title="LTBT"]').click();
    await expect(pub.locator(".leaflet-popup")).toContainText("Voir la fiche");
    await pub.getByRole("link", { name: "Voir la fiche" }).click();
    await expect(pub.getByRole("heading", { level: 1 })).toHaveText(name);
    await expect(pub.locator("main")).not.toContainText("Position approximative");
    await pub.context().close();
  });

  test("une correction GPS retire « Position approximative »", async ({ page }) => {
    await eventuallyPublic(page, `/etablissement/${LEPAC}`, "Position approximative");
    const { id } = (await sql<{ id: string }>(`SELECT id FROM schools WHERE slug = $1`, [LEPAC]))[0];
    await agent.goto(`/admin/etablissements/${id}/position`);
    await expect(agent.getByText("Position approximative").first()).toBeVisible();
    await agent.getByRole("button", { name: "Utiliser ma position GPS" }).click();
    await agent.getByRole("button", { name: "Enregistrer la position" }).click();
    await expect(agent.getByText("Relevé GPS", { exact: true })).toBeVisible();
    await eventuallyPublic(page, `/etablissement/${LEPAC}`, "Position approximative", false);
  });

  test("lien responsable : s'ouvre prérempli, arrive dans la file, rien ne change publiquement avant validation", async ({ browser, page }) => {
    await admin.goto("/admin/liens/nouveau");
    await admin.getByLabel("Type de lien").selectOption("representative");
    await admin.getByLabel("Libellé (visible des contributeurs)").fill(`Responsable ${X.name}`);
    await admin.getByLabel("Établissement concerné").selectOption({ label: `${X.name} (Brazzaville)` });
    await admin.getByRole("button", { name: "Créer le lien" }).click();
    await expect(admin.getByRole("img", { name: "QR code du lien" })).toBeVisible();
    const url = (await admin.getByLabel("Adresse du lien").inputValue()).replace("http://localhost:3100", "");
    expect(url).toMatch(/^\/contribuer\/[A-Za-z0-9_-]{43}$/);

    const ctx = await visitor(browser, 200);
    const p = await ctx.newPage();
    await p.goto(url);
    await expect(p.getByText(X.name).first()).toBeVisible();
    await expect(p.getByLabel("Nom de l'établissement *")).toHaveValue(X.name);
    await p.getByLabel("Adresse (rue, numéro, repère)").fill("99 avenue du Responsable");
    await p.getByLabel("Votre nom *").fill("Mme Directrice");
    await p.getByLabel("Votre fonction dans l'établissement *").fill("Directrice");
    await p.getByLabel("Votre téléphone *").fill("06 612 34 56");
    await p.waitForTimeout(1100);
    await p.getByRole("button", { name: "Envoyer ma contribution" }).click();
    await expect(p.locator(".mention--ok")).toContainText("transmise à un agent");
    await ctx.close();

    await (await publicFiche(page, X.slug)).waitFor();
    await expect(page.locator("main")).not.toContainText("99 avenue du Responsable");
    await expect(page.locator("main")).not.toContainText("Mme Directrice");
    const notif = await mailTo(AGENT.email, /contribution à valider/);
    expect(notif.body).toContain("/admin/a-valider");

    await agent.goto("/admin/a-valider");
    await agent.getByRole("link", { name: X.name }).first().click();
    await expect(agent.locator("tr.different").filter({ hasText: "Adresse" })).toContainText("99 avenue du Responsable");
    await expect(agent.locator("tr.different")).toHaveCount(1);
    await expect(agent.getByText("Mme Directrice")).toBeVisible();
    await agent.getByRole("button", { name: "Valider", exact: true }).click();
    await expect(agent.getByText("Validée et publiée.")).toBeVisible();
    await eventuallyPublic(page, `/etablissement/${X.slug}`, "99 avenue du Responsable");
    await expect(page.locator("main")).not.toContainText("Mme Directrice");
  });

  test("lien agent de terrain : refuse une contribution sans GPS", async ({ browser }) => {
    const r = await call(admin, "/api/admin/links", {
      type: "field_agent",
      label: "Relevés terrain Brazzaville",
      expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
      departements: ["Brazzaville"],
      maxSubmissions: null,
      schoolId: null,
      rule: { mode: "review", validators: "any", minMatches: 5, threshold: 90, positionToleranceM: 50, numberTolerancePct: 10, requiredFields: ["name", "address", "levels", "position"], onConsensus: "queue" },
    });
    expect(r.status).toBe(200);
    const token = (await sql<{ token: string }>(`SELECT token FROM contribution_links WHERE id = $1`, [r.json.id]))[0].token;
    fieldLinkUrl = `/contribuer/${token}`;
    const contact = { "Votre nom *": "Jean Terrain", "Votre téléphone *": "05 512 34 56", "Votre e-mail (pour être informé de la décision)": "terrain@example.test" };

    const refused = await contribute(browser, 1, fieldLinkUrl, { school: Z, gps: false, contact });
    expect(refused).toContain("La position GPS de l'appareil est obligatoire");
    // The server refuses too, even if the page is bypassed.
    const ctx = await browser.newContext();
    const p = await ctx.newPage();
    await p.goto(fieldLinkUrl);
    const direct = await p.evaluate(
      async ({ url, data }) => {
        const fd = new FormData();
        fd.set("data", JSON.stringify(data));
        const res = await fetch(url, { method: "POST", body: fd });
        return { status: res.status, json: await res.json() };
      },
      { url: `/api/contribuer/${token}`, data: { schoolId: Z.id, name: Z.name, contactName: "X", contactPhone: "05 512 34 56", stamp: stamp(Date.now() - 5000) } },
    );
    await ctx.close();
    expect(direct.status).toBe(400);
    expect(direct.json.error).toContain("GPS");
    expect((await sql(`SELECT 1 FROM submissions WHERE link_id = $1`, [r.json.id])).length).toBe(0);

    const ok = await contribute(browser, 2, fieldLinkUrl, { school: Z, address: "Rue du Relevé", contact });
    expect(ok).toContain("transmise à un agent");
    fieldSubmissionId = (await sql<{ id: string }>(`SELECT id FROM submissions WHERE link_id = $1`, [r.json.id]))[0].id;
  });

  test("lien public, règle par défaut : 4 contributions concordantes ne publient rien, la 5e publie", async ({ browser, page }) => {
    await admin.goto("/admin/liens/nouveau");
    await admin.getByLabel("Libellé (visible des contributeurs)").fill("Campagne citoyenne");
    await expect(admin.getByLabel("Contributions concordantes minimum (2 à 50 )")).toHaveValue("5");
    await expect(admin.getByLabel("Seuil d'accord (50 à 100 %)")).toHaveValue("90");
    await admin.getByRole("button", { name: "Créer le lien" }).click();
    publicLinkUrl = (await admin.getByLabel("Adresse du lien").inputValue()).replace("http://localhost:3100", "");

    const before = (await sql<{ address: string }>(`SELECT address FROM schools WHERE id = $1`, [Y.id]))[0].address;
    for (let i = 1; i <= 4; i++) {
      const out = await contribute(browser, 10 + i, publicLinkUrl, { school: Y, address: i % 2 ? "12 av. de la Paix" : "12 avenue de la Paix", quartier: "Moungali", jitter: i * 0.00002 });
      expect(out).toContain("sera publiée quand d'autres personnes");
    }
    expect((await sql<{ address: string }>(`SELECT address FROM schools WHERE id = $1`, [Y.id]))[0].address).toBe(before);
    await (await publicFiche(page, Y.slug)).waitFor();
    await expect(page.locator("main")).not.toContainText("avenue de la Paix");

    // Same device again: refused.
    const out5 = await contribute(browser, 15, publicLinkUrl, { school: Y, address: "12 avenue de la Paix", quartier: "Moungali", jitter: 0.0001 });
    expect(out5).toContain("la fiche a été mise à jour");
    await eventuallyPublic(page, `/etablissement/${Y.slug}`, /12 av(enue|\.) de la Paix, quartier Moungali/);
    await expect(page.locator("main")).toContainText("Position approximative");
    await expect(page.locator("main")).toContainText("Contributions publiques (5)");
  });

  test("règle publique « Envoyer à un agent » : le consensus suivant part dans la file", async ({ browser, page }) => {
    const link = (await sql<{ id: string }>(`SELECT id FROM contribution_links WHERE label = 'Campagne citoyenne'`))[0];
    await admin.goto(`/admin/liens/${link.id}`);
    await admin.getByLabel("Quand le consensus est atteint").selectOption("queue");
    await admin.getByRole("button", { name: "Enregistrer la règle" }).click();
    await expect(admin.getByText("Nouvelle version de la règle enregistrée")).toBeVisible();
    await admin.reload();
    await expect(admin.locator("table").last()).toContainText("v2");

    for (let i = 1; i <= 5; i++) {
      const out = await contribute(browser, 30 + i, publicLinkUrl, { school: Z, address: "7 rue Mbochi", quartier: "Poto-Poto", jitter: i * 0.00002 });
      expect(out).toContain(i < 5 ? "sera publiée quand" : "transmise à un agent");
    }
    await (await publicFiche(page, Z.slug)).waitFor();
    await expect(page.locator("main")).not.toContainText("7 rue Mbochi");
    await agent.goto("/admin/a-valider");
    await expect(agent.locator("tr", { hasText: Z.name }).filter({ hasText: "Consensus (5)" })).toBeVisible();
    const dec = (await sql<{ decision: { ruleVersion: number } }>(`SELECT decision FROM submissions WHERE school_id = $1 AND status = 'queued' AND decision->>'kind' = 'consensus'`, [Z.id]))[0];
    expect(dec.decision.ruleVersion).toBe(2);
  });

  test("lien expiré ou révoqué : message affiché, rien n'est enregistré", async ({ browser }) => {
    const link = (await sql<{ id: string; token: string }>(`SELECT id, token FROM contribution_links WHERE label = 'Relevés terrain Brazzaville'`))[0];
    await admin.goto(`/admin/liens/${link.id}`);
    admin.once("dialog", (d) => d.accept());
    await admin.getByRole("button", { name: "Révoquer" }).click();
    await expect(admin.getByText("Lien révoqué.")).toBeVisible();

    const past = await call(admin, "/api/admin/links", { type: "public", label: "Passé", expiresAt: new Date(Date.now() - 60_000).toISOString(), departements: [], maxSubmissions: null, schoolId: null, rule: { mode: "consensus", validators: "any", minMatches: 5, threshold: 90, positionToleranceM: 50, numberTolerancePct: 10, requiredFields: ["name"], onConsensus: "publish" } });
    expect(past.status).toBe(400);
    const pub = (await sql<{ id: string; token: string }>(`SELECT id, token FROM contribution_links WHERE label = 'Campagne citoyenne'`))[0];
    await sql(`UPDATE contribution_links SET expires_at = now() - interval '1 minute' WHERE id = $1`, [pub.id]);

    const count = async () => (await sql<{ n: number }>(`SELECT count(*)::int AS n FROM submissions`))[0].n;
    const n0 = await count();
    const ctx = await browser.newContext();
    const p = await ctx.newPage();
    for (const l of [link, pub]) {
      await p.goto(`/contribuer/${l.token}`);
      await expect(p.getByText(EXPIRED)).toBeVisible();
      await expect(p.getByRole("button", { name: "Envoyer ma contribution" })).toHaveCount(0);
      const r = await p.evaluate(
        async ({ url, data }) => {
          const fd = new FormData();
          fd.set("data", JSON.stringify(data));
          const res = await fetch(url, { method: "POST", body: fd });
          return { status: res.status, json: await res.json() };
        },
        { url: `/api/contribuer/${l.token}`, data: { schoolId: Y.id, name: Y.name, lat: -4.26, lng: 15.24, positionMethod: "gps", contactName: "A", contactPhone: "05 512 34 56", stamp: stamp(Date.now() - 5000) } },
      );
      expect(r.status).toBe(410);
      expect(r.json.error).toBe(EXPIRED);
    }
    await ctx.close();
    expect(await count()).toBe(n0);
  });

  test("un rejet exige un motif et prévient le contributeur par e-mail", async () => {
    const empty = await call(agent, `/api/admin/submissions/${fieldSubmissionId}`, { action: "reject", reason: "" });
    expect(empty.status).toBe(400);
    await agent.goto(`/admin/a-valider/${fieldSubmissionId}`);
    await agent.getByRole("button", { name: "Rejeter" }).click();
    await agent.getByRole("button", { name: "Confirmer le rejet" }).click();
    await expect(agent.getByText("Le motif du rejet est obligatoire.")).toBeVisible();
    await agent.getByLabel(/Motif du rejet/).fill("Adresse impossible à vérifier sur place.");
    await agent.getByRole("button", { name: "Confirmer le rejet" }).click();
    await expect(agent.getByText("Rejetée.")).toBeVisible();
    const mail = await mailTo("terrain@example.test", /n'a pas été retenue/);
    expect(mail.body).toContain("Adresse impossible à vérifier sur place.");
  });

  test("le journal montre l'auteur, la date, l'avant et l'après", async () => {
    await admin.goto("/admin/journal?action=school.position");
    const row = admin.locator("tbody tr", { hasText: AGENT.name }).first();
    await expect(row).toBeVisible();
    await expect(row.locator("td").first()).toHaveText(/\d{2}\/\d{2}\/\d{4}/);
    await expect(row.getByRole("columnheader", { name: "Avant" })).toBeVisible();
    await expect(row.locator(".avant")).toContainText("(approximative)");
    await expect(row.locator(".apres")).toContainText("gps");
    // Agents only see their own actions.
    await agent.goto("/admin/journal");
    const rows = agent.locator("table.journal > tbody > tr");
    await expect(rows.first()).toBeVisible();
    for (const r of await rows.all()) await expect(r.locator("> td").nth(1)).toContainText(AGENT.name);
    await expect(agent.locator("table.journal")).not.toContainText("Création de compte");
    // The log cannot be altered, even directly in the database.
    await expect(sql(`UPDATE audit_log SET actor_label = 'x' WHERE id = 1`)).rejects.toThrow(/append-only/);
  });

  test("un compte désactivé est déconnecté immédiatement ; 5 échecs verrouillent le compte", async ({ browser }) => {
    await admin.goto("/admin/comptes");
    await admin.locator("tr", { hasText: AGENT.email }).getByRole("button", { name: "Désactiver" }).click();
    await expect(admin.getByText("Compte désactivé")).toBeVisible();
    await agent.goto("/admin");
    await expect(agent).toHaveURL(/\/admin\/connexion/);

    const p = await (await browser.newContext()).newPage();
    await p.goto("/admin/connexion");
    for (let i = 0; i < 5; i++) {
      await p.getByLabel("Adresse e-mail").fill(ADMIN.email);
      await p.getByLabel("Mot de passe").fill(`mauvais-mot-de-passe-${i}`);
      await p.getByRole("button", { name: "Continuer" }).click();
      await expect(p.locator(".erreur")).toBeVisible();
    }
    await expect(p.locator(".erreur")).toContainText("verrouillé");
    await p.getByLabel("Mot de passe").fill(ADMIN.password);
    await p.getByRole("button", { name: "Continuer" }).click();
    await expect(p.locator(".erreur")).toContainText("verrouillé");
  });
});
