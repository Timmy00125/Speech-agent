# Improvement Report: Speech-Agent for Nigerian Languages

## Executive Summary

The project is a voice AI agent with strong foundational architecture for Nigerian language support (Yoruba, Hausa, Igbo, Pidgin, English). The pluggable audio provider pattern, Gemini-powered agent flows, and pervasive multilingual prompts are well-designed. However, several critical gaps prevent this from being production-ready for Nigerian language AI agents. Below is a comprehensive analysis with prioritized recommendations.

---

## 1. Current Workflow Assessment

### What Works Well

- **Pluggable audio provider pattern** — Clean `IAudioProvider` interface makes swapping STT/TTS backends trivial via `AUDIO_PROVIDER` env var
- **Nigerian-first cultural context** — System prompts understand "NEPA", "Gbera", "Oga", "buka", "danfo"
- **Deep multilingual strings** — Error messages, trip headers, missing-info prompts, and awaiting-input keywords are translated across en/yo/ig/ha/pcm
- **Structured trip planning** — Uses Gemini structured output with Zod schemas for typed itineraries
- **Graceful degradation** — Redis falls back to memory; Spitch STT falls back to Genkit; missing audio falls back to text
- **Session persistence** — Detected language is stored and reused across conversation turns

### What Needs Improvement

- Spitch STT is broken for non-English languages (server log shows repeated 500 errors)
- Spitch provider has no `detectLanguage` — always defaults to English
- 9 of 14 tools are stubs returning hardcoded data
- No test suite, no linter, no formatter
- No streaming — audio processed as full base64 blobs
- Conversation history loses tool call context
- Amharic (`am`) is TTS-only with no translations

---

## 2. Critical Issues (Fix Immediately)

### 2.1 Spitch STT Fails for Non-English Languages

**File:** `src/audio/spitch-provider.ts`
**Problem:** The `mansa_v1` model is English-only. Non-English audio (Yoruba, Hausa, Igbo, Pidgin) returns 500 errors from Spitch API. The fallback to Genkit STT works but adds latency and reduces quality.
**Impact:** Core feature broken — Nigerian language speech recognition doesn't work natively.

**Recommendation:**
- Check Spitch API docs for non-English STT models (e.g., `yoruba_v1`, `hausa_v1`, `igbo_v1`, `pidgin_v1`)
- Update `transcribe()` to select model based on language parameter
- If Spitch doesn't support non-English STT yet, document this clearly and invest in improving the Genkit/Gemini STT fallback with language-specific prompts
- Add retry logic with exponential backoff for transient Spitch API failures

### 2.2 Spitch Provider Missing `detectLanguage`

**File:** `src/audio/spitch-provider.ts`
**Problem:** The Spitch provider doesn't implement `detectLanguage()`. When `AUDIO_PROVIDER=spitch`, voice interactions without an explicit `language` parameter always default to `'en'`.
**Impact:** Users speaking Yoruba/Hausa/Igbo without pre-selecting a language get English responses.

**Recommendation:**
- Implement `detectLanguage()` using Spitch's language detection API if available
- Alternatively, use Gemini's multimodal language detection as a shared utility (extract from genkit-provider into a shared module)
- Add a fallback chain: Spitch detection -> Gemini detection -> default to `'en'`

### 2.3 Tool Call Context Lost in Conversation History

**File:** `src/flows/agent.ts` (lines 234-260)
**Problem:** Only `user` and `model` messages are stored in conversation history. Tool calls and their results are stripped. The agent loses context about what tools it invoked in previous turns.
**Impact:** Multi-turn conversations where the agent used tools become incoherent — the agent doesn't remember what it looked up or booked.

**Recommendation:**
- Store tool call/result messages in conversation history with `role: 'tool'`
- Update the prompt builder to include tool context in the conversation window
- Consider a separate `toolHistory` array in session data to avoid bloating the main conversation

---

## 3. Architecture Improvements

### 3.1 Implement Streaming Audio Pipeline

