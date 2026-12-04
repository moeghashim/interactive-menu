# Jevtore — Real-Time Voice Ordering Kiosk Suite

Three interactive voice-ordering kiosk demos built with **React 19**, **Vite 6**, **Tailwind CSS v4**, **`@typesafe-ai/sdk` (Jev System One)**, **`@ui-sdk/react`**, and **Google Gemini Live API + Native TTS**.

## Demos Included

| Route | Kiosk | Highlights |
| --- | --- | --- |
| `/` | **Jevtore Burgers** | Multilingual voice ordering (6 accents/languages), live burger photo swaps, quantity merging, sides/drinks, and interactive Customer Raves spotlight |
| `/cafe` | **Jevtore Café** | Hot & cold drinks (Matcha, Karak Tea, Iced Tea, Latte, Cortado), two-way Buyer ↔ Barista voice dialogue, and `"I'm done"` → Tip prompt (`0/10/15/20%`) checkout |
| `/mexican` | **Jevtore Cantina** | Visual Ingredient & Allergy Spotlight (voice `Yes / No`), Halal / Kosher / No Alcohol / Vegan / Allergen filtering, and multi-guest table ordering |

## Quick Start

```bash
pnpm install
cp .env.example .env
pnpm run dev
```

Open `http://localhost:5173/` and enter your optional `TYPESAFE_API_KEY` and `GEMINI_API_KEY` in the **Settings** modal (or in `.env`). Without a TypeSafe key, all three kiosks run in calibrated Local Demo mode.

## Scripts

- `pnpm run dev` — Run backend (`:3001`) + Vite dev server (`:5173`) concurrently
- `pnpm run build` — Type-check (`tsc -b`) and build production bundle to `dist/`
- `pnpm run preview` — Preview the production build

For AI agent handoff instructions, architecture details, and constraints, see [AGENTS.md](./AGENTS.md).
