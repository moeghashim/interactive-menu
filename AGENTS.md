# AGENTS.md — Jevtore Voice Kiosk Suite

This repository contains **Jevtore**, a real-time voice-ordering restaurant & café kiosk suite powered by **TypeSafe Jev System One** (`@typesafe-ai/sdk`), **`@ui-sdk/react`**, **Google Gemini Live API** (`@google/genai`), and **Google Gemini Native TTS**.

## Quick Start

```bash
pnpm install
cp .env.example .env   # optional — keys can also be entered in the in-app Settings modal
pnpm run dev           # starts Express/WS backend (:3001) + Vite frontend (:5173)
pnpm run build         # TypeScript check (tsc -b) + Vite production build
```

- **Jevtore Burgers**: `http://localhost:5173/`
- **Jevtore Café**: `http://localhost:5173/cafe`
- **Jevtore Cantina**: `http://localhost:5173/mexican`
- **Health check**: `GET http://localhost:5173/api/health`

## Architecture Overview

```text
Browser Mic (16 kHz PCM16) ──WS /ws/transcribe──▶ server/index.ts ──▶ Gemini Live (v1beta)
                                                                            │
Browser UI (React 19) ◀── JSON speech deltas ───────────────────────────────┘
       │
       ├── POST /api/decide          ──▶ server/jev.ts        (Burgers: parallel slot & quantity reducer)
       ├── POST /api/cafe/decide     ──▶ server/cafeJev.ts    (Café: 3-stage ordering → tip → confirmed FSM)
       ├── POST /api/mexican/decide  ──▶ server/mexicanJev.ts (Cantina: hybrid Jev + multi-guest/dietary reducer)
       └── POST /api/tts             ──▶ server/index.ts      (Gemini Native TTS + disk cache in server/.tts-cache)
```

### 1. Jevtore Burgers (`/`)
- **Theme**: Smoked charcoal & amber (`#161311` / `#e5a438`).
- **Files**: `src/App.tsx`, `src/hooks/useVoiceOrdering.ts`, `src/components/BurgerCard.tsx`, `src/components/BurgerIcons.tsx`, `src/components/ReviewSpotlightModal.tsx`, `src/components/VoiceBar.tsx`, `shared/menu.ts`, `server/jev.ts`.
- **Features**:
  - 4 studio-lit burgers (`classic_smash`, `truffle_swiss`, `nashville_chicken`, `smoky_bbq` with bacon included by default), 3 sides, 4 drinks, 8 toggleable toppings, live photo variant swaps (`triple-bacon`, `no-cheese`, `lettuce-wrap`).
  - Parallel per-burger Jev `choice()` detection (`b_classic_smash`, `b_truffle_swiss`, `b_nashville_chicken`, `b_smoky_bbq`), quantity merging for identical burger configs (`isSameBurgerConfig`), and short follow-up modifier handling (`"spicy"`, `"سبايسي"`, `"swiss cheese"`).
  - Customer reviews, hype badges, live rotating buzz ticker, and brought-forward `ReviewSpotlightModal`.
  - 6 multilingual voice simulations (`en-US`, `en-EG`, `en-IN`, `it-IT`, `ar-SA`, `ko-KR`).

### 2. Jevtore Café (`/cafe`)
- **Theme**: Botanical emerald & warm gold (`#11221c` / `#7dd3a8` / `#e8c47a`).
- **Files**: `src/pages/CafeKiosk.tsx`, `src/components/CafeDrinkCard.tsx`, `shared/cafeMenu.ts`, `server/cafeJev.ts`.
- **Features**:
  - 5 hot/cold drinks (`matcha`, `karak_tea`, `iced_tea`, `latte`, `cortado`) with temp, milk, sugar, and caffeine customizers.
  - Two-way Buyer ↔ Barista dialogue with strict alternating turns, parallel TTS prefetching, and a 3-stage checkout FSM (`ordering → tip → confirmed`) where saying `"I'm done"` prompts for a tip (`0% / 10% / 15% / 20%`).

### 3. Jevtore Cantina (`/mexican`)
- **Theme**: Terracotta obsidian (`#1a1210` / `#e86f42` / `#f0b443`).
- **Files**: `src/pages/MexicanKiosk.tsx`, `shared/mexicanMenu.ts`, `server/mexicanJev.ts`.
- **Features**:
  - 6 dishes across Appetizers, Mains, and Desserts (`guacamole`, `elote`, `birria_tacos`, `mole_poblano`, `churros`, `tres_leches`).
  - Customer-only voice interaction (no AI dialogue). Asking about ingredients brings forward a **Visual Ingredient & Allergy Spotlight** with visual icon tiles and voice `Yes / No` decision handling while keeping the VoiceBar pinned at `z-50` above the modal.
  - Dietary/religious filters (`halal`, `kosher`, `no_alcohol`, `no_pork`, `vegan`) + 5 allergens, spice/doneness/pork toggles, and multi-guest table ordering (`"We're 4, one of us only eats kosher"` → orders for `Guest 1 (Kosher)` → `"now for the ones who eat everything"` unlocks full menu for `Guest 2` while keeping Guest 1's items).

## Critical Constraints & Gotchas for Agents

1. **Voice Stack (Do Not Replace)**:
   - Live STT uses **Google Gemini Live API** (`@google/genai`) exclusively over `WS /ws/transcribe`. Do **not** add Browser Web Speech API or Local Whisper.
   - `@google/genai` v3.6.1 defaults `apiVersion` to `'v1'`, which fails with HTTP 404 on Gemini Live `BidiGenerateContent`. Always keep `httpOptions: { apiVersion: 'v1beta' }` in `server/index.ts`.
   - TTS uses **Google Gemini Native TTS** (`gemini-2.5-flash-preview-tts` with automatic 429 fallback to `gemini-2.5-pro-preview-tts`) cached to `server/.tts-cache/*.wav`.
2. **API Keys & Local Demo Fallback**:
   - Keys can be set via `.env` (`TYPESAFE_API_KEY`, `GEMINI_API_KEY`) or stored client-side in `localStorage` (`typesafe_api_key`, `gemini_api_key`, `gemini_live_model`) and sent via `X-TypeSafe-Api-Key` / `X-Gemini-Api-Key` headers.
   - Without `TYPESAFE_API_KEY`, all 3 `/decide` endpoints automatically run their calibrated deterministic local fallback (`decideLocally` / `decideCafeLocally` / `decideMexicanLocally`).
3. **Jev Prompt Hygiene**:
   - In `server/jev.ts`, do **not** pass stale `recentTranscript` into Jev's `state` — only pass `latestSpeech` + `currentOrder` + `currentSides` so earlier burger names never bleed into later turns (e.g. `"add a cola"`).
4. **Visual Assets**:
   - All food & drink images in `public/{burgers,sides,drinks,cafe,mexican}/*.jpg` are studio-lit dark-background product photos blended with `.burger-photo-blend` (`mix-blend-mode: lighten`). Keep photorealistic assets rather than SVG food art.
5. **Modal + VoiceBar Layering**:
   - Any brought-forward modal (`ReviewSpotlightModal`, Ingredient Spotlight) must use `z-40 pb-24`, while the bottom `<footer>` VoiceBar stays `sticky bottom-0 z-50` so voice remains visible and interactive.

## Verification Checklist

Before finishing any change:
1. Run `pnpm run build` (must exit 0 with zero TypeScript or Vite errors).
2. Smoke-test affected `/api/decide`, `/api/cafe/decide`, or `/api/mexican/decide` endpoints with `node -e` against the running dev server.
