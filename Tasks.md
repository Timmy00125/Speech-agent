## 11. Prioritized Roadmap

### Phase 1: Foundation (Weeks 1-2)
- [x] Fix Spitch STT for non-English languages
- [x] Implement Spitch `detectLanguage`
- [x] Fix tool call context loss in conversation history
- [x] Add ESLint + Prettier + Vitest setup
- [x] Create `src/i18n/` module with translation files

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