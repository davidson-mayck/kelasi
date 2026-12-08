# Changelog

## Beta, 8 December 2026

Added:

\- PostgreSQL data model (schools, position history, headcounts, infrastructure, exams, users, contribution links, rule versions, submissions, append-only audit log) with Drizzle migrations;

\- repeatable import of the METP sheet and of `data/positions.csv`, with a report;

\- back-office with two roles, sign-in by password and e-mailed code, invitation and first-administrator setup links, lock after 5 failures, 8-hour inactivity expiry;

\- school editing, archiving, position correction (GPS, OpenStreetMap search, map), history panel;

\- contribution links (public, field agent, school representative) with expiry, revocation, duplication, QR code and versioned validation rules;

\- consensus engine and validation queue (validate, correct then validate, reject with reason);

\- CSV and Excel exports, audit log screen, daily purge of IP hashes older than 90 days;

\- Content-Security-Policy limited to this site and OpenStreetMap tiles;

\- unit tests and Playwright end-to-end tests of the acceptance criteria;

\- French user guide.

Changed:

\- the public portal reads published records from PostgreSQL instead of a generated JSON file, and keeps static generation;

\- schools placed on the same point are spread about 70 m apart at display time;

\- the fiche shows opening hours and the arrêté number and date when known;

\- buttons use a darker green (#187a43) to reach a 4.5:1 contrast; the "Public" marker keeps #1f8a4c;

\- status badges write their label in the body text colour, the status colour stays on the border and dot.

Removed:

\- `scripts/build_data.py` and `src/data/etablissements.json`, replaced by the database import.

## Public portal Beta, 8 December 2026 (earlier)

First public version: home page, départements, list and map views, fiche with 5 tabs, approximate positions from OpenStreetMap.
