# Agent Instructions

## Project Overview
Voice AI Agent backend built with Node.js/TypeScript, Firebase Genkit, and Google Gemini. Express API with pluggable audio providers (Genkit default, Spitch future) and Redis/in-memory state management.

## Commands

| Command | Purpose |
|---------|---------|
| `pnpm install` | Install dependencies (pnpm lockfile present) |
| `pnpm dev` | Run dev server with hot reload (`tsx watch src/index.ts`) |
| `pnpm build` | Compile TypeScript to `dist/` |
| `pnpm start` | Run compiled output (`node dist/index.js`) |
| `pnpm genkit:dev` | Start Genkit developer UI (`genkit start -- tsx src/index.ts`) |

**No test suite, linter, or formatter is configured yet.**

## Setup Requirements

1. Copy `.env.example` to `.env` and set `GEMINI_API_KEY` (required for AI functionality).
2. Redis is optional: the app falls back to in-memory state if `REDIS_URL` is unreachable.
3. `AUDIO_PROVIDER=genkit|spitch` switches audio backend. Spitch requires `SPITCH_API_KEY`.

## Architecture & Code Conventions

- **ESM only**: `"type": "module"` in `package.json`. `tsconfig` uses `NodeNext` module resolution.
- **Import rule**: Always include `.js` extensions in import paths (e.g., `import { foo } from './bar.js'`), even for `.ts` source files.
- **Entrypoint**: `src/index.ts` bootstraps the Express server.
- **State manager**: Imported from `src/flows/agent.ts` and reused in routes. Be cautious of circular dependencies if refactoring.
- **Flows**: `src/flows/agent.ts` defines two Genkit flows:
  - `processVoiceInteraction` — full pipeline: STT → Agent → TTS
  - `executeUserIntent` — text-only agent interaction
- **Tools**: All tools in `src/tools/index.ts` are **stub/demo implementations** returning static placeholder data. Real API integrations (flights, hotels, email, etc.) must be wired in before production use.
- **Audio providers**: `src/audio/index.ts` factory selects provider via `AUDIO_PROVIDER` env var. Genkit provider uses Gemini multimodal APIs for STT/TTS/language detection.

## Important Runtime Behavior

- **Optional auth**: `X-API-Key` header is enforced only if `API_KEY` env var is set; skipped automatically in development if unset.
- **Session trimming**: Conversation history is trimmed to the last 20 messages before storage and last 10 messages in the prompt context window.
- **Session TTL**: 1 hour (Redis). Task TTL: 24 hours.
- **Status inference**: The agent sets `status: 'awaiting_input'` heuristically if the response text contains a question and certain keywords ("could you", "please provide", etc.).

## Adding Tools

New tools should be defined with `ai.defineTool(...)` in `src/tools/index.ts` and added to the `allTools` array. No core flow changes are needed.
