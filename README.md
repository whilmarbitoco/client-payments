# Client & Project Payment Tracker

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
cp .env.example .env      # then fill in BETTER_AUTH_SECRET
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

## Tests

```sh
npm run test
```

Covers the financial engine (items, percentage and fixed adjustments, partial and full payments,
overpayment, refunds), delivery status across every date relationship, payment-schedule allocation,
public serialization and share-token access rules, form validation, and upload guards.