**Current:** Audio is captured as a complete blob, base64-encoded, sent in one request, processed synchronously.
**Problem:** High latency — user must finish speaking, wait for full upload, wait for STT, wait for agent, wait for TTS, then hear response.

**Recommendation:**
- **Phase 1:** Implement WebSocket-based audio streaming (already in `package.json` deps)
- **Phase 2:** Use streaming STT — send audio chunks as recorded, get partial transcriptions
- **Phase 3:** Stream TTS audio back as it's generated (chunked transfer)
- **Target:** Sub-2-second end-to-end latency for voice interactions

### 3.2 Hybrid Audio Provider Pattern

**Current:** Single provider selected at startup via env var.
**Problem:** Can't leverage strengths of both providers (e.g., Spitch TTS for quality + Gemini STT for language coverage).

**Recommendation:**
- Create a `HybridAudioProvider` that composes best-of-breed capabilities:
  ```
  STT:  Gemini (language detection + non-English) -> Spitch (English only)
  TTS:  Spitch (all Nigerian languages) -> Gemini (fallback)
  ```
- Allow per-capability provider selection via config:
  ```
  AUDIO_STT_PROVIDER=genkit
  AUDIO_TTS_PROVIDER=spitch
  AUDIO_LANGDETECT_PROVIDER=genkit
  ```

### 3.3 Extract Language Utilities Module

**Current:** Language-specific strings are scattered across `agent.ts`, `trip-planner.ts`, and error handlers.
**Problem:** Adding a new language requires editing multiple files. Translations are inline objects, not maintainable.

**Recommendation:**
- Create `src/i18n/` module with structured translation files:
  ```
  src/i18n/
  ├── index.ts          # Translation loader + t() function
  ├── en.json
  ├── yo.json
  ├── ig.json
  ├── ha.json
  └── pcm.json
  ```
- Replace all inline translation objects with `t('error.transcription_failed', { language })` calls
- Add a language registry that defines supported languages, their codes, voices, and STT models

### 3.4 Agent Memory and Context Management

**Current:** Conversation history is a flat array trimmed to 20 messages, with only 10 in the prompt window.
**Problem:** No persistent memory across sessions. No structured context beyond raw message history.

**Recommendation:**
- Implement a `MemoryManager` that extracts and stores key facts from conversations (user preferences, past bookings, locations)
- Use Gemini to summarize completed conversation segments before trimming
- Store structured user profile data (preferred language, home city, frequent destinations) in session
- Consider vector embeddings for semantic search across conversation history

---

## 4. Nigerian Language-Specific Improvements

### 4.1 Expand Language Coverage

**Current:** 5 Nigerian languages (en, yo, ig, ha, pcm) + Amharic (TTS only).

**Recommendation — add support for:**
| Language | Code | Speakers | Priority |
|---|---|---|---|
| Edo (Bini) | `bin` | ~3M | Medium |
| Efik/Ibibio | `efi` | ~10M | Medium |
| Fulfulde | `ff` | ~15M | Medium |
| Kanuri | `kr` | ~4M | Low |
| Tiv | `tiv` | ~4M | Low |
| Nupe | `nup` | ~1M | Low |
| Ijaw | `ijc` | ~2M | Low |
| Egun (Gun) | `guw` | ~500K | Low |

**Also:** Remove Amharic from the Nigerian-focused list or properly support it with translations and STT.

### 4.2 Tone-Aware Processing for Yoruba and Igbo

**Problem:** Yoruba and Igbo are tonal languages. Tones change meaning entirely (e.g., Yoruba "ọ̀wọ́" vs "ọwọ́" vs "ọ̀wọ"). Current STT may strip tone marks, leading to ambiguity.

**Recommendation:**
- Ensure STT preserves diacritical marks (tone marks) — this is critical for Yoruba (`ọ`, `ẹ`, `ṣ`, `ọ́`, `ọ̀`, etc.)
- Add a post-processing step that validates tonal accuracy using a Yoruba/Igbo language model
- In TTS, ensure voices correctly render tonal inflections
- Add tone mark normalization to the text processing pipeline

### 4.3 Code-Switching Detection

