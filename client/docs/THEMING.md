# Theming and styles

The client has a light and a dark theme built on Tailwind CSS 4. Colours are CSS custom properties that the theme provider sets at runtime, so every Tailwind colour class follows the active theme.

## How the theme is applied

```mermaid
flowchart LR
    P[theme/colors.js<br/>lightTheme, darkTheme] --> T[ThemeProvider<br/>theme/ThemeContext.js]
    T -->|sets --theme-* on html| V[CSS variables]
    T -->|adds or removes .dark on html| D[dark class]
    V --> G[styles/global.css @theme<br/>--color-* = var of --theme-*]
    G --> C[Tailwind classes<br/>bg-background, text-primary, ...]
```

1. `src/theme/colors.js` defines two palettes, `lightTheme` and `darkTheme`.
2. `ThemeProvider` (`src/theme/ThemeContext.js`) picks one, writes each colour to a `--theme-*` variable on `<html>`, and toggles the `dark` class.
3. `src/styles/global.css` imports Tailwind and maps those variables to Tailwind colours in its `@theme` block (for example `--color-background: var(--theme-background)`), which generates classes such as `bg-background`, `text-foreground`, `border-border` and `bg-emerald-green`.

The initial theme is the saved choice in `localStorage` (`theme`: `light` or `dark`), or the operating system's preference when nothing is saved.

```jsx
import { useTheme, useIsDarkMode } from "../../theme/ThemeContext";

const { isDarkMode, toggleTheme, theme, typography } = useTheme();
const dark = useIsDarkMode(); // safe outside the provider, e.g. in tests
```

`ThemeSwitcher` is the ready-made toggle button.

## Colour tokens

The base palette is monochrome; accent colours carry meaning.

| Token (Tailwind name) | Light | Dark | Typical use |
|---|---|---|---|
| `background` | `#ffffff` | `#0e0e0e` | Page background |
| `foreground` | `#000000` | `#ffffff` | Body text |
| `card` / `surface` | `#ffffff` | `#161616` | Cards and panels |
| `primary` | `#000000` | `#ffffff` | Primary buttons and links |
| `secondary`, `muted`, `accent` | light greys | dark greys | Secondary surfaces and hovers |
| `muted-foreground` | `#737373` | `#8c8c8c` | Secondary text |
| `border`, `input` | `#e5e5e5` | `#2a2a2a` / `#1a1a1a` | Borders and inputs |
| `destructive`, `soft-red` | `#ef4444` | `#ef4444` | Errors, destructive actions |
| `emerald-green` | `#10b981` | `#10b981` | Success, verified states |
| `soft-cyan` | `#06b6d4` | `#06b6d4` | Highlights |
| `muted-amber` | `#f59e0b` | `#f59e0b` | Warnings, pending states |
| `clinical-navy` | `#0f172a` | `#1e293b` | Dark accent sections |

Most accents also have `-light` and `-dark` variants (for example `emerald-green-dark`). The full lists are in `src/theme/colors.js` and the `@theme` block of `src/styles/global.css`.

## Fonts

`src/styles/global.css` loads Inter and Roboto Slab from Google Fonts and sets `--font-sans` (Inter, body text) and `--font-serif` (Roboto Slab, headings). `index.html` also preloads Playfair Display and Plus Jakarta Sans.

## Logo

`AppLogo` (`src/components/common/AppLogo.jsx`) renders the brand mark from `src/assets/brand/mark-light.webp` (for light backgrounds) or `mark-dark.webp` (for dark backgrounds), plus the "MedAImart" wordmark. Favicons, app icons and the social preview image are in `client/public/`.

## Unused style files

Only `styles/global.css` is imported (from `main.jsx`). `styles/colors.css`, `styles/tokens.css`, `styles/fonts.css` and `styles/typography.css` are not imported anywhere. `tailwind.config.js` is also not loaded: Tailwind 4 reads its configuration from the CSS `@theme` block unless a `@config` directive points at a JavaScript file. The older logo images in `src/assets/` (`black-theme-logo.png`, `white-theme-logo.png`, `symbol.png`) are no longer referenced.
