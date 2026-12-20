# Client architecture

How the React client is organised: folders, providers, how it calls the API, and where state lives. For routes see [PAGES_AND_ROUTING.md](PAGES_AND_ROUTING.md); for the server side see [docs/architecture.md](../../docs/architecture.md).

**Stack:** React 19, Vite 7, React Router 7, Tailwind CSS 4 (through `@tailwindcss/postcss`), Axios, Framer Motion, lucide-react and react-icons, react-hot-toast. Tests use Vitest, jsdom and Testing Library.

## Folder layout

```
client/
├── index.html              meta tags, fonts, favicons, Search Console token placeholder
├── public/                 favicons, app icons, og-image.png
├── vercel.json             rewrites every path to index.html
├── vite.config.js          React plugin and Vitest config (jsdom, src/**/*.test.jsx)
└── src/
    ├── main.jsx            entry: StrictMode > ThemeProvider > App, imports styles/global.css
    ├── App.jsx             ErrorBoundary > AuthProvider > CartProvider > AppRouter
    ├── api/                axiosInstance.js and one module per API resource
    ├── assets/             brand marks (assets/brand/), landing photos
    ├── components/
    │   ├── common/         Button, AppLogo, EmptyState, MedicineCard, modals, badges...
    │   ├── forms/          FormInput
    │   ├── landing/        landing page sections
    │   ├── layout/         Header, Footer, AdminFigmaHeader, AdminSidebar, AppShell...
    │   └── legal/          LegalPageLayout for privacy and terms
    ├── context/            AuthContext, CartContext
    ├── hooks/              useAuth, useApiQuery, useAsyncAction
    ├── layouts/            PublicLayout, AuthSplitLayout, AppLayout, RiderLayout, AdminLayout
    ├── pages/              public/, user/, buyer/, rider/, admin/
    ├── routes/             AppRouter (route tree), ProtectedRoute (role guard)
    ├── services/           older service wrappers; only medicineService is still used
    ├── styles/global.css   Tailwind import, @theme tokens, base styles
    ├── theme/              ThemeContext, light and dark palettes, typography
    └── utils/              constants (API_BASE_URL, ROLES, STORAGE_KEYS), storage, errors
```

## Provider stack

```mermaid
flowchart TD
    M[main.jsx: StrictMode] --> T[ThemeProvider<br/>light or dark palette]
    T --> E[ErrorBoundary]
    E --> A[AuthProvider<br/>user, tokens, login, OTP]
    A --> C[CartProvider<br/>guest cart or server cart]
    C --> R[AppRouter<br/>BrowserRouter + routes]
```

## Calling the API

All requests go through one Axios instance, `src/api/axiosInstance.js`:

- **Base URL:** `API_BASE_URL` from `src/utils/constants.js`, which reads `VITE_API_BASE_URL`, then `VITE_API_URL`, then falls back to `http://localhost:5000/api/v1`.
- **Credentials:** `withCredentials: true`, so the server's auth cookies are sent too.
- **Request interceptor:** adds `Authorization: Bearer <access token>` from `localStorage`.
- **Response interceptor:**
  - `429`: attaches `error.rateLimitInfo.retryAfter` and rejects, so the UI can show a wait message.
  - `401` on a non-auth route: calls `POST /auth/refresh-token` once (sending the stored refresh token), queues other requests that fail meanwhile, saves the new tokens and retries. If the refresh fails, it clears the stored session and redirects to `/login`.
  - In development, logs each response's `X-Request-ID`.

Each resource has a module in `src/api/` that exports small functions returning the Axios promise:

| Module | Endpoints |
|---|---|
| `authApi.js` | register, verify OTP, resend OTP, login, refresh, logout, me, profile, avatar, forgot and reset password; `getGoogleOAuthUrl()` builds the `/auth/google` link |
| `medicineApi.js` | browse, details, scan, upload, update, delete, my medicines |
| `cartApi.js` | get, add, update quantity, remove, clear |
| `orderApi.js` | create, my orders, details, tracking, confirm delivery |
| `paymentApi.js` | create Razorpay order, verify payment |
| `walletApi.js` | balance, transactions, withdraw |
| `disputeApi.js`, `reviewApi.js` | raise, list and resolve disputes; add and read reviews |
| `riderApi.js`, `kycApi.js` | rider tasks, stats, duty status, collection proof; the five KYC steps |
| `adminApi.js` | every `/admin` endpoint |
| `dashboardApi.js`, `systemApi.js` | dashboard activity; health check |

`src/services/medicineService.js` is an older wrapper still used by the browse and medicine details pages. `src/services/api.js`, `authService.js` and `orderService.js` are not imported anywhere.

The endpoints themselves are documented in [docs/api-reference.md](../../docs/api-reference.md).

### Using the API in a page

For data a page loads on mount, use `useApiQuery(fetcher, immediate = true)`. It returns `{ data, loading, error, execute, setData }`; `data` is the response's `data.data` field, and errors become a message string instead of throwing.

```jsx
import { useApiQuery } from "../../hooks/useApiQuery";
import { getAdminStats } from "../../api/adminApi";

const { data: stats, loading, error, execute: reload } = useApiQuery(getAdminStats);
```

For actions (forms, buttons), call the API function directly and show the result with `react-hot-toast`. `extractErrorMessage(error, fallback)` from `src/utils/errors.js` returns the server's `message`. `useAsyncAction(fn)` wraps an action with `loading` and `error` state and rethrows errors.

```jsx
import toast from "react-hot-toast";
import { approveWithdrawal } from "../../api/adminApi";
import { extractErrorMessage } from "../../utils/errors";

try {
  await approveWithdrawal(id);
  toast.success("Withdrawal approved");
} catch (error) {
  toast.error(extractErrorMessage(error, "Could not approve the withdrawal"));
}
```

## State

The client uses React context and local component state; there is no Redux or other store.

### Auth (`src/context/AuthContext.jsx`, read with `useAuth()`)

| Value | Description |
|---|---|
| `user` | The signed-in user, cached in `localStorage` (`current_user`) |
| `isAuthenticated`, `loading` | `loading` is true until the stored token has been checked against `GET /auth/me` |
| `isSubmitting`, `rateLimit` | Form state; `rateLimit` is set after a `429` |
| `otpSession`, `setOtpSession` | Email and session ID between registration and OTP entry |
| `login`, `register`, `submitOtp`, `resendVerificationOtp`, `resetPassword` | Return `{ success, message?, user?, otpRequired? }` instead of throwing |
| `updateProfile`, `uploadUserAvatar`, `refreshUser`, `logout` | Profile updates and session control |

Tokens are stored in `localStorage` under `access_token` and `refresh_token` (see `src/utils/storage.js`). After Google sign-in, `/auth/callback` (`OAuthCallbackPage`) reads both tokens from the URL, stores them and loads the user.

### Cart (`src/context/CartContext.jsx`, read with `useCart()`)

Exposes `cartItems`, `cartCount`, `loading`, `addToCart`, `removeFromCart`, `updateQuantity` and `clearCart`. Signed-out visitors get a guest cart in `localStorage` (`guestCart`, synced across tabs). After sign-in, the guest items are added to the server cart and the guest cart is cleared. Adding to the server cart also reserves the medicine for 15 minutes ([flows.md](../../docs/flows.md#cart-reservations)).

### Theme

`ThemeProvider` in `src/theme/ThemeContext.js`; see [THEMING.md](THEMING.md).
