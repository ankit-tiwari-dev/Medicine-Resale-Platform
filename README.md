<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/banner-dark.svg">
  <img alt="MedAImart: verified medicines, resold safely. A caduceus logo with wings and a heart, and the flow Upload, AI check, Admin verify, Rider pickup, Sold." src=".github/assets/banner-light.svg" width="100%">
</picture>

# MedAImart

**A marketplace for reselling unused, unexpired medicines.** AI reads the label, an admin verifies the listing and a rider collects the pack before any buyer can pay for it.

[![CI](https://github.com/ankit-tiwari-dev/medaimart/actions/workflows/ci.yml/badge.svg)](https://github.com/ankit-tiwari-dev/medaimart/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![Live site](https://img.shields.io/badge/live-medaimart.vercel.app-0ea5b7)](https://medaimart.vercel.app)

[Live app](https://medaimart.vercel.app) · [Quickstart](#quickstart) · [Docs](docs/README.md) · [API reference](docs/api-reference.md) · [Flows](docs/flows.md) · [Architecture](docs/architecture.md)

</div>

Sellers photograph a medicine and the Groq vision model fills in the details. Buyers pay through Razorpay, and sellers are paid into an in-app wallet from which they request withdrawals.

**Live app:** https://medaimart.vercel.app (the old https://medicine-resale-platform.vercel.app address still works)<br>
**API:** https://medicine-resale-platform.onrender.com/api/v1 (health check: [`/api/v1/health`](https://medicine-resale-platform.onrender.com/api/v1/health))

## How it works

```mermaid
flowchart LR
    A[Seller uploads photo] --> B[Groq vision model reads<br/>name, expiry, batch, MRP]
    B --> C[Admin approves listing]
    C --> D[Admin assigns rider]
    D --> E[Rider collects pack<br/>and uploads proof]
    E --> F[Admin approves collection:<br/>seller wallet credited,<br/>medicine listed]
    F --> G[Buyer orders and pays<br/>with Razorpay]
    G --> H[Buyer confirms delivery]
```

The seller is paid when the admin approves the collection, not when a buyer pays. The full lifecycle, with every status, is in [docs/flows.md](docs/flows.md).

### Roles

The server has three roles: `user`, `rider` and `admin`. "Seller" and "buyer" are not separate roles: every `user` account can both sell and buy (it cannot buy its own listings). Anyone can sign up as a `user` or a `rider`; admin accounts are created by an existing admin or in the database ([how](docs/development.md#create-an-admin-account)).

| Role | What they do |
|---|---|
| `user` as seller | Uploads medicines, tracks listings, sees wallet balance and transactions, requests withdrawals |
| `user` as buyer | Browses listings, uses the cart, pays, tracks orders, confirms delivery, raises disputes, writes reviews |
| `rider` | Completes AI-assisted KYC, goes on duty, sees assigned pickups, uploads proof of collection |
| `admin` | Approves listings and rider KYC, assigns riders, approves collections and withdrawals, manages orders, users and disputes, reads the audit log |

## Stack

| Part | Technology | Hosting |
|---|---|---|
| Client (`client/`) | React 19, Vite 7, Tailwind CSS 4, React Router 7, Axios | Vercel |
| Server (`server/`) | Node.js, Express 5, Mongoose 9, winston | Render |
| Database | MongoDB Atlas (a replica set, needed for transactions) | Atlas |
| Payments | Razorpay Checkout, HMAC-SHA256 signature check | |
| AI | Groq API, `qwen/qwen3.6-27b` vision model (medicine labels and KYC documents) | |
| Files | Cloudinary (medicine photos, avatars, KYC documents, proofs, dispute evidence) | |
| Auth and email | JWT access and refresh tokens, email OTP, Google OAuth; emails sent through the Gmail API | |
| Automation | GitHub Actions: CI, Render deploy hook, keep-alive ping, order-expiry job | |

## Quickstart

### Prerequisites

- Node.js 22 (CI uses 22; the server Dockerfile uses 20)
- A MongoDB **replica set**. A free MongoDB Atlas cluster works. Checkout uses MongoDB transactions, which fail on a standalone `mongod`; see [docs/development.md](docs/development.md#mongodb-replica-set) for a local replica set.
- Razorpay test keys. Cloudinary, Groq and Google credentials are optional for a first run; see [what works without them](docs/development.md#running-without-third-party-keys).

### 1. Clone and install

```bash
git clone https://github.com/ankit-tiwari-dev/medaimart.git
cd medaimart
npm ci --prefix server
npm ci --prefix client
```

### 2. Configure the server

Create `server/.env` (it is gitignored). The minimum for a local run:

```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb+srv://USER:PASSWORD@CLUSTER.mongodb.net/
FRONTEND_URL=http://localhost:5173
ACCESS_TOKEN_SECRET=change-me-access
REFRESH_TOKEN_SECRET=change-me-refresh
RAZORPAY_KEY_ID=rzp_test_xxxxxxxxxxxx
RAZORPAY_KEY_SECRET=xxxxxxxxxxxxxxxxxxxx
```

All variables are listed in [Environment variables](#environment-variables).

### 3. Configure the client

Create `client/.env` (gitignored):

```env
VITE_API_URL=http://localhost:5000/api/v1
VITE_RAZORPAY_KEY_ID=rzp_test_xxxxxxxxxxxx
```

### 4. Run both apps

```bash
npm run dev --prefix server   # API on http://localhost:5000
npm run dev --prefix client   # app on http://localhost:5173
```

Check the API with `curl http://localhost:5000/api/v1/health`. It returns `{"status":"ok","db":"up",...}` when MongoDB is reachable.

## Environment variables

Never commit real values. Locally they live in `server/.env` and `client/.env`; in production they are set on Render (server) and Vercel (client).

### Server (`server/.env`)

| Variable | Required | Purpose | Example |
|---|---|---|---|
| `MONGODB_URI` | Yes | MongoDB connection string. If it has no database path, the server uses the `MedAImart` database. | `mongodb+srv://USER:PASSWORD@cluster0.example.mongodb.net/` |
| `PORT` | No | HTTP port. Default `5000`. | `5000` |
| `NODE_ENV` | No | `development` adds debug logs and console output; `production` sets `Secure` on cookies; `test` is used by the test suite. | `production` |
| `FRONTEND_URL` | Yes | Allowed CORS origin(s), comma-separated, and the base URL for the Google OAuth redirect back to the client. | `https://medaimart.vercel.app,https://medicine-resale-platform.vercel.app` |
| `CORS_ORIGIN` | No | Extra allowed CORS origin(s), comma-separated. | `http://localhost:5173` |
| `ACCESS_TOKEN_SECRET` | Yes* | Signs access tokens (1 day). | a long random string |
| `REFRESH_TOKEN_SECRET` | Yes* | Signs refresh tokens (30 days). | a long random string |
| `JWT_SECRET` | No | Fallback for either secret above when it is not set. | a long random string |
| `RAZORPAY_KEY_ID` | Yes | Razorpay key ID for creating payment orders. | `rzp_test_xxxxxxxxxxxx` |
| `RAZORPAY_KEY_SECRET` | Yes | Razorpay secret; also the HMAC key for verifying payment signatures. | `xxxxxxxxxxxxxxxxxxxx` |
| `CLOUDINARY_CLOUD_NAME` | For uploads | Cloudinary account for every image upload. | `my-cloud` |
| `CLOUDINARY_API_KEY` | For uploads | Cloudinary API key. | `123456789012345` |
| `CLOUDINARY_API_SECRET` | For uploads | Cloudinary API secret. | `xxxxxxxxxxxxxxxx` |
| `GROQ_API_KEY` | No | Groq API key. Without it, medicine scans return mock data and KYC document checks fail. | `gsk_xxxxxxxx` |
| `CLIENT_ID` | For Google and email | Google OAuth client ID, used for Google sign-in and the Gmail API mailer. | `1234-abc.apps.googleusercontent.com` |
| `CLIENT_SECRET` | For Google and email | Google OAuth client secret. | `GOCSPX-xxxxxxxx` |
| `REDIRECT_URI` | For Google and email | OAuth redirect URI registered in Google Cloud; must point at the server's `/api/v1/auth/callback`. | `https://medicine-resale-platform.onrender.com/api/v1/auth/callback` |
| `SYSTEM_REFRESH_TOKEN` | For email | Refresh token of the Gmail account that sends OTP, welcome and KYC emails. | `1//0gxxxxxxxx` |
| `CRON_SECRET` | For the expiry job | Shared secret for `POST /api/v1/internal/jobs/expire-orders`. If unset, that endpoint returns `503`. | a long random string |

\* Set either `ACCESS_TOKEN_SECRET` and `REFRESH_TOKEN_SECRET`, or `JWT_SECRET` alone. Separate secrets are recommended.

### Client (`client/.env`)

Vite exposes only variables that start with `VITE_`, and bakes them into the build.

| Variable | Required | Purpose | Example |
|---|---|---|---|
| `VITE_API_URL` | Yes in production | API base URL, including `/api/v1`. `VITE_API_BASE_URL` is also read and wins if both are set. Default: `http://localhost:5000/api/v1`. | `https://medicine-resale-platform.onrender.com/api/v1` |
| `VITE_RAZORPAY_KEY_ID` | For checkout | Razorpay key ID (public) used to open Razorpay Checkout. | `rzp_test_xxxxxxxxxxxx` |
| `VITE_GOOGLE_SITE_VERIFICATION` | No | Google Search Console token injected into `index.html`; see [client/README.md](client/README.md). | `ABC_123_xyz` |

GitHub Actions variables and secrets are listed in [docs/deployment.md](docs/deployment.md#github-actions-variables-and-secrets).

## Scripts

| Where | Command | What it does |
|---|---|---|
| `server/` | `npm run dev` | Starts the API with nodemon (reloads on change) |
| `server/` | `npm start` | Starts the API with Node (used by Render and the Dockerfile) |
| `server/` | `npm test` | Runs the Jest suite against an in-memory MongoDB; needs no secrets |
| `client/` | `npm run dev` | Starts the Vite dev server on port 5173 |
| `client/` | `npm run build` | Builds the client into `client/dist` |
| `client/` | `npm run preview` | Serves the built client locally |
| `client/` | `npm run lint` | Runs ESLint |
| `client/` | `npm test` | Runs the Vitest suite once |

## Deployment, CI and scheduled jobs

| Workflow | Trigger | What it does |
|---|---|---|
| [`ci.yml`](.github/workflows/ci.yml) | Push to `main`, every pull request, Mondays 03:00 UTC | Client: lint, test, build. Server: test. |
| [`deploy.yml`](.github/workflows/deploy.yml) | CI succeeded on a push to `main` | Calls the Render deploy hook to deploy the server |
| [`scheduled-jobs.yml`](.github/workflows/scheduled-jobs.yml) | Every 5 minutes | Calls the order-expiry job, which cancels orders unpaid after 30 minutes |
| [`keep-alive.yml`](.github/workflows/keep-alive.yml) | Every 5 minutes | Pings `/api/v1/health` so the free Render instance and the Atlas cluster stay awake |

Vercel deploys the client through its own GitHub integration. Setup steps are in [docs/deployment.md](docs/deployment.md).

## Project structure

```
.github/workflows/   CI, deploy, keep-alive and scheduled-job workflows
client/              React app (Vite)
  src/api/           one Axios module per API resource
  src/pages/         public, user, buyer, rider and admin pages
  src/routes/        route tree and role guard
  docs/              client architecture, routing, components, theming
server/              Express API
  src/routes/        one router per resource, mounted under /api/v1
  src/controllers/   request handlers
  src/models/        Mongoose schemas
  src/middlewares/   auth and roles, security, uploads
  src/jobs/          expireStaleOrders
  src/utils/         Cloudinary, Groq OCR, mailer, logger, API helpers
  test/              Jest tests (health, payment, order expiry)
docs/                project documentation (start at docs/README.md)
```

## Documentation

| Document | Read it to |
|---|---|
| [docs/architecture.md](docs/architecture.md) | Understand the system, the data model and the security model |
| [docs/flows.md](docs/flows.md) | Follow the medicine, order, payment, reservation, rider and wallet flows |
| [docs/api-reference.md](docs/api-reference.md) | Look up an endpoint: auth, body, responses and errors |
| [docs/rider-kyc.md](docs/rider-kyc.md) | Understand the AI-assisted rider KYC checks |
| [docs/development.md](docs/development.md) | Run tests, use a local replica set, and fix common problems |
| [docs/deployment.md](docs/deployment.md) | Deploy to Render and Vercel and set up the GitHub Actions jobs |
| [client/docs/](client/docs/ARCHITECTURE.md) | Work on the React client |

## License

[MIT](LICENSE)