**Problem:** Nigerian speakers frequently code-switch between English and local languages within a single sentence (e.g., "I wan go market, ọ̀wọ́ ni mo n wá"). Current system treats language detection as a single-language decision.

**Recommendation:**
- Implement sentence-level or phrase-level language detection
- Allow the agent to respond in the same mixed-language style when the user code-switches
- Add a `codeSwitching` flag to the language detection output

### 4.4 Nigerian Pidgin Normalization

**Problem:** Nigerian Pidgin has no standardized orthography. The same word can be spelled multiple ways (e.g., "wetin" / "weytin" / "wetn"). STT output may vary.

**Recommendation:**
- Create a Pidgin normalization dictionary for common variations
- Add a post-STT normalization step for Pidgin text
- Ensure the agent's Pidgin responses use consistent, widely-understood spellings

### 4.5 Local Context Enhancement

**Current:** System prompt mentions NEPA, Gbera, Oga, buka, danfo, keke.

**Recommendation — expand cultural context:**
- Nigerian time references: "morning" = 6am-12pm, "afternoon" = 12pm-4pm, "evening" = 4pm-7pm, "night" = 7pm+ (different from Western conventions)
- Nigerian currency and pricing: always show NGN, understand "kobo", "naira", common price ranges
- Nigerian locations: landmarks, neighborhoods, states, LGAs — not just Lagos
- Food: jollof, suya, pepper soup, amala, fufu, eba, pounded yam, egusi
- Transportation: okada, keke napep, molue, BRT, danfo, kabu-kabu
- Religion/culture: respect for Islamic/Christian greetings, understanding of "In sha Allah", "By God's grace"
- Nigerian holidays and events: Democracy Day, Independence Day, Eid, Christmas, New Yam Festival

---

## 5. Tool Ecosystem Improvements

### 5.1 Prioritize Stub Tool Implementation

**Current status:** 9/14 tools are stubs.

**Priority order for real implementation:**

| Priority | Tool | Integration Target |
|---|---|---|
| P0 | `webSearch` | Google Custom Search API or SerpAPI |
| P0 | `findNearbyRestaurant` | Google Places API (with Nigerian restaurant data) |
| P1 | `sendEmail` | Nodemailer + Gmail/SMTP or SendGrid |
| P1 | `createReminder` | Store in Redis with scheduled push notification |
| P1 | `fetchNews` | NewsAPI.org or Nigerian news RSS feeds (Punch, Vanguard, Channels) |
| P2 | `searchFlights` | Amadeus API or Nigerian airline APIs (Arik, Air Peace, Dana) |
| P2 | `bookHotel` | Booking.com API or Hotels.ng API |
| P2 | `scheduleMeeting` | Google Calendar API |
| P3 | `checkPowerOutage` | Integration with electricity distribution companies or community reports |
| P3 | `summarizeDocument` | Use Gemini for actual summarization instead of word truncation |

### 5.2 Add Nigerian-Specific Tools

| Tool | Purpose |
|---|---|
| `checkNINStatus` | Check National Identification Number status |
| `checkBVN` | Bank Verification Number lookup |
| `findHospital` | Locate nearby hospitals/clinics with specialties |
| `checkTraffic` | Real-time traffic for Lagos/Abuja/Port Harcourt |
| `sendMoney` | Transfer integration (Paystack, Flutterwave, bank APIs) |
| `checkExamResults` | WAEC, NECO, JAMB result checking |
| `findMechanic` | Find nearby mechanics/artisans with ratings |
| `checkFuelPrice` | Current fuel prices by location |
| `findMarket` | Locate markets with commodity prices |
| `governmentServices` | NIN, voter registration, passport renewal info |

### 5.3 Tool Result Caching

**Problem:** Tools like `getAttractions` and `estimateBudget` make fresh Gemini calls every time, even for the same query.

**Recommendation:**
- Add Redis-based caching for tool results with appropriate TTLs
- Cache structure: `tool:{toolName}:{hash(params)}` -> cached result
- TTLs: attractions=24h, flights=1h, restaurants=6h, news=15min

