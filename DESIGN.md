# GenesisBox Design System (`DESIGN.md`)

Inspired by **Hallmark (`Rim` architectural instrument)** and **awesome-design-md** monochrome editorial systems (Vercel / Nothing / Swiss Grid).

## 1. Visual Philosophy — High-Tension Monochrome Instrument
- **Polarity, not gradients:** Tension comes from stark contrast between pure obsidian (`#050505`) and pure paper white (`#F5F5F5`), separated by razor-thin `1px` structural hairlines.
- **Zero-radius precision:** `0px` corners on containers, inputs, drawers, and buttons. No soft glass pills, no blurry purple/blue glows, no nested card-in-card walls.
- **Architectural framing:** Primary workspaces and the command composer are anchored by subtle `12px` corner reticle ticks (`.gb-ticks`) and full-bleed `1px` rules.
- **Surgical color restraint:** The chrome is strictly achromatic (black, white, neutral greys). Color appears only as semantic telemetry inside live simulations and verification signals (`#FF3B30` critical risk, `#22C55E` verified pass, `#EAB308` warning/relation).

## 2. Color Tokens (`:root` in `src/index.css`)
| Role | Token | Value | Usage |
| :--- | :--- | :--- | :--- |
| Void / Canvas | `--bg-void` / `--surface-base` | `#050505` | Page ground & tactical canvas |
| Raised Well | `--bg-panel` / `--surface-raised` | `#0C0C0C` | Sidebars, composer, modals |
| Control Fill | `--surface-control` | `#161616` | Hover fills, segmented active |
| Inverted Plate | `--surface-inverted` | `#F5F5F5` | Primary action buttons, high-tension resume bar |
| Inverted Ink | `--ink-inverted` | `#050505` | Text on inverted plates |
| Primary Ink | `--text-primary` | `#F5F5F5` | Headlines, primary labels |
| Secondary Ink | `--text-secondary` | `#B8B8B8` | Body prose, secondary controls |
| Muted Ink | `--text-muted` | `#737373` | Metadata, helper text |
| Hairline Rule | `--border-subtle` | `rgba(255, 255, 255, 0.13)` | Row dividers, quiet borders |
| Structural Rule | `--border-strong` | `rgba(255, 255, 255, 0.30)` | Composer frame, active panels |
| Focus Rule | `--border-focus` | `#F5F5F5` | Instant `:focus-visible` & composer focus |
| Risk Signal | `--accent-danger` | `#FF3B30` | Negative risk spikes & alerts |
| Pass Signal | `--accent-success` | `#22C55E` | Live status, verified quality gates |

## 3. Typography & Rhythm
- **Display:** System Grotesk / PingFang SC, `600` weight, `-0.04em` tracking, `1.06` line-height, `overflow-wrap: break-word`.
- **Measurements & Indices:** Tabular monospace (`--font-mono`) strictly for numeric indices (`01`–`04`), seeds (`#430972`), dates, and probabilities — never for headings or prose.
- **Copy Discipline:** Short, direct Chinese phrasing with zero ellipsis truncation on case titles and starter rows.

## 4. Motion & Accessibility
- State transitions only (`border-color`, `background-color`, `color`, `transform`) at `120ms`–`200ms`. Never `transition: all`.
- Every interactive control provides `:focus-visible`, `min-height: 36px`–`44px`, and three-channel disabled styling (fill, ink, cursor).
- `prefers-reduced-motion: reduce` collapses animation duration globally.
