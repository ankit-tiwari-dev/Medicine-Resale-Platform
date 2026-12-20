# Pages and routing

All routes are defined in `src/routes/AppRouter.jsx`. Pages live in `src/pages/<area>/`.

## Route guard

`ProtectedRoute` (`src/routes/ProtectedRoute.jsx`) wraps protected routes:

- While the session is being checked, it shows "Loading session...".
- Signed-out users are redirected to `/login`.
- With a `roles` prop, a user whose role is not listed is sent to their own home: `/admin` for admins, `/rider` for riders, `/dashboard` for everyone else.
- Without `roles`, any signed-in user may enter.

The client guard only controls navigation; the server enforces every permission again ([docs/architecture.md](../../docs/architecture.md#authorisation)).

## Public pages (`PublicLayout`: header and footer)

| Route | Page | Guard |
|---|---|---|
| `/` | `LandingPage` | none |
| `/browse` | `BrowseMedicinesPage`: catalogue with search, filters and sorting | none |
| `/browse/:id` | `MedicineDetailsPage` | none |
| `/cart` | `CartPage` (guest or signed-in cart) | none |
| `/auth/callback` | `OAuthCallbackPage`: stores the tokens after Google sign-in | none |
| `/disputes` | `DisputesPage` | signed in |
| `/disputes/raise` | `RaiseDisputePage` | signed in |
| `/reviews/seller/:sellerId` | `SellerReviewsPage` | none |
| `/reviews/medicine/:medicineId` | `MedicineReviewsPage` | none |
| `/privacy`, `/terms` | `PrivacyPolicyPage`, `TermsOfServicePage` | none |

## Sign-in pages (`AuthSplitLayout`)

| Route | Page |
|---|---|
| `/login` | `LoginPage`: email and password, or Google |
| `/register` | `RegisterPage`: creates a `user` account |
| `/register-rider` | `RiderRegisterPage`: creates a `rider` account |
| `/verify-otp` | `OtpVerificationPage`: enters the emailed code |
| `/forgot-password` | `ForgotPasswordPage`: requests a code and sets a new password |

After login, admins go to `/admin`; everyone else returns to the page they came from or `/dashboard` (riders are then redirected to `/rider` by the guard). An unverified login goes to `/verify-otp`.

## User dashboard (`/dashboard`, `AppLayout`, role `user`)

| Route | Page |
|---|---|
| `/dashboard` | `DashboardHomePage`: overview and recent activity |
| `/dashboard/my-medicines` | `MyMedicinesPage`: the seller's listings and their status |
| `/dashboard/upload-medicine` | `UploadMedicinePage`: photo, AI scan, upload |
| `/dashboard/wallet` | `WalletPage`: balance, transactions, withdrawal request |
| `/dashboard/orders` | `OrdersPage` |
| `/dashboard/orders/:id` | `OrderDetailsPage` |
| `/dashboard/profile` | `ProfilePage`: details, address, bank details, avatar |
| `/dashboard/cart` | `CartPage` |

## Buyer pages (`/buyer`, `AppLayout`, role `user`)

| Route | Page |
|---|---|
| `/buyer/cart` | `BuyerCartPage` |
| `/buyer/checkout?orderId=...` | `CheckoutPage`: opens Razorpay Checkout and verifies the payment |
| `/buyer/orders/:id/tracking` | `OrderTrackingPage`: status history |
| `/buyer/orders/:id/confirm-delivery` | `ConfirmDeliveryPage` |

Checkout starts in `CartPage`: it creates the order(s) with `POST /orders` and navigates to `/buyer/checkout` with the first order's ID.

## Rider portal (`/rider`, `RiderLayout`, role `rider`)

| Route | Page |
|---|---|
| `/rider` | `RiderDashboardPage` |
| `/rider/tasks` | `RiderTasksPage`: assigned pickups |
| `/rider/confirm-collection` | `RiderConfirmCollectionPage`: upload proof |
| `/rider/stats` | `RiderStatsPage` |
| `/rider/kyc/upload-docs` | `RiderKycUploadPage` |
| `/rider/kyc/verify-docs` | `RiderKycVerificationPage`: Aadhaar, PAN, licence, RC and payout checks |
| `/rider/kyc/consent` | `RiderKycConsentPage` |

The rider's task and stats pages call `/rider` endpoints, which return `403` until an admin approves the rider's KYC ([docs/rider-kyc.md](../../docs/rider-kyc.md)).

## Admin console (`/admin`, `AdminLayout`, role `admin`)

| Route | Page |
|---|---|
| `/admin` | `AdminDashboardPage`: totals and monthly revenue |
| `/admin/medicines-review` | `AdminMedicinesReviewPage`: approve or reject listings, approve collections |
| `/admin/riders-kyc` | `AdminRidersKycPage`: KYC queue and decisions |
| `/admin/assign-rider` | `AdminAssignRiderPage` |
| `/admin/orders` | `AdminOrdersPage`: change order status |
| `/admin/withdrawals` | `AdminWithdrawalsPage` |
| `/admin/users` | `AdminUsersPage`: roles, verification, deletion |
| `/admin/disputes` | `AdminDisputesPage` |
| `/admin/logs` | `AdminLogsPage`: latest admin actions |
| `/admin/stats` | `AdminStatsPage` |

## Redirects and fallback

| Route | Goes to |
|---|---|
| `/sell` | `/register` |
| `/profile` | `/dashboard/profile` |
| anything else | `NotFoundPage` |
