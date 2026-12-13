# RAQAMI — Digital Banking & Payments Platform

A full-stack Pakistani digital banking application. Next.js App Router frontend, REST API,
Prisma data layer, double-entry ledger, JWT sessions with refresh-token rotation, cards,
transfers, bill payments, an admin console, and an AI assistant on every page.

> **Demo only.** RAQAMI is not a licensed bank. No real money moves. No live Visa or
> Mastercard is issued and card data is masked demo data. Bank and biller rails that are
> not authorised sandbox integrations are labelled **Simulated** in the interface.

---

## 1. Features

- **Landing page**: hero, animated debit card, services, security, AI preview, FAQ, footer.
- **Opening screen**: RAQAMI wordmark in the centre of two rotating RAQAMI text rings, shown
  once per browser, with a dismiss by tap, swipe up or keyboard.
- **Auth**: register, sign in, sign out, 2FA challenge, forgot/reset password, email
  verification OTP, refresh-token rotation with reuse detection, session and device
  revocation, account freeze request.
- **Dashboard**: balance, account number and IBAN, cards, cash-flow chart, category split,
  quick actions, recent transactions, notifications.
- **Transfers**: RAQAMI wallet, 19 Pakistani banks and 2 mobile wallets, beneficiaries, fees,
  transaction PIN, one-time code above PKR 50,000, idempotency keys, receipts, atomic
  balance updates.
- **Cards**: apply (virtual or physical), 3D flip, freeze/unfreeze, block, replace, limits,
  permission switches, card transactions, application timeline.
- **Bills**: electricity, gas, water, internet, mobile top-up and government payments.
- **Ledger**: chart of accounts, per-wallet liability accounts, balanced journal entries,
  trial balance, audit log.
- **Admin console**: customers, KYC review, card approvals, transaction monitoring, failed
  payments, service status, operations, reconciliation, risk flags, refunds, audit trail.
- **Statements**: filtered CSV export and print-to-PDF.
- **AI assistant**: floating on every page, reads only the signed-in customer's summary, can
  never move money.
- **QR scan & pay**, **cash in/out with agents**, **savings goals**, **rewards and cashback**,
  **support tickets and disputes**, **scheduled payments**, **budget and insights**.
- **English and Urdu**: language switcher with saved preference, Urdu typography, right-to-left
  layout mirroring. Some older screens still use English copy.
- **Security**: no plain-text PIN, five-attempt PIN lockout, rate limits, role checks on every
  protected route, CSRF-safe cookie handling, security headers.

---

## 2. Technology stack (exact versions)

Versions below are the ones pinned in `package.json` and installed in this project.

| Layer | Technology | Version |
| --- | --- | --- |
| Language | TypeScript | 5.9.2 (^5.9.2) |
| Language | JavaScript (Node scripts, config files) | Node 24.22.1 runtime |
| Language | CSS (Tailwind v4, PostCSS) | Tailwind 4.1.13 |
| Language | SQL (Prisma migrations/push) | — |
| Frontend | Next.js (App Router, React Server Components) | 15.5.4 |
| Frontend | React / React DOM | 19.1.1 |
| Styling | Tailwind CSS v4 + `@tailwindcss/postcss` | 4.1.13 |
| UI primitives | Radix UI: dialog 1.1.15, dropdown-menu 2.1.16, label 2.1.7, select 2.2.6, slot 1.2.3, switch 2.1.26, tabs 1.1.13 | as listed |
| UI helpers | class-variance-authority 0.7.1, clsx 2.1.1, tailwind-merge 3.3.1 | as listed |
| Icons | lucide-react | 0.544.0 |
| Animation | Framer Motion | 12.23.12 |
| Charts | Recharts | 3.1.2 |
| Toasts | Sonner | 2.0.7 |
| Backend | Next.js Route Handlers (Node runtime), REST, 60 endpoints | Next 15.5.4 |
| Validation | Zod | 4.1.5 |
| Database | SQLite (local demo) / PostgreSQL 16 (optional, Docker) | — |
| ORM | Prisma Client / Prisma CLI | 6.16.2 |
| Auth | `jose` JWT (HS256), httpOnly cookies, refresh rotation, bcrypt-style scrypt hashing in `lib/crypto.ts` | jose 6.0.13 |
| QR codes | `qrcode` (server-side PNG/data URL) | 1.5.4 |
| AI | OpenAI Chat Completions REST call with rule-based fallback | — |
| Payments | Stripe Checkout REST + signed webhook (optional keys) | API v1 |
| Tests | Jest 29.7.0, ts-jest 29.4.15, @types/jest 29.5.14 | as listed |
| Test browser | playwright-core (smoke scripts only) | 1.66.0 |
| Build tools | Next.js compiler (SWC), PostCSS, `tsx` 4.20.5 for scripts and seed | as listed |
| Package manager | npm 11.19.1 (`package-lock.json` committed) | — |
| Runtime / infra | Node.js 24 (build target), Docker multi-stage image (node:22-alpine), Docker Compose (app + PostgreSQL 16) | — |
| Lint | No ESLint config is committed; `npm run lint` needs one | — |

