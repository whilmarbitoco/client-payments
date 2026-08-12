# PayMe

Track what was agreed, what was paid, what remains, what was delivered, and what happened
throughout a project — then share a read-only summary with the client.

Built for freelancers, contractors, and small service businesses. Currency is PHP (₱); all amounts
are stored as integer centavos.

## Stack

SvelteKit 2 · Svelte 5 · TypeScript · PostgreSQL 17 · Drizzle ORM · Zod · Tailwind CSS v4 ·
Better Auth · S3-compatible object storage (MinIO in development).

## Getting started

```sh
npm install
cp .env.example .env      # then fill in BETTER_AUTH_SECRET and Google OAuth values
npm run db:start          # Postgres + MinIO via Docker
npm run db:migrate        # apply migrations
npm run db:seed           # optional demo data
npm run dev
```

The seed creates a demo account: `demo@example.com` / `password123`.

### Environment

| Variable                                    | Purpose                                                         |
| ------------------------------------------- | --------------------------------------------------------------- |
| `DATABASE_URL`                              | PostgreSQL connection string                                    |
| `ORIGIN`                                    | Application origin, used by Better Auth                         |
| `PUBLIC_ORIGIN`                             | Origin used to build public share links; falls back to `ORIGIN` |
| `APP_TIMEZONE`                              | IANA timezone for "today" in delivery and payment dates         |
| `BETTER_AUTH_SECRET`                        | Session secret — 32+ random characters in production            |
| `S3_ENDPOINT` / `S3_REGION` / `S3_BUCKET`   | Object storage for payment proofs and project files             |
| `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` | Object storage credentials                                      |

## Scripts

| Command               | What it does                             |
| --------------------- | ---------------------------------------- |
| `npm run dev`         | Development server                       |
| `npm run build`       | Production build                         |
| `npm run preview`     | Preview the production build             |
| `npm run check`       | Svelte and TypeScript checks             |
| `npm run lint`        | Prettier check                           |
| `npm run format`      | Prettier write                           |
| `npm run test`        | Unit tests (Vitest)                      |
| `npm run db:start`    | Start Postgres and MinIO                 |
| `npm run db:generate` | Generate a migration from schema changes |
| `npm run db:migrate`  | Apply migrations                         |
| `npm run db:seed`     | Seed demo data                           |
| `npm run db:studio`   | Drizzle Studio                           |

## How it is put together

```
src/
├── lib/
│   ├── components/      UI primitives (Modal, Badge, FinancialSummary, forms…)
│   ├── finance.ts       Pure financial calculations
│   ├── server/          Business logic: projects, payments, milestones, files, sharing
│   │   └── db/          Drizzle schema and client
│   ├── validation/      Zod schemas for every form
│   └── utils/           Money, dates, labels, form enhancement
└── routes/
    ├── (app)/           Authenticated workspace
    ├── (auth)/          Sign in and sign up
    └── p/[token]/       Public, read-only client page
```

Principles the code sticks to:

- **Derived, never stored.** Totals, payment status, delivery status, progress, and schedule status
  are recalculated from the underlying records on every read. The browser never supplies a total.
- **Money is exact.** Integer centavos throughout; percentages are basis points.
- **Ownership is always an explicit join.** Projects are reachable only through their client, so
  every mutation resolves the owning project for the signed-in user first.
- **Public means opted in.** Sharing is off by default, tokens are 144-bit random values, and a
  payment or file appears on the public page only when it is explicitly marked visible.
- **History survives.** Payments are voided rather than deleted, schedule entries are cancelled, and
  projects with recorded payments cannot be deleted.

## Interface

The design is a ledger: warm paper, hairline rules, and every figure — pesos, dates, reference
numbers — set in tabular monospace so columns align and can be compared at a glance. Colour carries
meaning rather than decoration: green is money received, sienna is money owed, ochre needs
attention. The financial summary follows accounting convention, with a rule closing the cost column
and a double rule under the balance due.

Creation and editing happen in modals built on the native `<dialog>` element; the underlying routes
still exist and work without JavaScript. Project creation keeps its own page — it composes pricing
items, adjustments, milestones, and a payment schedule in one pass, and needs the room.

## Deploying to Dokploy

The app builds to a plain Node server (`@sveltejs/adapter-node`) and ships as a
container. It listens on **port 3000** — that is the value to put in Dokploy's
port field.

### Option A — Docker Compose

1. In Dokploy, create a **Compose** service — not an Application. An Application
   builds a Dockerfile, and pointing it at a compose file fails with
   `unknown instruction: services:`.
