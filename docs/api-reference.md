# API reference

All endpoints of the MedAImart server, grouped by resource. The routes are defined in `server/src/routes/` and mounted in `server/src/server.js`.

- **Base URL:** `https://medicine-resale-platform.onrender.com/api/v1` in production, `http://localhost:5000/api/v1` locally.
- **Auth:** send the access token as `Authorization: Bearer <token>`, or rely on the `accessToken` cookie the server sets at login. "Public" means no token is needed.
- **Bodies:** JSON unless marked `multipart/form-data`. Uploaded files must be JPEG, PNG, GIF or WebP, at most 5 MB each. JSON bodies are limited to 16 KB.
- **Responses:** `{ statusCode, data, message, success }`. Errors: `{ success: false, statusCode, message, errors, data }`. See [architecture.md](architecture.md#response-format).
- **Errors common to every protected route:** `401` (missing, invalid or expired token), `403` (wrong role), `429` (rate limit, plain-text body), `500`.
- **Rate limits:** 200 requests per 15 minutes per IP overall; 100 per hour on `/auth`; 5 per 24 hours on `/kyc`.

Roles are `user`, `rider` and `admin`. "Any signed-in user" includes all three unless a note says otherwise.

## Contents

- [Health](#health)
- [Auth](#auth) (`/auth`)
- [Medicines](#medicines) (`/medicines`)
- [Cart](#cart) (`/cart`)
- [Orders](#orders) (`/orders`)
- [Payment](#payment) (`/payment`)
- [Wallet](#wallet) (`/wallet`)
- [Disputes](#disputes) (`/disputes`)
- [Reviews](#reviews) (`/reviews`)
- [Dashboard](#dashboard) (`/dashboard`)
- [Rider](#rider) (`/rider`)
- [KYC](#kyc) (`/kyc`)
- [Admin](#admin) (`/admin`)
- [Internal jobs](#internal-jobs) (`/internal`)

## Health

### `GET /health`

Public. Pings MongoDB. Used by the keep-alive workflow and uptime monitors.

| Status | Body |
|---|---|
| `200` | `{ "status": "ok", "db": "up", "uptime": 123.4 }` |
| `503` | `{ "status": "degraded", "db": "down", "uptime": 123.4 }` |

## Auth

### `POST /auth/register`

Public. Starts a registration and emails a 6-digit code (valid 10 minutes). The account is created only by `verify-otp`.

| Field | Type | Required | Notes |
|---|---|---|---|
| `name` | string | Yes | |
| `email` | string | Yes | Stored lower-case |
| `password` | string | Yes | At least 8 characters |
| `phone` | string | No | Unique if given |
| `role` | string | No | `user` (default) or `rider`. Any other value is refused. Admin accounts cannot be created here. |

`201`: `data: { sessionId, email }`. Errors: `400` missing fields, short password, a role other than `user` or `rider`, or the email already has an account.

### `POST /auth/verify-otp`

Public. Verifies the code, creates the user (and a `Rider` profile for riders), sends a welcome email, and signs the user in. The role is checked again when the account is created: a pending registration whose role is not `user` or `rider` becomes a `user` account. Each code works once: the pending registration is deleted on success.

Body: the identifier as `sessionId`, `userId` or `email`, and the code as `otp` or `userOtp`.

```json
{ "email": "asha@example.com", "otp": "482913" }
```

`200`: `data: { user: { id, name, email, role }, accessToken }`; sets the `accessToken` and `refreshToken` cookies. Errors: `400` missing identifier or code, wrong code, or no current code (older than 10 minutes, or already used); `404` nothing found for the identifier (for example a `sessionId` whose registration was already completed).

### `POST /auth/resend-otp`

Public. Body `{ "email": "..." }`. Sends a new code (valid 10 minutes). Errors: `400` already verified; `404` no pending registration.

### `POST /auth/login`

Public. Body `{ "email": "...", "password": "..." }`.

`200`: `data: { user: { id, name, email, role, avatar }, accessToken }`; sets cookies. Errors: `400` missing fields or a Google-only account; `401` wrong password; `403` email not verified (`data.userId` is included); `404` no such user.

### `POST /auth/refresh-token`

Public. Reads the refresh token from the `refreshToken` cookie or `{ "refreshToken": "..." }` in the body. Rotates it: the old refresh token stops working.

`200`: `data: { accessToken, refreshToken }`; sets cookies. Errors: `401` missing, invalid, expired or already used.

### `POST /auth/logout`

Any signed-in user. Clears the stored refresh token and both cookies. `200`.

### `GET /auth/google`

Public. Redirects the browser to Google's consent screen and sets an `oauth_state` cookie (1 hour).

### `GET /auth/callback`

Public; Google redirects here. Checks `state`, finds or creates the user by email, sets cookies, and redirects to `FRONTEND_URL/auth/callback?accessToken=...&refreshToken=...`. On any failure it redirects to `FRONTEND_URL/login?error=google_failed`.

### `GET /auth/me`

Any signed-in user. `200`: the user document without password, OTP and refresh token fields.

### `PATCH /auth/profile`

Any signed-in user. Updates any of `name`, `phone`, `address` (`street`, `city`, `pincode`, `coordinates: { lat, lng }`) and `bankDetails` (`accountNumber`, `ifsc`, `bankName`, `holderName`). `200`: the updated user. The address is copied to new medicine uploads as the pickup location.

### `POST /auth/profile-photo`

Any signed-in user. `multipart/form-data` with one file field `avatar`. `200`: `data: { avatar: <Cloudinary URL> }`. Errors: `400` no file.

### `POST /auth/forgot-password`

Public. Body `{ "email": "..." }`. Emails a reset code (valid 15 minutes, unlike the 10 minutes of sign-up codes). Errors: `400` Google-only account; `404` no such user; `500` email could not be sent.

### `POST /auth/reset-password`

Public. Body `{ "email", "otp", "newPassword" }` (at least 8 characters). Sets the password, signs out other sessions and signs the user in. `200`: `data: { user, accessToken }`; sets cookies. Errors: `400` missing fields, expired or wrong code, short password; `404` no such user.

## Medicines

### `GET /medicines`

Public. Lists medicines, newest first. By default only `listed` medicines that nobody else has reserved.

| Query | Notes |
|---|---|
| `status` | Filter by status instead of `listed` |
| `search` | Full-text search on name and description; results sorted by relevance |
| `minPrice`, `maxPrice` | Price range |
| `expiryAfter` | `YYYY-MM-DD`; only medicines expiring on or after this date |
| `sort` | `price_asc`, `price_desc` or `expiry` (soonest first) |
| `verified` | `true` to require `adminVerified` |

`200`: array of medicines with `sellerId` populated (`name`, `email`).

### `GET /medicines/my-medicines`

Any signed-in user. `200`: the caller's own medicines, newest first.

### `GET /medicines/:id`

Public. `200`: the medicine with seller `name` and `email`. Errors: `404`.

### `POST /medicines/scan`

Any signed-in user. `multipart/form-data`: `image` (file, required), `forceMock` (`"true"` for mock data). Runs the Groq vision model and returns what it read, without saving anything.

`200`: `data: { name, genericName, manufacturer, expiryDate, batchNumber, mrp, description, imageQuality, isMedical, rejectionReason, aiNote }`. If the image is not a medicine, `isMedical` is `false` (still `200`). Errors: `400` no image.

### `POST /medicines/upload`

Any signed-in user (the seller). `multipart/form-data`:

| Field | Required | Notes |
|---|---|---|
| `image` | Yes | Medicine photo; stored in Cloudinary |
| `extractedData` | No | JSON string from a previous scan (`name`, `expiryDate`, `batchNumber`, `mrp`, ...). If missing or unparsable, the server scans the image itself. |
| `stock` | No | Number of units in the lot; default `1` |
| `description` | No | Free text |
| `forceMock` | No | `"true"` to use mock data instead of Groq |

Creates the medicine with `status: pending` and `price = mrp × 0.7`. `201`: the medicine. Errors: `400` no image; not a medicine; expiry date invalid, in the past or less than 30 days away.

### `PATCH /medicines/:id`

Seller (owner) or admin. Body: any of `name`, `expiryDate`, `batchNumber`, `description`, `stock`. The price is recalculated from the MRP (the price itself cannot be set). Changing `name`, `expiryDate` or `batchNumber` resets the medicine to `pending`. `200`: the medicine. Errors: `400` locked status (`pickup_assigned`, `collected`, `sold`) for non-admins, or an expiry date that fails the 30-day rule; `403` not the owner; `404`.

### `DELETE /medicines/:id`

Seller (owner) or admin. `200`. Errors: `400` locked status for non-admins; `403`; `404`.

## Cart

All cart routes need a signed-in user.

### `GET /cart`

`200`: `data: { _id, items: [{ medicineId: <medicine>, quantity }], totalAmount }`. Returns an empty cart if none exists.

### `POST /cart/add`

Body `{ "medicineId": "...", "quantity": 1 }`. Reserves the medicine for the caller for 15 minutes ([flows.md](flows.md#cart-reservations)). `200`: the cart. Errors: `400` invalid quantity, medicine not `listed`, the caller's own medicine, or reserved by someone else; `404` medicine not found.

### `PATCH /cart/update-quantity`

Body `{ "medicineId": "...", "quantity": 2 }`. `200`: the cart. Errors: `400` quantity below 1; `404` no cart or item not in cart.

### `DELETE /cart/remove/:medicineId`

Removes the item and releases the caller's reservation. `200`: the cart. Errors: `404` no cart.

### `DELETE /cart/clear`

Empties the cart and releases every reservation on its items. `200`.

## Orders

All order routes need a signed-in user.

### `POST /orders`

Creates one `pending` order per seller and reserves the medicines for 30 minutes, in one transaction.

| Field | Type | Notes |
|---|---|---|
| `medicineId` | string | One medicine |
| `items` | string[] | Several medicine IDs |
| `shippingAddress` | string | Optional |

Send `medicineId`, `items` or both; IDs are de-duplicated. `201`: array of created orders. Errors: `400` nothing selected, a medicine not `listed`, the caller's own medicine, or a medicine just reserved by someone else; `404` a medicine not found.

### `GET /orders/my-orders`

`200`: the caller's orders as buyer, newest first, with medicines and seller (`name`, `email`) populated.

### `GET /orders/:id`

Buyer, seller or admin. `200`: the order with medicines, buyer and seller populated. Errors: `403`; `404`.

### `GET /orders/:id/tracking`

Buyer, seller or admin. `200`: `status`, `statusHistory`, `shippedAt`, `deliveredAt`, timestamps, buyer and seller. Errors: `403`; `404`.

### `POST /orders/:id/confirm-delivery`

Buyer only. Sets `status: delivered`. `200`: the order. Errors: `400` already delivered, cancelled, or not paid; `403` not the buyer; `404`.

## Payment

All payment routes need a signed-in user. The flow is explained in [flows.md](flows.md#orders-and-payments).

### `POST /payment/create-order`

Body `{ "orderId": "<order _id>", "currency": "INR" }` (`currency` defaults to `INR`). The amount always comes from the stored order. Creates a Razorpay order and saves its ID on the order.

`200`: the Razorpay order object (`id`, `amount` in paise, `currency`, ...). Errors: `400` no `orderId` or invalid amount; `403` not the buyer; `404`; `409` order no longer `pending`/unpaid; `500` Razorpay error.

### `POST /payment/verify`

```json
{
  "razorpay_order_id": "order_JtY1gT3s5QpA1B",
  "razorpay_payment_id": "pay_JtY2Zc8d9LmN0P",
  "razorpay_signature": "<hex HMAC from Razorpay Checkout>",
  "order_db_id": "<order _id>"
}
```

Field names are snake_case. The call is idempotent.

| Status | Meaning |
|---|---|
| `200` `{ success: true }` | Payment verified; order `paid`, medicines `sold` |
| `200` `{ success: true, alreadyVerified: true }` | The order was already paid; nothing changed |
| `400` | Missing fields, invalid signature, missing `order_db_id`, or the Razorpay order ID does not belong to this order |
| `404` | Order not found or not the caller's |
| `409` | The order expired or an item was sold to someone else. The order is cancelled with `paymentStatus: refund_pending`; the refund must be issued manually. |

## Wallet

All wallet routes need a signed-in user. The wallet is created on first access.

### `GET /wallet/balance`

`200`: `data: { _id, userId, balance, transactions: [ids] }`.

### `GET /wallet/transactions`

`200`: array of transactions, newest first: `{ amount, type: credit|withdrawal, status: pending|completed|failed, medicineId? }`.

### `POST /wallet/withdraw`

```json
{ "amount": 500, "bankDetails": { "accountNumber": "123456789012", "ifsc": "HDFC0000001", "bankName": "HDFC Bank", "accountHolderName": "Asha Patel" } }
```

Deducts the amount at once and creates a pending withdrawal request for an admin. For riders, the verified KYC bank details are used instead of `bankDetails`. `201`: the withdrawal request. Errors: `400` amount not positive or insufficient balance; `403` rider whose bank details are not verified.

## Disputes

All dispute routes need a signed-in user.

### `POST /disputes/raise`

Buyer of the order. `multipart/form-data`: `orderId`, `reason`, `description`, and up to 5 `evidence` image files.

`reason` is one of `Wrong Medicine`, `Expired Medicine`, `Damaged Packaging`, `Counterfeit Suspicion`, `Missing Items`, `Other`.

`201`: the dispute; the order becomes `disputed`. Errors: `400` order not `delivered`, a dispute already open, or an item already reviewed (and schema validation errors for a bad `reason`); `403` not the buyer; `404` order not found.

### `GET /disputes`

Admins see all disputes; users see disputes where they are buyer or seller. `200`: disputes with the order populated, newest first. Errors: `403` for riders.

### `POST /disputes/:disputeId/resolve`

Admin only. Body `{ "status": "resolved" | "rejected", "adminResponse": "..." }`. Rejecting returns the order to `delivered`. `200`: the dispute. Errors: `400` invalid status; `404`.

## Reviews

### `GET /reviews/seller/:sellerId`

Public. `200`: `data: { reviews, averageRating: "4.5", totalReviews }`.

### `GET /reviews/medicine/:medicineId`

Public. `200`: array of reviews with buyer name.

### `POST /reviews/add`

Signed-in buyer. Body `{ "orderId", "medicineId", "rating": 1-5, "comment": "..." }` (`comment` up to 500 characters). `201`: the review. Errors: `400` order not `delivered`, under dispute, or item already reviewed; `403` not the buyer; `404` order not found or medicine not in the order.

## Dashboard

### `GET /dashboard/activity`

Any signed-in user. `200`: up to 8 recent items mixing the caller's listings, orders received as seller, and wallet transactions: `[{ id, type: listing|order|transaction, title, description, timestamp, status }]`.

## Rider

Every `/rider` route needs a signed-in user with role `rider` **and** a `Rider` profile approved by an admin (`403` otherwise).

### `GET /rider/tasks`

`200`: medicines assigned to the caller with status `pickup_assigned`, with seller `name`, `email`, `phone` and `address`. With `?history=true`: the caller's medicines that are `collected`, `listed` or `sold`.

### `GET /rider/stats`

`200`: `data: { totalCollected, pendingPickups, earnings, isActive, trustScore, verificationStatus }`. Errors: `404` no rider profile.

### `PATCH /rider/duty-status`

Body `{ "isActive": true }`. Only riders on duty appear in `GET /admin/available-riders`. `200`: `data: { isActive }`.

### `POST /rider/confirm-collection`

`multipart/form-data`: `medicineId` and a `proof` image. Sets the medicine to `collected`. `200`: the medicine. Errors: `400` no proof; `403` not the assigned rider; `404`.

## KYC

Every `/kyc` route needs role `rider` (the profile does not need to be verified yet). The whole prefix is limited to **5 requests per IP per 24 hours**. How the checks decide is explained in [rider-kyc.md](rider-kyc.md).

### `POST /kyc/upload-docs`

`multipart/form-data`, one file per field, any subset: `aadharFront`, `aadharBack`, `panFront`, `panBack`, `licenseFront`, `licenseBack`, `rcFront`, `rcBack`, `insuranceFront`, `bankProof`, `selfie`. `200`: `data: { documents: { <field>: <Cloudinary URL> } }`. Errors: `400` no files; `404` no rider profile.

### `POST /kyc/verify-aadhar`

No body. Analyses the uploaded Aadhaar front with Groq and matches the name with the profile. `200`: `data: { aadhar: { fullName, dob, gender, pincode, state, district, maskedAadhar, isCrossVerified, verifiedAt } }`. Errors: `400` no Aadhaar photo, analysis failed, or the check failed (status becomes `document_mismatch`).

### `POST /kyc/verify-doc`

Body `{ "docType": "pan" | "license" | "rc" }`. Analyses the matching front image. `200`: `data: { extractedData }`. Errors: `400` missing or invalid `docType`, photo not uploaded, analysis failed, or the check failed.

### `POST /kyc/verify-payout`

No body. Analyses `insuranceFront` and `bankProof` if uploaded. `200`: `data: { results: { insurance?: "extracted_verified" | "rejected_forgery", bank?: "extracted_verified" | "rejected_forgery" } }`.

### `POST /kyc/submit-consent`

Body `{ "consentGiven": true }`. Records consent with time and IP and sets `verificationStatus: verified_pending_admin`, which puts the rider in the admin's queue. `200`: `data: { status }`. Errors: `400` no consent.

## Admin

Every `/admin` route needs role `admin`. Most actions write an `AdminLog` entry.

### Medicines

| Method and path | Body or query | Effect |
|---|---|---|
| `GET /admin/medicines` | `?status=` | All medicines (optionally by status), newest first, with seller |
| `PATCH /admin/medicine/verify/:id` | `{ "action": "approve" \| "reject", "reason": "..." }` | `verified` or `rejected` (with reason). `400` invalid action; `404`. |
| `GET /admin/available-riders` | | Riders with `isActive: true`, with user `name`, `email`, `phone` |
| `POST /admin/assign-rider` | `{ "medicineId", "riderId" }` (`riderId` is the rider's **user** ID) | `pickup_assigned`. `400` medicine not `verified`; `404` medicine or rider not found. |
| `POST /admin/approve-collection` | `{ "medicineId" }` | Credits the seller `round(price × stock)` and sets `listed`. `200`: `{ medicine, wallet }`. `400` not `collected`; `404`. |

### Orders

| Method and path | Body or query | Effect |
|---|---|---|
| `GET /admin/orders` | `?status=` | All orders with buyer and medicines |
| `PATCH /admin/order/status/:id` | `{ "status": "pending" \| "paid" \| "shipped" \| "delivered" \| "cancelled" \| "disputed" }` | Sets the status (no transition check); records `shippedAt` / `deliveredAt`. `400` invalid status; `404`. |

### Withdrawals

| Method and path | Body or query | Effect |
|---|---|---|
| `GET /admin/withdrawals` | `?status=` | Withdrawal requests with user |
| `PATCH /admin/withdrawal/approve/:id` | | `approved`; the matching pending transaction becomes `completed`. `400` already processed; `404`. |
| `PATCH /admin/withdrawal/reject/:id` | `{ "reason": "..." }` | `rejected`; the amount is added back to the wallet and the transaction becomes `failed`. `400`; `404`. |

### Users

| Method and path | Body or query | Effect |
|---|---|---|
| `GET /admin/users` | `?role=&page=1&limit=20` | `{ users, pagination: { page, limit, total, pages } }` |
| `PATCH /admin/user/:id` | `{ "role": "user" \| "rider" \| "admin", "isVerified": true }` | Updates role and/or verified flag. `404`. |
| `DELETE /admin/user/:id` | | Deletes the user document only (not their medicines, orders or wallet). `404`. |

### Rider KYC

| Method and path | Body | Effect |
|---|---|---|
| `GET /admin/kyc/pending` | | Riders with `verificationStatus: verified_pending_admin` |
| `GET /admin/kyc/rider/:id` | | Full rider profile (`:id` is the **Rider** ID), documents, extracted data and forensic notes |
| `PATCH /admin/kyc/verify/:id` | `{ "action": "approve" \| "reject", "reason": "..." }` | Approve: `verified`, `isVerified: true`. Reject: `rejected`. Emails the rider. `400` rider not in `verified_pending_admin` or `document_mismatch`, or invalid action; `404`. |

### Reports

| Method and path | Returns |
|---|---|
| `GET /admin/stats` | `{ totalUsers, totalMedicines, totalRevenue, verificationsPending, sellersActive, ridersActive, totalOrders, pendingWithdrawals, monthlyRevenue[12] }`. Revenue is the sum of completed wallet credits (payouts to sellers), not buyer payments. |
| `GET /admin/logs` | The 20 latest admin log entries with admin name and email |

## Internal jobs

Called by GitHub Actions, not by the client. See [deployment.md](deployment.md#scheduled-jobs).

### `POST /internal/jobs/expire-orders`

Header `x-cron-secret: <CRON_SECRET>`. Cancels orders unpaid for more than 30 minutes and frees their reservations ([flows.md](flows.md#stale-order-expiry)).

| Status | Meaning |
|---|---|
| `200` | `data: { cancelled: <count> }` |
| `401` | Header missing or wrong |
| `503` | `CRON_SECRET` is not set on the server |
