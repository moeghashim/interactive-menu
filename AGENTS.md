# AGENTS.md: Angkor menu generator

Angkor builds a voice menu site from one menu file (`menus/<slug>/menu.json` plus `photos/`) and publishes it on Cloudflare Pages as `<slug>.pages.dev`. In TenSquads, Petra hands Angkor the restaurant's details; here the menu file is that hand-off. Guests can build an order, but nothing confirms it or takes payment. Finishing shows the order for the server.

## Commands

- `pnpm dev <menu-dir> [--port N]`: Vite for the page plus `wrangler pages dev` for the API on `$API_PORT` (default 8788), proxied under `/api` and `/ws`. Copy `.dev.vars.example` to `.dev.vars` and set `GEMINI_API_KEY`.
- `pnpm generate <menu-dir>`: type-check, then build `dist/<slug>` with the menu, photos, and Pages Functions.
- `pnpm deploy-menu <menu-dir>`: generate, create the Pages project if needed, store `GEMINI_API_KEY` and `TYPESAFE_API_KEY` from the environment as Pages secrets, and deploy.
- `pnpm check` and `pnpm test` after every change. The test replays every demo in every menu through local matching.

## Layout

- `shared/menuFile.ts`: the `MenuFile` format, `checkMenuFile`, and lookups. Extend the format here first.
- `shared/order.ts`: table state and `applyIntent`, the one place an understood request changes the order. Stages are `ordering` and `sent` only.
- `shared/understand.ts`: local matching driven by the menu's names and `aliases`, used when there is no TypeSafe key.
- `server/menuJev.ts`: TypeSafe Jev questions generated from the menu. `server/decide.ts` picks Jev or local matching.
- `server/speech.ts`: Gemini text-to-speech and the Gemini Live relay for transcription.
- `functions/`: Pages Functions (`/api/health`, `/api/decide`, `/api/tts`, `/ws/transcribe`). They read the menu from the deployed `menu.json`.
- `src/hooks/useMenuVoice.ts`: one hook for microphone, typing, demos, taps, and spoken staff replies. Every theme uses it.
- `src/themes/{Burgers,Cafe,Cantina}Theme.tsx`: one theme per look. `src/main.tsx` picks the theme named in the menu file, which Vite provides as `virtual:menu`.

## Rules

- Themes draw everything from the menu file. Never hard-code dish names, prices, or option ids in a theme.
- Guests never see API keys or settings. Keys live in Pages secrets.
- Do not add tips, payment, or order confirmation.
- Brought-forward modals use `z-40 pb-24` and the voice bar footer stays `sticky bottom-0 z-50`, so voice stays usable over them.
- Photos are studio-lit on dark backgrounds and blended with `.burger-photo-blend`. Keep photographic assets. `scripts/photos.ts` draws one with Gemini for each item whose `photo` is empty, before every dev run and build.
- Gemini Live and TTS use the `v1beta` endpoints in `server/speech.ts`; `v1` returns 404 for `BidiGenerateContent`.
