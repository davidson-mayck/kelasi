import { expect, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { Client } from "pg";

export const DB_URL = process.env.E2E_DATABASE_URL ?? "postgres://kelasi:kelasi_dev@localhost:5432/kelasi_beta_test";
export const BRAZZA = { latitude: -4.2634, longitude: 15.2429 };

export async function sql<T = Record<string, unknown>>(q: string, params: unknown[] = []): Promise<T[]> {
  const c = new Client({ connectionString: DB_URL });
  await c.connect();
  try {
    return (await c.query(q, params)).rows as T[];
  } finally {
    await c.end();
  }
}

/** Latest e-mail sent to `to` whose subject matches, after `since` (outbox driver). */
export async function mailTo(to: string, subject: RegExp, since = new Date(0)): Promise<{ subject: string; body: string }> {
  for (let i = 0; i < 40; i++) {
    const rows = await sql<{ subject: string; body: string }>(`SELECT subject, body FROM outbox_emails WHERE "to" = $1 AND created_at >= $2 ORDER BY id DESC`, [to, since]);
    const m = rows.find((r) => subject.test(r.subject));
    if (m) return m;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`No e-mail to ${to} matching ${subject}`);
}

export const linkIn = (body: string) => body.match(/https?:\/\/\S+/)![0].replace("http://localhost:3100", "");

export async function signIn(page: Page, email: string, password: string) {
  const since = new Date(Date.now() - 1000);
  await page.goto("/admin/connexion");
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByLabel("Mot de passe").fill(password);
  await page.getByRole("button", { name: "Continuer" }).click();
  await expect(page.getByLabel("Code reçu par e-mail")).toBeVisible();
  const mail = await mailTo(email, /code de connexion/, since);
  const code = mail.subject.match(/(\d{6})/)![1];
  await page.getByLabel("Code reçu par e-mail").fill(code);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByRole("heading", { name: "Tableau de bord" })).toBeVisible();
}

/** Same-origin JSON call from inside the page (carries the session cookie and the Origin header). */
export async function call(page: Page, url: string, body: unknown, method = "POST"): Promise<{ status: number; json: Record<string, unknown> }> {
  return page.evaluate(
    async ({ url, body, method }) => {
      const r = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      return { status: r.status, json: await r.json().catch(() => ({})) };
    },
    { url, body, method },
  );
}

/** A fresh visitor (own cookies, own IP, optional GPS). */
export async function visitor(browser: Browser, n: number, geo = BRAZZA): Promise<BrowserContext> {
  return browser.newContext({
    geolocation: geo,
    permissions: ["geolocation"],
    extraHTTPHeaders: { "X-Forwarded-For": `10.20.${Math.floor(n / 250)}.${(n % 250) + 1}` },
    locale: "fr-FR",
  });
}

export async function schoolBySlug(slug: string) {
  const [s] = await sql<{ id: string; name: string; address: string; departement: string }>(`SELECT id, name, address, departement FROM schools WHERE slug = $1`, [slug]);
  return s;
}
