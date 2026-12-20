# MedAImart client

The React + Vite frontend for [MedAImart](../README.md), a marketplace for reselling verified, unexpired medicines. It is deployed on Vercel at https://medaimart.vercel.app.

> The Search Console steps below use the original address, `https://medicine-resale-platform.vercel.app`, on purpose: the Search Console property is tied to that address, which still serves the same app.

## Google Search Console Site Verification

To verify ownership of the home page URL (`https://medicine-resale-platform.vercel.app`) in Google Search Console, you can use either of the following two options:

### Option A: Via Meta Tag (Recommended)

1. Log in to your [Google Search Console](https://search.google.com/search-console).
2. Add your website property: `https://medicine-resale-platform.vercel.app`.
3. Choose the **HTML tag** verification method.
4. Copy the unique verification string from the `content="..."` attribute of the provided meta tag.
   - *Example:* If Google gives you `<meta name="google-site-verification" content="ABC_123_xyz..." />`, your token is `ABC_123_xyz...`.
5. Go to your hosting dashboard (e.g., Vercel / Netlify / AWS).
6. Under **Environment Variables**, add:
   ```env
   VITE_GOOGLE_SITE_VERIFICATION=your_token_here
   ```
7. Re-deploy the application. The build system will automatically inject this token into the home page's `<meta name="google-site-verification" content="..." />` tag.
8. Click **Verify** in the Google Search Console dashboard.

### Option B: Via HTML File Upload

1. Log in to [Google Search Console](https://search.google.com/search-console).
2. Choose the **HTML file** verification method and download the verification file (e.g., `googlee0b7a8d5b8830113.html`).
3. Place this downloaded file directly into the `client/public/` folder of this repository:
   ```bash
   client/public/googlee0b7a8d5b8830113.html
   ```
4. Commit and push the file to redeploy. Because the `public` directory is served at the root in Vite, Vercel will host this file directly at:
   `https://medicine-resale-platform.vercel.app/googlee0b7a8d5b8830113.html`
5. Click **Verify** in the Google Search Console dashboard.

---

## Development

```bash
npm ci
npm run dev       # http://localhost:5173
npm test          # Vitest
npm run lint      # ESLint
npm run build     # production build in dist/
npm run preview   # serve the build locally
```

Create `client/.env` with `VITE_API_URL` and `VITE_RAZORPAY_KEY_ID`; see the root [README](../README.md#environment-variables).

## Documentation

- [Architecture](docs/ARCHITECTURE.md): folder layout, providers, API layer, auth and cart state
- [Pages and routing](docs/PAGES_AND_ROUTING.md)
- [Components](docs/COMPONENTS.md)
- [Theming](docs/THEMING.md)
