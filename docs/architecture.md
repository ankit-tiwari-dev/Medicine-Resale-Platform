# Architecture

This document explains how MedAImart is put together: which services it uses, how a request passes through the server, how the data is modelled, and how it is secured. For the business flows (orders, payments, pickups) see [flows.md](flows.md).

## System overview

MedAImart is two deployable apps in one repository:

- **Client** (`client/`): a single-page React app built with Vite. Vercel serves it and rewrites every path to `index.html` (`client/vercel.json`), so client-side routes work on refresh.
- **Server** (`server/`): an Express 5 REST API under `/api/v1`, running as one Node.js process on Render.

```mermaid
flowchart LR
    subgraph Users
        B[Browser]
    end

    subgraph Vercel
        C[React client<br/>medaimart.vercel.app]
    end

    subgraph Render
        S[Express API<br/>/api/v1]
    end

    subgraph GitHub
        GA[GitHub Actions<br/>CI, deploy, cron jobs]
    end

    DB[(MongoDB Atlas<br/>replica set)]
    RZ[Razorpay]
    CL[Cloudinary]
    GQ[Groq API<br/>qwen/qwen3.6-27b]
    GO[Google OAuth<br/>and Gmail API]

    B -->|loads app| C
    B -->|REST + JWT| S
    B -->|Checkout widget| RZ
    S -->|Mongoose| DB
    S -->|create order| RZ
    S -->|upload images| CL
    S -->|vision OCR| GQ
    S -->|sign-in, send email| GO
    B -.->|OAuth consent| GO
    GA -->|deploy hook| S
    GA -->|health ping, expire-orders| S
    GA -.->|Vercel Git integration| C
```

| Service | Used for | Where in code |
|---|---|---|
| MongoDB Atlas | All data. Must be a replica set, because checkout and payment use multi-document transactions. | `server/src/config/db.js`, `server/src/models/` |
| Razorpay | Payment orders (server) and the Checkout widget (client). The server verifies each payment's HMAC-SHA256 signature. | `server/src/controllers/payment.controller.js`, `client/src/pages/buyer/CheckoutPage.jsx` |
| Cloudinary | Stores every uploaded image: medicine photos, avatars, KYC documents, collection proofs, dispute evidence. | `server/src/utils/cloudinary.helper.js` |
| Groq | Vision model `qwen/qwen3.6-27b` reads medicine labels and rider KYC documents. | `server/src/controllers/medicine.controller.js`, `server/src/utils/ocr.service.js` |
| Google | OAuth sign-in, and the Gmail API for OTP, welcome and KYC emails. | `server/src/config/google.js`, `server/src/utils/mailer.js` |
| GitHub Actions | CI, the Render deploy hook, the keep-alive ping and the order-expiry job. | `.github/workflows/`, see [deployment.md](deployment.md) |

## Request pipeline

Every request to the server passes through the same middleware, in this order (`server/src/server.js`):

1. **CORS**: only origins listed in `FRONTEND_URL` or `CORS_ORIGIN` are allowed, with credentials. Requests without an `Origin` header (curl, server-to-server) are allowed.
2. **`helmet`**: standard security headers.
3. **Request ID**: a UUID is set on `req.id` and returned as the `X-Request-ID` header. The access log line includes it.
4. **Body parsers**: JSON and URL-encoded bodies, each limited to 16 KB. File uploads use `multer` separately (JPEG, PNG, GIF or WebP only, 5 MB each, kept in memory and streamed to Cloudinary).
5. **Cookie parser**.
6. **Sanitising**: `express-mongo-sanitize` strips `$` and `.` keys from body, params and query; every top-level string in the body is passed through the `xss` filter.
7. **Global rate limit**: 200 requests per IP per 15 minutes.
8. **Router**, with extra rate limits on two prefixes:
   - `/api/v1/auth/*`: 100 requests per IP per hour.
   - `/api/v1/kyc/*`: 5 requests per IP per 24 hours.