2. Point it at this repository, compose path `./docker-compose.dokploy.yml`.
3. Paste this into the service's Environment tab, replacing the secret, the
   password, and the domain:

   ```sh
   BETTER_AUTH_SECRET=replace-with-32-plus-random-characters
   POSTGRES_PASSWORD=replace-with-a-strong-password
   S3_ACCESS_KEY_ID=minioadmin
   S3_SECRET_ACCESS_KEY=minioadmin
   ORIGIN=https://payments.example.com
   ```

   `BETTER_AUTH_SECRET` signs session cookies, and `POSTGRES_PASSWORD` is what
   `DATABASE_URL` is built from. The S3 values are MinIO's defaults and are fine
   as-is: MinIO runs on the compose file's private network and publishes no host
   port, so it is not reachable from outside the stack.

4. Attach your domain to the `app` service on port **3000**.
5. Deploy. Migrations run as the container starts.

The compose file brings up the app, Postgres, and MinIO together. Everything
other than those five has a default — `POSTGRES_USER`, `POSTGRES_DB`,
`S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `APP_TIMEZONE` — and only needs setting
to override it.

The five required variables are declared with Compose's `:?` syntax, so a
missing one fails the deploy with a named error rather than quietly starting the
database with an empty password.

Generate a secret with:

```sh
node -e "console.log(require('crypto').randomBytes(36).toString('base64url'))"
```

### Option B — Application with a managed database

1. Create an **Application** in Dokploy pointing at this repository.
2. Build type: **Dockerfile**. Port: **3000**.
3. Create a **Postgres** database in Dokploy and copy its connection string.
4. Set the environment variables below in the application's Environment tab.
5. Deploy. Migrations run automatically as the container starts.

### Environment variables (Option B only)

| Variable                                   | Notes                                                            |
| ------------------------------------------ | ---------------------------------------------------------------- |
| `DATABASE_URL`                             | Postgres connection string                                       |
| `ORIGIN`                                   | The public URL, e.g. `https://payments.example.com` — see below  |
| `BETTER_AUTH_SECRET`                       | 32+ random characters                                            |
| `S3_ENDPOINT`, `S3_BUCKET`, `S3_REGION`    | Object storage for payment proofs and files                      |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Object storage credentials                                       |
| `PUBLIC_ORIGIN`                            | Optional; defaults to `ORIGIN`. Used to build public share links |
| `APP_TIMEZONE`                             | Optional; defaults to `Asia/Manila`                              |
| `RUN_MIGRATIONS`                           | Optional; set `false` to skip migrations on boot                 |

**`ORIGIN` matters.** The whole app runs on form actions, and SvelteKit rejects
a POST whose origin it cannot verify. The image already sets
`PROTOCOL_HEADER`/`HOST_HEADER` so the origin can be reconstructed from
Dokploy's reverse proxy, but setting `ORIGIN` explicitly is the reliable route.

The image also raises `BODY_SIZE_LIMIT` to 12 MB, because adapter-node defaults
to 512 kB — smaller than the 10 MB uploads the app itself permits.

### Troubleshooting a deploy

**`unknown instruction: services:`** — the service was created as an Application
rather than a Compose service, so Dokploy is feeding the compose file to the
Dockerfile builder. Recreate it as a Compose service.

**`password authentication failed for user ...`** — Postgres writes the password
into its data directory the first time it starts and ignores `POSTGRES_PASSWORD`
from then on, so changing the variable on an existing stack has no effect. The
volume name in `docker-compose.dokploy.yml` is versioned (`pgdata-v2`) for
exactly this reason: bump the suffix and redeploy to start from an empty data
directory with the current password. The old volume is left behind and can be
removed once the new one is working.

To keep the existing data instead, set the stored password to match:

```sql
ALTER USER payments WITH PASSWORD 'the value of POSTGRES_PASSWORD';
```

**Form submissions rejected as cross-site** — `ORIGIN` does not match the URL the
browser used. It must be the exact public origin, scheme included.

**Uploads failing on large files** — the image raises `BODY_SIZE_LIMIT` to 12 MB;
if a proxy in front of Dokploy imposes its own smaller limit, raise that too.

### Local verification of the production image

```sh
docker build -t client-payments .
docker run --rm -p 3000:3000   -e DATABASE_URL=... -e ORIGIN=http://localhost:3000 -e BETTER_AUTH_SECRET=...   client-payments
```

`GET /healthz` returns 200 when the app can reach the database, 503 when it
cannot; the container uses it as its Docker health check.

## Tests

```sh
npm run test
```

Covers the financial engine (items, percentage and fixed adjustments, partial and full payments,
overpayment, refunds), delivery status across every date relationship, payment-schedule allocation,
public serialization and share-token access rules, form validation, and upload guards.

## Google OAuth

To enable Google sign-in:

1. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `.env`.
2. Keep `ORIGIN` aligned with the current environment.
3. Register these redirect URIs in Google Cloud:
   - `http://localhost:5173/api/auth/callback/google`
   - `https://payme.whilmarbitoco.qzz.io/api/auth/callback/google`
4. Restart the app and use `Continue with Google` on `/login` or `/signup`.
