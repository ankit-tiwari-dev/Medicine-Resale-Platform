# Flows

This document explains the business flows in MedAImart and the status values behind them, as the server implements them today. Endpoints are described in detail in [api-reference.md](api-reference.md).

- [Medicine lifecycle](#medicine-lifecycle)
- [Rider pickup](#rider-pickup)
- [Cart reservations](#cart-reservations)
- [Orders and payments](#orders-and-payments)
- [Order status](#order-status)
- [Stale-order expiry](#stale-order-expiry)
- [Wallet and withdrawals](#wallet-and-withdrawals)
- [Disputes and reviews](#disputes-and-reviews)
- [Registration and sign-in](#registration-and-sign-in)

## Medicine lifecycle

A medicine moves through the `status` values defined in `server/src/models/medicine.model.js`:

```mermaid
stateDiagram-v2
    direction LR
    uploaded: uploaded (in the enum, never set)
    [*] --> pending: seller uploads (POST /medicines/upload)
    pending --> verified: admin approves
    pending --> rejected: admin rejects with a reason
    verified --> pickup_assigned: admin assigns a rider
    pickup_assigned --> collected: rider uploads proof
    collected --> listed: admin approves collection, seller wallet credited
    listed --> sold: buyer's payment verified
    sold --> [*]
    verified --> pending: seller edits name, expiry or batch
    rejected --> pending: seller edits name, expiry or batch
    listed --> pending: seller edits name, expiry or batch
```

What happens at each step:

1. **Upload** (`pending`). The seller sends a photo, optionally with data from an earlier `POST /medicines/scan`. If no extracted data is sent, the server asks the Groq vision model for name, expiry date, batch number and MRP. The upload is refused if the model says the item is not a medicine, or if the expiry date is in the past or less than 30 days away. The price is set to 70% of the MRP. The pickup address is copied from the seller's profile.
2. **Admin review** (`verified` or `rejected`). `PATCH /admin/medicine/verify/:id` with `action: "approve"` or `"reject"`.
3. **Rider assignment** (`pickup_assigned`). Only a `verified` medicine can be assigned. See [Rider pickup](#rider-pickup).
4. **Collection** (`collected`). The assigned rider uploads a photo as proof.
5. **Collection approval** (`listed`). The admin approves; the seller's wallet is credited `round(price × stock)` and the medicine becomes visible in the catalogue.
6. **Sale** (`sold`). Set inside the payment transaction. See [Orders and payments](#orders-and-payments).

Editing rules: the seller (or an admin) can edit or delete a medicine unless it is `pickup_assigned`, `collected` or `sold`; admins can edit in any status. Changing the name, expiry date or batch number sends the medicine back to `pending` for a new review.

> The admin approve and reject action does not check the current status, so an admin can also move a medicine to `verified` or `rejected` from later states.

When the Groq API key is missing, or the request sets `forceMock=true`, scans return mock data. When the Groq call fails, the server returns placeholder data ("Manual Entry Required") so the seller can type the details instead.

## Rider pickup

A rider can only work after an admin has approved their KYC ([rider-kyc.md](rider-kyc.md)); every `/rider` route checks `Rider.isVerified`.

```mermaid
sequenceDiagram
    autonumber
    actor A as Admin
    actor R as Rider
    participant API as Express API
    participant DB as MongoDB
    participant CL as Cloudinary

    R->>API: PATCH /rider/duty-status {isActive: true}
    API->>DB: Rider.isActive = true
    A->>API: GET /admin/available-riders
    API->>DB: find riders with isActive true
    API-->>A: riders
    A->>API: POST /admin/assign-rider {medicineId, riderId (user id)}
    API->>DB: medicine must be verified
    API->>DB: medicine.status = pickup_assigned, riderId set, push to rider.assignedTasks
    API->>DB: AdminLog ASSIGN_RIDER
    R->>API: GET /rider/tasks
    API-->>R: pickup_assigned medicines with seller name, phone, address
    R->>API: POST /rider/confirm-collection (multipart: medicineId, proof)
    API->>API: caller must be the assigned rider
    API->>CL: upload proof (rider-proofs)
    API->>DB: medicine.status = collected, pickupProof = URL
    API->>DB: move task from assignedTasks to completedTasks
    A->>API: POST /admin/approve-collection {medicineId}
    API->>DB: medicine must be collected
    API->>DB: create credit Transaction, Wallet.balance += round(price x stock)
    API->>DB: medicine.status = listed, AdminLog APPROVE_COLLECTION
    API-->>A: medicine and wallet
```

`GET /rider/tasks?history=true` returns the rider's medicines that are `collected`, `listed` or `sold`. `GET /rider/stats` returns counts of collected and pending pickups plus the rider's stored `earnings` (nothing in the code updates `earnings` yet).

## Cart reservations

A reservation stops two buyers from buying the same listing. It is stored on the medicine itself as `reservedBy` and `reservedUntil`.

| Action | Effect on the medicine |
|---|---|
| `POST /cart/add` | Refused if the medicine is not `listed`, belongs to the caller, or is reserved by someone else until a future time. Otherwise reserves it for the caller for **15 minutes**. |
| `DELETE /cart/remove/:medicineId` | Clears the reservation if the caller holds it. |
| `DELETE /cart/clear` | Clears the reservation on every medicine in the cart. |
| `POST /orders` | Atomically re-reserves each medicine for the buyer for **30 minutes** (the payment window). Fails if another buyer holds a live reservation. |
| Payment verified | Clears the reservation and marks the medicine `sold`. |
| Order expired or flagged for refund | Clears the reservation if the buyer still holds it. |

`GET /medicines` hides medicines reserved by someone else until their reservation runs out. A signed-in buyer's own reservations stay visible only if the request carries their token (the route does not require one).

## Orders and payments

Checkout has three server calls: create the order, create a Razorpay order, verify the payment.

```mermaid
sequenceDiagram
    autonumber
    actor B as Buyer
    participant C as React client
    participant API as Express API
    participant DB as MongoDB
    participant RZ as Razorpay

    B->>C: Checkout from the cart
    C->>API: POST /orders {items: [medicineIds], shippingAddress}
    API->>DB: every medicine must be listed and not the buyer's own
    rect rgba(127,127,127,0.1)
    note over API,DB: one transaction
    API->>DB: create one pending order per seller
    API->>DB: reserve each medicine for 30 minutes (fails if taken)
    end
    API-->>C: 201 orders
    C->>API: POST /payment/create-order {orderId}
    API->>DB: order must be the buyer's, status pending, paymentStatus pending
    API->>RZ: orders.create(amount from DB, in paise)
    RZ-->>API: razorpay order id
    API->>DB: save razorpayOrderId on the order
    API-->>C: razorpay order
    C->>RZ: open Checkout with VITE_RAZORPAY_KEY_ID
    B->>RZ: pays
    RZ-->>C: razorpay_order_id, razorpay_payment_id, razorpay_signature
    C->>API: POST /payment/verify {...ids, signature, order_db_id}
    API->>API: HMAC-SHA256(order_id|payment_id) equals signature?
    alt signature invalid
        API-->>C: 400 Invalid payment signature
    else razorpayOrderId does not match the order
        API-->>C: 400
    else already paid
        API-->>C: 200 alreadyVerified true
    else order no longer pending (expired or cancelled)
        API->>DB: flag for refund
        API-->>C: 409 item no longer available, payment will be refunded
    else order still pending
        rect rgba(127,127,127,0.1)
        note over API,DB: one transaction
        API->>DB: order: status paid, paymentStatus completed
        API->>DB: each medicine still listed and not held by another buyer: status sold, buyerId set, reservation cleared
        end
        alt a medicine was taken by someone else
            API->>DB: transaction rolled back, flag for refund
            API-->>C: 409 item no longer available, payment will be refunded
        else all claimed
            API-->>C: 200 Payment verified successfully
        end
    end
```

**Flag for refund** sets the order to `status: cancelled`, `paymentStatus: refund_pending`, stores the Razorpay payment ID, and frees the buyer's reservations. The refund itself is **not automated**: nothing calls the Razorpay refund API, so an operator must refund `refund_pending` payments from the Razorpay dashboard. The `refunded` and `failed` payment statuses exist in the schema but no code sets them.

Payment status values (`Order.paymentStatus`):

```mermaid
stateDiagram-v2
    direction LR
    [*] --> pending: order created
    pending --> completed: signature valid and items claimed
    pending --> refund_pending: paid, but order expired or an item was sold
    note right of refund_pending: refund is done by hand in Razorpay
```

The client sends all cart items in one `POST /orders`. When they belong to several sellers, the server creates several orders, but the client currently opens checkout for the first order only.

## Order status

`Order.status` values and what changes them:

```mermaid
stateDiagram-v2
    direction LR
    [*] --> pending: POST /orders
    pending --> paid: payment verified
    pending --> cancelled: expiry job (30 min unpaid)
    pending --> cancelled: late payment flagged for refund
    paid --> shipped: admin
    paid --> delivered: buyer confirms, or admin
    shipped --> delivered: buyer confirms, or admin
    delivered --> disputed: buyer raises a dispute
    disputed --> delivered: admin rejects the dispute
    disputed --> disputed: admin resolves the dispute
    delivered --> [*]
    cancelled --> [*]
```

- **Buyer confirmation** (`POST /orders/:id/confirm-delivery`) needs `paymentStatus: completed` and an order that is not already `delivered` or `cancelled`.
- **Admin updates** (`PATCH /admin/order/status/:id`) accept any of the six statuses without checking the current one. They set `shippedAt` or `deliveredAt` where relevant.
- Every change appends `{status, at, by}` to `statusHistory`, where `by` is `system`, `payment`, `buyer` or `admin`. `GET /orders/:id/tracking` returns this history.

## Stale-order expiry

An order that is never paid would hold its medicines for ever. The `expireStaleOrders` job (`server/src/jobs/expireStaleOrders.js`) cancels orders that are still unpaid 30 minutes after creation. It runs when GitHub Actions calls the internal endpoint every 5 minutes.

```mermaid
sequenceDiagram
    autonumber
    participant GH as GitHub Actions<br/>scheduled-jobs.yml (*/5 * * * *)
    participant API as Express API
    participant DB as MongoDB

    GH->>API: POST /api/v1/internal/jobs/expire-orders<br/>x-cron-secret: CRON_SECRET
    alt CRON_SECRET not set on the server
        API-->>GH: 503 Scheduled jobs are not configured
    else header missing or wrong
        API-->>GH: 401 Invalid cron secret
    else secret matches
        API->>DB: find orders: status pending, paymentStatus pending, createdAt older than 30 min
        loop each stale order
            API->>DB: updateOne where still pending and unpaid: status cancelled, push history (by system)
            opt the update changed the order
                API->>DB: clear reservedBy and reservedUntil on its medicines that are still listed and reserved by this buyer
            end
        end
        API-->>GH: 200 {cancelled: n}
    end
```

The update re-checks the status, so an order paid between the find and the update is left alone, and a medicine now reserved by another buyer keeps that reservation. GitHub may start scheduled runs late or skip them when busy, so an order can stay pending somewhat longer than 30 minutes. Payment verification handles that case: a payment for an expired order is flagged for refund. Setup is in [deployment.md](deployment.md#scheduled-jobs).

## Wallet and withdrawals

```mermaid
flowchart TD
    A[Admin approves collection] -->|credit Transaction, completed| W[(Wallet balance)]
    W --> R[User requests withdrawal<br/>POST /wallet/withdraw]
    R -->|balance reduced atomically if enough funds| P[WithdrawRequest pending<br/>Transaction withdrawal pending]
    P --> AP{Admin decides}
    AP -->|approve| OK[WithdrawRequest approved<br/>Transaction completed]
    AP -->|reject| NO[WithdrawRequest rejected<br/>Transaction failed<br/>amount added back to balance]
```

- The wallet is created on first use (`GET /wallet/balance`, a credit or a withdrawal).
- The balance is reduced with a single conditional update (`balance >= amount`), so two withdrawals cannot overspend.
- Approval only records the decision. No payout API is called; the transfer is made outside the app. The `processed` status is never set.
- Riders can withdraw only once their KYC bank details are marked verified, and the stored KYC bank details replace any sent in the request.

## Disputes and reviews

A buyer can either dispute or review a delivered order, not both:

| | Dispute (`POST /disputes/raise`) | Review (`POST /reviews/add`) |
|---|---|---|
| Who | The order's buyer | The order's buyer |
| Order must be | `delivered`, with `disputeStatus: none` | `delivered`, with `disputeStatus: none` |
| Blocked when | Any item in the order is already reviewed | The order has a dispute, or that item is already reviewed |
| Effect | Creates a `Dispute`; order becomes `disputed`, `disputeStatus: pending` | Creates a `Review` (rating 1 to 5); marks the order item `isReviewed` |

Dispute reasons: `Wrong Medicine`, `Expired Medicine`, `Damaged Packaging`, `Counterfeit Suspicion`, `Missing Items`, `Other`. Up to 5 evidence images can be attached.

An admin resolves a dispute with `POST /disputes/:disputeId/resolve` and `status: resolved` or `rejected`. Rejecting returns the order to `delivered`; resolving leaves it `disputed` with `disputeStatus: resolved`. Resolution does not move money. Users see disputes where they are the buyer or the seller; riders cannot see disputes.

## Registration and sign-in

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant API as Express API
    participant DB as MongoDB
    participant G as Gmail API

    U->>API: POST /auth/register {name, email, password, phone?, role?}
    API->>API: role must be user (default) or rider, else 400
    API->>DB: upsert Otp {email, hashed OTP, hashed password, role}
    API->>G: send 6-digit code (valid 10 min)
    API-->>U: 201 {sessionId, email}
    U->>API: POST /auth/verify-otp {email or sessionId, otp}
    API->>DB: create User (isVerified true, role re-checked), and a Rider profile if role is rider
    API->>DB: delete Otp
    API-->>U: 200 user + accessToken, cookies set
```

Signing up as a rider (`/register-rider` in the client) sends `role: "rider"`; the new `Rider` profile starts unverified and off duty. Google sign-in skips the OTP step and creates a `user` account on first login. No sign-up path creates an admin; see [Create an admin account](development.md#create-an-admin-account).
