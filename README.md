# CampusOS

CampusOS is a full-stack academic productivity platform for university students.
The repository is an npm workspace with separate frontend and API applications.

## Project layout

- `apps/web`: React application, Vite configuration, and Tailwind styles.
- `apps/api`: Express server, environment configuration, PostgreSQL pool,
  authentication, and ownership-scoped academic resource routes.
- `database/migrations`: versioned PostgreSQL schema changes.
- `packages/contracts` (to be added when API contracts are shared): request and
  response schemas used by both applications.

The web app and API are separate workspaces, so their dependencies and build
outputs remain isolated. The API uses a bounded PostgreSQL connection pool and
per-account ownership for private academic data.

The authenticated frontend includes Dashboard, My Courses, Planner (assignments,
weekly timetable, and academic dates), Academic Record, Study Notes, Student
Profile, and Settings. Courses, assignments, timetable entries, notes, calendar
events, grades, terms, profile details, and preferences use the PostgreSQL API.
The dashboard calculates its summaries from the signed-in account's saved
resources; it does not seed demonstration data.
The mobile navigation is a separate five-destination Home, Courses, Planner,
Notes, and Profile dock. On desktop, the sidebar can be collapsed.

Passwords are hashed with Node.js scrypt. Sessions use random, opaque
HttpOnly/SameSite cookies; only a SHA-256 token hash is stored in PostgreSQL.
Mutating API requests reject cross-site origins. No credentials or session
tokens are stored in frontend JavaScript or local storage.

