# SportsAlgo — Design System & UI Styling Guide

> **What this is:** a full guide to how the SportsAlgo UI looks and how it is styled: colours, fonts, spacing, components, motion, light/dark mode and responsive rules.
> **Where it comes from:** the code as it is on 31 Dec 2026. Every value below was taken from the real files (`source/*.dc.html`, `tailwind.config.js`, `src/styles/index.css`, `src/**/*.tsx`, `server/v4/_lib/emails.js`, `admin-public/manifest.webmanifest`). Nothing is a proposed design. Where the code is inconsistent, this guide says so.

---

## Contents

1. [The design in one minute](#1-the-design-in-one-minute)
2. [Where styling lives (the four UI surfaces)](#2-where-styling-lives-the-four-ui-surfaces)
3. [Brand identity: logo, name, red](#3-brand-identity-logo-name-red)
4. [Colour system](#4-colour-system)
5. [Light & dark mode](#5-light--dark-mode)
6. [Typography](#6-typography)
7. [Spacing, layout & grid](#7-spacing-layout--grid)
8. [Shape: radius, borders, shadows](#8-shape-radius-borders-shadows)
9. [Components: public website](#9-components--public-website)
10. [Components: Admin PWA](#10-components--admin-pwa-admin)
11. [Status colour language](#11-status-colour-language)
12. [Motion & animation](#12-motion--animation)
13. [Responsive behaviour](#13-responsive-behaviour)
14. [Email design](#14-email-design)
15. [Icons & imagery](#15-icons--imagery)
16. [Accessibility (measured)](#16-accessibility-measured)
17. [Known inconsistencies (honest list)](#17-known-inconsistencies-honest-list)
18. [How to change the design safely](#18-how-to-change-the-design-safely)
19. [Quick-reference cheat sheet](#19-quick-reference-cheat-sheet)

---

## 1. The design in one minute

SportsAlgo looks like a **dark, broadcast-style sports brand**:

- **Near-black canvas** (`#0A0A0D`) with a faint 64 px grid texture.
- **One accent colour only: SportsAlgo Red `#C41E1E`.** It is used for calls to action, the logo rings, small markers (dashes, dots, bars) and the "live" indicator.
- **Three typefaces, each with one job:**
  - **Barlow Condensed 800, UPPERCASE** for big headlines and numbers (it looks like a scoreboard).
  - **Inter** for reading text.
  - **JetBrains Mono, UPPERCASE, widely letter-spaced** for labels, buttons, nav and "eyebrows" (it looks like a technical readout).
- **Pill shapes everywhere:** buttons, nav, tabs and chips all use `border-radius: 999px`. Cards use 16–20 px corners.
- **Hairline borders** in translucent white (`rgba(255,255,255,.06–.22)`) instead of heavy boxes or shadows.
- **A light mode** on the public site, switched with a sun/moon button and remembered in the browser. The Admin PWA is **dark only**.

```mermaid
flowchart LR
  A["Canvas<br/>#0A0A0D near-black"] --> B["Text<br/>white + 5 grey steps"]
  B --> C["Accent<br/>#C41E1E red, used sparingly"]
  C --> D["Type<br/>Barlow (headline) / Inter (body) / JetBrains Mono (labels)"]
  D --> E["Shape<br/>999px pills + 20px cards + hairline borders"]
```

---

## 2. Where styling lives (the four UI surfaces)

| Surface | URL | Source files | Styling technique | Themes |
|---|---|---|---|---|
| **Public website** (17 pages + Nav, Footer, LogoWall) | `/`, `/Book.dc.html`, … | `source/*.dc.html`, built into `site/*.dc.html` by `tools/build.py` | Plain CSS: a `<style>` block per page with CSS variables, plus **inline `style=""` attributes** on almost every element | Dark (default) and Light |
| **Legacy admin portal** | `/admin-v4` → `Admin.dc.html` | `source/Admin.dc.html` | Same system as the public site (same tokens, same `sa-` classes) | Dark and Light |
| **Admin PWA** | `/admin/` | `src/**/*.tsx`, `tailwind.config.js`, `src/styles/index.css`, `index.html` | **Tailwind CSS** utility classes plus a small custom theme | **Dark only** |
| **Transactional emails** | inbox | `server/v4/_lib/emails.js` | Table layout + inline styles (for Gmail/Outlook/Apple Mail) | **Light only** (it forces `color-scheme: light only`) |

```mermaid
flowchart TB
  subgraph Public["Public site + /admin-v4 (CSS variables)"]
    T1[":root tokens<br/>--bg --fg --ink --muted ..."]
    T2["[data-theme=light] overrides"]
    T3["sa-* helper classes<br/>(hover, animation, responsive)"]
    T4["inline style= on elements"]
    T1 --> T4
    T2 --> T4
    T3 --> T4
  end
  subgraph PWA["Admin PWA (Tailwind)"]
    P1["tailwind.config.js<br/>brand / dark / typography colours"]
    P2["index.css<br/>body, scrollbar, safe-area"]
    P3["className utilities in TSX"]
    P1 --> P3
    P2 --> P3
  end
  subgraph Mail["Emails"]
    M1["RED #C41E1E, INK #111111<br/>Helvetica stack, inline tables"]
  end
```

> **Important for anyone editing:** the public site has **no shared stylesheet**. Each `source/*.dc.html` page carries its own copy of the tokens in `<style>`, and most styling is written inline. To change a colour site-wide you have to edit every page (see §18).

---

## 3. Brand identity: logo, name, red

### 3.1 The mark
The logo is **three concentric, broken red arcs** (rings). They are drawn in SVG with `viewBox="-640 -640 1280 1280"` and stroke width 81–84.

| Where | Stroke colour | Size |
|---|---|---|
| Nav (public site) | `#C41E1E` | 34 × 34 px |
| Home page intro loader | `#C41E1E` (animated, see §12) | 132 × 132 px |
| `site/favicon.svg` and `admin-public/icons/icon.svg` | **`#BC1D29`**, a slightly different red (see §17) | 512 px |

### 3.2 The wordmark
- In the nav it reads **"Sports" in the text colour plus "Algo" in red** (`#C41E1E`), Inter 700 at 17 px.
- Under it is the sub-line **"TATTVA TECHNOLOGIES"** in JetBrains Mono 9 px, letter-spacing 0.2em, in `--subtle`.
- On the home loader the wordmark is 30 px. Its tagline **"ELEVATING INDIAN SPORTS"** is mono 11 px with 0.28em letter-spacing.
- Raster logos (`.sa-logo` images) are **inverted with `filter: invert(1)` in light mode** so they stay visible.

### 3.3 Browser and app chrome
- `<meta name="theme-color" content="#C41E1E">` is set on every public page and on the Admin PWA, so the mobile browser bar turns red.
- Admin PWA manifest: `background_color #0A0A0D` (splash screen), `theme_color #C41E1E`.

---

## 4. Colour system

### 4.1 Brand red family

| Token | Hex | Used for |
|---|---|---|
| **Red** (`brand.red`) | `#C41E1E` | Primary buttons, logo, live badge, active states, markers, focus border on inputs, checkbox `accent-color`. It is by far the most used colour (256 times in the page sources). |
| **Red hover** (`brand.redHover`) | `#A81919` | Hover on every red button |
| Red dark (`brand.redDark`) | `#8E1414` | Defined in Tailwind; little used |
| Red gradient end | `#9E1616` | `linear-gradient(135deg,#C41E1E,#9E1616)` card on Connect |
| Red tints | `rgba(196,30,30,.08 / .12 / .2 / .38 / .6)` | Chip backgrounds, glow shadows, hover borders |
| Live-menu red | `#FF5252` | "● LIVE" item in the mobile menu |

### 4.2 Neutral tokens (public site CSS variables)

These are the **exact values** in every `source/*.dc.html` `:root` / `[data-theme="light"]` block.

| Variable | Dark (default) | Light | Role |
|---|---|---|---|
| `--bg` | `#0A0A0D` | `#FFFFFF` | Page background |
| `--bg-rgb` | `10,10,13` | `255,255,255` | Used as `rgba(var(--bg-rgb), .92)` for the translucent header |
| `--bg2` | `#0D0D11` | `#F6F6F7` | Alternate section background |
| `--bg3` | `#08080B` | `#F1F1F3` | Deepest section background |
| `--card` | `#0F0F14` | `#FAFAFB` | Card surface |
| `--field` | `#111116` | `#F6F6F8` | Form input background |
| `--tile` | `#000000` | `#FFFFFF` | Logo-wall / client tiles (only on some pages) |
| `--fg` | `#FFFFFF` | `#111111` | Main text, headings |
| `--ink` | `255,255,255` | `17,17,17` | **An RGB triple, not a colour.** Used as `rgba(var(--ink), alpha)` for every border, hairline and translucent fill, so they flip automatically with the theme |
| `--soft` | `#D6D6DC` | `#2B2B31` | Strong secondary text (list items) |
| `--muted` | `#B4B4BC` | `#4A4A52` | Paragraph / body copy |
| `--subtle` | `#9A9AA3` | `#5C5C64` | Eyebrows, captions, meta |
| `--faint` | `#6F6F78` | `#74747C` | Placeholders, disabled text |
| `--faint2` | `#55555E` | `#9A9AA2` | Lowest-emphasis text and dividers |

**Text hierarchy, strongest to weakest:** `--fg` → `--soft` → `--muted` → `--subtle` → `--faint` → `--faint2`.

### 4.3 The `--ink` alpha scale (borders and fills)
All borders and overlays use `rgba(var(--ink), α)`. The α values used in practice:

| α | Use |
|---|---|
| `.025` | Card fill, pill-nav fill |
| `.035` | Background grid lines, table-row hover |
| `.06` | Header bottom border, section dividers, table cell borders |
| `.07–.09` | Active menu item / active tab fill |
| `.08` | Default card border |
| `.10–.14` | Field border (`.12`), icon-button border (`.14`), tabs container |
| `.16` | Default chip border |
| `.20–.22` | Ghost-button border, card hover border |
| `.30–.35` | Hover border on icon buttons, emphasised chip border |
| `.45–.50` | Ghost-button hover border |

### 4.4 Functional (semantic) colours

| Meaning | Colour | Where |
|---|---|---|
| WhatsApp | `#25D366` (border/fill), `rgba(37,211,102,…)` | WhatsApp buttons on Book/Contact, `.sa-b-wa` |
| Success / verified | `#2BB673`, `rgba(43,182,115,.1–.35)` | "Verified"-type chip on Account, success notice on Login, focus ring `0 0 0 4px rgba(43,182,115,.18)` |
| Error / danger | `#E5484D`, `rgba(229,72,77,.1/.4)`, text `#FF8A8E` | Login error box, "Cancel and email the customer" button in `/admin-v4` |
| Warning-red text | `#E05252` | Coordinator-location warning on Book |
| Chart highlight | `#E5383B` | About-page graphics |
| Instagram | `#E4405F`, `rgba(228,64,95,…)` | Instagram card on Connect |

### 4.5 Admin PWA palette (`tailwind.config.js`)

| Tailwind name | Value | Same as public token |
|---|---|---|
| `brand-red` / `brand-redHover` / `brand-redDark` / `brand-redSubtle` | `#C41E1E` / `#A81919` / `#8E1414` / `rgba(196,30,30,.12)` | Red family |
| `dark-bg` | `#0A0A0D` | `--bg` |
| `dark-surface1` / `dark-surface2` | `#0D0D11` / `#08080B` | `--bg2` / `--bg3` |
| `dark-card` | `#0F0F14` | `--card` |
| `dark-field` | `#111116` | `--field` |
| `dark-border` / `dark-borderHover` | `rgba(255,255,255,.08)` / `.18` | ink .08 / .18 |
| `typography-soft/muted/subtle/faint/faint2` | `#D6D6DC / #B4B4BC / #9A9AA3 / #6F6F78 / #55555E` | Same as dark tokens |
| `light-*` | `#FFFFFF`, `#F6F6F7`, … | **Defined but never used** (see §17) |
| `status-*` | new/contacted/confirmed/advancePaid/completed/cancelled | **Defined but never used**. `StatusBadge` uses Tailwind's built-in red/amber/blue/emerald/slate/zinc instead |

In practice the PWA mostly writes `border-white/10`, `bg-white/[0.02]`, `bg-white/5` and `text-white` directly instead of the `dark-border` tokens.

---

## 5. Light & dark mode

### 5.1 Public site and `/admin-v4`

```mermaid
sequenceDiagram
  participant B as Browser
  participant S as support.js (loads first)
  participant N as Nav (sun/moon button)
  participant LS as localStorage
  B->>S: page loads
  S->>LS: getItem('sa-theme')
  alt value is 'light'
    S->>B: html[data-theme="light"]
  else anything else / empty
    S->>B: no attribute, so dark (default)
  end
  N->>B: user clicks sun/moon
  B->>B: toggle html[data-theme]
  B->>LS: setItem('sa-theme', 'light' or 'dark')
```

How it works:
- **Dark is the default.** The site does **not** read the operating system's `prefers-color-scheme`. A first-time visitor always gets dark.
- The choice is stored in `localStorage['sa-theme']`. `site/support.js` applies it before the page renders to avoid a flash, and the Nav applies it again.
- Light mode works only through CSS variables: `[data-theme="light"]` re-defines the same variables (§4.2).
- Helper classes:
  - `.sa-dk` shows only in dark and `.sa-ld` shows only in light. The home hero uses these to swap between a dark and a light background video.
  - `.sa-sun` / `.sa-moon` swap the toggle icon.
  - `.sa-logo` images invert in light mode.
  - In light mode `.sa-hero-pill` gets a frosted white background (`rgba(255,255,255,.82)` + `blur(8px)`) so it stays readable over the video.
- `color-scheme: dark | light` is set too, so native controls (date pickers, scrollbars) follow the theme.

**Rule for new code:** never hard-code `#FFFFFF` or `#0A0A0D` for text or background on the public site. Use `var(--fg)`, `var(--bg)` and `rgba(var(--ink), α)`, or it will break in light mode. The exceptions are text on red (always `#FFFFFF`) and the red itself.

### 5.2 Admin PWA
- Dark only. `:root { color-scheme: dark }`, and `body` is `#0A0A0D` with white text.
- `darkMode: 'class'` is configured but no `dark:` variants are used, so there is no toggle.

### 5.3 Emails
- Light only. They declare `color-scheme: light only` / `supported-color-schemes: light only`, so mail apps should not auto-invert them. Some still do; Outlook.com and Gmail on Android sometimes partially darken.

---

## 6. Typography

### 6.1 Font families

| Family | Weights loaded | Role | Fallback |
|---|---|---|---|
| **Barlow Condensed** | 700, 800 (public); 600, 700, 800 (PWA) | Display: H1/H2, prices, big stats, PWA headings (`font-heading`) | `'Arial Narrow', sans-serif` |
| **Inter** | 400, 500, 600, 700 | Body text, nav wordmark, form inputs (`font-sans`) | `system-ui, sans-serif` |
| **JetBrains Mono** | 500 (public); 400, 500, 600 (PWA) | Labels, eyebrows, buttons, nav links, chips, table headers (`font-mono`) | `monospace` |
| Helvetica Neue / Helvetica / Arial | system | **Emails only** (web fonts are unreliable in mail) | — |

All web fonts come from **Google Fonts** (`fonts.googleapis.com`, `display=swap`) and are loaded in every page's `<helmet>` and in `index.html` for the PWA.

> JetBrains Mono is the most used family in the code (≈212 declarations). The mono "readout" voice is a core part of the brand, not decoration.

### 6.2 Type scale (public site, as used)

| Role | Font | Size | Weight | Line-height | Letter-spacing | Case |
|---|---|---|---|---|---|---|
| **Hero H1** (home) | Barlow Condensed | `clamp(48px, 7.6vw, 108px)` | 800 | 0.95 | 0.005em | UPPER |
| Page H1 (inner pages) | Barlow Condensed | `clamp(44px, 6.4vw, 88px)` / `clamp(42px, 6vw, 76px)` | 800 | 0.95–1 | — | UPPER |
| **Section H2** | Barlow Condensed | `clamp(36px, 4.6vw, 60px)` | 800 | 1 | — | UPPER |
| Closing CTA H2 | Barlow Condensed | `clamp(40px, 5.6vw, 76px)` | 800 | 0.98 | — | UPPER |
| Price / big number | Barlow Condensed | 56 px (stats 40 px, mobile 32 px) | 800 | 1 | — | — |
| Card title | Barlow Condensed or Inter | 20–32 px | 700–800 | 1–1.25 | — | — |
| Lead paragraph | Inter | 17–18 px (16 px on mobile) | 400 | 1.6 | — | Sentence |
| **Body** | Inter | 15 px (14 px in lists/tables) | 400 | 1.6 | — | Sentence |
| Small / meta | Inter | 13 px | 400–500 | 1.5 | — | Sentence |
| **Eyebrow** (section label) | JetBrains Mono | 11 px | 500 | — | **0.24em** | UPPER |
| **Button / nav label** | JetBrains Mono | 11–12 px | 500 | — | **0.14em** | UPPER |
| Card label | JetBrains Mono | 11 px | 500 | — | 0.2em | UPPER |
| Chip / pill / table header | JetBrains Mono | 10 px | 500 | — | 0.12–0.14em | UPPER |
| Micro (brand sub-line) | JetBrains Mono | 9 px | 500 | — | 0.2em | UPPER |

Most-used sizes in the codebase: 11 px (134 uses), 14 px (111), 13 px (85), 15 px (64), 12 px (57).

### 6.3 Typography rules the code follows
1. **Headlines are always UPPERCASE Barlow Condensed 800** with a tight line-height (0.95–1).
2. **Anything that is a label, a button, or navigation** is UPPERCASE JetBrains Mono with letter-spacing between 0.12em and 0.24em. The wider the spacing, the more "eyebrow" it is.
3. **Reading text is never mono.** It is Inter 15 px / 1.6 in `--muted`.
4. Headline sizes use `clamp()` so they scale smoothly between mobile and desktop. No breakpoint jumps are needed.
5. Arrows `→` are written as text inside buttons ("BOOK A MATCH →"), not as icons.

### 6.4 Admin PWA typography
- Body: Inter (`font-sans`). Most UI text is **`font-mono text-xs`** (12 px) or `text-[10px]` / `text-[11px]`, often `uppercase tracking-wider`.
- Headings: `font-heading` (Barlow Condensed) with `font-bold tracking-wider`, sizes `text-lg` to `text-3xl`.
- Most-used utilities: `text-xs` (199), `text-white` (190), `font-mono` (179).

---

## 7. Spacing, layout & grid

### 7.1 Containers (public site)

| Max-width | Use |
|---|---|
| **1240 px** | Standard content container (nav, sections). Used 33 times. |
| 1560 px | Wide/full-bleed media sections |
| 960 px | Medium text sections, FAQ |
| 640 px / 560 px | Forms, auth cards, narrow reading columns |
| 900 px | Max width of a long H2 |

Container pattern: `max-width:1240px; margin:0 auto; padding:<v> 24px`.

### 7.2 Vertical rhythm

| Element | Padding |
|---|---|
| Section | `112px 24px` |
| Home hero | `96px 24px 88px` (mobile `40px 20px 56px`) |
| Card | `32px` |
| Header row | `14px 24px` (mobile `12px 16px`) |
| Gap between section header and grid | 48 px |
| Grid gap between cards | 20 px |
| Gap inside cards | 22 px |
| Eyebrow → headline | 14 px |

Spacing follows roughly a **4/6/8 px rhythm** (6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 28, 32, 48, 56, 88, 96, 112). There is no formal spacing scale variable.

### 7.3 Grids
Card grids are **auto-fit, not fixed columns**:
```css
display: grid;
grid-template-columns: repeat(auto-fit, minmax(min(300px, 100%), 1fr));
gap: 20px;
```
This gives 3 columns on desktop, 2 on tablets and 1 on phones without media queries.

### 7.4 Background texture
`.sa-grid`: a 64 px graph-paper grid made of two 1 px gradients at `rgba(var(--ink), .035)`. It is barely visible and gives the "technical/analytics" feel.

### 7.5 Admin PWA layout
- **Desktop (≥ md, 768 px):** a fixed **256 px sidebar** (`w-64`, `bg-dark-surface1/80 backdrop-blur-xl`, right border `white/10`), a sticky 64 px top bar (`h-16`, `bg-dark-bg/90 backdrop-blur-md`) and scrolling content (`md:px-8`).
- **Mobile:** no sidebar. A sticky top bar with a hamburger opens a full-screen menu, and a **bottom tab bar** uses mono 9.5–10 px labels.
- **Safe areas:** the PWA respects iPhone notches with `env(safe-area-inset-*)` (`pt-safe`, `pb-safe`, and inline `max(1rem, env(...))`).

---

## 8. Shape: radius, borders, shadows

### 8.1 Border radius

| Radius | Use | Count |
|---|---|---|
| **999 px (pill)** | Buttons, nav, tabs, chips, icon buttons, dots | 162 |
| 20 px | Feature/service cards | 30 |
| 18 px | Mobile menu panel, gradient cards | 22 |
| 16 px | Panels, mobile tabs container | 21 |
| **12 px** | **Form fields**, notices, menu items | 42 |
| 10 / 8 / 6 px | Small tiles, thumbnails | — |

**Rule:** if you can click it, it is round (999 px). If it holds content, it is softly rounded (16–20 px). Inputs are 12 px.

Admin PWA equivalents: `rounded-xl` (12 px; buttons, inputs, nav items; 94 uses), `rounded-2xl` (16 px; cards; 60), `rounded-3xl` (24 px; modals), `rounded-full` (badges).

### 8.2 Borders
- Almost every container uses a **1 px hairline**: `1px solid rgba(var(--ink), .08)` (public) or `border-white/10` (PWA).
- Emphasis comes from a **stronger alpha on hover**, not a thicker line.
- Red borders appear only on focus (`.sa-field:focus { border-color:#C41E1E }`), on "awaiting payment" chips and on hovered chapter cards (`rgba(196,30,30,.6)`).

### 8.3 Shadows
Shadows are rare. Depth comes from borders and surface colours. When used:

| Shadow | Use |
|---|---|
| `0 10px 24px rgba(0,0,0,.3)` | Logo-tile hover |
| `0 18px 40px rgba(0,0,0,.35)` | Mobile menu dropdown |
| `0 24px 60px … 0 32px 90px rgba(0,0,0,.55–.62)` | Modals / video frames |
| `0 20px 44px rgba(196,30,30,.38)` | Red glow under a hero CTA |
| `0 0 0 2px rgba(255,255,255,.35)` | "Current page" ring on the LIVE button |
| `shadow-lg shadow-brand-red/20` | Active sidebar item (PWA) |

### 8.4 Glass
- Header: `rgba(var(--bg-rgb), .92)`, nearly opaque.
- PWA `.glass-panel`: `rgba(15,15,20,.85)` + `backdrop-filter: blur(16px)` + `white/.08` border. It is defined in `index.css` but not referenced by any component. The PWA uses the `backdrop-blur-*` utilities directly instead.

---

## 9. Components: public website

### 9.1 Buttons

| Variant | Class | Look | Hover |
|---|---|---|---|
| **Primary (red)** | `.sa-btn .sa-btn-red` / `.sa-b .sa-b-red` / `.sa-navcta` | `#C41E1E` fill, white mono 11–12 px, 0.14em, UPPERCASE, pill, `padding:16px 26px` or `min-height:48px` | `#A81919` |
| **Ghost / outline** | `.sa-btn .sa-btn-ghost` / `.sa-b .sa-b-line` | Transparent, `1px solid rgba(var(--ink),.22)`, `--fg` text | border → `.45–.5` |
| **WhatsApp** | `.sa-b-wa` | Outline `#25D366`; or a solid `#25D366` fill with white text | — |
| **Danger** (admin-v4) | `.sa-b-line` + inline `#E5484D` | Red-pink outline and text | — |
| **Small** | `.sa-b-sm` | `min-height:38px; padding:0 14px; font-size:10px` | — |
| **Icon button** | `.sa-theme`, `.sa-acct`, menu `<summary>` | 44 × 44 circle, `1px solid rgba(var(--ink),.14)` | border → `.35` |
| **LIVE** | `.sa-navlive` | Red pill with a **pulsing white dot** | `#A81919` |
| **Text link CTA** | — | Mono 11 px, `--muted`, `min-height:44px`, ends in "→" | — |

Shared rules:
- `transition: background-color .2s, border-color .2s`.
- `[disabled] { opacity: .55; cursor: default }`.
- Minimum touch target is 44 px (48 px for main CTAs).

```html
<!-- Primary CTA — copy this pattern -->
<a class="sa-btn sa-btn-red" href="Book.dc.html"
   style="font-family:'JetBrains Mono',monospace;font-size:12px;letter-spacing:.14em;
          text-decoration:none;color:#FFFFFF;background-color:#C41E1E;
          padding:16px 26px;border-radius:999px">BOOK A MATCH →</a>
```

### 9.2 Navigation (`source/Nav.dc.html`)
- **Header:** full width, `rgba(var(--bg-rgb),.92)` background, bottom hairline `.06`. The row inside is max 1240 px, `padding:14px 24px`.
- **Left:** ring logo (34 px) + "Sports**Algo**" + "TATTVA TECHNOLOGIES".
- **Centre (desktop):** a **pill nav**: a 999 px capsule with a `.08` border and `.025` fill. Links are mono, and the current page is highlighted.
- **Right:** account icon button → theme toggle → **"BOOK A MATCH →"** red pill → **LIVE** red pill with pulsing dot → hamburger (mobile).
- **Mobile menu (≤ 900 px):** a native `<details>` dropdown. The panel is `min(300px, 100vw-32px)` wide, 18 px radius, with a `--bg` fill and a big shadow. Items are 48 px tall, mono 12 px / 0.14em with "→". The current item gets a `.07` fill, "● LIVE" is shown in `#FF5252`, and "MY ACCOUNT" sits under a divider.
- **Progressive collapse:**
  - ≤ 900 px: the pill nav hides and the hamburger shows.
  - ≤ 480 px: the CTA becomes "BOOK →", the account icon hides and the "TATTVA" sub-line hides.
  - ≤ 460 px: the wordmark text hides and only the ring logo remains.

### 9.3 Eyebrow (section label)
```html
<div style="display:inline-flex;align-items:center;gap:10px;font-family:'JetBrains Mono',monospace;
            font-size:11px;letter-spacing:.24em;color:var(--subtle)">
  <span style="width:18px;height:2px;background-color:#C41E1E"></span>WHAT WE DO
</div>
```
Variants: a **red 18 × 2 px dash** before the label (sections), or a **7 px red dot** inside a pill (hero pill, "DELHI NCR · ALL TEAM SPORTS").

### 9.4 Cards (`.sa-card`)
- `padding:32px; border:1px solid rgba(var(--ink),.08); border-radius:20px; background:rgba(var(--ink),.025)`.
- **Hover:** the border goes to `.2` and the card **lifts 3 px** (`translateY(-3px)`), with a .25 s transition.
- Structure: mono label → big Barlow price ("₹1,600" + "/ hour") → Inter paragraph in `--muted` → feature list where each item starts with a **red em-dash "—"** → CTA pinned at the bottom (`flex-grow:1` on the list).
- `.sa-chap` (chapter/video cards): hover gives a **red border** `rgba(196,30,30,.6)` and a 2 px lift.

### 9.5 Forms
- **Field (`.sa-field`):** `min-height:50px; padding:0 14–16px; border:1px solid rgba(var(--ink),.12); border-radius:12px; background:var(--field)` (or `var(--bg)`); Inter 15 px in `--fg`.
- **Focus:** no outline ring. The border turns **red `#C41E1E`**.
- **Placeholder:** `var(--faint)`.
- **Checkbox:** 18 × 18 with `accent-color:#C41E1E`.
- **Notices:**
  - Error box: 12 px radius, `rgba(229,72,77,.1)` fill, `.4` border, `#FF8A8E` text, 13 px.
  - Success box: `rgba(43,182,115,.1)` fill, `.35` border.
- **Honeypot field** on Contact (`website`) is visually hidden, not styled.

### 9.6 Tabs (`.sa-tabs` / `.sa-tab`): Account and admin-v4
- A container pill (`.1` border, 6 px padding) holds tab pills that are 40 px tall, mono 11 px / 0.14em, in `--muted`.
- **Selected** (`aria-pressed="true"`): `.09` fill and `--fg` text.
- **Mobile:** the container becomes 16 px-radius and full width, and the tabs stretch.

### 9.7 Status pills (`.sa-pill[data-s]`): see §11.

### 9.8 Progress stepper (`.sa-steps`): booking detail on Account
- Five steps, for example "Requested → Confirmed → Advance paid → Played → Paid in full". For events the steps are "Quote requested → Quote sent → …".
- Each step has a 2 px track line and a 12 px circle.
- **Done steps (`data-on="1"`):** the line and circle turn **red**, and the label turns `--fg`.
- Pending steps: `.12` line, `.25` ring, `--subtle` label.

### 9.9 Tables (`.sa-table`): admin-v4 and Account
- Header: mono 10 px / 0.14em, `--subtle`, weight 500, bottom border `.1`.
- Cells: 12 px padding, bottom border `.06`, 14 px text.
- Clickable rows (`.sa-click`) get a `.035` fill on hover.

### 9.10 Stats (`.sa-stat`, home stats strip)
- The number is Barlow 800 at 40 px (mobile 32 px), and the label is mono UPPERCASE.
- **Mobile:** the home `.sa-stats` strip becomes a 2 × 2 grid with internal hairlines.

### 9.11 Floating WhatsApp button (`.sa-wa`)
On mobile (≤ 640 px) it is pinned bottom-right (`right:16px; bottom:calc(16px + safe-area)`, z-index 90). It scales to 1.06 on hover.

### 9.12 Footer (`source/Footer.dc.html`)
Same tokens and mono-label system as the nav. Logos use `.sa-logo` with the light-mode inversion.

---

## 10. Components: Admin PWA (`/admin/`)

| Component | Key classes (real) |
|---|---|
| **App shell** | `flex min-h-screen bg-dark-bg text-white` |
| **Sidebar** | `w-64 border-r border-white/10 bg-dark-surface1/80 backdrop-blur-xl`; logo + "SportsAlgo" in `font-heading text-lg font-bold tracking-wider` and a red mono 9 px sub-label |
| **Sidebar item** | `rounded-xl px-3.5 py-2.5 text-xs font-medium` with a lucide icon (`h-4 w-4`). **Active:** `bg-brand-red text-white shadow-lg shadow-brand-red/20` |
| **Top bar** | `sticky top-0 h-16 border-b border-white/10 bg-dark-bg/90 backdrop-blur-md` + a sync-status dot and mono label |
| **Mobile bottom nav** | mono 9.5–10 px labels. Active: `text-brand-red font-bold`; inactive: `text-typography-subtle` |
| **Primary button** | `inline-flex items-center gap-2 rounded-xl bg-brand-red px-4 py-2.5 font-mono text-xs font-semibold (uppercase) text-white hover:bg-brand-redHover disabled:opacity-40` |
| **Input** | `w-full rounded-xl border border-white/10 bg-dark-field px-3.5 py-2 font-mono text-xs text-white placeholder-typography-faint focus:border-brand-red focus:outline-none disabled:opacity-50` |
| **Card** | `rounded-2xl border border-white/10 bg-dark-card/80–90 p-4`; tappable cards add `active:border-brand-red` |
| **Subtle panel** | `bg-white/[0.02]` or `bg-white/5` with `border-white/5–15` |
| **Small red tag** | `rounded-full bg-brand-red/20 px-2 py-0.5 font-mono text-[9px] uppercase text-brand-red` |
| **Alert (error)** | `bg-red-500/10 border-red-500/30 text-red-300` |
| **Alert (warning)** | `bg-amber-500/10 border-amber-500/30 text-amber-200/300` |
| **Modal** | `rounded-3xl`, `bg-dark-card/95`, `shadow-2xl`, backdrop `bg-black/80` |
| **Scrollbar** | 6 px, thumb `white/.15` (hover `.3`), track `white/.02` |
| **Text selection** | `selection:bg-brand-red selection:text-white` |
| **Tap highlight** | disabled (`-webkit-tap-highlight-color: transparent`) |

**Sync status dot (top bar):**

| State | Dot | Label |
|---|---|---|
| Synced | `bg-emerald-500` | "Synced · Writes Enabled" (or "Synced · Read-Only Safeguard") |
| Syncing | `bg-amber-400 animate-pulse` | "Syncing with Supabase..." |
| Offline | `bg-red-500` | "Offline · Updates Disabled" |
| Sync failed | `bg-red-500` | "Sync Failed · Check Supabase Setup" |
| Connecting | `bg-zinc-400` | "Connecting..." |

**Libraries:** `lucide-react` for icons (stroke icons, `h-4 w-4` / `h-5 w-5`) and `clsx` for conditional classes. There is no component library such as MUI or shadcn; everything is hand-built with Tailwind.

---

## 11. Status colour language

The two UIs use **different** status colour systems for the same bookings.

### 11.1 Public Account page and `/admin-v4`: red only (monochrome + red)

| DB status | Pill style | Meaning to the customer |
|---|---|---|
| `requested` | Outline `.3`, `--fg` text | Waiting on SportsAlgo |
| `awaiting_advance` / `awaiting_balance` | **Red outline + red text + 8% red fill** | **Action needed: pay** |
| `booked` | Outline `.3` + `.06` fill | Confirmed |
| `completed` | **Solid red, white text** | Done |
| `cancelled` | 60% opacity + ~~strikethrough~~ | Cancelled |

The idea is that **red means "your attention" or "achieved"**. Grey means neutral.

### 11.2 Admin PWA: multi-colour (`StatusBadge.tsx`)

| Label | Chip (bg 15% / text / border 30%) | Dot |
|---|---|---|
| New | red-500 / red-400 | red-500, **pulsing** |
| Contacted | amber | amber-500 |
| Confirmed | blue | blue-500 |
| Advance paid | emerald | emerald-500 |
| Completed | slate | slate-400 |
| Cancelled | zinc | zinc-400 |

The chip shape is `rounded-full border font-mono uppercase tracking-wider`, in sizes sm/md/lg.

```mermaid
flowchart LR
  subgraph Customer["Customer / admin-v4 pills"]
    r1[requested<br/>grey outline] --> r2[awaiting_*<br/>RED outline] --> r3[booked<br/>grey filled] --> r4[completed<br/>SOLID RED]
  end
  subgraph PWA["Admin PWA badges"]
    p1[New<br/>red, pulsing] --> p2[Contacted<br/>amber] --> p3[Confirmed<br/>blue] --> p4[Advance paid<br/>green] --> p5[Completed<br/>slate]
  end
```

---

## 12. Motion & animation

### 12.1 Signature easing
`cubic-bezier(.16, 1, .3, 1)` is a fast "ease-out-expo". It is used for nearly every entrance (13 times). The exit easing is `cubic-bezier(.7, 0, .84, 0)`.

### 12.2 Home page intro (the "loader"), about 3 s

| Starts at | Duration | What happens | Class |
|---|---|---|---|
| 0.15 s | 1.1 s | Ring 1 draws itself and spins into place | `.sa-r1` |
| 0.30 s | 1.1 s | Ring 2 draws + spins | `.sa-r2` |
| 0.45 s | 1.1 s | Ring 3 draws + spins | `.sa-r3` |
| 1.50 s | 0.45 s | Mark "locks" (scale 1 → 1.05 → 1) | `.sa-mark` |
| 1.50 s | 0.8 s | Red pulse ring expands and fades | `.sa-pulse` |
| 1.60 s | 0.6 s | "SportsAlgo" wordmark rises | `.sa-word` |
| 1.80 s | 0.6 s | "ELEVATING INDIAN SPORTS" rises | `.sa-tag` |
| 2.35 s | 0.55 s | Logo group shrinks out | `.sa-loadgroup` |
| 2.55 s | 0.6 s | Overlay fades away | `.sa-overlay` |
| 2.65 s | 0.7 s | Nav slides down | `.sa-nav` |
| 2.80 s | 0.7 s | Hero pill appears, then the rest of the hero | `.sa-in` |

- The rings use `stroke-dasharray`/`dashoffset` to draw themselves while rotating into place from 140°, −165° and 95°.
- The headline then types in character by character (`.sa-ch`) with a **blinking red block cursor** (`.sa-cursor`).
- Client logo tiles (`.sa-tile`) rise and scale in (`translateY(12px) scale(.96)` → none).

### 12.3 Micro-interactions

| Element | Effect | Duration |
|---|---|---|
| Buttons | background / border colour | .2 s |
| Cards | border + lift −3 px | .25 s |
| Chapter cards | red border + lift −2 px | .2 s |
| Logo tiles | shadow on hover | .25 s |
| WhatsApp FAB | `scale(1.06)` | — |
| LIVE dot | opacity 1 → .45 and scale 1 → .82, loop | 1.6 s |
| `.sa-live` | opacity pulse | 1.6 s |
| Generic entrance `.sa-in` | fade + rise 14 px | .7 s |

### 12.4 Reduced motion
`@media (prefers-reduced-motion: reduce)` is present on 8 pages. It **removes the intro overlay entirely** and disables the entrance animations (`.sa-nav`, `.sa-in`, `.sa-ch`, `.sa-tile`), so content shows immediately.

---

## 13. Responsive behaviour

### 13.1 Breakpoints actually used (public site, all `max-width`, desktop-first)

| Breakpoint | Uses | What changes |
|---|---|---|
| **640 px** | 22 (the main mobile breakpoint) | Hero padding shrinks, WhatsApp button becomes floating, stats go 2 × 2, replay button hides, button groups stack full-width (`.sa-btns-sm`), tabs stretch |
| **900 px** | 2 | Nav pill-bar becomes a hamburger |
| 960 / 1024 / 1050 px | 4 | Multi-column layouts collapse (Book, Account, admin-v4) |
| 760 px | 3 | Mid-size adjustments |
| 480 / 460 / 400 / 360 / 340 px | 5 | Small phones: shorter CTA text, hide wordmark, 2-up logo tiles |
| `display-mode: standalone` | 3 | Tweaks when opened as an installed app |

The code also uses **fluid techniques that need no breakpoints**:
- `clamp()` font sizes.
- `repeat(auto-fit, minmax(min(300px,100%),1fr))` grids.
- `min(300px, calc(100vw - 32px))` widths.
- `100svh` / `100dvh` heights.
- `env(safe-area-inset-*)` for notched phones.

Because styles are inline, **mobile overrides need `!important`** in the media queries. That is why you see `!important` all over the `@media` blocks.

### 13.2 Admin PWA
Tailwind's mobile-first `sm:` (640) and `md:` (768) breakpoints. Below `md` you get the bottom tab bar and hamburger; from `md` up you get the 256 px sidebar.

---

## 14. Email design

Source: `server/v4/_lib/emails.js`. The header comment says it is styled after the SportsAlgo weekly-update email.

```
┌──────────────── #F0F0F0 page ────────────────┐
│ ┌──── 620px white card, 4px RED top rule ──┐ │
│ │ ███ #111111 header: logo (168px) │ RED badge │ │
│ │ ███ eyebrow (9px grey, 0.22em)          │ │
│ │ ███ TITLE 24px/800 white + 2nd line RED │ │
│ │ lead paragraph (14px #333)               │ │
│ │ [ RED PILL BUTTON → ]                    │ │
│ │ ■1 SECTION TITLE (red number square)     │ │
│ │   label ............. value (bold)       │ │
│ │   label ............. TOTAL (red)        │ │
│ │ ███ #111111 footer: help · address       │ │
│ └──────────────────────────────────────────┘ │
└──────────────────────────────────────────────┘
```

| Element | Spec |
|---|---|
| Page background | `#F0F0F0` |
| Card | 620 px (100% on mobile), white, `border-top:4px solid #C41E1E` |
| Header / footer | `#111111` (INK), divider `#222222` |
| Logo | `/email/logo-on-dark.png`, 168 × 44 |
| Badge (top-right) | red block, 8 px label at 70% white + 13 px bold value |
| Title | 24 px / 800 / −0.02em, white. **An optional second line is in red** (`title(a, b)`) |
| Section marker | **20 × 20 red square with a white number** + 9.5 px UPPERCASE 0.18em title |
| Detail rows | 12.5 px, label `#666666`, value bold `#111111`; the last row can be highlighted (red value on `#FAFAFA`) |
| Bullets | 6 × 2 px red dash |
| Note / callout | `border-left:3px solid red` on `#FAFAFA` |
| Button | red `bgcolor`, pill (`border-radius:999px`), 12 px bold, 0.14em, UPPERCASE, white, "→" |
| Text colours | body `#333333`, hints `#999999`, footer `#888888` / `#555555` |
| Font | `'Helvetica Neue', Helvetica, Arial, sans-serif` (no web fonts) |
| Mobile | ≤ 640 px: card goes full width, padding becomes 22 px, header cells stack |
| Pre-header | hidden preview text in `#F0F0F0` |

The look intentionally **mirrors the website** (red + near-black, pill CTA, uppercase tracked labels) while staying email-safe. Admins can change the *words* (subject / eyebrow / title / lead / CTA label) from the PWA **Email Templates** page. The *design* only changes by editing `emails.js` and redeploying.

> Login/OTP emails are sent by **Supabase Auth** through SMTP. Their look is set in the Supabase dashboard templates, **not** in this repo.

---

## 15. Icons & imagery

- **Public site icons:** hand-written inline SVG, **stroke style**: `fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"`, usually 17–18 px. They inherit text colour, so they work in both themes.
- **Admin PWA icons:** `lucide-react` (same stroke style, `h-4 w-4` / `h-5 w-5`).
- **Brand third-party icons:** `site/google.svg` (Google sign-in) and WhatsApp/Instagram glyphs in brand colours.
- **Imagery:** real match footage.
  - The home hero plays background video clips listed in `site-config.js` `REEL` (`reel/*.mp4` with `.jpg` posters), with separate dark/light variants (`.sa-dk` / `.sa-ld`).
  - Client logos are shown in the **LogoWall** on `--tile` backgrounds.
- **PWA icons:** 192, 512 and maskable-512 PNG plus SVG under `/admin/icons/`.

---

## 16. Accessibility (measured)

WCAG contrast ratios, calculated from the token hex values:

| Pair | Dark mode | Light mode | Verdict |
|---|---|---|---|
| `--fg` on `--bg` | 19.8 : 1 | 18.9 : 1 | ✅ AAA |
| `--soft` on `--bg` | 13.7 : 1 | 14.1 : 1 | ✅ AAA |
| `--muted` on `--bg` (body copy) | 9.6 : 1 | 8.8 : 1 | ✅ AAA |
| `--subtle` on `--bg` (eyebrows) | 7.1 : 1 | 6.6 : 1 | ✅ AA (AAA for dark) |
| `--faint` on `--bg` (placeholders) | **4.0 : 1** | 4.6 : 1 | ⚠️ Fails AA for small text in dark |
| `--faint2` on `--bg` | **2.7 : 1** | **2.8 : 1** | ❌ Decorative use only |
| White on red `#C41E1E` (buttons) | 5.9 : 1 | 5.9 : 1 | ✅ AA |
| White on hover red `#A81919` | 7.5 : 1 | 7.5 : 1 | ✅ AAA |
| **Red `#C41E1E` text on dark bg** | **3.3 : 1** | — | ⚠️ OK for large text/icons only; fails AA for small text |
| Red text on white | — | 5.9 : 1 | ✅ AA |

Good practices already in the code:
- 44–48 px touch targets.
- `aria-label` on icon buttons.
- `aria-current="page"` on nav links.
- `aria-pressed` on tabs.
- `aria-hidden` on decorative SVGs.
- The reduced-motion support in §12.4.

Watch-outs:
- Inputs have **no visible focus ring other than the red border** (`outline:none`). The red border on a dark field is about 3.3 : 1, which is borderline.
- Small red text on dark (for example the red "awaiting payment" pill text and red 9 px labels) is below AA.

---

## 17. Known inconsistencies (honest list)

| # | Issue | Where | Impact |
|---|---|---|---|
| 1 | **Tokens are copy-pasted into every page.** There are 3 variants: full (+`--tile`, 5 pages), full (11 pages), and a reduced set without `--bg2/--bg3/--field/--faint/--faint2` (Privacy, Terms, Refund, ServicePolicy) | `source/*.dc.html` | Changing a colour means editing up to 20 files; pages can drift |
| 2 | **Heavy inline styles.** Most styling is in `style=""`, so mobile CSS has to use `!important` | public site | Hard to restyle globally |
| 3 | **Two different reds in the logo.** The favicon and PWA icon SVG use `#BC1D29`, but the UI uses `#C41E1E` | `site/favicon.svg`, `admin-public/icons/icon.svg` | Barely visible, but technically off-brand |
| 4 | **Admin PWA defines tokens it never uses:** `light-*`, `status-*`, `.glass-panel` | `tailwind.config.js`, `index.css` | Dead config; status colours come from the Tailwind defaults instead |
| 5 | **Two status colour systems** (red-only vs. multi-colour) | Account / admin-v4 vs. PWA | Same booking looks different in each UI |
| 6 | **Admin PWA has no light mode** while the public site and admin-v4 do | — | Inconsistent admin experience |
| 7 | **No OS theme detection.** Dark is forced for first-time visitors even if their phone is in light mode | `support.js`, Nav | Design choice, but worth knowing |
| 8 | Font weights differ between surfaces (PWA loads Barlow 600 and Mono 400/600; public loads Barlow 700/800 and Mono 500 only) | `<helmet>` vs `index.html` | Using `font-weight:600` mono on the public site will fall back to a synthetic weight |
| 9 | Font-family strings are written several ways (`Inter, sans-serif` / `Inter, system-ui, sans-serif`) | public site | Harmless, but untidy |
| 10 | Several near-duplicate reds for errors (`#E5484D`, `#E5383B`, `#E05252`, `#FF5252`, `#FF8A8E`) | various | No single "danger" token |
| 11 | Emails use Helvetica, not Inter/Barlow | `emails.js` | Intentional (email-safe), but not the brand fonts |

---

## 18. How to change the design safely

| I want to… | Do this |
|---|---|
| **Change the brand red** | Search-and-replace `#C41E1E` **and** `196,30,30` (rgba form) and `#A81919` (hover) across `source/*.dc.html`. Update `tailwind.config.js` `brand.*`, `RED` in `server/v4/_lib/emails.js`, `theme-color` in `tools/build.py` and `index.html`, `theme_color` in the manifest, and the logo SVGs. Then run `node tools/build-all.mjs`. |
| **Change a neutral (e.g. background)** | Edit the `:root` **and** `[data-theme="light"]` lines in **every** `source/*.dc.html` (20 files, 3 variants, see §17 #1), then `tailwind.config.js` `dark.*`, and `--bg-main` in `src/styles/index.css`. |
| **Add a new public page** | Copy the `<helmet>` block (fonts + full token set + `.sa-logo` rule) from `source/About.dc.html`. Use `var(--…)` and `rgba(var(--ink),α)` only. Add the page name to `PAGES` in `tools/build.py`. |
| **Add a button** | Reuse `.sa-btn .sa-btn-red` / `.sa-btn-ghost` (or `.sa-b` variants) with the mono 11–12 px / 0.14em / UPPERCASE / 999 px recipe in §9.1. |
| **Add an Admin PWA screen** | Use `bg-dark-card` + `border-white/10` + `rounded-2xl` cards, `font-mono text-xs uppercase tracking-wider` labels, a `bg-brand-red` primary button and the `StatusBadge` component. |
| **Change email look** | Edit the building blocks (`layout`, `section`, `rows`, `button`, `note`) in `server/v4/_lib/emails.js`. Preview it via the PWA Email Templates page, then redeploy. |
| **Never edit** | `site/*.dc.html` / `site/index.html` directly. They are **build output** (base64-embedded) and are overwritten by `tools/build.py`. Always edit `source/`. |

**Checklist after any style change:** toggle light mode, check the page at 375 px and 1440 px, check `prefers-reduced-motion`, then run `npm run lint` and `node tools/build-all.mjs`.

---

## 19. Quick-reference cheat sheet

```text
COLOURS
  Red ............ #C41E1E   hover #A81919   tint rgba(196,30,30,.08–.12)
  Dark bg ........ #0A0A0D   bg2 #0D0D11  bg3 #08080B  card #0F0F14  field #111116
  Light bg ....... #FFFFFF   bg2 #F6F6F7  bg3 #F1F1F3  card #FAFAFB  field #F6F6F8
  Text (dark) .... fg #FFF > soft #D6D6DC > muted #B4B4BC > subtle #9A9AA3 > faint #6F6F78 > faint2 #55555E
  Text (light) ... fg #111 > soft #2B2B31 > muted #4A4A52 > subtle #5C5C64 > faint #74747C > faint2 #9A9AA2
  Borders ........ rgba(var(--ink), .06 / .08 / .12 / .22)
  WhatsApp #25D366 · Success #2BB673 · Error #E5484D (text #FF8A8E) · Instagram #E4405F

TYPE
  Headline ....... Barlow Condensed 800, UPPERCASE, lh .95–1, clamp(36px,4.6vw,60px) for H2
  Body ........... Inter 15px / 1.6, colour --muted
  Label/Button ... JetBrains Mono 11–12px, UPPERCASE, letter-spacing .14em
  Eyebrow ........ JetBrains Mono 11px, UPPERCASE, .24em, --subtle, red 18×2 dash before

SHAPE
  Pills 999px · Cards 20px · Panels 16–18px · Inputs 12px
  Border 1px rgba(var(--ink),.08) · Card fill rgba(var(--ink),.025)

LAYOUT
  Container 1240px · section padding 112px 24px · grid gap 20px
  Grid: repeat(auto-fit, minmax(min(300px,100%),1fr))
  Main mobile breakpoint 640px · nav collapses at 900px

MOTION
  Easing cubic-bezier(.16,1,.3,1) · hovers .2–.25s · card lift -3px · live pulse 1.6s
  Respect prefers-reduced-motion

THEME
  html[data-theme="light"] · localStorage 'sa-theme' · default dark · PWA dark-only · emails light-only
```
