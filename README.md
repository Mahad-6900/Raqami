# RAQAMI — Digital Banking & Payments Platform

**A modern full-stack digital banking experience built for Pakistan.**

RAQAMI is a full-stack digital banking and payments platform featuring digital wallets, account management, money transfer workflows, bill payments, transaction tracking, card management, an administrative operations console, and a Google Gemini-powered AI banking assistant.

Built with Next.js, React, TypeScript, Prisma, and a secure API architecture, RAQAMI demonstrates how modern fintech applications can bring banking workflows together in one responsive interface.

> **Project —  Financial Institution**
>
> RAQAMI is a portfolio and demonstration project. It is not a licensed bank or payment institution, and it does not provide real banking or financial services. No real money is transferred or stored. Card details and financial operations are demonstration data. External bank, wallet, and biller integrations that are not connected to authorised live services are simulated.

**Repository:** https://github.com/Mahad-6900/Raqami

---

## Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Technology Stack](#technology-stack)
- [Application Architecture](#application-architecture)
- [Getting Started](#getting-started)
- [Environment Configuration](#environment-configuration)
- [Database Setup](#database-setup)
- [AI Banking Assistant](#ai-banking-assistant)
- [Security](#security)
- [API Documentation](#api-documentation)
- [Testing](#testing)
- [Production Build](#production-build)
- [Docker Setup](#docker-setup)
- [Project Structure](#project-structure)
- [Known Limitations](#known-limitations)

---

## Overview

RAQAMI brings together common digital banking workflows in a single application.

The platform includes:

- Customer registration and authentication.
- Digital wallet and account management.
- Internal wallet transfers and simulated external transfer workflows.
- Bank and mobile wallet selection.
- Bill payments and mobile top-ups.
- Virtual and physical card management workflows.
- Transaction history and financial statements.
- Double-entry ledger architecture.
- Administrative and operational management.
- AI-powered banking assistance using Google Gemini.
- English and Urdu language support.

The application is designed with a responsive interface, secure server-side operations, reusable components, and a modular backend structure.

---

## Features

### 1. Landing Page & Interactive Opening Screen

- Modern fintech landing page.
- Hero section with animated debit card presentation.
- Services, security information, AI preview, FAQ, and footer.
- Branded RAQAMI opening screen with rotating text rings.
- Dismissible using tap, swipe-up, mouse, or keyboard interaction.
- Opening screen preference saved in the browser.

### 2. Authentication & Account Security

- Customer registration and sign-in.
- Secure sign-out.
- Two-factor authentication challenge.
- Forgot and reset password workflows.
- OTP verification.
- JWT-based access and refresh sessions.
- Refresh-token rotation and reuse detection.
- Session and device revocation.
- Account freeze request workflow.

### 3. Customer Dashboard

- Wallet balance and account information.
- Account number and IBAN display.
- Debit card overview.
- Cash-flow visualisation.
- Spending category breakdown.
- Quick banking actions.
- Recent transactions.
- Notifications and account activity.

### 4. Money Transfers

- Internal RAQAMI wallet transfers.
- Selection from 19 Pakistani banks.
- Easypaisa and JazzCash wallet options.
- Beneficiary management.
- Transfer fee calculations.
- Transaction PIN verification.
- Additional one-time verification for transfers above PKR 50,000.
- Idempotency protection.
- Transaction receipts.
- Atomic balance updates for supported internal workflows.

External bank and wallet settlement is not live unless an authorised integration is configured.

### 5. Card Management

- Virtual and physical card application workflows.
- Interactive 3D card presentation.
- Freeze and unfreeze controls.
- Card blocking and replacement workflows.
- Spending limits and permission controls.
- Card transaction history.
- Application status timeline.

### 6. Bills & Mobile Top-ups

- Electricity bill workflows.
- Gas bill workflows.
- Water bill workflows.
- Internet bill workflows.
- Mobile top-ups.
- Government payment categories.

Unsupported external payment rails operate in simulation mode.

### 7. Ledger & Financial Operations

- Chart of accounts.
- Wallet liability accounts.
- Double-entry journal entries.
- Balanced debit and credit postings.
- Trial balance reporting.
- Transaction-to-ledger reconciliation.
- Audit logging.

### 8. Administrative Console

- Customer management.
- KYC review workflows.
- Card application approvals.
- Transaction monitoring.
- Failed payment monitoring.
- Service status management.
- Operational controls.
- Reconciliation tools.
- Risk flags.
- Refund workflows.
- Administrative audit trail.

### 9. Additional Banking Features

- QR scan and payment workflows.
- Cash-in and cash-out agent workflows.
- Savings goals.
- Rewards and cashback.
- Support tickets and disputes.
- Scheduled payments.
- Budget management.
- Financial insights.
- Transaction statements.
- CSV export and print-to-PDF support.

### 10. English & Urdu Support

- English and Urdu language switching.
- Saved language preference.
- Urdu typography.
- Right-to-left and left-to-right layout support.
- Translated interface content.

Some older screens may still contain English text.

---

## Technology Stack

The following versions reflect the project configuration and dependency versions documented for this release.

| Category | Technology | Version |
|---|---|---|
| Framework | Next.js App Router | 15.5.4 |
| Frontend | React / React DOM | 19.1.1 |
| Language | TypeScript | 5.9.2 |
| Styling | Tailwind CSS | 4.1.13 |
| UI Components | Radix UI | Multiple |
| Icons | Lucide React | 0.544.0 |
| Animation | Framer Motion | 12.23.12 |
| Charts | Recharts | 3.1.2 |
| Notifications | Sonner | 2.0.7 |
| Backend | Next.js REST API Route Handlers | Next.js 15 |
| Validation | Zod | 4.1.5 |
| ORM | Prisma | 6.16.2 |
| Database | SQLite / PostgreSQL configuration | — |
| Authentication | jose JWT | 6.0.13 |
| Password Security | Scrypt-based hashing | — |
| AI Integration | Google Gemini API | Configurable |
| Payment Integration | Stripe Checkout & Webhooks | Optional |
| QR Generation | qrcode | 1.5.4 |
| Testing | Jest | 29.7.0 |
| TypeScript Testing | ts-jest | 29.4.15 |
| Browser Testing | playwright-core | 1.66.0 |
| Runtime | Node.js | 20+ |
| Package Manager | npm | package-lock.json |
| Containerisation | Docker & Docker Compose | — |

### Additional Technologies

- JavaScript
- REST API architecture
- HTTP-only cookies
- JWT access and refresh tokens
- Prisma Client
- PostgreSQL 16 for the optional Docker database setup
- PostCSS
- SWC compiler
- OpenAPI specification

---

## Application Architecture

RAQAMI follows a modular full-stack architecture.

**Frontend**

- Next.js App Router.
- React Server and Client Components.
- TypeScript.
- Tailwind CSS.
- Reusable UI and banking components.
- Responsive dashboard layouts.

**Backend**

- Next.js API Route Handlers.
- REST-based communication.
- Server-side authentication and authorisation.
- Zod request validation.
- Banking and ledger service modules.
- Database operations through Prisma.

**Data Layer**

- Prisma ORM.
- SQLite for the default local demo.
- PostgreSQL configuration for an alternative deployment database.
- Transaction and ledger records.
- User, wallet, card, and banking-related models.

**Security Layer**

- JWT access and refresh tokens.
- HTTP-only cookies.
- Password and PIN hashing.
- Server-side role checks.
- Request validation.
- Rate limiting and security headers.

---

## Getting Started

### Prerequisites

Install the following:

- Node.js 20 or newer.
- npm 10 or newer.
- Git.
- Optional: Docker and Docker Compose for PostgreSQL.

### 1. Clone the Repository

```bash
git clone https://github.com/Mahad-6900/Raqami.git
cd Raqami
```

### 2. Install Dependencies

```bash
npm install
```

Prisma Client generation is included in the project's installation workflow.

### 3. Configure Environment Variables

Create a local environment file:

```bash
cp .env.example .env
```

On Windows PowerShell, you can use:

```powershell
Copy-Item .env.example .env
```

Add the required configuration values to `.env`.

### 4. Configure the Database

For the default SQLite demo:

```bash
npm run db:push
```

### 5. Seed Demo Data

```bash
npm run db:seed
```

### 6. Start the Development Server

```bash
npm run dev
```

Open:

**http://localhost:3001**

Demo account credentials are defined in `prisma/seed.ts` and displayed on the demo sign-in page. Configure your own seed credentials before running the seed script.

---

## Environment Configuration

The application uses environment variables for database connectivity, authentication, AI functionality, and optional integrations.

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | Yes | SQLite or PostgreSQL connection string |
| `JWT_ACCESS_SECRET` | Yes | Access token signing secret |
| `JWT_REFRESH_SECRET` | Yes | Refresh token signing secret |
| `AUTH_COOKIE_SECURE` | Production | Enables secure cookies over HTTPS |
| `AUTH_COOKIE_CROSS_SITE` | Optional | Third-party preview frame cookie configuration |
| `APP_URL` | Optional | Public application URL |
| `SEED_ADMIN_EMAIL` | Optional | Demo administrator email |
| `SEED_ADMIN_PASSWORD` | Optional | Demo administrator password |
| `SEED_CUSTOMER_EMAIL` | Optional | Demo customer email |
| `SEED_CUSTOMER_PASSWORD` | Optional | Demo customer password |
| `STRIPE_SECRET_KEY` | Optional | Stripe Checkout configuration |
| `STRIPE_WEBHOOK_SECRET` | Optional | Stripe webhook signature verification |
| `PAYMENT_CURRENCY` | Optional | Payment currency; defaults to PKR |
| `GEMINI_API_KEY` | Optional | Google Gemini API authentication |
| `OPENAI_API_KEY` | Optional | Legacy/unused configuration; verify against current code before use |
| `OPENAI_MODEL` | Optional | Legacy/unused configuration |
| `CRON_SECRET` | Optional | Scheduled task endpoint authentication |
| `BROWSERLESS_TOKEN` | Optional | Managed browser testing |
| `BROWSERLESS_ENDPOINT` | Optional | Managed browser endpoint |

**Important:** Use strong, unique secrets for authentication. Never commit `.env` or other files containing private credentials to GitHub.

Generate random secrets with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

---

## Database Setup

### SQLite — Default Local Configuration

RAQAMI uses SQLite for the default local demonstration setup.

```bash
npm run db:push
npm run db:seed
```

Additional database commands:

```bash
npm run db:reset
```

**Warning:** `db:reset` is destructive and removes existing database data before reseeding.

### PostgreSQL — Alternative Configuration

PostgreSQL can be used as an alternative database.

1. Start a PostgreSQL server.
2. Update the Prisma datasource provider in `prisma/schema.prisma` to `postgresql`.
3. Configure the PostgreSQL connection string in `DATABASE_URL`.
4. Generate the Prisma Client.
5. Push the schema and seed the database.

Example connection string:

```env
DATABASE_URL="postgresql://user:password@localhost:5432/raqami?schema=public"
```

For the optional Docker database:

```bash
docker compose up -d db
```

### Prisma Migrations

This repository currently uses `prisma db push` and does not include committed Prisma migration files.

For a production migration workflow, generate migrations during development:

```bash
npx prisma migrate dev --name init
```

Deploy generated migrations using:

```bash
npx prisma migrate deploy
```

### Ledger Integrity Verification

Run:

```bash
npx tsx scripts/check-ledger.ts
```

The script checks trial balance information, wallet liability accounts, and completed transactions with missing journal entries.

---

## AI Banking Assistant

RAQAMI includes an integrated AI-powered banking assistant using the **Google Gemini API**.

The assistant is accessible through the application interface and supports conversational interaction in:

- English.
- Urdu.
- Roman Urdu.

### Capabilities

- General conversational questions.
- Banking-related assistance.
- Wallet and account-related questions.
- Context-aware responses using the authenticated customer's available account summary.
- Multilingual conversational support.

### Security Boundaries

- Banking context is limited to the authenticated customer's available information.
- The assistant does not have authority to execute money transfers.
- It cannot directly move funds or independently authorise financial operations.
- Banking operations remain subject to the application's normal authentication and server-side validation.

A fallback response engine is available when the AI provider is not configured.

**Configuration:** Set the appropriate Gemini API key in the local environment.

---

## Security

Security is an important part of the RAQAMI architecture.

Implemented security measures include:

- Scrypt-based password hashing with per-user salts.
- Separate PIN hashing.
- JWT-based access and refresh tokens.
- HTTP-only authentication cookies.
- Refresh-token rotation.
- Refresh-token reuse detection.
- Session-family revocation.
- Five-attempt PIN lockout.
- Rate limiting.
- Server-side authentication and role checks.
- Zod validation for write requests.
- Rejection of unknown request fields.
- CSRF-conscious cookie configuration.
- Security headers.
- Audit logging.
- Masked card information.

The application is a demonstration project and has not been independently certified or audited for production financial services.

---

## API Documentation

RAQAMI exposes REST API endpoints through Next.js Route Handlers.

The API covers:

- Authentication and sessions.
- Dashboard and account information.
- Wallet operations.
- Transfers and beneficiaries.
- Cards.
- Bills and payments.
- Transactions.
- Savings and scheduled payments.
- QR operations.
- Customer support.
- Administrative operations.
- AI assistant.
- Payment webhooks.

### OpenAPI Specification

The API specification is available in:

```text
openapi.yaml
```

The application also includes a documentation interface.

When running locally, open:

**http://localhost:3001/docs**

---

## Testing

RAQAMI uses Jest for automated testing.

Run the complete test suite:

```bash
npm test
```

Run TypeScript checks:

```bash
npm run typecheck
```

Additional checks:

```bash
npm run test:browserless
```

Optional opening-screen smoke test:

```bash
node scripts/test-splash.cjs
```

The automated test suites cover:

- Money calculations.
- Ledger integrity.
- Banking services.
- Internationalisation.
- Opening-screen gesture logic.
- Integration workflows.

The project release was verified with **6 passing test suites and 26 passing tests**.

---

## Production Build

Create a production build:

```bash
npm run build
```

Start the production server:

```bash
npm run start
```

The application runs on:

**http://localhost:3001**

### Production Configuration

Before deploying, configure:

- A persistent database.
- Strong JWT access and refresh secrets.
- Secure cookies behind HTTPS.
- The correct public application URL.
- Required third-party API keys.
- Appropriate database and application access permissions.

**Deployment note:** The default SQLite configuration is intended for local development and demonstration. For Vercel or another serverless deployment, configure a persistent hosted database such as PostgreSQL and update the Prisma datasource and connection settings accordingly. Do not rely on a local SQLite file for persistent Vercel application data.

---

## Docker Setup

RAQAMI includes Docker and Docker Compose configuration.

Start the application and PostgreSQL stack:

```bash
docker compose up --build
```

The