**Installed but not used by application code** (safe to remove later):

- `@radix-ui/react-dropdown-menu`, `@radix-ui/react-label`, `@radix-ui/react-select` — no
  imports in `src`.
- `@types/qrcode` — types only, pulled in for the `qrcode` package.
- Reserved provider environment variables (EasyPaisa, JazzCash, Raast, SMS, email, KYC) are
  documented but not read by the code.

`recharts`, `qrcode`, `class-variance-authority`, `framer-motion`, `sonner`, `zod`, `jose`,
`playwright-core` and all other dependencies are used.

---

## 3. Prerequisites

- Node.js 20 or newer (tested on Node 24.22.1). Node 22 is used in the Docker image.
- npm 10 or newer (tested on 11.19.1).
- No database server is needed for the default demo (SQLite file).
- Optional: Docker 24+ and Docker Compose for the PostgreSQL stack.

---

## 4. Installation

```bash
npm install            # installs dependencies and runs prisma generate (postinstall)
cp .env.example .env   # then edit .env (see section 5)
npm run db:push        # create the SQLite schema in prisma/dev.db
npm run db:seed        # load demo users, accounts, cards, transactions and rates
npm run dev            # http://localhost:3001
```

Demo sign-in details are defined in `prisma/seed.ts` and are also shown on the demo sign-in
page. Set your own seed values in `.env` before seeding. The 2FA demo account shows its code
on the sign-in form because no SMS provider is connected.

---

## 5. Environment variables

| Key | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | yes | `file:./dev.db` for SQLite, or a `postgresql://` URL |
| `JWT_ACCESS_SECRET` | yes | Signs access tokens. Use a long random string |
| `JWT_REFRESH_SECRET` | yes | Signs refresh tokens. Use a different long random string |
| `AUTH_COOKIE_SECURE` | no | `true` behind HTTPS; default `false` for local HTTP |
| `AUTH_COOKIE_CROSS_SITE` | no | `true` only inside a third-party preview frame |
| `APP_URL` | no | Public origin for Stripe success and cancel links |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | no | Admin account created by the seed |
| `SEED_CUSTOMER_EMAIL`, `SEED_CUSTOMER_PASSWORD` | no | Customer account created by the seed |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | no | Card deposits. Empty means the form reports missing configuration |
| `PAYMENT_CURRENCY` | no | Charge currency, default `pkr` |
| `OPENAI_API_KEY`, `OPENAI_MODEL` | no | Natural-language assistant. Without a key the rule-based engine answers |
| `CRON_SECRET` | no | Enables `POST /api/cron/tick` with the `x-cron-secret` header |
| `BROWSERLESS_TOKEN`, `BROWSERLESS_ENDPOINT` | no | Managed browser for the smoke scripts only |

Generate secrets with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

`.env`, `.env.local` and the SQLite database are git-ignored and are not part of the
delivered ZIP.

---

## 6. Database setup

**SQLite (default):**

```bash
npm run db:push    # prisma db push
npm run db:seed    # tsx prisma/seed.ts
npm run db:reset   # wipe and reseed (destructive)
```

**PostgreSQL:**

1. Start a server (for example `docker compose up -d db`).
2. Set `provider = "postgresql"` in `prisma/schema.prisma`.
3. Set `DATABASE_URL="postgresql://user:pass@host:5432/raqami?schema=public"`.
4. Run `npm run db:push && npm run db:seed`.

There are no committed Prisma migration files. The project uses `prisma db push`. For a
production rollout, generate migrations with `npx prisma migrate dev --name init` and deploy
them with `npx prisma migrate deploy`.

**Ledger integrity check:**

```bash
npx tsx scripts/check-ledger.ts
```

It prints the trial balance, compares it against each wallet's liability account, and reports
completed transactions without journal entries. Exit code 0 means the books balance.

---

## 7. Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server on port 3001, bound to 0.0.0.0 |
| `npm run build` | `prisma generate` then `next build` (production) |
| `npm start` | Production server on port 3001 |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Jest unit, ledger and integration tests |
| `npm run test:browserless` | Minimal Browserless connection check |
| `npm run db:push` / `db:seed` / `db:reset` | Database schema and demo data |
| `node scripts/test-splash.cjs` | Optional Playwright smoke test of the opening screen |

---

## 8. Testing

```bash
npm test
```

Six suites: money arithmetic, ledger balance, services, i18n keys, splash gesture logic and
integration checks. Tests run against the real Prisma schema and seeded database.

Manual checks used for delivery:

- Sign-in with correct and wrong credentials, 2FA challenge, admin and customer roles.
- Every customer page and every admin page, English and Urdu, at 1440, 820 and 390 px.
- Opening screen dismissed once, then never shown again across route changes and reloads.
- All GET APIs return 200 for an authorised role; POST endpoints reject invalid bodies with
  422; admin and agent APIs return 403 for a customer session.

---

## 9. Production

```bash
npm run build
npm start          # http://localhost:3001
```

Required for production: `DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`,
`AUTH_COOKIE_SECURE=true` behind HTTPS, and a strong `APP_URL`.

**Docker:**

```bash
docker compose up --build     # app on :3001 + PostgreSQL 16
```

The image runs `prisma db push`, the seed and `npm start`. Remove the seed step from
`Dockerfile` for a real deployment with your own data.

**Deployment checklist:**

1. Provision PostgreSQL and set `DATABASE_URL`.
2. Set strong JWT secrets and `AUTH_COOKIE_SECURE=true`.
3. Run `npx prisma migrate deploy` (after generating migrations) and seed only on a new install.
4. Put the app behind HTTPS with a reverse proxy.
5. Set `CRON_SECRET` and call `POST /api/cron/tick` from your scheduler every minute for
   scheduled payments and reconciliation.

---

## 10. Project structure

```
.
├── prisma/
│   ├── schema.prisma        Data model: users, wallets, cards, transactions, ledger, KYC, rewards…
│   └── seed.ts              Demo data: admin, customer, merchant, agent, cards, rates, journal entries
├── public/                  Logo, favicon and static assets
├── scripts/
│   ├── check-ledger.ts      Ledger integrity report
│   ├── test-splash.cjs      Optional Playwright opening-screen smoke test
│   └── browserless-check.cjs Minimal managed-browser connection check
├── src/
│   ├── app/
│   │   ├── layout.tsx       Root layout: fonts, language, opening screen, toaster
│   │   ├── page.tsx         Marketing landing page
│   │   ├── (auth)/          Sign in, register, forgot password
│   │   ├── dashboard/       Customer pages: overview, transfers, cards, bills, savings…
│   │   ├── admin/           Admin console: customers, KYC, cards, transactions, operations
│   │   ├── agent/           Cash agent console
│   │   ├── docs/            Swagger UI for the OpenAPI document
│   │   └── api/             60 route handlers (auth, wallet, transfers, cards, admin, AI, webhooks…)
│   ├── components/
│   │   ├── brand/           Logo lockup and the opening-screen emblem
│   │   ├── splash/          Opening screen and its one-time gate
│   │   ├── layout/          Sidebar, top bar, navigation
│   │   ├── banking/         Card visual, money widgets
│   │   ├── dashboard/       Charts, stats, quick actions
│   │   ├── ui/              Buttons, fields, dialogs, tabs, switch primitives
│   │   ├── i18n/            Language provider and switcher
│   │   └── ai/              Assistant panel
│   └── lib/
│       ├── prisma.ts        Prisma client singleton
│       ├── auth.ts          Sessions, cookies, role checks, request metadata
│       ├── jwt.ts           Access and refresh token signing
│       ├── crypto.ts        Password and PIN hashing, OTP hashing
│       ├── ledger.ts        Double-entry posting and balances
│       ├── banking.ts       Transfers, cards, statements
│       ├── services.ts      Bills, top-ups, scheduled payments
│       ├── payments.ts      Stripe Checkout and webhook handling
│       ├── i18n.ts          English and Urdu dictionaries
│       ├── http.ts          Error handling, rate limits, audit, body parsing
│       └── use-api.ts       Client fetch helper with error handling
├── tests/                   Jest suites and auth stub
├── middleware.ts            Route protection and security headers
├── openapi.yaml             API description served at /api/docs
├── Dockerfile               Multi-stage production image
├── docker-compose.yml       App plus PostgreSQL 16
└── next.config.ts           Headers, package import optimisation, router cache
```

---

## 11. Security notes

- Passwords are hashed with scrypt and a per-user salt; PINs are hashed separately.
- Access and refresh tokens are separate HS256 JWTs in httpOnly, same-site cookies.
- Refresh tokens rotate; a reused token revokes the session family.
- Every protected page and API checks the session and the role on the server.
- Input is validated with Zod on every write endpoint; unknown fields are rejected.
- The AI assistant has no tool that can move money.
- Card numbers are stored and shown masked only.

---

## 12. Known limitations

- No Prisma migrations are committed; the project uses `prisma db push`.
- No SMS, email or KYC provider is connected. One-time codes appear on screen in this demo
  build so the 2FA account can sign in.
- EasyPaisa, JazzCash and Raast adapters are simulated and never report a settled payment.
- Card deposits need Stripe keys; without them the Add money form reports missing configuration.
- Biometric and WebAuthn sign-in are not enabled.
- Notifications use polling, not a WebSocket transport.
- Some older screens still contain English copy; the translation system supports both languages.
- Bank transfers stay PENDING until a partner bank confirms settlement.
