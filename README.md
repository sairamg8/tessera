# Tessera — Spatial-Temporal Note & Thoughtscape App

A non-boring, tactile note-taking workspace combining a **Spatial Desk**, **Constellation Physics Graph**, **Vitality River**, and **Living Card Tiles** (Notes, Checklists, Quotes, Code Snippets, Freehand Sketch Pads, and Embedded Focus Timers).

## Directory Roadmap

- `mockup/` — **Full-Functional Interactive Prototype** (`index.html`, `styles.css`, `app.js`)
  - Includes live **Web**, **Desktop**, and **Android UI** interactive form-factor switcher sharing one live reactive store (`localStorage`).
- `web/` — Production React / TypeScript web application (next phase)
- `desktop/` — Desktop shell (Tauri / Electron) with local filesystem vault sync (next phase)
- `android/` — Native Android UI (Jetpack Compose / Material You) (next phase)

## Run the Interactive Mockup

```bash
cd mockup
python3 -m http.server 4173
# Open http://localhost:4173
```
