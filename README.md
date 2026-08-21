# Shop Management System — Mobile Accessories POS

A real, database-backed shop management app: authentication, product/inventory
management, POS with per-line-item pricing, purchases, expenses, four-way
payment ledgers (Cash / JazzCash / EasyPaisa / Bank), returns, customers,
suppliers, and reports — built on Next.js 14, Prisma, and NextAuth.

## What's implemented right now

- **Auth**: email/password login, Admin vs Staff roles, protected routes
- **Products**: CRUD, search, barcode field, low-stock flag, soft delete
- **Inventory**: stock auto-adjusts on every purchase/sale/return, with a
  full `StockMovement` history table
- **POS**: search-and-add cart, per-line editable selling price (never
  overwrites the original, so price history is preserved), discount,
  5 payment methods including Credit
- **Purchases**: increases stock, tracks paid/remaining, updates supplier ledger
- **Expenses**: 9 categories, deducts from the chosen payment account automatically
- **Ledgers**: Cash/JazzCash/EasyPaisa/Bank, each a real running balance built
  from signed transaction rows — never a number typed in by hand
- **Returns**: restocks resalable items, refunds through the chosen account
- **Customers & Suppliers**: credit/payable tracking
- **Reports**: date-range summary, top/least-selling products, per-product
  full price-history and profit report
- **Dashboard**: all the cards from the spec, 14-day sales/profit chart,
  payment breakdown, period filters
- **Audit log**: product create/edit/delete are recorded (extend the same
  pattern to sales/purchases as you add void/edit features)
- **Seed data**: 20 products, 5 suppliers, 5 customers, 20 sales at varying
  prices, 10 expenses, all in PKR

The profit/ledger math was written and hand-checked against the exact
scenarios in your spec (sell 3 @ Rs.500 cash → stock -3, profit Rs.750,
cash +Rs.1500; JazzCash expense → JazzCash balance and net profit both
drop by that amount, etc.) — see `src/lib/calculations.ts`.

- **Invoice/Receipt**: printable page at `/invoice/[saleId]`, styled for
  both thermal and A4 (browser print → save-as-PDF covers the "download PDF"
  requirement without a separate PDF library)
- **Sale voiding**: Admin-only; never deletes the record — restores stock,
  reverses the ledger with an offsetting entry, and marks the sale VOIDED,
  per the spec's audit-trail requirement (§32)
- **Returns**: full UI — look up a sale by invoice, pick items/quantities,
  mark resalable or not, refund through any account
- **CSV export**: Sales, Products, Purchases, and Expenses each have an
  Export CSV button that streams a real file from the database

## What's not built yet

Barcode *scanning* (camera/hardware input — the search field already accepts
a barcode typed or scanned as text), a global cross-entity search bar
(product/invoice/customer/supplier in one box — right now each section
has its own search), wholesale-price quick-toggle in the POS UI, and a
database backup/restore script. These are straightforward additions on
top of the existing API and schema — ask and I'll build any of them next.

## Running locally

Requires Node.js 18+.

```bash
cd shop-pos
npm install
cp .env.example .env
# .env already defaults to a local SQLite file — no database server needed
npx prisma db push
npm run db:seed
npm run dev
```

Open http://localhost:3000 — you'll be redirected to `/login`.

**Demo logins** (created by the seed script):
- Admin: `admin@shop.pk` / `admin123`
- Staff: `staff@shop.pk` / `staff123`

## Switching to PostgreSQL for production

1. In `prisma/schema.prisma`, change:
   ```prisma
   datasource db {
     provider = "postgresql"
     url      = env("DATABASE_URL")
   }
   ```
2. Set `DATABASE_URL` to your Postgres connection string, e.g.
   `postgresql://user:password@host:5432/shop_pos?schema=public`
3. Run `npx prisma db push` (or `npx prisma migrate deploy` once you've
   generated a migration with `npx prisma migrate dev` locally against Postgres).
4. Re-run `npm run db:seed` if you want demo data in the new database.

Nothing else in the codebase is SQLite-specific.

## Deploying

### Vercel
1. Push this repo to GitHub.
2. Import it in Vercel.
3. Add a Postgres database (Vercel Postgres, Neon, or Supabase all work) and
   set `DATABASE_URL` in Vercel's environment variables.
4. Set `NEXTAUTH_SECRET` (generate with `openssl rand -base64 32`) and
   `NEXTAUTH_URL` to your deployed URL.
5. Add a build step to run `npx prisma migrate deploy` (Vercel's build
   command can be `npx prisma generate && npx prisma migrate deploy && next build`).

### Replit
1. Import the repo.
2. Add a Postgres database from Replit's Database pane (or use Neon/Supabase
   and paste the URL into Replit Secrets as `DATABASE_URL`).
3. Set `NEXTAUTH_SECRET` and `NEXTAUTH_URL` in Secrets.
4. Run `npm install && npx prisma db push && npm run db:seed && npm run dev`.

No API keys, passwords, or credentials are hard-coded anywhere in the
codebase — everything sensitive comes from environment variables, per
`.env.example`.

## Project structure

```
prisma/schema.prisma      full data model (18 tables)
prisma/seed.ts             demo data generator
src/lib/calculations.ts    the accounting engine — sales, purchases,
                            expenses, returns, ledger balances
src/lib/auth.ts             NextAuth config + requireUser() guard
src/app/api/*                REST endpoints, one folder per resource
src/app/(app)/*              authenticated pages (dashboard, POS, etc.)
src/app/login                 sign-in page
```

## Testing the accounting rules yourself

After seeding, go to POS, sell 3 units of any product at its retail price
via Cash, then check the Dashboard — Cash balance should move by exactly
that sale's total, and Sales/Profit cards should reflect it immediately.
Add a JazzCash expense and confirm the JazzCash ledger page shows the
matching negative entry. This is exactly how section 37 of your spec
described verifying it, and it holds because every one of these actions
goes through the single `calculations.ts` engine inside a database
transaction — nothing is calculated twice in two different places.
