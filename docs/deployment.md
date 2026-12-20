# Deployment

How MedAImart is built, deployed and kept running. The client runs on Vercel, the server on Render, the database on MongoDB Atlas, and GitHub Actions runs CI, the server deploy and two scheduled jobs.

| Part | Where | Address |
|---|---|---|
| Client | Vercel, root directory `client/` | https://medaimart.vercel.app (also https://medicine-resale-platform.vercel.app) |
| Server | Render web service, root directory `server/` | https://medicine-resale-platform.onrender.com |
| Database | MongoDB Atlas | |

## CI/CD pipeline

```mermaid
flowchart TD
    PR[Pull request] --> CI
    Push[Push to main] --> CI
    Weekly[Schedule: Mondays 03:00 UTC] --> CI
    subgraph CI[ci.yml]
        direction LR
        CJ[client job:<br/>npm ci, lint, test, build]
        SJ[server job:<br/>npm ci, test]
    end
    CI -->|completed| Check{Succeeded, on main,<br/>started by a push?}
    Check -->|yes| Deploy[deploy.yml:<br/>POST RENDER_DEPLOY_HOOK_URL]
    Check -->|no| Stop[No deploy]
    Deploy --> Render[Render builds and<br/>starts the server]
    Push --> Vercel[Vercel Git integration<br/>builds and deploys the client]
    PR --> Preview[Vercel preview deployment]
```

- **CI** (`.github/workflows/ci.yml`) runs on Node 22 with two parallel jobs. A newer push to the same branch cancels the older run. The weekly run catches breakage from runner or dependency changes; it never deploys.
- **Server deploy** (`.github/workflows/deploy.yml`) runs after CI completes on `main` and calls the Render deploy hook only if CI succeeded on a push. It fails with a clear error if the `RENDER_DEPLOY_HOOK_URL` secret is missing.
- **Client deploy** is handled by Vercel's own GitHub integration, independent of CI. A push to `main` deploys to production even if CI fails.

## Set up the server on Render

1. Create a **Web Service** from the repository with root directory `server`, build command `npm ci` and start command `npm start`.
2. Add the server environment variables from the [README](../README.md#environment-variables). Set `NODE_ENV=production` and list both client addresses in `FRONTEND_URL`, comma-separated.
3. In Google Cloud, add `https://<your-service>.onrender.com/api/v1/auth/callback` as an authorised redirect URI and use it as `REDIRECT_URI`.
4. Turn off Render's own auto-deploy, so only CI-tested commits deploy. Copy the service's **Deploy Hook** URL (Settings > Deploy Hook) into the GitHub secret `RENDER_DEPLOY_HOOK_URL`.

## Set up the client on Vercel

1. Import the repository with root directory `client`. Vercel detects Vite (`npm run build`, output `dist`).
2. Set `VITE_API_URL` to the Render URL plus `/api/v1`, and `VITE_RAZORPAY_KEY_ID`. Optionally set `VITE_GOOGLE_SITE_VERIFICATION` ([client/README.md](../client/README.md)).
3. `client/vercel.json` rewrites every path to `index.html`, so deep links such as `/dashboard/orders` work.

Vite variables are baked in at build time: redeploy after changing them.

## GitHub Actions variables and secrets

Set these under **Settings > Secrets and variables > Actions**.

| Name | Kind | Used by | Value |
|---|---|---|---|
| `RENDER_DEPLOY_HOOK_URL` | Secret | `deploy.yml` | Render deploy hook URL |
| `CRON_SECRET` | Secret | `scheduled-jobs.yml` | Same value as `CRON_SECRET` on Render |
| `RENDER_API_URL` | Variable | `scheduled-jobs.yml` | Server base URL, e.g. `https://medicine-resale-platform.onrender.com` |
| `RENDER_HEALTH_URL` | Variable | `keep-alive.yml` | `https://medicine-resale-platform.onrender.com/api/v1/health` |

The scheduled workflows skip themselves while their variable is empty.

## Scheduled jobs

`.github/workflows/scheduled-jobs.yml` runs every 5 minutes (`*/5 * * * *`) and can be started by hand (**Actions > Scheduled jobs > Run workflow**). It sends:

```bash
curl -X POST -H "x-cron-secret: $CRON_SECRET" "$RENDER_API_URL/api/v1/internal/jobs/expire-orders"
```

with retries and a 90-second timeout, because a sleeping Render instance takes up to a minute to wake. The job cancels orders unpaid for 30 minutes; see [flows.md](flows.md#stale-order-expiry).

To run the job against a local server:

```bash
curl -X POST -H "x-cron-secret: $CRON_SECRET" http://localhost:5000/api/v1/internal/jobs/expire-orders
```

## Keep-alive

Render's free plan stops an instance after 15 minutes without traffic. `.github/workflows/keep-alive.yml` sends `GET /api/v1/health` every 5 minutes. The health endpoint pings MongoDB, so the same request also keeps the Atlas cluster active.

## Limits of GitHub schedules

- 5 minutes is the shortest interval GitHub allows.
- Runs can start late, or be skipped, when GitHub is busy.
- GitHub disables scheduled workflows in a public repository after 60 days without commits. Re-enable them from the **Actions** tab.
