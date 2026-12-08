# Decisions and departures from the DSFD

Reference: DSFD-KELASI-CONGO-2026-V3.0 of 13/10/2026 and the Beta brief of 8 December 2026. This file records each choice the DSFD leaves open and each departure from it. Code and docs are in English; every screen and message shown to users is in French.

## Decisions made by the MPTEN (8 December 2026)

| Topic | Decision | Gap with the DSFD |
| --- | --- | --- |
| Hosting | Vercel, production included. The code avoids Vercel-only APIs except optional Blob storage and the cron entry, so it can move to a Congolese host | NFR-06 asks for sovereign hosting in Congo. The ministries must approve this gap in writing |
| Roles | Two roles (admin, agent) plus contribution links, instead of the four back-office extensions of §4 | Heads of school, surveyors and inspectors contribute through links instead of accounts |
| Positions | Approximate positions may be published if they are flagged, sourced and correctable | DSFD expects surveyed GPS points |
| 2FA (NFR-02) | 6-digit code by e-mail, valid 10 minutes. SMS later | None |

## Data

| Topic | Situation | Handling |
| --- | --- | --- |
| Source | Sheet *Base_Donnees_Etablissements_Corrigee*, 64 schools in Brazzaville (8 public, 56 private) | `npm run db:import`, repeatable. Report in `docs/import-report.txt` |
| Coordinates | Absent from the sheet; the alpha that held them returns a server error since 8 December | OpenStreetMap (Nominatim) geocoding of the addresses on 08/12/2026: 44 schools placed (18 on their street, 26 at the centre of their quartier or arrondissement), all flagged approximate. 20 addresses not found stay off the map until an agent places them |
| Google Maps | Never a source of coordinates | Google Maps Platform terms forbid storing its coordinates in another database. Positions come from device GPS, Nominatim or manual placement on the OSM map. The "Itinéraire" button only opens Google Maps with the school as destination, nothing is read back |
| Arrondissement | No dedicated column | Read from the address when it names one (11 schools), otherwise taken from geocoding (31 more, shown as "déduit de la position") |
| Headcounts | Several school years in the sheet | The import keeps 2025-2026 |
| Exams | 5 sessions (2021-2022 to 2025-2026): BAC technique (lycée) and BET (collège) | The DSFD asks for 10 years and more exams. The fiche shows what exists |
| Possible duplicate | Two "Complexe scolaire Camara Laye" (78-81 rue Lénine and 84 rue Itoumbi) | Kept as two sites, to be confirmed by the DEPETP |
| Photos, e-mail, hours, capacity, fees, arrêtés | Absent from the source | Shown as "Non communiqué" until entered in the back-office |
| Fee grid | The DSFD lists fees per level; the source has none | Deferred. The Tarifs et frais tab shows a waiting message |

## Reading of the DSFD

| Point | Choice |
| --- | --- |
| Colours (§3.2) | Green public, blue private agréé, orange agrément en cours, red private not agréé, grey status not given (added). The field report of 12/10 used other colours; the DSFD is later and contractual |
| Statuses in the source | Définitif and Provisoire map to private agréé (detail on the fiche); Candidat maps to agrément en cours; empty maps to non renseigné |
| CA-01 ("blue marker" for a technical lycée F3) | Conflicts with §3.2, where colour codes the status. Colour follows §3.2; the circle shape marks technical schools |
| Fiche as a modal (§3.3) | A page with its own URL so a school can be shared. The 5 tabs are kept |
| "Découvrir" links (§2.1) | URLs were removed from the DSFD. The button shows only when a URL is set in `src/lib/config.ts` |
| Distance | Straight-line distance on KELASI; road distance is left to the routing app |
| Home indicators | Each rate counts only schools that give both terms, and the coverage is shown. The pass rate is hidden under 5 schools |
| Département average (Performances tab) | Sum of passes over sum of candidates of published schools in the same département, until an official figure exists |
| Overlapping markers | Schools on the same point are spread about 70 m apart at display time. Stored coordinates do not change |

## Security and accounts

