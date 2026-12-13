# Health tracker plan

1 Dec 2026 · a plan for a learning project, not code

## Overview

Goal: a private web app, built by the two of you, that your partner opens from her phone's home screen, logs today's period, symptoms and mood in under ten seconds, and that over time shows how her cycle, mood, triggers and diet relate to each other. It runs on docker01, is reachable only over Tailscale, and its data is backed up encrypted every night.

Why build it rather than install something: the open-source trackers that exist are phone-only apps that keep data on one device (see "Existing projects" at the end). None of them combine cycle, mood and diet, and none run on your own server across devices. Building it also covers almost everything left on the homeserver learning list: a real database, an app you deploy with Docker, Caddy or Tailscale in front, backups, and Grafana.

How a request flows (recommended setup, details in "Deployment"):

1. Her phone is on the tailnet. She taps the home-screen icon, which opens `https://<name>.<your-tailnet>.ts.net`.
2. A small Tailscale container next to the app answers with a real, trusted certificate and passes the request to the app container.
3. The app checks she's logged in and reads or writes Postgres over a private Docker network that nothing else can reach.

## Ground rules before any code

These are worth agreeing together first, because the data is hers and it's some of the most sensitive data there is.

- **She owns the data and decides what's tracked.** Let her pick the fields and wording. Build in "export everything" and "delete everything" from the MVP, not as an afterthought.
- **Be honest about admin access.** Whoever runs the server can, in principle, read the database. Say that out loud, and decide together who can see what in the app (for example, she sees everything, you see only the calendar, or nothing until she shares a report).
- **It's a diary, not a doctor.** Predictions are estimates from her own history. Don't use them for contraception. Where it really helps is giving her GP a clear record (see the GP report in phase 4).
- **Nothing leaves the house.** No analytics, no fonts or scripts from CDNs, no AI APIs with her data unless she explicitly opts in to a specific feature.

## Phases

Each phase ends with something she can use. Don't start the next until the current one has been used for real for a couple of weeks; you'll learn more from her feedback than from planning.

### Phase 0: set up (an evening or two)

