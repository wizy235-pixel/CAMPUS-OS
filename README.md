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
student-ID documents are stored under `PRIVATE_STORAGE_DIR` (default
`.private-storage/`, outside the frontend's public directory), served only by
authenticated owner-scoped endpoints, limited to 10 MB, and not treated as
verified identity documents. Campus search uses the OpenStreetMap Nominatim
service; students choose a campus by name and CampusOS does not request device
location. Map/search results include OpenStreetMap attribution.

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

The included service is for local development. Before public deployment, add
operational controls such as HTTPS and a trusted proxy/session policy, review
the database migration/backfill plan, and run the complete integration and
access-control suite against PostgreSQL. Set `APP_ORIGIN` to the public
browser-facing application origin when requests pass through a reverse proxy.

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