---

## 6. Testing & Quality

### 6.1 Establish Test Suite

**Current:** No test framework configured.

**Recommendation:**
- Set up Vitest (fast, ESM-native, works with TypeScript)
- Add test categories:
  - **Unit tests:** Language detection, translation lookup, session trimming, intent detection
  - **Integration tests:** Audio provider pipeline (mock Spitch/Gemini APIs), tool execution
  - **E2E tests:** Full voice interaction flow with recorded audio samples
- Create test fixtures with real Nigerian language audio samples for each supported language
- Add CI pipeline (GitHub Actions) with test + lint + typecheck

### 6.2 Add Language Quality Metrics

**Recommendation:**
- Track per-language metrics:
  - STT accuracy (word error rate) by language
  - Language detection accuracy
  - Response language match rate (does agent respond in correct language?)
  - TTS quality scores (mean opinion score from user feedback)
- Log language mismatches for debugging
- Create a language quality dashboard

### 6.3 Add Linter and Formatter

**Current:** `AGENTS.md` says "No test suite, linter, or formatter is configured yet."

**Recommendation:**
- Add ESLint with TypeScript preset
- Add Prettier for consistent formatting
- Add `pnpm lint` and `pnpm format` scripts
- Configure pre-commit hooks with husky + lint-staged

---

## 7. Frontend Improvements

### 7.1 Language Selection UI

**Current:** Frontend doesn't support voice language selection. Relies entirely on auto-detection.

**Recommendation:**
- Add a language picker dropdown/flag icons for explicit language selection
- Persist selected language in localStorage
- Show detected language with option to correct
- Support per-message language switching

### 7.2 Real-Time Voice Processing UI

**Current:** Record complete audio -> send -> wait for full response.

**Recommendation:**
- Show waveform/visual feedback while recording
- Display partial transcriptions in real-time (streaming STT)
- Show processing stages: "Listening..." -> "Transcribing..." -> "Thinking..." -> "Generating speech..."
- Stream TTS audio playback as chunks arrive

### 7.3 Offline/Weak Network Support

**Problem:** Nigerian internet can be unreliable. Current implementation requires constant connectivity.

**Recommendation:**
- Cache last successful conversation locally (IndexedDB)
- Implement offline STT using Web Speech API as fallback
- Queue messages for retry when connection is restored
- Add a "lite mode" that skips TTS and uses text-only responses

### 7.4 Voice Language Indicator

**Recommendation:**
- Show a visual indicator of the detected/selected language
- Allow users to speak in one language and get responses in another (translation mode)
- Add a "language help" feature that teaches common phrases

---

## 8. Performance Optimizations

### 8.1 Reduce Voice Pipeline Latency

**Current estimated latency breakdown:**
| Stage | Estimated | Target |
|---|---|---|
| Audio upload (base64) | 500ms-2s | 200ms (streaming) |
| Language detection | 1-3s | 500ms |
| STT | 2-5s | 1s |
| Agent processing | 3-10s | 2s |
| TTS | 2-4s | 1s |
| Audio download | 200ms-1s | 200ms (streaming) |
| **Total** | **9-25s** | **5s** |

**Recommendations:**
- **Parallel processing:** Start language detection and STT simultaneously (detect from first audio chunk while transcribing full audio)
- **Predictive TTS:** Begin TTS generation for partial responses before agent finishes
- **Audio compression:** Use Opus codec instead of WebM/MP3 for smaller payloads
- **Connection pooling:** Reuse HTTP connections to Spitch/Gemini APIs
- **Edge deployment:** Deploy closer to Nigerian users (Lagos region)

### 8.2 Session Storage Optimization

**Current:** Conversation history stored as JSON string in Redis.

**Recommendation:**
- Use Redis Streams instead of JSON strings for conversation history (append-only, efficient trimming)
- Compress old conversation segments
- Move completed conversations to cold storage (Firestore/S3) after session expires

---

## 9. Security & Compliance

### 9.1 Data Privacy for Voice Data