| Topic | Choice |
| --- | --- |
| Passwords | bcrypt (cost 12), at least 12 characters. No password is ever sent by e-mail: invitations and the first admin get a single-use link (24 h for the first admin, 72 h for agents) to choose one |
| Sign-in | Password then e-mailed code. 5 failures lock the account 15 minutes. The error message is the same for an unknown address and a wrong password |
| Sessions | Random token, only its hash stored. Cookie httpOnly, Secure, SameSite=Lax. Expiry after 8 hours without activity, checked on the server at each request. Stale sessions and sign-in challenges are deleted at each new sign-in. A deactivated account loses all its sessions at once |
| Permissions | `src/lib/auth/permissions.ts` is called by every admin page and every route handler. Agents see, edit and export only the schools of their départements. Only admins add infrastructure types, manage accounts and links of other users, and read the full audit log |
| CSRF | Mutating route handlers accept only same-origin requests (Origin header, or Sec-Fetch-Site when Origin is missing), on top of SameSite=Lax |
| CSP | `script-src 'self' 'unsafe-inline'`. Static pages are generated at build time and cannot carry a per-request nonce, and Next.js injects inline bootstrap scripts. Images and connections are limited to this site and the OpenStreetMap tile servers. Nominatim is called from the server (`/api/admin/geocode`), never from the browser |
| Audit log | Append-only: database triggers refuse UPDATE, DELETE and TRUNCATE on `audit_log`, and each row carries the hash of the previous one |
| Files | Vercel Blob when `BLOB_READ_WRITE_TOKEN` is set, local folder otherwise. Proofs and photos are served only through an authenticated route |

## Contribution links and consensus

| Topic | Choice |
| --- | --- |
| Expired or revoked link | The page shows the closed message and the API stores nothing |
| Duplicate submissions | One submission per school and link for a device cookie; without the cookie, the HMAC hash of the IP is used. On Vercel the first X-Forwarded-For address is trusted, since the platform sets it |
| Abuse | Honeypot field, minimum fill time of 15 s (signed timestamp, `MIN_FILL_MS` can lower it for tests), at most 10 submissions per hour per IP hash |
| IP hashes | Deleted after 90 days by `/api/cron/purge` (law 29-2019). Contributor names and phone numbers never appear on public pages or in public exports |
| Default rules | Public link: consensus, then publish. Field agent and representative links: human review, then queue. 5 matching submissions, 90 % threshold, positions within 50 m, numbers within 10 %, fields compared: name, address, levels, position |
| Text comparison | Text is folded (case, accents, punctuation) and common abbreviations expanded (CS, GS, E P as "école primaire", av). Text and list similarity are compared with the rule threshold. A field missing on both sides is skipped |
| Consolidated position | Median of the submitted positions. A consensus never replaces a GPS position recorded by an agent. Positions from public links stay flagged approximate |
| Status | A public consensus never changes the agrément status, which only an agent or admin sets. A school created by consensus starts as "non renseigné" |
| Rule changes | Every change creates a new rule version. Submissions keep the version they were made under; switching a link to review moves only those still waiting for consensus |
| Precision flag | Manual and Nominatim positions are approximate; only a GPS reading clears the flag |

## Measured results

Lighthouse 12.8, default mobile profile (Moto G Power emulation, slow 4G throttling), production build, 8 December 2026:

| Page | Performance | Accessibility | Best practices | SEO |
| --- | --- | --- | --- | --- |
| Home | 97 | 96 | 96 | 100 |
| Département list (/etablissements) | 99 | 100 | 96 | 100 |
| Fiche LEPAC | 98 | 100 | 96 | 100 |

Remaining findings: the OpenStreetMap tiles cannot be reached from the test sandbox, which logs console errors (best practices 96); markers close together on the home map fail the target-size check at low zoom, and the list view gives the same access. Status badges use the body text colour with a coloured border and dot, because the orange and green marker colours are below 4.5:1 as text on white.

## Deferred

PWA offline mode, dashboards with charts, PDF, GeoJSON and Shapefile exports, heat maps, vector outlines of the 15 départements, agrément QR code on the fiche, SMS codes, per-level fee grid.
