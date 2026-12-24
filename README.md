<p align="center"><img src="docs/images/brand.svg" alt="DuePilot" width="360"></p>

<p align="center"><strong>Invoice follow-ups and payment tracking for service businesses</strong></p>

<p align="center">Node.js 24+ · TypeScript · SQLite · Stripe Checkout</p>

![Illustrated dashboard preview](docs/images/dashboard-preview.svg)

## Quick start

Install Node.js 24 or later, then run these commands from the repository root.

```bash
npm start
```

Open http://localhost:3000 for the workspace or http://localhost:3000/welcome for the product page. No dependency installation is required.

On Windows, you can also double-click `Start-DuePilot.cmd`.

## Project layout

```text
public/        Dashboard, product page and browser assets
server.ts      HTTP API and application server
db.ts          SQLite schema, sample data and persistence
stripe.ts      Optional Stripe Checkout integration
tests/         Automated workflow tests
build-site.ts  Static marketing preview generator
docs/images/   Brand and dashboard illustrations
```

## Architecture

![DuePilot application architecture](docs/images/architecture.svg)

## Development

```bash
npm run dev
npm test
npm run build:site
```

The dashboard illustration above represents the sample workspace. The local application starts with fictional data. Select **Start fresh** before entering your own records.

## Feature overview

- Invoice creation, editing, printing and CSV export
- Receivables aging and prioritized follow-up drafts
- Partial payment records and optional Stripe hosted checkout
- Optional Resend email delivery and contact history
- Admin and viewer presentation previews
- SQLite persistence and JSON export

## Project status

DuePilot is a local, single-workspace application. The admin and viewer views are presentation previews and do not enforce access restrictions. Live Stripe and Resend features require your own provider configuration. The app has not been deployed as a multi-user service.

---

Invoice follow-up workspace for small service businesses. The dashboard and product site run on a local Node.js server with a persistent SQLite database.

## Start

Install Node.js 24 or later. On Windows, double-click `Start-DuePilot.cmd`, or open a terminal in this folder and run `npm start`. Open [the workspace](http://localhost:3000) and [the product site](http://localhost:3000/welcome). No package installation is required.

The first run creates sample data in `data/duepilot.sqlite`. Select **Start fresh** to clear the sample records, then set your business name and currency in Settings. Clearing records is permanent. Download a JSON export first if needed.

## Included

- Responsive dashboard, invoice aging and prioritized follow-ups
- Invoice creation, editing, deletion, search, status filters and printing
- Partial and full payment recording with balance checks
- Editable reminder drafts, copy and contact history
- CSV and JSON exports
- Business settings and a product landing page
- Optional Resend email sending after an explicit confirmation
- Optional Stripe hosted checkout links and payment reconciliation
- Static product-site export for a public marketing preview
- TypeScript server, browser JavaScript and CSS, SQLite persistence, HTTP API

## Optional email

Copy `.env.example` to `.env` and fill in your own `RESEND_API_KEY` and `RESEND_FROM` values. The sender must be accepted by your Resend account. Restart the server with `npm start`. The Send email button appears for invoices with a client email. Sending transmits the reviewed message and recipient to Resend. A successful API response records provider acceptance, which does not guarantee delivery. Without configuration, copy the draft into your mail app.

## Verification

## Stripe checkout

Add `STRIPE_SECRET_KEY` to your local `.env` and restart the server. Start with a Stripe test-mode key. Set `DUEPILOT_PUBLIC_URL` to the actual app base URL when available. In invoice details, select **Create Stripe checkout**, copy the resulting hosted link and share it with the client. After payment, select **Sync payment** to record the provider's payment status. **Close checkout** expires an unused link. This version supports USD, EUR, GBP, CAD and AUD for checkout. Stripe account and currency availability still apply.

No live payment was tested. The automated checkout test uses a simulated provider. Reconciliation is manual. Do not use live keys with sample invoices.

## Public product preview

Run `npm run build:site` from this folder. The resulting `site-dist` directory contains a standalone marketing page and a fictional dashboard preview suitable for a static host. Publishing requires your hosting account. The static preview has no live database or payment processing.

Run `npm test` for the SQLite and HTTP workflow test. It covers invoice creation, partial payments, balance limits, follow-up history, settings, deletion and page responses.

## Scope

This is a working single-workspace local application. It has no multi-user accounts, hosted application deployment, automated scheduling, tax calculation or cloud synchronization. Payment recording also supports payments received elsewhere. Do not present it as a hosted multi-tenant service. A public commercial launch requires additional account management, deployment, operations and privacy work. Back up the database while the server is stopped. JSON export is for record handover and analysis; the app does not currently import it.

## Sales

The top-bar Admin view and Viewer view links switch presentation previews. They do not provide password login or restrict access to records or actions.

See [SALES-GUIDE.md](SALES-GUIDE.md) for target customers, sales channels and a sample pitch.
