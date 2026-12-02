# Tessera + FlexPomo — Combined Marketing & Productivity AI Analysis Report

**Date:** 2026-11-28  
**Scope:** Unified Product Analysis combining [Tessera Notes](file:///mnt/Storage/ai-shared/knowledge-space/tessera-notes/README.md) & [FlexPomo](file:///mnt/Storage/ai-shared/knowledge-space/flexpomo/MASTER_PROJECT.md)

---

## Part 1: Super-Intelligent Marketing & Positioning AI Analysis

### 1. Positioning & Category Wedge
**Category:** *Local-First Cognitive Workbench & Execution Studio*  
Generic note apps stall in blank canvases or folder graveyards; generic Pomodoros break flow with rigid 25-minute rules and zero task context. Unifying **Tessera** and **FlexPomo** creates a **Triage → Spatial Execution → Telemetry** loop:
- **Table/Jira-first adoption** (`TES-#` keys, inline entry, Board columns) eliminates onboarding friction via familiar issue-tracker triage.
- **Today-only Spatial Desk** pairs Tessera’s `Today` filter with its canvas—isolating today’s notes, sketches, code, and Synapse Tethers while older cards stay in Table, River, or Constellation.
- **Flexible Single-Task Timer** upgrades timer cards with FlexPomo’s 5m–8h blocks, optional breaks, silent pause logs, and `task_title` binding—unlocking **Focus Quality Score (FQS)** and **Drift %** telemetry.

### 2. Top 3 Target ICPs & Pain Points Solved
1. **Linux-First Indie Devs & Engineers**: Hate mid-debug 25-min interrupts and poor Linux/Android parity. Solved via Linux system tray + Android foreground timer, code/sketch cards, local SQLite/vault storage, and Google Drive `appDataFolder` sync.
2. **ADHD / Visual Solo Builders**: Paralysed by sprawling backlogs and nagging pause prompts. Solved via Jira-fast Table triage, a bounded **Today-only Desk**, and silent interruption logging.
3. **Researchers & Technical Writers**: Need visual synthesis (`inspires`/`contradicts` tethers, Constellation graph) plus proof of deep work. Solved via `Spark → Crystallized` vitality, 3-month heatmaps, and label budgets.

### 3. Competitive Differentiation
- **vs. Notion**: Local-first speed (SQLite/Drift + local vault), native sketching, spatial links, and focus telemetry—zero cloud lag or wiki bloat.
- **vs. Obsidian**: Instant Table/Board triage and spatial workbench without plugin fatigue, plus built-in focus analytics and zero-fee Drive sync.
- **vs. Jira / Linear**: Solo thought studio, not manager surveillance—unifies `Patina` aging, sketches, quotes, and live focus blocks.
- **vs. Forest / TickTick**: Kills rigid 25/5 timers and vanity trees; binds custom 5m–8h blocks and silent pause telemetry to real work cards.

### 4. Narrative, Naming & GTM Launch Hooks
- **Narrative**: *"Triage like Jira. Think on today’s desk. Measure honest deep work—local-first, synced via your Drive."*
- **Naming / Taglines**: **Tessera Flow** (FlexPomo inside) — *"From raw spark to shipped focus."* / *"Jira-fast triage meets a Today-only desk and anti-Pomodoro timer."*
- **GTM Hooks**:
  1. **Zero-Signup Web Demo**: Live Web/Desktop/Android demo so visitors test Table → Today Desk → Focus Timer in 10 seconds.
  2. **Linux + Android Sovereignty** (`Show HN`, `r/linux`): *"Native Linux tray + Material You Android synced via your Google Drive—no sync tax."*
  3. **Anti-Pomodoro Wedge**: *"25 minutes breaks deep work. Own your block length, track silent drift, clear today’s desk."*

---

## Part 2: Super-Intelligent Productivity & Systems AI Analysis

### 1. Single-Task Focus Lock
- **Planning → Execution**: Starting focus from `Table` or `Board` binds one singleton timer (`activeFocus`) to one `taskId`, auto-promoting `todo → inprogress` and exposing one floating/tray HUD—eliminating split attention.
- **Execution → Reflection**: Pauses silently record `Interruption` `{pausedAt, resumedAt, durationSeconds}` without modal friction; completion writes an immutable `Session` (`plannedMinutes`, `actualMinutes`, `fqs`), increments `task.loggedMin`, and feeds `River`/Analytics.

### 2. Unified Entity Model (Two Normalized Entities)
- **`TesseraItem` (Card + Optional Task Facets)**: Knowledge properties (`id`, `key`, `type`, `title`, `body`/`items`/`sketchDataUrl`, `clusterId`, `tags`, `x`/`y`, `vitality`) + nullable `TaskModel` fields (`status`, `priority`, `estimatedMin`, `loggedMin`, `dueDate`). Pure notes stay clean until promoted or timed.
- **`Session` (Append-Only Ledger)**: `taskId`, `labelId`, `workspaceId`, `plannedMinutes`, `actualMinutes`, `interruptions[]`, `fqs`, `updatedAt`. Any card can spawn focus sessions directly.

### 3. Why Each Lens Exists (Cognitive Load & View Roles)
- **Table** (*Convergent Triage*): High-density keyboard sorting, pagination, grouping, and inline-add.
- **Today-Scoped Desk** (*Deep Work*): Spatial clusters, sketches, and tethers constrained to `Today` keep working memory bounded to 4–7 active items.
- **Board** (*Flow / WIP*): Columnar drag-and-drop exposes workflow bottlenecks at a glance.
- **Constellation** (*Discovery*): Force-directed physics surfaces latent `#tag` and `[[wikilink]]` connections across weeks/months.
- **River** (*Review*): Chronological vitality + logged `Session` stream pairs output with `fqs` and planned-vs-actual drift.

### 4. Top 3 Pre-Production Recommendations
1. **Decouple `vitality` from `TaskStatus`**: Separate knowledge maturity (`spark`/`active`/`crystallized`/`patina`) from workflow status (`todo`/`inprogress`/`done`) so reference notes don't masquerade as finished tasks.
2. **Retire Standalone Timer Cards & Fix FlexPomo Duration Math**: Let any card trigger the singleton timer directly; fix `timer_session_recorder.dart` setting `actualMin = plannedMinutes` on natural end (which masks pause drift) and `attachTask()` loading full `estimatedMin` instead of `estimatedMin - loggedMin`.
3. **Anchor `Today` to Execution & Unified SQLite Sync**: Filter `Today` by `dueDate` or `Session.date` (not just `updatedAt` edits) and back both apps with one SQLite/Drift store with LWW + tombstones.
