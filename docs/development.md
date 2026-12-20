# Development

How-to guides for working on MedAImart locally. For first-time setup, follow the [Quickstart](../README.md#quickstart) first.

## Run the tests

```bash
npm test --prefix server   # Jest + Supertest
npm test --prefix client   # Vitest + Testing Library
npm run lint --prefix client
```

The server tests need no database or secrets: they start a throwaway MongoDB with `mongodb-memory-server` (a single-node replica set for the payment tests, because those use transactions) and the `test` script sets dummy JWT and Razorpay values. The first run downloads a MongoDB binary, so it needs internet access.

| Suite | Covers |
|---|---|
| `server/test/health.test.js` | `GET /health` returns `200` with the database up and `503` with it down |
| `server/test/payment.test.js` | Payment verification: success, no double-selling, reservations held by others, expired orders, idempotency, forged signatures; create-order refusing non-pending orders |
| `server/test/jobs.test.js` | `expireStaleOrders` and the `x-cron-secret` check on its endpoint |
| `server/test/auth-security.test.js` | Sign-up roles (default `user`, riders get a `Rider` profile, no other role at sign-up or via profile update), admin user routes closed to non-admins, codes kept out of the logs, used and expired codes rejected |
| `client/src/**/*.test.jsx` | Checkout, landing page, forgot password, raise dispute, and load-error states |

CI runs the same commands on every pull request; see [deployment.md](deployment.md#cicd-pipeline).

## MongoDB replica set

Creating an order and verifying a payment run inside MongoDB transactions, which need a replica set. A standalone `mongod` fails with an error like `Transaction numbers are only allowed on a replica set member or mongos`.

The simplest option is a free MongoDB Atlas cluster, which is always a replica set. For a local database, start a single-node replica set with Docker:

```bash
docker run -d --name medaimart-mongo -p 27017:27017 mongo:7 --replSet rs0 --bind_ip_all
docker exec medaimart-mongo mongosh --quiet --eval "rs.initiate({_id: 'rs0', members: [{_id: 0, host: 'localhost:27017'}]})"
```

Then set `MONGODB_URI=mongodb://localhost:27017/?replicaSet=rs0` in `server/.env`. The server adds the `MedAImart` database name when the URI has none.

## Running without third-party keys

Only MongoDB, the JWT secrets and the Razorpay keys are needed to start the server. Without the others:

| Missing | What happens |
|---|---|
| `GROQ_API_KEY` | Medicine scans and uploads use mock data ("Mock Medicine NN", expiry one year ahead, MRP 100). Rider KYC document checks fail with `400`. You can also force mock data with `forceMock=true` on `POST /medicines/scan` or `/medicines/upload`. |
| Cloudinary variables | The server logs a warning at start-up, and every image upload (medicines, avatars, KYC, proofs, evidence) fails with `500`. |
| `CLIENT_ID`, `CLIENT_SECRET`, `REDIRECT_URI` | Google sign-in fails. |
| `SYSTEM_REFRESH_TOKEN` | No emails are sent. Registration and resend still succeed; forgot-password returns `500`. To read a code without email, see [Verification codes in local development](#verification-codes-in-local-development). |
| `CRON_SECRET` | `POST /internal/jobs/expire-orders` returns `503`; nothing else is affected. |

For checkout, use Razorpay **test mode** keys and Razorpay's test cards.

## Verification codes in local development

The server never writes verification codes to its logs, except in local development. With `NODE_ENV=development` in `server/.env`, each code issued for registration, resend or password reset is logged at `debug` level (console and `logs/combined.log`), so you can finish the flow without a working mailer. With any other `NODE_ENV`, the server logs only that a code was issued, without the code or the email address.

There is no fixed test code: every account, including test accounts, receives a random 6-digit code.

## Create an admin account

Sign-up only creates `user` and `rider` accounts, and there is no seed script. An admin is made either by an existing admin (`PATCH /admin/user/:id` with `role: "admin"`) or, for the first one, directly in the database. Register a normal account through the app, then set its role, for example in `mongosh`:

```js
db.users.updateOne({ email: "you@example.com" }, { $set: { role: "admin" } })
```

Sign out and in again so the client picks up the new role.

## Docker and PM2 files

`server/` contains a `Dockerfile`, a `docker-compose.yml` and a PM2 `ecosystem.config.js`. Production does not use them (Render runs `npm start`), and they need changes before they work for local development:

- `docker-compose.yml` publishes port `5001`, but the server listens on `PORT`, which the Dockerfile sets to `5000`. Set `PORT=5001` in `server/.env` or change the port mapping.
- The compose `mongo` service is a standalone `mongod`, so checkout fails (see [MongoDB replica set](#mongodb-replica-set)), and `MONGODB_URI` must point at `mongodb://mongo:27017` yourself.
- The image runs as the `node` user in `/app`, which is owned by root, so winston may not be able to create its `logs/` folder.
- `ecosystem.config.js` starts `src/index.js` in PM2 cluster mode with one process per CPU.

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| Browser console shows a CORS error | Add the client's origin (no trailing slash) to `FRONTEND_URL` or `CORS_ORIGIN` on the server and restart it. |
| Checkout fails with a transaction error | The database is not a replica set; see above. |
| `429` with "Too many requests" | A rate limit was hit. KYC allows only 5 requests per IP per day; restart the server to reset the in-memory counters locally. |
| Every request returns `401` after a day | The access token expired and the refresh failed. Sign in again. |
| First request to the production API takes about a minute | The free Render instance was asleep. The keep-alive workflow pings it every 5 minutes; see [deployment.md](deployment.md#keep-alive). |
| Upload refused: "Expiry must be at least 30 days from today" | Working as intended; listings must expire at least 30 days after upload. |
