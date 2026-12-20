# Shared components

Reusable components in `src/components/`. They style themselves with the theme tokens described in [THEMING.md](THEMING.md) (`bg-primary`, `text-foreground`, `border-border` and so on) rather than fixed colours. Import paths are relative; the project has no `@/` alias.

## Common (`components/common/`)

| Component | Export | Props | Use for |
|---|---|---|---|
| `Button` | default | `variant` (`primary`, `secondary`, `outline`, `ghost`, `danger`, `link`; default `primary`), `size` (`sm`, `md`, `lg`, `icon`; default `md`), `loading`, `disabled`, `className`, plus any `<button>` attribute | Every button. `loading` shows a spinner and disables it. |
| `PrimaryButton` | named | `children`, `loading`, `disabled`, `type`, `onClick`, `className` | Older button; not imported by any page. Prefer `Button`. |
| `AppLogo` | named | `size` (`sm`, `md`, `lg`), `tone` (`auto`, `light`, `dark`), `label`, `showWordmark`, `className` | The brand mark and wordmark. `tone="auto"` follows the theme; `label` adds a tag such as "Admin" or "Rider". |
| `ThemeSwitcher` | default | none | Light/dark toggle button |
| `EmptyState` | default | `title`, `message`, `actionLink` (default `/browse`), `actionLabel` | Empty lists |
| `LoadError` | default | `message`, `onRetry` | A failed load with a retry button |
| `DataState` | named | `loading`, `error` | Inline loading or error text |
| `AlertMessage` | named | `variant` (default `error`), `message` | Inline form messages |
| `ConfirmationModal` | default | `isOpen`, `onClose`, `onConfirm`, `title`, `message`, `confirmLabel`, `cancelLabel`, `variant` (`danger`, `warning`, `info`), `loading` | Confirming destructive admin actions |
| `TrustBadge` | default | `variant` (`info`, `success`, `warning`, `danger`, `neutral`), `className`, `children` | Small status pills |
| `MedicineCard` | default | `medicine`, `loading` | A medicine in the catalogue grid (shows a skeleton while `loading`) |
| `PageHeader` | named | `title`, `subtitle` | Page titles in dashboards |
| `ErrorBoundary` | default | `children` | Wraps the whole app in `App.jsx` |

```jsx
import Button from "../../components/common/Button";

<Button variant="outline" size="sm" loading={saving} onClick={save}>
  Save
</Button>
```

## Forms (`components/forms/`)

`FormInput` (named export): a labelled input. Props: `id` (required, links the label), `label`, `type` (default `text`), `value`, `onChange`, `placeholder`, `error` (message shown under the field), `required`, `labelClassName`, plus any `<input>` attribute.

```jsx
import { FormInput } from "../../components/forms/FormInput";

<FormInput
  id="email"
  label="Email"
  type="email"
  value={form.email}
  onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
  required
/>
```

## Layout (`components/layout/`)

| Component | Used in | Description |
|---|---|---|
| `AppShell` | `PublicLayout`, `AuthSplitLayout` | Page frame |
| `Header`, `Footer` | `PublicLayout` | Public site navigation and footer |
| `AdminFigmaHeader`, `AdminSidebar` | `AdminLayout` | Admin console header and side navigation |
| `AdminTopHeader` | not used | Older admin header |
| `AuthCard` | auth pages | Card with title and subtitle for sign-in forms |
| `Container`, `Section` | landing and public pages | Width-limited wrapper; vertical section with an optional muted background |

The page layouts that combine these are in `src/layouts/`: `PublicLayout`, `AuthSplitLayout`, `AppLayout` (user and buyer), `RiderLayout` and `AdminLayout`. See [PAGES_AND_ROUTING.md](PAGES_AND_ROUTING.md) for which routes use which layout.

## Other folders

- `components/landing/`: sections of the landing page (`LandingHero`, `FeaturedMedicinesSection`, `LandingTrustSections`, `LandingAboutSection`, `LandingSectionTitle`).
- `components/legal/`: `LegalPageLayout` and `LegalSection` for the privacy and terms pages.
