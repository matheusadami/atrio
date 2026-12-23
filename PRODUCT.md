# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

The owner of the machine, for personal use, with Claude Code sessions, possibly in more than one account.

## Product Purpose

Bring the Claude Code sessions of the accounts on this machine into a single screen: how much each one cost and lasted, what was done, and rename, delete or resume them. Each account keeps its sessions in a separate folder, and title, tokens, cost and branch are buried in files that are hard to read.

## Operating Context

Local web app, started by hand and opened in a browser tab. Used alongside the terminal (to resume a session) and claude.ai (cloud sessions, just a shortcut).

## Capabilities and Constraints

- List, filter, sort and search, including inside conversation text.
- View details and the full conversation, read-only.
- Rename, delete and generate a summary on demand.
- No creating sessions or interacting with them (Phase 2). No managing cloud sessions.
- One user, no remote access or publishing.
- Never reads or stores login tokens. No telemetry: content only leaves the machine when "Gerar resumo" is clicked.

## Brand Commitments

Name: Atrio. Interface in pt-BR. Cost is called "Custo equivalente em API"; missing data shows as "—", never zero.

## Evidence on Hand

The real sessions on the machine. Approved requirements in [docs/PRD.md](docs/PRD.md).

## Product Principles

- Never delete what was not asked for, or say it was deleted when something is left.
- Never mix accounts: the content of one is not processed by another.
- Never show an estimated cost as if it were the recorded one.
- Nothing spends quota unless the user asks.

## Accessibility & Inclusion

WCAG AA, light and dark themes following the system, keyboard use and respect for reduced motion.
