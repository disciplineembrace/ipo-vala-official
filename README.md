# IPO VALA OFFICIAL — Research Before You Invest

Evidence-based Indian IPO intelligence platform for NSE/BSE Mainboard & SME
IPOs. Gujarati + English. Navy / white / black / red design.

**This is a research platform, NOT a SEBI-registered investment adviser.
Nothing here is investment advice and nothing guarantees returns.**

## What is inside

| Piece | Where | Notes |
|---|---|---|
| Website (Next.js 16 + TS + Tailwind 4) | `src/` | 14 pages, mobile-friendly, Gujarati/English toggle |
| Listing AI engine (TS) | `src/lib/engines/listing-ai.ts` | transparent weighted model, pre-listing data only |
| Fundamental AI engine (TS) | `src/lib/engines/fundamental-ai.ts` | fixed 100-point score, red flags, APPLY/CONSIDER/AVOID |
| Accuracy engine | `src/lib/engines/accuracy.ts` | directional accuracy, precision/recall, MAE, RMSE, Brier, calibration |
| Python reference engines (FastAPI) | `python-engine/` | numerically identical mirror, 10 parity tests |
| Database (Prisma 7) | `prisma/` + `db/custom.db` | SQLite locally; Neon PostgreSQL in production |
| Seed data | `prisma/seed.ts` | real researched IPOs (sourced + dated) + DEMO rows labelled `DEMO` |
| Dataset (versioned JSON) | `data/` | exported snapshot of every table — the repository carries the data itself, inspectable and diffable |

## The dataset in `data/`

The researched dataset is committed to the repository as JSON (`ipos.json`,
`evidence-items.json`, `predictions.json`, `outcomes.json`, `scorecards.json`,
`financials.json`, `gmp-records.json`, `subscription-records.json`,
`model-versions.json`, `market-snapshots.json` + `manifest.json` with counts
and provenance). Sources and verification labels
(`VERIFIED` / `PARTIALLY_VERIFIED` / `UNVERIFIED` / `DATA_UNAVAILABLE`) are
stored row-by-row in `evidence-items.json`; GMP rows are `UNOFFICIAL` by
definition; `isDemo: true` rows are synthetic.

- `npm run data:export` — database → `data/*.json` (run after reseeds/updates)
- `npm run data:import` — `data/*.json` → any target database (SQLite or
  `DATABASE_URL="postgresql://…" npm run data:import` for Neon/Supabase).
  Replaces all rows, ids preserved, Postgres sequences re-synced.

Either `npm run seed` (recomputes predictions via the engines) or
`npm run data:import` (exact snapshot restore) fills a fresh database.

## Pages

Home · IPO Calendar · Mainboard · SME · GMP · Subscription · IPO Analysis ·
Listing AI · Fundamental AI · Allotment · Listing Tracker · Historical
Database · Accuracy Dashboard · Admin Panel.

## Run locally

```bash
npm install
cp .env.example .env          # defaults work for the sandbox SQLite DB
npx prisma db push            # create schema
npx tsx prisma/seed.ts        # seed researched + demo data
npm run dev                   # http://localhost:3000
```

Production build:

```bash
npm run build && npm run start
```

Python engines:

```bash
cd python-engine
pip install -r requirements.txt
python tests/test_engines.py  # 10/10 parity tests must pass
uvicorn app:app --port 8000   # docs at /docs
```

## Admin panel

`/admin` is disabled until `ADMIN_TOKEN` is set in the server environment
(never hard-coded, never committed). Every admin action is logged to the
`AdminAction` table. Generate a token with `openssl rand -hex 32`.

## Data rules (enforced in code)

1. Sources: SEBI, NSE, BSE, RHP/DRHP filings, annual reports, dated tracker
   reports. Every evidence row stores source + date + status
   (`VERIFIED` / `PARTIALLY_VERIFIED` / `UNVERIFIED` / `DATA_UNAVAILABLE`).
2. GMP is **unofficial by definition** — always labelled, never a verified
   input, never stored without a named source.
3. Missing data is shown as missing — never estimated or invented.
4. Predictions are stored **before** listing with an inputs snapshot
   (no leakage); outcomes are recorded separately at 30/90/180/365 days.
5. The long-term model stays deactivated until ≥ 30 verified horizon
   outcomes exist.
6. Demo/synthetic rows are permanently labelled `DEMO` and excluded from
   accuracy metrics by default.

## Deploying (GitHub + Neon + Vercel)

> Security: never paste passwords into chat, commits or tickets. Use your
> account's own tooling / secrets manager. If any credential was ever shared
> in plain text, rotate it first.

The repo ships with a dual-database setup: **SQLite locally** (sandbox /
`npm run dev`) and **PostgreSQL on Vercel**. `src/lib/prisma.ts` and
`prisma/seed.ts` pick the driver adapter automatically from the
`DATABASE_URL` protocol (`postgres://…` → `@prisma/adapter-pg`, `file:…` →
better-sqlite3). `prisma/schema.postgres.prisma` is derived from
`prisma/schema.prisma` by `scripts/make-pg-schema.mjs` — edit the sqlite
schema only, the Postgres copy is regenerated on every `db:pg:*` command and
on every Vercel build (`npm run vercel-build`).

### One-time setup

1. **Neon** (or Supabase) — create the project, copy the pooled connection
   string (`postgresql://…?sslmode=require`).
2. **Push schema + data into Neon** (from your machine, with the
   connection string in `.env` or inline — never commit it):
   ```bash
   DATABASE_URL="postgresql://…" npm run db:pg:push      # create tables
   DATABASE_URL="postgresql://…" npm run db:pg:seed      # engine-computed seed
   # — or restore the committed snapshot exactly:
   DATABASE_URL="postgresql://…" npm run data:import
   ```
3. **GitHub** — push this repo:
   ```bash
   git remote add origin git@github.com:<you>/ipo-vala-official.git
   git push -u origin main
   ```
   `.env` and `db/` are git-ignored; `.env.example` documents the variables.
4. **Vercel** — "Add New… → Project → Import" the GitHub repo. Vercel runs
   `npm run vercel-build` (regenerates the postgres-flavoured Prisma client,
   then `next build`). Set Environment Variables:
   - `DATABASE_URL` = Neon pooled connection string (`…?sslmode=require`)
   - `ADMIN_TOKEN` = generated hex token (`openssl rand -hex 32`)
5. Deploy. Pages prerender at build time, so Neon must already contain the
   schema + seed (step 2) before the first deploy.
6. The Python engine can run on any Python host (Fly.io / Railway / a VPS) —
   it is stateless and has no database dependency.

### Useful commands

| Command | What it does |
|---|---|
| `npm run db:push` | push schema to local SQLite |
| `npm run seed` | seed local SQLite |
| `npm run db:pg:generate` | derive postgres schema + regenerate client |
| `npm run db:pg:push` | push schema to Neon/Supabase |
| `npm run db:pg:seed` | seed Neon/Supabase |
| `npm run data:export` | database → versioned JSON in `data/` |
| `npm run data:import` | `data/*.json` → any database (exact restore) |
| `npm run vercel-build` | exactly what Vercel runs |

## API surface

`/api/ipos`, `/api/ipos/[slug]`, `/api/listing-ai` (GET+POST calculator),
`/api/fundamental-ai` (GET+POST calculator), `/api/gmp`, `/api/subscription`,
`/api/allotment`, `/api/tracker`, `/api/accuracy`, `/api/admin` (token).
