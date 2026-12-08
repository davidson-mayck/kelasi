# KELASI

KELASI (kelasi.gouv.cg) is the national map and directory of schools in the Republic of Congo. This repository holds the Beta: the public portal and the back-office used by the MPTEN and the three ministries (MEPPSA, METP, MES).

The functional reference is the DSFD "Plateforme KELASI V3" (13/10/2026). Every departure from it, and every choice it leaves open, is recorded in `DECISIONS.md`. The French user guide for agents and administrators is `docs/guide-utilisateur.md`.

## What the Beta does

Public portal (no account):

\- home page with key figures, split by status, map of placed schools and the 15 départements;

\- département pages with list and map views, search (case and accent insensitive), sort and filters;

\- school fiche with 5 tabs (Aperçu, Performances, Tarifs et frais, Cycles et séries, Agrément), call buttons, directions and distance;

\- Formations and Actualités pages, waiting for data;

\- contribution forms at `/contribuer/<token>` for citizens, field agents and school representatives.

Back-office at `/admin` (two roles, admin and agent):

\- sign-in with password then a 6-digit code sent by e-mail;

\- dashboard, school table with filters and CSV or Excel export;

\- school editing grouped like the public tabs, with history;

\- position screen (device GPS, OpenStreetMap search, drag or click on the map);

\- validation queue, contribution links with QR codes and validation rules, accounts, audit log.

## Stack

Next.js 15 (App Router), React 19, TypeScript strict, Leaflet 1.9 with react-leaflet 5 and OpenStreetMap tiles, plain CSS. PostgreSQL through Drizzle ORM, migrations in `drizzle/`. Files go to Vercel Blob (local disk in development). E-mail through Resend. Nothing depends on a Vercel-only API apart from the optional Blob storage and the cron entry in `vercel.json`; the app runs on any Node.js host with PostgreSQL.

## Local setup

Requirements: Node.js 20 or later, PostgreSQL 14 or later.

```bash
npm install
```

```bash
cp .env.example .env.local
```

Edit `.env.local`: set `DATABASE_URL`, a random `APP_SECRET` of at least 32 characters, `INITIAL_ADMIN_EMAIL`, and `MAIL_DRIVER=outbox` (e-mails are then written to the `outbox_emails` table instead of being sent).

```bash
npm run db:migrate
```

```bash
npm run db:import
```

```bash
npm run dev
```

Open http://localhost:3000/admin/connexion. Because no account exists yet, the server creates the administrator for `INITIAL_ADMIN_EMAIL` and e-mails a setup link valid 24 hours. With the outbox driver, read it with:

```bash
psql "$DATABASE_URL" -c "select subject, body from outbox_emails order by id desc limit 3"
```

## Tests

```bash
npm test
```

Unit tests (`tests/unit`): indicators, search, text normalisation, consensus (4 and 5 matching submissions, a far position, a rule change), permissions, the sheet import, input validation, marker spreading.

```bash
PW_CHROMIUM=/opt/pw-browsers/chromium npm run test:e2e
```

End-to-end tests (`tests/e2e`, Playwright) recreate the database named in `E2E_DATABASE_URL` (default `kelasi_beta_test`, the script refuses any name without "test"), build the app and run the acceptance criteria in order. `PW_CHROMIUM` is only needed when the Chromium bundled with Playwright is not installed.

## Data import

`npm run db:import` reads `data/raw_sheet.json` (Google Sheets export of the tab Données_Établissements, headers on row 2) and `data/positions.csv` (OpenStreetMap geocoding of 8 December 2026). It prints a report: counts per status, schools without position, unreadable values. The report of the first import is in `docs/import-report.txt`.

The import can be run again. A school is matched on its slug; values that did not change write nothing; a school already edited in the back-office is skipped unless `--overwrite` is passed; a position is only added to a school that has none.

## Deployment on Vercel

1. Create a PostgreSQL database on Neon or Supabase and copy its pooled connection string.
2. On vercel.com, import the GitHub repository (framework detected: Next.js).
3. In Project > Settings > Environment Variables, add every variable of `.env.example` with production values: `MAIL_DRIVER=resend` with `RESEND_API_KEY`, a Blob store (Storage > Blob) for `BLOB_READ_WRITE_TOKEN`, a random `CRON_SECRET`.
4. Run the migrations and the import once against the production database from a workstation: `DATABASE_URL=... npm run db:migrate` then `DATABASE_URL=... npm run db:import`.
5. Deploy. The main branch goes to production, other branches get preview URLs (give previews their own database).
6. Open `/admin/connexion` once: the first administrator receives the setup link.

Secrets live only in the Vercel environment variables. `.env.example` lists them without values; `.env*` files are git-ignored.

The build reads the database to generate the school and département pages. After that, every publication revalidates the home page, the lists, the département and the fiche, so a change shows on the portal within seconds without a redeploy. Pages also refresh at most every 5 minutes as a safety net.

## Code map

| Path | Content |
| --- | --- |
| `src/app/(public)` | public portal and contribution pages |
| `src/app/admin` | back-office pages (`(auth)`: sign-in and activation; `(espace)`: signed-in screens) |
| `src/app/api` | route handlers: auth, admin actions, contributions, export, cron |
| `src/db/schema.ts` | Drizzle schema; migrations in `drizzle/` |
| `src/lib/auth/permissions.ts` | role and département rules |
| `src/lib/consensus.ts` | consensus engine |
| `src/lib/server/` | sessions, audit log, schools, contributions, mail, storage, export |
| `src/lib/import/sheet.ts` | sheet and positions parser |
| `scripts/` | migrate, import, e2e database preparation |
