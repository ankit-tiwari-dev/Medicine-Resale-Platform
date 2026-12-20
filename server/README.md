# MedAImart server

The Express 5 + Mongoose REST API for [MedAImart](../README.md). It serves everything under `/api/v1` and runs on Render at https://medicine-resale-platform.onrender.com.

## Run it

```bash
npm ci
npm run dev    # http://localhost:5000, reloads on change
npm test       # Jest against an in-memory MongoDB, no secrets needed
npm start      # plain Node, as in production
```

Create `server/.env` first; every variable is listed in the root [README](../README.md#environment-variables). The database must be a MongoDB replica set ([why](../docs/development.md#mongodb-replica-set)).

## Layout

```
src/
  index.js          connects to MongoDB, then starts the HTTP server
  server.js         Express app: middleware, routers, error handler, /api/v1/health
  config/           MongoDB, Cloudinary and Google OAuth clients
  routes/           one router per resource (auth, medicines, cart, orders, payment,
                    wallet, disputes, reviews, dashboard, rider, kyc, admin, internal)
  controllers/      request handlers, one file per router
  models/           Mongoose schemas (User, Medicine, Order, Cart, Wallet, Transaction,
                    WithdrawRequest, Rider, Dispute, Review, Otp, AdminLog)
  middlewares/      auth and roles, security (helmet, sanitising, rate limits), uploads
  jobs/             expireStaleOrders (run through /internal/jobs/expire-orders)
  utils/            ApiError, ApiResponse, asyncHandler, JWT, logger, mailer,
                    Cloudinary upload, Groq OCR
test/               health, payment and order-expiry tests
```

## Documentation

- [API reference](../docs/api-reference.md)
- [Architecture](../docs/architecture.md): request pipeline, data model, security
- [Flows](../docs/flows.md): medicine, order, payment, rider and wallet flows
- [Rider KYC](../docs/rider-kyc.md)
- [Development](../docs/development.md) and [deployment](../docs/deployment.md)