**Recommendation:**
- Implement voice data retention policy — delete audio after processing
- Add user consent for voice recording storage
- Anonymize conversation logs
- Comply with Nigeria Data Protection Regulation (NDPR)
- Add data export and deletion endpoints (right to erasure)

### 9.2 API Security

**Recommendation:**
- Enable `API_KEY` auth by default (currently optional)
- Add request signing for Spitch/Gemini API calls
- Implement input validation for audio size limits
- Add malicious audio detection (extremely long audio, non-audio payloads)
- Rate limit per-user, not just per-IP

---

## 10. Deployment & Operations

### 10.1 Monitoring & Observability

**Recommendation:**
- Add structured logging with language metadata
- Track per-language usage metrics
- Monitor Spitch API availability and latency
- Set up alerts for STT/TTS failure rates
- Add request tracing across the voice pipeline

### 10.2 Environment Parity

**Current:** Frontend is pre-built static files served by Express. Dev and prod differ.

**Recommendation:**
- Set up proper dev/prod environment separation
- Add Docker configuration for consistent environments
- Create staging environment that mirrors production
- Add health check endpoints for all dependencies (Redis, Spitch, Gemini)

---

## 11. Prioritized Roadmap

### Phase 1: Foundation (Weeks 1-2)
- [ ] Fix Spitch STT for non-English languages
- [ ] Implement Spitch `detectLanguage`
- [ ] Fix tool call context loss in conversation history
- [ ] Add ESLint + Prettier + Vitest setup
- [ ] Create `src/i18n/` module with translation files

### Phase 2: Core Quality (Weeks 3-4)
- [ ] Implement hybrid audio provider (best-of-breed STT/TTS)
- [ ] Implement `webSearch` and `findNearbyRestaurant` tools
- [ ] Add tone mark validation for Yoruba/Igbo STT
- [ ] Add language selection UI to frontend
- [ ] Set up CI pipeline with tests

### Phase 3: Performance (Weeks 5-6)
- [ ] Implement WebSocket streaming for audio
- [ ] Add streaming STT (partial transcriptions)
- [ ] Add streaming TTS (chunked audio)
- [ ] Implement tool result caching
- [ ] Add Nigerian Pidgin normalization

### Phase 4: Scale (Weeks 7-8)
- [ ] Implement remaining P1 tools (email, reminders, news)
- [ ] Add agent memory/context management
- [ ] Add code-switching detection
- [ ] Implement offline/weak network support
- [ ] Add monitoring and observability

### Phase 5: Expansion (Weeks 9+)
- [ ] Add additional Nigerian languages (Edo, Efik, Tiv, etc.)
- [ ] Implement voice cloning via Spitch
- [ ] Add multi-agent collaboration
- [ ] Build Nigerian-specific tools (NIN, BVN, traffic, fuel prices)
- [ ] NDPR compliance and data privacy controls

---

## 12. Summary of Key Recommendations

| Area | Current State | Recommendation | Impact |
|---|---|---|---|
| Spitch STT | Broken for non-English | Fix model selection per language | **Critical** |
| Language Detection | Missing in Spitch provider | Implement or share Gemini detection | **Critical** |
| Tool Context | Lost between turns | Store tool calls in history | **High** |
| Streaming | None (full blob) | WebSocket + chunked audio | **High** |
| Test Suite | None | Vitest + CI pipeline | **High** |
| Translations | Scattered inline | Centralized i18n module | **Medium** |
| Stub Tools | 9/14 are stubs | Prioritize webSearch, restaurants | **Medium** |
| Tone Handling | No validation | Add tone mark checks for Yoruba/Igbo | **Medium** |
| Frontend Language | No selection UI | Add language picker + persistence | **Medium** |
| Pidgin Normalization | None | Add normalization dictionary | **Low** |
| Code-Switching | Not detected | Add phrase-level detection | **Low** |
| Additional Languages | 5 supported | Add Edo, Efik, Tiv, etc. | **Low** |

---

*Generated: 2026-04-29*
*Codebase: Speech-agent (Voice AI Agent for Nigerian Languages)*
