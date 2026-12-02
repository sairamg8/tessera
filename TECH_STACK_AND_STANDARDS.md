# Tessera Flow — Tech Stack Plan & Engineering Standards

**Selected Stack:** **Option B** — TypeScript Shared Core (`packages/core`) + React/Vite Web (`apps/web`) + Tauri v2 Desktop (`apps/desktop`) + Kotlin/Jetpack Compose Android (`apps/android`)  
**Scope:** Unified Production Architecture for **Tessera Notes + FlexPomo** across **Android**, **Desktop (Linux / macOS / Windows)**, and **Web**.

---

## 1. Tech Stack Options & Recommendation

Because **FlexPomo** already exists in [flexpomo/](file:///mnt/Storage/ai-shared/knowledge-space/flexpomo/MASTER_PROJECT.md) as a tested Flutter codebase (Drift SQLite, Riverpod, Google Drive `appDataFolder` sync, Linux system tray, Android foreground service), there are two primary architectural paths:

### Option A — Unified Flutter Monorepo *(Recommended for Fastest Android + Linux Desktop Parity)*
- **Framework:** Flutter (`Dart >= 3.3`) targeting **Android**, **Linux Desktop**, and **Flutter Web** from one codebase.
- **State Management:** `flutter_riverpod` (immutable `StateNotifier` / `AsyncNotifier` providers).
- **Local Persistence:** `drift` (SQLite) on Android & Linux + `drift/wasm` on Web, storing normalized `tessera_items`, `tethers`, `clusters`, `focus_sessions`, and `sync_tombstones`.
- **Spatial & Graph UI:** `InteractiveViewer` + `CustomPainter` for Today-only Desk, Bezier tethers, freehand Sketch Pad, and Constellation force-directed graph; Material 3 adaptive layout (`NavigationRail` on Desktop/Web, `NavigationBar` + `ModalBottomSheet` on Android).
- **OS Integration & Sync:** Reuse FlexPomo’s `system_tray` (Linux), Kotlin foreground service + PiP bubble (Android), `audioplayers` / tone generator, and `googleapis` (`appDataFolder` OAuth + LWW merge).
- **Trade-off:** Fastest path to production Desktop + Android with 1 codebase; Web build is heavier than native HTML/React.

### Option B — TypeScript Core + Tauri v2 Desktop + Kotlin/Compose Android *(Selected ✅)*
- **Shared Domain Core (`packages/core`):** Pure TypeScript package holding all entity types, timeframe filters, single-task focus state machine, FQS math, and LWW + tombstone sync merge logic.
- **Web (`apps/web`):** React 19 + TypeScript + Vite (crisp DOM tables, zero-lag SVG/Canvas spatial Desk & Constellation).
- **Desktop (`apps/desktop`):** **Tauri v2** (Rust shell, ~10 MB binary, native Linux/macOS/Windows system tray, local SQLite via `tauri-plugin-sql`, OS notifications).
- **Android (`apps/android`):** **Kotlin + Jetpack Compose (Material 3)** for true native Material You performance & foreground timer service—sharing the exact same SQLite schema & Google Drive JSON sync contract (or Tauri v2 Android / Capacitor for faster UI sharing).
- **Trade-off:** Best-in-class Web & Table UX and tiny Desktop binary, but requires porting FlexPomo’s Dart timer/sync logic to TypeScript/Kotlin.

### Option C — Hybrid Bridge (Shared Google Drive Sync Contract)
- Run **Tessera Web/Desktop (React + Tauri)** and **FlexPomo Android/Linux (Flutter)** against one shared, versioned JSON contract (`tessera_sync_v1.json`) in Google Drive `appDataFolder`.

---

## 2. Development Principles & Coding Standards

All Desktop, Android, and Web implementations must follow these non-negotiable standards:

### A. Clean Layered Architecture (Feature-First)
1. **Domain Layer (Pure / Zero UI & Storage Imports):**
   - Models (`TesseraItem`, `Tether`, `Cluster`, `FocusSession`, `Interruption`).
   - Business invariants:
     - **Single-Task Focus Lock:** Only one task timer may run globally at any instant.
     - **Decoupled Axes:** Separate `vitality` (`spark` / `active` / `crystallized` / `patina`) from workflow `status` (`todo` / `inprogress` / `done`).
     - **Execution-Anchored `Today`:** `Today` filters by `dueDate` / `scheduledDate` / `Session.date`, not trivial text edits.
2. **Data & Sync Layer:**
   - Offline-first SQLite transactions; every mutation stamps UTC `updatedAt` and marks `syncDirty = true`.
   - Soft deletes via `deletedAt` tombstones so deletions propagate cleanly across Android, Desktop, and Web via Google Drive `appDataFolder`.
   - Persisted active timer snapshot (`startedAt`, `plannedSec`, `pausedTotalSec`, `interruptions[]`) so app restarts or OS kills never lose focus progress.
3. **Presentation Layer:**
   - Thin reactive views (`Table`, `Board`, `Desk`, `Constellation`, `River`, `Deck`) with zero business math inside UI components.
   - Zero native `alert` / `confirm` / `prompt` dialogs—only accessible, theme-aware in-app modals/bottom sheets.
   - Strict viewport containment (`<= 100vw`, adaptive breakpoints, `>= 48dp` Android touch targets, accessible contrast in both dark and Warm Archival light themes).

### B. Code Quality & Tooling Rules
- **Strict Type Safety:** TypeScript `strict: true` (no implicit `any`) or Dart `flutter_lints` / `very_good_analysis` with zero suppressed analyzer warnings.
- **Small, Single-Purpose Units:** Extract shared helpers for filtering, sorting, formatting, and sync serialization; never duplicate logic across views.
- **No Unverified Assumptions:** Always trace persistence/sync edge cases end-to-end before merging.

### C. Testing & CI Gate
1. **Unit Tests (Mandatory on Domain & Sync):**
   - Calendar timeframe bounds (`Today`, `This Week`, `Last Week`, `This Month`, `This Year`).
   - Single-task focus lock transitions, actual elapsed vs pause duration math, and FQS scoring.
   - Google Drive LWW conflict resolution + UUID deduplication + tombstone propagation.
2. **Component / Widget Tests:**
   - Table pagination (`15`, `25`, `50`, `100`, `Custom`), Kanban drag-drop, Desk Today-scope isolation, theme contrast.
3. **Integration / E2E Tests:**
   - Cold-start timer recovery, offline edit → Drive sync round-trip, Desktop tray & Android foreground notification actions.
4. **Release Hygiene:** Conventional Commits (`feat:`, `fix:`, `refactor:`, `test:`) with automated lint + typecheck + test pass before every build.