- Sit down together and sketch the "Today" screen and calendar on paper. Write the list of what she actually wants to log. Cut it in half for the MVP.
- Pick the stack (recommendation below) and do a tutorial-sized "hello world" in it.
- Create a private repo for the app, e.g. `CornishMafia/health-tracker`, and follow the [own-apps plan](https://claude.ai/artifact/SULQHTUjy4Cevm2CNQJ4EQ) to deploy a placeholder page to docker01.
- Install Tailscale on both phones and check the placeholder opens from mobile data with Wi-Fi off.
- Use GitHub Issues as a shared backlog, one issue per feature, so you can split work.

**Done when:** the placeholder page opens on her phone over Tailscale, with no certificate warning.

### Phase 1: MVP, cycle tracking

What she can do:

- Log in (two accounts: hers and yours, with permissions she chooses).
- On a **Today** screen, tap a flow level (none, spotting, light, medium, heavy), tap any symptoms from her short list with a severity (mild, moderate, severe), and add an optional note. Edit any past day too.
- See a **calendar** with period days coloured and a **cycle list** (start date, length, period length).
- See the **next period estimate** as a window ("likely 3 to 7 Jan"), not a single date.
- **Export** everything as CSV/JSON and **delete** her data.
- Add the app to her home screen (it's a PWA, see "Quick logging").

Behind the scenes: nightly encrypted backups, and one practice restore before she relies on it.

**You'll learn:** database design and migrations, logins and sessions, forms, SQL window functions (cycle lengths), writing tests, Dockerising your own app.

**Done when:** she has used it daily for one full cycle, and you have restored a backup into a throwaway container and seen her data in it.

### Phase 2: mood, mental health and triggers

- A daily **check-in**: mood (1 to 5), energy, anxiety, irritability, sleep hours and quality, plus emotion chips ("low", "tearful", "overwhelmed", "calm"...).
- **Triggers**: a list she maintains (poor sleep, work stress, conflict, alcohol, skipped meal...), tapped on the day, optionally linked to a mood entry.
- A free-text **journal** for the day, encrypted in the database (see "Privacy").
- **Charts by cycle day**: mood and symptoms laid over each cycle, so a pattern like "low mood every day 21 to 27" becomes visible.

Consider modelling the daily mood and symptom items on the **DRSP** (Daily Record of Severity of Problems), the daily chart clinicians commonly use when PMS or PMDD is suspected. If her symptoms are cycle-linked, a GP will recognise that format straight away. Check the current item list with her GP or a reputable source rather than copying it from memory.

**You'll learn:** flexible data models (catalogues and tags), charting, and Grafana against Postgres (optional, see below).

### Phase 3: diet from SparkyFitness

- A nightly **import job** pulls the previous day's food diary totals from SparkyFitness (calories, protein, carbs, fat, fibre, sugar) into a `diet_daily` table.
- Optional **food tags** she cares about (caffeine, alcohol, dairy, sugar), either matched from food names or tapped manually.
- Views like "symptom severity vs. caffeine in the 3 days before", and triggers that come from diet automatically.

How to connect: SparkyFitness has an API with API keys (you're already creating one for Homepage). Have the health app call it over a small shared Docker network with `sparkyfitness-frontend`, with its own read-only key stored in `.env`. Check the exact endpoints against SparkyFitness's API docs for the version you're running (v1.13.1 in that plan) before writing the importer. Don't read SparkyFitness's database directly: its schema can change on any upgrade, the API is the contract.

**You'll learn:** calling an API, scheduled jobs, idempotent imports (running it twice must not double-count), joining datasets on date.

### Phase 4: insights and polish (pick what she wants)

- **GP report**: a one-page PDF of the last 3 to 6 cycles with symptoms, severity and mood by cycle day.
- **Reminders**: a gentle evening "time to check in" push via a self-hosted [ntfy](https://ntfy.sh) container. Keep the text generic so nothing sensitive appears on a lock screen.
- **Offline logging**: queue entries on the phone when there's no signal and send them later.
- **Quick-log shortcut**: an iOS Shortcut or Android widget that posts "period started today" in one tap via the app's API.
- Simple statistics (averages, ranges, correlation) rather than any machine learning; with one person's data, simple and explainable is more trustworthy.
- Optional extras she may want later: basal body temperature and cervical fluid (the symptothermal method that drip uses), medication and pill tracking, weight and exercise from SparkyFitness.

## Stack

Decided (1 Dec): **Node.js + Express + TypeScript + Postgres.** Express gives you very little out of the box, which is good for learning but means you pick and wire up the pieces Django would have bundled. Below is a set that stays small and teaches the fundamentals.

### The pieces

| Job | Recommendation | Why | Alternative |
| --- | --- | --- | --- |
| Runtime | Node.js 24 LTS, `node:24-alpine` image | Current LTS, supported for years. | |
| Web framework | Express 5 | Your choice. v5 handles errors thrown in async route handlers, which removes a classic Express pitfall. | |
| Language | TypeScript in `strict` mode, built with `tsc` | Catches mistakes in dates and nullable fields early. Use `tsx` to run it in development with reload. | |
| Database access | **Drizzle ORM** + `drizzle-kit` for migrations, `pg` driver | You write the schema in TypeScript, and queries look like SQL, so you learn SQL rather than hide from it. `drizzle-kit generate` writes migration files you commit; `drizzle-kit studio` gives you a browser view of the data while developing (your stand-in for Django's admin). | Kysely (query builder only) or Prisma (more magic, heavier). |
| Input validation | **zod** | One schema validates each form or API body and gives you the TypeScript type for free. Never trust input, even from her phone. | |
| Pages | **Server-rendered templates (Eta or EJS) + HTMX** | Still the fastest route to a quick mobile UI: Express renders HTML, HTMX swaps parts of the page on tap. One codebase, one container, almost no frontend build. | A React or Svelte single-page app built with Vite. Teaches a modern frontend, but you'd build a JSON API plus a separate UI, about twice the work to reach the MVP. Good choice for phase 4 if you want it. |
| Logins | **Build it yourselves for the MVP** (see below) | Two users, password login: small enough to understand every line, and it's the most valuable security lesson in the project. | **Better Auth** (what SparkyFitness uses) when you want passkeys or TOTP in phase 4. |
| Security middleware | `helmet` (security headers, strict Content-Security-Policy), `express-rate-limit` on the login route | Cheap and important. | |
| Logging | `pino` | Structured logs; configure it to never log request bodies or cookies. | |
| Scheduled jobs (phase 3) | `node-cron` inside the app, or a second container from the same image running `node dist/jobs/import.js` on a timer | Start with node-cron; split it out if it gets bigger. | |
| Tests | **Vitest** for logic, `supertest` for routes | Write the cycle maths test-first; it's the part most likely to be subtly wrong. | |
| Charts | Chart.js, served from the app's own `public/` folder | No CDNs. | |
| Database | Postgres 18 | Same major version as SparkyFitness, so you only learn one set of backup and upgrade habits. | |

### Logins, done by hand

What to build, in order. Each is a few lines, and together they're what a framework would have done for you:

1. A `user` table with `email`, `password_hash`, `display_name`. Hash with **argon2id** (`argon2` package). Never store or log a plain password.
2. A `session` table (`id` = 32 random bytes as hex, `user_id`, `created_at`, `expires_at`, `last_seen_at`). On login, insert a row and set a cookie containing only the id: `HttpOnly`, `Secure`, `SameSite=Strict`, 30-day expiry. On logout or "sign out everywhere", delete the rows. (`express-session` with `connect-pg-simple` does the same thing if you'd rather use a library; doing it yourselves first is more instructive.)
3. A `requireUser` middleware that loads the session, rejects expired ones, and puts the user on `req`.
4. CSRF: `SameSite=Strict` cookies plus a check that the `Origin` header matches your app's URL on every POST, PUT and DELETE.
5. Rate-limit the login route (e.g. 5 attempts per 15 minutes) and turn sign-up off: create the two accounts with a small CLI script.
6. A `canView(viewer, owner, section)` function that reads `share_setting`, used by every route that returns her data. Test it.

### Project layout

```
src/
  server.ts            Express app, middleware, error handler
  db/schema.ts         Drizzle tables
  db/migrations/       generated by drizzle-kit, committed
  auth/                login, sessions, requireUser, canView
  cycles/              cycle + prediction logic (pure functions, heavily tested)
  routes/              today, calendar, cycles, export, settings
  views/               Eta/EJS templates and HTMX partials
  crypto/fields.ts     encrypt/decrypt for notes and journal
  jobs/                SparkyFitness import (phase 3)
public/                CSS, htmx.min.js, chart.js, manifest, service worker, icons
scripts/create-user.ts
Dockerfile
```

### Container

A multi-stage `Dockerfile`: stage one installs all dependencies and runs `tsc`; stage two copies only `dist/`, production dependencies and the migrations onto `node:24-alpine`, and runs as the built-in non-root `node` user. The start command runs migrations, then starts the server (`node dist/migrate.js && node dist/server.js`), so a new image updates the database on deploy, the same way SparkyFitness does.

A way to split the work: one of you takes schema, auth, cycle maths and the import job; the other takes the templates, HTMX and the PWA. Swap in the next phase so you both learn both halves.

## Data model

A hybrid design: **typed tables** for the things you calculate with (period days, mood scores), and **catalogue + log tables** for the open-ended lists she'll keep changing (symptoms, triggers, emotions). That way she can add "bloating" or "argument" from the app without anyone changing the database.

Every log table has `user_id`, `created_at`, `updated_at` and `entered_by` (so you can tell if you logged something on her behalf). Dates are stored as a plain `date` for "which day this belongs to", plus an optional `timestamptz` when the time matters. Set the app's time zone to `Europe/London`.

### Phase 1

| Table | Key columns | Notes |
| --- | --- | --- |
| `user` | `email`, `password_hash` (argon2id), `display_name` | Two accounts, created by a CLI script. |
| `session` | `id`, `user_id`, `expires_at`, `last_seen_at` | See "Logins, done by hand". |
| `share_setting` | `owner_id`, `viewer_id`, `can_see_calendar`, `can_see_symptoms`, `can_see_mood`, `can_see_journal` | She controls this. Defaults to nothing shared. |
| `period_day` | `user_id`, `date` (unique per user), `flow` (spotting / light / medium / heavy), `note` | One row per day with bleeding. |
| `symptom` | `id`, `user_id`, `name`, `category` (pain, digestive, skin, energy, other), `active`, `sort_order` | Her own list. Retire rather than delete, so old logs still make sense. |
| `symptom_log` | `user_id`, `date`, `symptom_id`, `severity` (1 to 3), `note` | |
| `day_note` | `user_id`, `date`, `text` | Short note for the day. |
| `medication` / `medication_log` | name, dose; `date`, `time`, `medication_id` | Optional in MVP, useful for painkillers. |

**Cycles are calculated, not stored.** A cycle starts on the first day with flow of light or heavier after a gap of at least, say, 10 days with no flow (spotting never starts a cycle). Make the gap a setting. A database view or a TypeScript function turns `period_day` into a list of cycles using `LAG()` over start dates. Storing cycles as rows means they drift out of sync every time she edits a day.

**Prediction:** average length of the last 6 cycles, shown as a window of plus or minus the standard deviation (at least ±2 days). If there are fewer than 3 cycles, say "not enough data yet" rather than guessing.

### Phase 2 additions

| Table | Key columns |
| --- | --- |
| `checkin` | `user_id`, `date`, `mood` (1 to 5), `energy`, `anxiety`, `irritability` (each 1 to 5, nullable), `sleep_hours`, `sleep_quality` |
| `emotion` / `checkin_emotion` | catalogue of emotion chips; link table |
| `trigger` / `trigger_log` | catalogue she maintains; `date`, `trigger_id`, optional `checkin_id`, `note` |
| `journal_entry` | `user_id`, `date`, `body_encrypted` |

### Phase 3 additions

| Table | Key columns |
| --- | --- |
| `diet_daily` | `user_id`, `date` (unique per user), `calories`, `protein_g`, `carbs_g`, `fat_g`, `fibre_g`, `sugar_g`, `source` ("sparkyfitness"), `imported_at` |
| `food_tag` / `diet_tag_log` | tags like caffeine or alcohol; `date`, `tag_id`, `amount`, `source` (import or manual) |
| `import_run` | `started_at`, `finished_at`, `days_imported`, `error` | So you can see the nightly job worked. |

The import uses "upsert by user and date", so re-running a day replaces it instead of adding a second row.

## Deployment into the existing setup

Follows the patterns from the SparkyFitness and own-apps plans.

- **App code** lives in its own private repo. GitHub Actions builds the image and pushes it to GHCR, tagged with the commit SHA (stage 2 of the own-apps plan). Until that's set up, `build:` from git on docker01 is fine.
- **Deploy config** lives in the homeserver repo at `docker/apps/health/compose.yaml`, with secrets in `docker/.env` on docker01 only (`HEALTH_DB_PASSWORD`, `HEALTH_SECRET_KEY`, `HEALTH_FIELD_KEY`, `HEALTH_SPARKY_API_KEY`, `TS_AUTHKEY_HEALTH`).
- **Containers** in one compose project:

| Container | Job |
| --- | --- |
| `health-db` | Postgres 18 (alpine). On an `internal: true` network only, no published port. |
| `health-app` | Your Node/Express image. Runs Drizzle migrations, then the server. |
| `health-ts` | Tailscale sidecar that puts the app on the tailnet with its own name and HTTPS certificate. |
| `health-db-backup` | Nightly `pg_dump`, then encrypted with `age` (see "Backups"). |

- **Data** in `/opt/appdata/health/{postgresql,tailscale}`, backups in `/srv/backups/health` (chmod 700), same layout as SparkyFitness.
- **Resources**: expect roughly 200 to 300 MB of RAM for app plus database at idle. Measure with `docker stats` after deploying.

### How it's reached: Tailscale only

Two ways to do this; the first is recommended.

**1. Tailscale sidecar with `tailscale serve` (recommended).** The `health-ts` container joins your tailnet as its own machine and serves the app on `https://<name>.<tailnet>.ts.net` with a real Let's Encrypt certificate. The app is simply not reachable from the LAN at all, and the phones don't need Caddy's root certificate installed. That matters because a PWA only installs properly over HTTPS the phone trusts, and installing a custom root certificate on an iPhone is fiddly.

- Pick a boring machine name like `diary` or `h`, not `period-tracker`. Certificate names are published in public certificate transparency logs, so the name (not the data) becomes visible to anyone who looks.
- Use Tailscale ACLs so only your two phones and your PC can reach that machine.
- Read Tailscale's current docs on running Tailscale in Docker and `TS_SERVE_CONFIG` when you build this; the settings change between releases.

**2. Caddy with an IP allowlist (alternative).** Add `health.home.arpa` to Caddy and allow only Tailscale addresses (`100.64.0.0/10`) with a `remote_ip` matcher, returning 403 to everyone else. This keeps your naming consistent, but the phones need Caddy's root certificate, and you must test that a device on home Wi-Fi without Tailscale is actually refused (the source address Caddy sees depends on how traffic reaches docker01).

Either way, set up her phone with Tailscale "always on", including at home.

### Monitoring

- Add a blackbox probe on a `/healthz` endpoint that returns only "ok".
- Alert if the newest backup file is more than 26 hours old.
- **Never put health values into Prometheus**: no metrics like "mood", no labels with symptom names. Prometheus is for "is the app up", not for her data. Grafana dashboards of her data (phase 2) should read Postgres through a read-only role that can only see the tables she agrees to, in a Grafana folder only her account can open. If that feels like too much exposure, keep charts inside the app instead.

## Privacy and security

### Who might see the data, and what stops them

| Risk | Protection |
| --- | --- |
| Someone on your home Wi-Fi or a guest | Tailscale-only access; app login on top. |
| A lost or borrowed phone | Phone screen lock; app sessions expire after 30 days and can be revoked; optional TOTP or passkey login. |
| Another container on docker01 being compromised | Postgres on an internal network with its own password; app container runs as a non-root user. |
| A backup copy leaking (USB drive, cloud) | Dumps encrypted with `age` before they touch disk; Backrest/restic encrypts again off-box. |
| Data in logs | Don't log request bodies; health data only ever sent by POST, never in URLs or query strings; `NODE_ENV=production` and an error handler that never sends stack traces to the browser. |
| Notifications on a lock screen | Generic reminder text only. |

### Encryption

- **In transit:** HTTPS everywhere, plus WireGuard via Tailscale underneath.
- **Free text (notes, journal):** encrypt these fields in the app with a key from `.env` (`HEALTH_FIELD_KEY`), using Node's built-in `crypto` with AES-256-GCM: a 32-byte key, a fresh random 12-byte IV for every value, and store IV + auth tag + ciphertext together in one column (prefixed with a key version, e.g. `v1:`, so you can rotate keys later). Don't invent anything beyond that, and test that a tampered value fails to decrypt. It protects against someone reading a stray database dump or a Proxmox VM backup; it doesn't protect against someone with root on docker01, and it's honest to say so. Structured data (dates, flow, scores) stays unencrypted so you can query and chart it.
- **Backups:** encrypt each nightly dump with `age` using a **public** key. The private key lives only in your password managers (both of yours), not on the server. A stolen backup is then useless, but a lost private key makes backups useless too, so test a restore.
- **Disk:** the Proxmox VM disk isn't encrypted today. Full-disk encryption on a headless box needs a passphrase at boot, so it's not worth it at this stage; the backup and field encryption above cover the realistic risks.
- **Proxmox backups** (`vzdump`) of docker01 contain the database too. Keep them on the same encrypted off-box path as everything else.

### Backups

1. 02:30 nightly: `pg_dump` piped straight into `age -r <public key>` → `/srv/backups/health/health-YYYY-MM-DD.sql.age`. Keep 14 daily, 8 weekly, 12 monthly.
2. Backrest copies `/srv/backups/health` to the USB SSD (still on the to-do list) and, later, off-site.
3. Once a month, or before every major upgrade: decrypt the latest dump on your PC and restore it into a throwaway Postgres container. Write the steps down in the repo as you do it the first time.

Also save `HEALTH_SECRET_KEY` and `HEALTH_FIELD_KEY` in your password managers. Lose the field key and the journal is gone for good.

## Quick logging on the phone

The test for every screen: can she log it one-handed, in under ten seconds, half asleep?

- **PWA:** add a web app manifest and a service worker, then "Add to Home Screen". It opens full-screen like an app, no app store needed. On iPhone it must be added from Safari.
- **Today screen first:** opens straight to today, no menus. Big flow buttons in one row, her top six symptoms as chips (tap once for mild, again for moderate, again for severe), a 1-to-5 mood row. Everything saves on tap (HTMX), no Save button.
- **Yesterday is one swipe or tap away**, because most people remember to log the next morning.
- **Defaults learned from her:** if she logged medium flow yesterday, pre-highlight it today.
- **Dark mode** and a quiet design; this gets opened at 2 a.m. with cramps.
- **Later:** offline queue, the one-tap shortcut and reminders from phase 4.

## Existing projects to learn from

Look at these for ideas and data models; none of them do the self-hosted, multi-device, cycle-plus-mood-plus-diet combination you're building.

- **drip** (bloodyhealth/drip on GitHub): open-source, privacy-focused cycle tracker built with React Native. Data stays on the phone. Supports the symptothermal method (temperature, cervical fluid), and its approach to predictions and "how sure are we" is worth reading before you write yours.
- **Mensinator**: a small open-source Android period tracker, local-only. Useful for a minimal feature set.
- **Periodical**: an older open-source Android period calendar. Simple prediction logic you can compare against.
- **The DRSP chart** (see phase 2): not software, but the best reference for which mood and symptom items are clinically meaningful day to day.

Read their licences before copying code. Ideas and data models are fair game.

## Suggested first three sessions together

1. Paper sketches of the Today screen, the list of what to log, and the sharing rules. Write the ground rules into the repo's README.
2. Set up the TypeScript + Express skeleton together (strict `tsconfig`, `tsx` for development, Vitest), add Drizzle with the `period_day` table, run the first migration against a local Postgres in Docker, and look at the data in `drizzle-kit studio`.
3. Write the cycle calculation and its tests together, using a few months of real or made-up dates. This is the heart of the app and a great first piece of real logic.
