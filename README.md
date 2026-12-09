# Medicine Resale Platform

A marketplace for reselling unused, unexpired medicines safely. Sellers upload a photo, AI reads the label, an admin verifies the listing, a rider collects the medicine, and only then is it listed for buyers. Payments go through Razorpay, and sellers are paid into an in-app wallet.

**Stack:** Node.js, Express 5, MongoDB (Mongoose), Razorpay, Groq vision models, Cloudinary, React, Tailwind CSS.

---

## How it works

```mermaid
flowchart LR
    A[Seller uploads photo] --> B[AI extracts name, expiry, batch, price]
    B --> C[Admin verifies listing]
    C --> D[Rider collects medicine and uploads proof]
    D --> E[Seller wallet credited]
    E --> F[Listed for buyers]
    F --> G[Buyer pays via Razorpay]
    G --> H[Delivery confirmed]
```

Four roles use the platform, each with its own panel and API permissions:

| Role | What they do |
|---|---|
| **Seller** | Uploads medicines, tracks listings, sees wallet balance and history, requests withdrawals |
| **Buyer** | Browses verified listings, checks out, tracks orders, confirms delivery, raises disputes, leaves reviews |
| **Rider** | Completes KYC, sees assigned pickups, uploads proof of collection |
| **Admin** | Verifies listings and rider KYC, assigns riders, approves collections and withdrawals, manages orders and users |

---

## Backend highlights

### Payments that can't go out of sync
- The server verifies every Razorpay payment by recomputing its **HMAC-SHA256 signature** with the secret key. The client's word is never trusted.
- Verification is **idempotent**: verifying an already-paid order again returns success without changing anything.
- The order update and the "mark as sold" update for every medicine in it run in **one MongoDB transaction**, so a crash can't leave a paid order with unsold items (or the reverse).

### No double-selling
- Adding a medicine to a cart **reserves it for 15 minutes**. Other buyers can't add it until the reservation expires, and payment clears the reservation.

### Wallet and money flow
- Each seller has a **wallet** with a full **transaction history**. It is credited only after the admin approves the rider's collection.
- Withdrawals are **requests** that an admin approves or rejects. They are never paid out automatically.

### AI where it helps, rules where it matters
- A Groq vision model reads the medicine label (name, expiry, batch number, price) to pre-fill the upload form. A timeout and a fallback keep uploads working when the AI is slow or unavailable.
- AI never approves anything on its own. Every listing and every rider KYC still needs an **admin's approval**.

### Trust and support
- **Disputes** for wrong or expired medicines, and **reviews** of medicines and sellers.
- **Admin activity logs** record every admin action.

### Security
- JWT access and refresh tokens, email OTP verification, and Google OAuth sign-in.
- Role-based access on every route.
- `helmet`, NoSQL-injection sanitising and XSS filtering.
- Tiered rate limits: a general API limit, a stricter one for sign-in and OTP routes, and 5 KYC attempts a day so the AI checks can't be spammed.
- Every request gets an `X-Request-ID`, and structured logs (winston) carry it for tracing.

---

## Project structure

```
client/                React + Tailwind frontend (Vite)
server/
  src/
    controllers/       auth, medicine, cart, order, payment, wallet,
                       rider, kyc, dispute, review, admin, dashboard
    models/            user, medicine, cart, order, transaction, wallet,
                       withdraw_request, rider, dispute, review, otp, admin_log
    routes/            one router per module
    middlewares/       auth (JWT + roles), security, uploads
    utils/             ApiError, ApiResponse, asyncHandler, logger
  API_DOCS.md          every endpoint with request and response examples
  AI_FORENSIC_SPEC.md  how the AI-assisted KYC checks work
```

---

## Running it locally

**Requirements:** Node.js 20+, a MongoDB **replica set** (MongoDB Atlas works out of the box), and Razorpay, Cloudinary and Groq API keys.

> Payment verification uses MongoDB transactions, which need a replica set. A plain standalone `mongod` (including the `mongo` service in `server/docker-compose.yml`) will fail at checkout. Use Atlas, or start MongoDB with `--replSet rs0` and run `rs.initiate()` once.

### 1. Server

```bash
cd server
npm install
```

Create `server/.env`:

```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>/medicine-resale
CORS_ORIGIN=http://localhost:5173
FRONTEND_URL=http://localhost:5173

ACCESS_TOKEN_SECRET=<random string>
REFRESH_TOKEN_SECRET=<random string>
JWT_SECRET=<random string>

RAZORPAY_KEY_ID=<razorpay key id>
RAZORPAY_KEY_SECRET=<razorpay key secret>

CLOUDINARY_CLOUD_NAME=<cloud name>
CLOUDINARY_API_KEY=<api key>
CLOUDINARY_API_SECRET=<api secret>

GROQ_API_KEY=<groq api key>

# Google OAuth and the Gmail account used to send OTP emails
CLIENT_ID=<google client id>
CLIENT_SECRET=<google client secret>
REDIRECT_URI=<google redirect uri>
SYSTEM_REFRESH_TOKEN=<gmail refresh token>
```

```bash
npm run dev
```

### 2. Client

```bash
cd client
npm install
```

Create `client/.env`:

```env
VITE_API_URL=http://localhost:5000/api/v1
VITE_RAZORPAY_KEY_ID=<razorpay key id>
```

```bash
npm run dev
```

Open http://localhost:5173.

---

## API

Every endpoint, grouped by module (auth, medicines, cart, orders, payment, disputes, reviews, admin, rider, KYC), is documented in [`server/API_DOCS.md`](server/API_DOCS.md).

## License

[MIT](LICENSE)