9. **Per-route guards**: `verifyJWT`, then role checks (see [Security model](#security-model)).
10. **Error handler**: any thrown `ApiError` (or other error) becomes a JSON error response.

Rate limits are skipped when `NODE_ENV=test`. The server sets `trust proxy` to `1`, so limits apply to the real client IP behind Render's proxy.

### Response format

Successful responses use `ApiResponse`:

```json
{ "statusCode": 200, "data": {}, "message": "Order(s) placed successfully", "success": true }
```

Errors use the same shape with `success: false`, plus `errors` (an array, usually empty):

```json
{ "success": false, "statusCode": 409, "message": "This order can no longer be paid", "errors": [], "data": null }
```

Rate-limit responses (`429`) are plain text, not JSON. The health endpoint returns its own shape; see [api-reference.md](api-reference.md#health).

## Data model

Collections and their relationships. Only the main fields are shown; the schemas are in `server/src/models/`.

```mermaid
erDiagram
    USER ||--o| RIDER : "has profile"
    USER ||--o| WALLET : owns
    USER ||--o| CART : owns
    USER ||--o{ MEDICINE : sells
    USER ||--o{ ORDER : "buys or sells"
    USER ||--o{ WITHDRAW_REQUEST : requests
    USER ||--o{ ADMIN_LOG : "admin writes"
    RIDER }o--o{ MEDICINE : "assigned tasks"
    WALLET ||--o{ TRANSACTION : lists
    MEDICINE ||--o{ TRANSACTION : "credited for"
    CART }o--o{ MEDICINE : holds
    ORDER }o--|{ MEDICINE : "orderItems"
    ORDER ||--o| DISPUTE : "may have"
    ORDER ||--o{ REVIEW : "reviewed in"
    MEDICINE ||--o{ REVIEW : receives

    USER {
        ObjectId _id PK
        string email UK
        string phone UK "sparse"
        string role "user, rider or admin"
        boolean isVerified
        string password "bcrypt hash; absent for Google accounts"
        string refreshToken "SHA-256 hash"
        object address
        object bankDetails
    }
    MEDICINE {
        ObjectId _id PK
        ObjectId sellerId FK
        ObjectId riderId FK
        ObjectId buyerId FK
        string status "see flows.md"
        object extractedData "name, expiryDate, batchNumber, mrp"
        number price "70 percent of MRP"
        number stock
        ObjectId reservedBy FK
        date reservedUntil
        string pickupProof "Cloudinary URL"
    }
    ORDER {
        ObjectId _id PK
        ObjectId buyerId FK
        ObjectId sellerId FK
        array orderItems "medicineId, price, quantity, isReviewed"
        number amount
        string status "see flows.md"
        string paymentStatus "see flows.md"
        string disputeStatus
        string razorpayOrderId
        string razorpayPaymentId
        array statusHistory
    }
    RIDER {
        ObjectId _id PK
        ObjectId userId FK "unique"
        boolean isVerified
        boolean isActive "on duty"
        string verificationStatus
        object documents "Cloudinary URLs"
        object verificationScores
        object bankDetails
    }
    WALLET {
        ObjectId _id PK
        ObjectId userId FK "unique"
        number balance
    }
    TRANSACTION {
        ObjectId _id PK
        ObjectId userId FK
        number amount
        string type "credit or withdrawal"
        string status "pending, completed or failed"
        ObjectId medicineId FK
    }
    WITHDRAW_REQUEST {
        ObjectId _id PK
        ObjectId userId FK
        number amount
        string status "pending, approved, rejected, processed"
        ObjectId processedBy FK
    }
    CART {
        ObjectId _id PK
        ObjectId userId FK "unique"
        array items "medicineId, quantity"
    }
    DISPUTE {
        ObjectId _id PK
        ObjectId orderId FK
        ObjectId buyerId FK
        ObjectId sellerId FK
        string reason
        string status "pending, investigating, resolved, rejected"
        array evidence
    }
    REVIEW {
        ObjectId _id PK
        ObjectId buyerId FK
        ObjectId sellerId FK
        ObjectId medicineId FK
        ObjectId orderId FK
        number rating "1 to 5"
    }
    ADMIN_LOG {
        ObjectId _id PK
        ObjectId adminId FK
        string action
        string targetType
        ObjectId targetId
    }
```

Notes on the model:

- **One order per seller.** A checkout with medicines from two sellers creates two orders.
- **A listing is sold as a whole lot.** An order line's quantity is the medicine's `stock`, and the order amount is `price × stock`. The cart's own `quantity` field does not change the order.
- **Wallet balance lives in `Wallet`.** `User.walletBalance` exists in the schema, but nothing writes to it.
- **`Otp`** is a separate collection that holds a pending registration (email, hashed OTP, hashed password) until the email is verified. A TTL index deletes it when `otpExpires` passes.
- **Indexes:** a text index on `Medicine.extractedData.name` and `description` (used by `search`), a unique index on `Review` (`buyerId`, `orderId`, `medicineId`), and unique `userId` indexes on `Wallet`, `Cart` and `Rider`.

## Security model

### Authentication

- **Email and password.** Registration stores the request in `Otp` and emails a random 6-digit code (valid 10 minutes). The `User` is created only when the code is verified. Passwords and OTPs are hashed with bcrypt, and codes are not written to the logs (except at `debug` level with `NODE_ENV=development`).
- **Roles at sign-up.** A person can sign up only as `user` or `rider`; any other role is refused with `400`, and the role is checked again when the account is created. Admins are made by an existing admin (`PATCH /admin/user/:id`) or directly in the database. `PATCH /auth/profile` ignores `role`.
- **Google OAuth.** `GET /auth/google` sets an `oauth_state` cookie and redirects to Google; `GET /auth/callback` checks the state, finds or creates the user, and redirects to the client's `/auth/callback` page with the tokens.
- **Tokens.** Login returns a JWT access token (1 day) and a refresh token (30 days). Both are set as `httpOnly` cookies (`SameSite=Lax`, `Secure` in production) and also returned in the body. The client stores them in `localStorage` and sends `Authorization: Bearer <token>`. The server stores only a SHA-256 hash of the current refresh token and rotates it on every refresh, so an old refresh token stops working.
- **Password reset.** `forgot-password` emails a code valid 15 minutes; `reset-password` sets the new password, clears the stored refresh token (signing out other sessions) and logs the user in.

### Authorisation

| Guard | Effect |
|---|---|
| `verifyJWT` | Reads the token from the `accessToken` cookie or the `Authorization` header and loads the user. `401` if missing or invalid. |
| `verifyAdmin` | `403` unless `role` is `admin`. Applied to all of `/admin`. |
| `verifyRole(...roles)` | `403` unless the user's role is listed. A route that allows `user` also allows `rider`. |
| `verifyRiderVerified` | `403` unless the user's `Rider` profile has `isVerified: true` (set when an admin approves KYC). Applied to all of `/rider`. |
| Ownership checks | In controllers: only the buyer can pay for, confirm or dispute an order; only the buyer, the seller or an admin can read it; only the seller or an admin can edit or delete a listing. |
| `requireCronSecret` | `/internal/*` needs the `x-cron-secret` header to match `CRON_SECRET` (constant-time comparison). |

### Payments

The server never trusts the client's word that a payment succeeded. It recomputes `HMAC-SHA256(razorpay_order_id + "|" + razorpay_payment_id)` with `RAZORPAY_KEY_SECRET`, compares it with the signature in constant time, and checks that the Razorpay order ID is the one it stored on the order. The amount always comes from the database. See [flows.md](flows.md#orders-and-payments).

### Admin audit log

Every admin action on medicines, riders, collections, withdrawals, users, orders and KYC writes an `AdminLog` entry (`GET /admin/logs` returns the latest 20). Dispute resolution is not logged.

## Logging

The server logs with winston as JSON to `logs/error.log` and `logs/combined.log`. Outside production it also logs to the console in colour; with `NODE_ENV=development` the level is `debug`. Each request produces one line: method, URL, status, duration and request ID.
