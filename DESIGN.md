---
name: Atrio
description: Local tool to read and clean up Claude Code sessions, with a skylight of light at the top
colors:
  background: "oklch(0.975 0.006 285)"
  foreground: "oklch(0.22 0.045 285)"
  card: "oklch(1 0 0)"
  muted: "oklch(0.945 0.012 285)"
  muted-foreground: "oklch(0.49 0.035 285)"
  border: "oklch(0.9 0.015 285)"
  primary: "oklch(0.5 0.22 285)"
  tangerine: "oklch(0.7 0.18 48)"
  live: "oklch(0.52 0.14 160)"
  destructive: "oklch(0.55 0.22 20)"
  background-dark: "oklch(0.19 0.035 285)"
  foreground-dark: "oklch(0.95 0.012 285)"
  card-dark: "oklch(0.235 0.042 285)"
  primary-dark: "oklch(0.75 0.14 290)"
typography:
  display:
    fontFamily: "Bricolage Grotesque Variable"
    fontWeight: 600
  body:
    fontFamily: "Geist Variable"
    fontSize: "0.875rem"
  code:
    fontSize: "0.6875rem"
rounded:
  md: "10px"
  lg: "14px"
  xl: "18px"
  full: "9999px"
---

# Design System: Atrio

## Overview

Cards on a soft violet background, with a light that falls from the top and drifts slowly (the skylight). Violet is action, tangerine is attention, green is what is alive. Tokens live in `apps/web/src/styles.css`.

## Layout

- **Home:** floating header, totals next to the chart of the last 7 days, "Abertas agora", search with filters and a list grouped by day. Content capped at 1280 px.
- **Detail:** full screen. From 1280 px, summary, conversation and numbers side by side; below that, tabs (numbers become a column from 1024 px).

## Components

- Built on shadcn/ui over Base UI, in `apps/web/src/components/ui`.
- **Folder and branch:** a two-half badge, each half copies its own value. **PR:** the number opens GitHub, the icon copies the link.
- **Summary:** one step per section, joined by a thread; "Pendente" highlighted.
- **Conversation:** bubbles (yours on the right), long messages collapsed, tools on one line.

## Motion

Spring entrance on cards, numbers that slide when filtering and a theme change that opens as a circle. All of it turns off with `prefers-reduced-motion`.

## Do's and Don'ts

- **Do** show "—" when data does not exist and "Estimado" on estimated cost.
- **Do** give every state text or an icon: color is never the only signal.
- **Don't** load images or fonts from outside. Fonts ship inside the build.
