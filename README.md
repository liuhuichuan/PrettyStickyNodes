# PrettyStickyNodes

Windows desktop sticky Todo note built with **Tauri 2 + React + TypeScript**.

Product specs live in [`docs/PRODUCT_SPEC.md`](docs/PRODUCT_SPEC.md) and [`docs/NOTE_SPEC.md`](docs/NOTE_SPEC.md). Design drafts are in [`draft-assets/`](draft-assets/).

## Stack

- Tauri 2 (tray, hide-to-tray, local persistence)
- Vite + React 19 + TypeScript
- Atomic JSON state file under the app data directory

## Develop

```bash
npm install
npm run tauri:dev
```

## Build

```bash
npm run tauri:build
```

## Current scaffold

- Frameless transparent sticky window shell
- Side list tabs + Daily/project switching
- Load/save `AppState` (schemaVersion 3)
- Close hides to tray; tray `Exit` quits the process
- Placeholder add-task flow for wiring interactions next
