# Tessera Flow — Deep Refactor Checklist

## Scope

Behavior-preserving modularization of maintained first-party source across the React/Vite web app, Tauri desktop app, Capacitor Android app, and functional HTML prototype. Keep each maintained source file at or below 300 lines. Exclude dependencies, vendored code, and generated build assets from the source inventory.

The prototype loads `mockup/js/main.js` and its focused modules. The unreferenced 4,395-line `mockup/app.js` duplicate was removed after checking project references and the prototype entry point.

## Completed

- [x] Split browser persistence, native bridge, OAuth, and Drive sync modules while keeping existing storage imports compatible.
- [x] Split shared snapshot/item sync logic, initial seed data, and modal components while keeping compatibility entry points.
- [x] Split the web app coordinator and large feature views into focused components and hooks.
- [x] Split release tooling, Tauri command handling, and Android focus service, alarm, notification, OAuth, and backup responsibilities.
- [x] Split the core test suite by domain and the web stylesheet into ordered feature files.
- [x] Remove the unused prototype monolith; retain the live modular prototype.
- [x] Audit maintained first-party source sizes. The largest file is `apps/desktop/src-tauri/src/oauth_commands.rs` at exactly 300 lines; no maintained source file exceeds the limit.
- [x] Keep all changes in the `codex/deep-refactor` worktree.
- [x] Make Drive sync fail closed when metadata, snapshot download, or the live revision check fails; add mocked-fetch regression coverage for read failures and deletion races.

## Verification

- [x] `npm test` — 18 passed (11 core, 7 Drive sync regression tests).
- [x] `npm run typecheck` — passed for core and web.
- [x] `npm run build` — passed after the Drive sync safety changes.
- [x] `cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml` — 3 passed.
- [x] Android `testDebugUnitTest` — passed; retained the plugin parser entry point as a compatibility delegate.
- [x] `ANDROID_HOME=/home/sairam/Android/Sdk ANDROID_SDK_ROOT=/home/sairam/Android/Sdk npm run android:apk` — debug APK build passed after Capacitor sync.
- [x] `npm run desktop:deb` — built `apps/desktop/src-tauri/target/release/bundle/deb/Tessera Flow_0.1.0_amd64.deb`.
- [x] Browser smoke checks rendered Table, Board, Desk, and Whiteboard in the web app; the modular prototype loaded without console errors.
- [x] `git diff --check` — clean.

## Browser test note

The live preview later showed a user-owned workspace and an auto-sync queue. The tab was closed immediately; whether that queued sync had already run was not verified. No further browser interaction was performed.