Academic Record lets each student configure their institution's grade labels
and points. CGPA is weighted by recorded course credits and is not calculated
until the student adds a grading scale and course results. Profile photos and
student-ID documents are stored locally under `PRIVATE_STORAGE_DIR` (default
`.private-storage/`, outside the frontend's public directory) and in production
in a private Supabase Storage bucket. Both are served only by authenticated
owner-scoped endpoints, limited to 10 MB, and not treated as verified identity
documents. Campus search uses the OpenStreetMap Nominatim service; students
choose a campus by name and CampusOS does not request device location.
Map/search results include OpenStreetMap attribution.

The public profile is disabled by default and exposes only the fields listed in
the profile visibility controls. Help requests and feedback are stored
privately in the student's account; this repository does not include a
support-staff inbox or delivery service, so saving a request does not deliver
it to a support team. Reminder settings control the in-app reminder panel only;
push and email notifications are not configured.

## Requirements

- Node.js 22.12 or newer and npm 10.9 or newer
- Docker Desktop for the included local PostgreSQL service, or a separately
  installed PostgreSQL server

## Local development

1. Copy `.env.example` to `.env` and replace the local development password.
   Keep `.env` out of version control.
2. Keep `APP_ORIGIN` set to the exact browser-facing Vite origin
   (`http://127.0.0.1:5173` by default), then start PostgreSQL with
   `docker compose up -d database`, or configure
   `DATABASE_URL` to point to your PostgreSQL instance.
3. Apply the versioned schema migrations in order:
   Apply each migration in numeric order:
   `docker compose exec -T database psql -U campusos -d campusos_dev -v ON_ERROR_STOP=1 -f /migrations/001_academic_planner.sql`
   `docker compose exec -T database psql -U campusos -d campusos_dev -v ON_ERROR_STOP=1 -f /migrations/002_accounts_and_planner_resources.sql`
   `docker compose exec -T database psql -U campusos -d campusos_dev -v ON_ERROR_STOP=1 -f /migrations/003_student_academic_tools.sql`
   `docker compose exec -T database psql -U campusos -d campusos_dev -v ON_ERROR_STOP=1 -f /migrations/004_timetable_lecturers.sql`
4. Install workspace dependencies with `npm install`.
5. In one terminal, start the API with `npm run dev:api`.
6. In another terminal, start the frontend with `npm run dev:web`.
7. Visit the Vite URL printed in the frontend terminal. The Vite development
   server proxies `/api` requests to the API on port 3000.

For a native PostgreSQL installation, create the `campusos_dev` database and
`campusos` role first, then apply the schema with
`psql -h 127.0.0.1 -U campusos -d campusos_dev -v ON_ERROR_STOP=1 -f database/migrations/001_academic_planner.sql`
and repeat for migrations `002_accounts_and_planner_resources.sql`,
`003_student_academic_tools.sql`, and `004_timetable_lecturers.sql` in that
order.

Register an account in the web app, then sign in. The API exposes
`GET /api/health` for process liveness and `GET /api/ready` for PostgreSQL
readiness. Readiness runs a real database query. The API provides authenticated
registration, login, logout and current-profile endpoints, plus
owner-scoped CRUD for courses, assignments, timetable entries, study notes,
calendar events, academic terms/results, grade scales, student profile, user
preferences, private documents, and feedback records. The API also supports
password changes, active-session revocation, public profiles when explicitly
enabled, and campus-name search. The login endpoint applies a per-account/IP
attempt window. New accounts start with no sample rows.

Migration 002 preserves any records created before accounts existed, but leaves
their `user_id` unset. Those legacy rows are deliberately not exposed to any
new account; assign ownership through an explicit, reviewed migration if those
records need to be retained.

The Docker Compose service is for local development. The zero-budget
production configuration is described below. Review the migration/backfill plan
and run the complete integration and access-control suite against PostgreSQL
before launch.

## Zero-budget deployment

The deployment uses **Render Free** for one Node web service that serves both
the production Vite build and Express API, plus **Supabase Free** for PostgreSQL
and private object storage. Keeping the frontend and API on one origin
preserves the current secure HttpOnly session-cookie and CSRF-origin checks.
The [Render Blueprint](./render.yaml) creates only a Free web service; it does
not create a database, persistent disk, or paid resource.

### Free-tier comparison

- **[Render Free](https://render.com/docs/free)** is the least invasive backend
  option because it runs this existing Express application. It sleeps after
  15 minutes without traffic and
  can take about a minute to wake; the workspace has 750 active free instance
  hours monthly and 5 GB of included outbound bandwidth. Its filesystem is
  ephemeral, so it cannot store uploads. Render Free Postgres is not selected:
  it expires after 30 days and has no backups. Render warns that free services
  are not suitable for production and may suspend instances for unusually high
  external database/storage traffic.
- **[Supabase Free](https://supabase.com/pricing)** provides PostgreSQL (500
  MB), file storage (1 GB), and included egress (5 GB). Free projects can pause
  after a week without activity and do not include downloadable database
  backups. This keeps the current PostgreSQL schema and supplies persistent
  private file storage within the stated quotas.
- **[Cloudflare Pages](https://developers.cloudflare.com/pages/platform/limits/)**
  is a strong free static frontend host (500 builds per month), and
  **[Workers Free](https://developers.cloudflare.com/workers/platform/pricing/)**
  includes 100,000 requests per day. However, the
  Worker runtime is not the current long-running Express server; adapting it
  would add a backend migration and cross-origin cookie/CORS complexity if the
  API remains on Render. Cloudflare D1 is SQLite rather than this app's required
  PostgreSQL. **[Cloudflare R2](https://developers.cloudflare.com/r2/pricing/)**
  includes 10 GB-month and free egress, but requires a separate object-storage
  integration and does not replace PostgreSQL.
- **[Vercel Hobby](https://vercel.com/docs/plans/hobby)** includes static
  hosting and serverless functions (up to
  1,000,000 function invocations monthly), but would require a serverless
  Express adapter and still needs an external PostgreSQL/storage provider.

These are free-tier limits, not uptime or data-retention guarantees. Render
documents its free services as unsuitable for production; Supabase Free has no
downloadable backups. Do not treat this zero-cost setup as an institutional
system of record or store identity documents unless these availability,
privacy, and recovery limitations are acceptable. Monitor quotas and export
important data regularly. No provider is configured by these files alone.

### Manual setup (no services are created automatically)

1. In Supabase, create a Free project in Frankfurt (or the closest available
   region) and choose a database password. Keep the password private. Create a
   **private** Storage bucket named
   `campusos-private-documents`, restrict allowed MIME types to JPEG, PNG, WebP,
   and PDF, and set the maximum file size to 10 MB.
2. In the Supabase **Connect** dialog, copy the **Session pooler** PostgreSQL
   connection string (IPv4-compatible for Render). Replace its password with
   your database password, URL-encoding reserved characters. Do not use the
   direct database endpoint unless your Render service has IPv6 connectivity.
3. Push the deployment changes to the GitHub repository. In Render, authorize
   GitHub and create a Blueprint from `wizy235-pixel/campus-os` and the branch
   containing `render.yaml`. The Blueprint declares only `plan: free`; inspect
   the resource summary and do not add a payment method, paid plan, or disk.
   If your Render account already has a payment method, remove it before
   deploying; quota exhaustion should stop/suspend service rather than incur
   charges.
4. In Render, set the requested `DATABASE_URL`, `SUPABASE_URL`, and
   `SUPABASE_SECRET_KEY` environment values. Use the Supabase project URL
   and a server-only secret key (`sb_secret_...`). Never put that key in Vite
   variables, frontend code, or Git. Enter these values when the Blueprint
   prompts for them, or set them in the Render service environment before its
   first deploy. Keep the default bucket name unless you created a differently
   named private bucket.
5. Render builds the frontend and API, then runs `npm run migrate` on service
   startup. The versioned migrations are applied once with checksums. The
   runner refuses to bootstrap a database that already has tables without
   CampusOS migration history; plan an explicit adoption before reusing one.
6. When the deployment is healthy, open the service URL shown by Render and
   verify `/api/ready` returns `{"status":"ready"}`. Test account registration,
   login, course/academic-record CRUD, and private document upload/download.

Render provides `PORT` and `RENDER_EXTERNAL_URL`; production binds to
`0.0.0.0`, enables secure session cookies and proxy-aware client IP handling,
and uses the Render URL for origin validation. Supabase credentials stay in
Render's environment-secret settings. Uploaded files remain in a private
Supabase bucket; the API still authenticates the user, checks ownership in
PostgreSQL, and never exposes the secret key to the browser.

The new Supabase database starts empty; local accounts and uploads are not
copied. Neither provider services nor a public deployment have been created.

## Checks

- `npm run typecheck` checks the TypeScript workspaces.
- `npm run build` builds the frontend and compiles the API.
- `npm test --workspace @campus-os/api` tests password hashing and session token
  handling.
- `npm run test:integration --workspace @campus-os/api` runs migrations and
  authenticated API CRUD/access-control, weighted GPA, settings, password,
  session, and private-document tests against a local PostgreSQL
  database named `campusos_integration_test`. Set `DATABASE_URL` to that
  database first; the suite resets its `public` schema and removes test data
  afterward. Never point it at a development or production database.

