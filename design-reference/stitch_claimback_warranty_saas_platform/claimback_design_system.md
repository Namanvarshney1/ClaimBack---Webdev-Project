---
name: "ClaimBack Design System"
description: "Restrained matte-black, deep forest-green, and muted-sage dark B2B SaaS design system for ClaimBack — Track. Claim. Relax."
---

# ClaimBack Design System

## Overview

ClaimBack ("Track. Claim. Relax.") is a multi-tenant warranty and product claim management platform connecting customers, manufacturers, retailers, authorized service centers, and platform administrators.

The visual identity is a **restrained, premium dark B2B SaaS** aesthetic built on matte charcoal-black (`#121613`), deep forest green (`#171E19`, `#202A23`, `#26372B`), and muted sage (`#789477`, `#A8B9A1`). The interface communicates trust, reliability, operational efficiency, and transparency—never playful, futuristic, or overly decorative.

### Do's and Don'ts
- **Do** use matte dark charcoal with a subtle forest-green undertone for main surfaces (`surface`) and slightly darker charcoal-green for the persistent sidebar (`surface-sidebar`).
- **Do** reserve `primary` (`#789477`) for primary actions, `secondary` (`#A8B9A1`) for active navigation and key highlights, and `success` / `warning` / `error` strictly for meaningful status indicators.
- **Do** use 1px structural borders (`outline`) and subtle tonal surface stepping instead of heavy drop shadows or glassmorphism.
- **Do** use `tabular-nums` on all claim IDs, dates, counts, and table figures.
- **Don't** use neon green, fluorescent green, lime green, bright emerald, oversaturated gradients, or glowing blobs.
- **Don't** use `backdrop-blur` or glassmorphism on headers, cards, or modals.
- **Don't** use pure `#000000` backgrounds or `#FFFFFF` text—use `#121613` and `#E8EDE5` to prevent halation.
- **Don't** place decorative icons beside every heading or use emojis as icons.

## Colors

The palette pairs matte forest-charcoal surfaces with muted sage interactive accents and warm amber/terracotta semantic states. All foreground/background pairs meet WCAG AA contrast.

- **Surfaces:** `surface` (`#121613`) for the main workspace, `surface-sidebar` (`#171E19`) for navigation, `surface-card` (`#202A23`) for cards and tables, and `surface-elevated` (`#26372B`) for hover states, dropdowns, and modals.
- **Accents:** `primary` (`#789477`) for primary CTAs; `secondary` (`#A8B9A1`) for active navigation indicators and secondary highlights; `accent` (`#C29A64`) for warm editorial/status highlights.
- **Text & Borders:** `on-surface` (`#E8EDE5`) for primary text, `on-surface-muted` (`#A0AAA0`) for secondary labels and table metadata, and `outline` (`#354138`) for 1px structural borders.

```yaml
colors:
  primary: "#789477"
  on-primary: "#08200C"
  primary-hover: "#88A487"
  primary-container: "#223125"
  on-primary-container: "#A8B9A1"
  secondary: "#A8B9A1"
  on-secondary: "#121613"
  surface: "#121613"
  on-surface: "#E8EDE5"
  on-surface-muted: "#A0AAA0"
  surface-sidebar: "#171E19"
  on-surface-sidebar: "#E8EDE5"
  surface-card: "#202A23"
  on-surface-card: "#E8EDE5"
  surface-elevated: "#26372B"
  on-surface-elevated: "#E8EDE5"
  outline: "#354138"
  outline-subtle: "#28332B"
  accent: "#C29A64"
  on-accent: "#121613"
  success: "#8BAE88"
  on-success: "#08200C"
  success-container: "#1C2E1E"
  on-success-container: "#8BAE88"
  warning: "#C29A64"
  on-warning: "#121613"
  warning-container: "#2E2619"
  on-warning-container: "#C29A64"
  error: "#C97870"
  on-error: "#121613"
  error-container: "#2E1D1B"
  on-error-container: "#C97870"
```

## Typography

ClaimBack pairs **Space Grotesk** for geometric, authoritative headings and KPI figures with **Inter** for high-legibility body copy, forms, and dense data tables. **JetBrains Mono** is used for claim references (`CB-2026-000123`), serial numbers, and policy codes.

```yaml
typography:
  display-lg:
    fontFamily: "Space Grotesk"
    fontSize: 36px
    fontWeight: 600
    lineHeight: 44px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Space Grotesk"
    fontSize: 28px
    fontWeight: 600
    lineHeight: 34px
    letterSpacing: -0.3px
  headline-lg:
    fontFamily: "Space Grotesk"
    fontSize: 28px
    fontWeight: 600
    lineHeight: 36px
    letterSpacing: -0.3px
  headline-md:
    fontFamily: "Space Grotesk"
    fontSize: 22px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.2px
  headline-sm:
    fontFamily: "Space Grotesk"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: -0.1px
  title-lg:
    fontFamily: "Space Grotesk"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  title-md:
    fontFamily: "Inter"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  title-sm:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 600
    lineHeight: 18px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Inter"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0px
  label-md:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "Inter"
    fontSize: 11px
    fontWeight: 500
    lineHeight: 14px
    letterSpacing: 0.3px
  mono-sm:
    fontFamily: "JetBrains Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0px
```

## Layout & Spacing

The authenticated application shell uses a persistent collapsible vertical sidebar (`250px` expanded, `68px` collapsed) on the left and a fluid main workspace on the right with a `64px` top header bar containing breadcrumbs, contextual search, notifications, and user profile menu.

Content inside the workspace uses a 12-column responsive CSS Grid with `24px` gutters and `24px`–`32px` page padding on desktop (`16px` on mobile). Spacing follows a strict `4px` / `8px` base grid.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 32px
  page-margin: 24px
```

## Elevation & Depth

Depth is communicated through **tonal surface stepping** (`surface` → `surface-sidebar` → `surface-card` → `surface-elevated`) paired with crisp `1px` borders (`outline` `#354138`). Cards and tables do not rely on heavy drop shadows; only floating popovers, dropdowns, and modal dialogs use restrained, low-opacity dark shadows (`0 12px 32px rgba(0, 0, 0, 0.45)`) combined with a `1px` `outline` border.

## Shapes

Corner radii are carefully controlled and disciplined—neither sharp brutalist nor bubbly. Inputs, buttons, and table rows use `6px` (`sm`) to `8px` (`DEFAULT`); cards and panels use `12px` (`md`); modals and digital warranty passes use `16px` (`lg`). Status badges and avatars use `9999px` (`full`).

```yaml
rounded:
  sm: 6px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  xl: 20px
  full: 9999px
```

## Motion & Micro-interaction

Motion is crisp, purposeful, and understated. Interactive hover and focus transitions land in `120ms`, while drawers, dropdowns, and modal panels enter smoothly in `200ms` with deceleration easing. Nothing bounces or loops decoratively.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone of voice:** Calm, precise, and operational. Informative without jargon or hype.
- **Capitalisation:** Sentence case for page titles, descriptions, form labels, and table headers; concise verb-noun phrases for action buttons (`Register Product`, `Submit Claim`, `Verify Purchase`, `Approve Claim`).
- **Terminology:** Consistently use *Product*, *Warranty*, *Claim*, *Service Center*, and *Retailer*. Use `CB-YYYY-NNNNNN` for claim IDs and `REG-YYYY-NNNN` for registration IDs.
- **Formatting:** Dates use `MMM D, YYYY` (e.g., `Dec 7, 2026`). Numbers and timestamps use `tabular-nums`.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
