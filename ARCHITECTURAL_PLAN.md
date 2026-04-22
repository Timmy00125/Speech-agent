# ARCHITECTURAL PLAN: Multi-Task Voice-Controlled AI Agent

## 1. System Overview
This document outlines the architecture for a general-purpose, voice-activated AI agent capable of executing a wide variety of complex tasks on behalf of the user. The system is designed to be task-agnostic, supporting everything from personal assistance and productivity tasks to trip planning, research, and beyond. It leverages **Firebase Genkit** for orchestration, the **Google Gemini API** for multimodal reasoning and tool execution, and reserves a dedicated integration layer for **Spitch.app** to handle high-quality Text-to-Speech (TTS) and Speech-to-Text (STT) for Nigerian languages.

## 2. Technology Stack
* **Frontend:** Next.js 14+ (React, TypeScript, Tailwind CSS)
* **Backend Orchestration:** Node.js/TypeScript with Firebase Genkit
* **Core AI Engine:** Google Gemini API (Multimodal reasoning & function calling)
* **Audio Processing (Interim):** Google Genkit Audio APIs / Browser Web Speech API (for rapid prototyping and English language support)
* **Audio Processing (Target):** Spitch.app (Primary TTS & STT for all languages, especially Yoruba, Hausa, Igbo, and Nigerian Pidgin)
* **State Management:** Redis or Firebase Firestore (for multi-turn conversation and long-running task state)
* **Deployment:** Vercel (Next.js application) and Google Cloud Run (for dedicated background workers if needed)

## 3. Core Components

### 3.1 Client Application (Next.js / React)
* **Audio Capture Interface:** Captures user voice input via the browser `MediaRecorder API`. Streams audio chunks to the backend via WebSockets or HTTP/2 for real-time processing.
* **Task Visualization UI:** Dynamically renders the status of active tasks (e.g., "Searching for flights...", "Drafting your email...", "Summarizing document...").
* **Audio Playback:** Receives audio streams or URLs from the backend and plays synthesized responses. Supports queuing multiple audio responses.
* **State Management:** Manages UI states (listening, processing, executing, responding, awaiting-user-input) using Zustand or Redux Toolkit.
* **Audio Encoding:** Converts raw audio (`audio/webm` or `audio/wav`) into base64 or binary streams for API transmission.

### 3.2 Backend API Layer (Next.js API Routes)
* **Voice Gateway (`/api/agent/voice`):** Primary WebSocket or HTTP endpoint to receive audio streams and return synthesized audio/text responses.
* **Task Management API (`/api/tasks`):** RESTful endpoints for querying active and historical tasks, allowing users to check progress or cancel operations.
* **Authentication:** Firebase Auth or NextAuth.js to validate incoming requests and maintain user sessions.
* **Middleware:** Request logging, rate limiting, and CORS configuration.

### 3.3 Audio Processing Layer (Pluggable Architecture)
To ensure the system can leverage Spitch.app for authentic Nigerian language support while allowing for rapid development today, the audio layer is abstracted behind a provider interface.

* **Provider Interface (`IAudioProvider`):**
  * `transcribe(audioBlob: Blob, language: string): Promise<string>`
  * `synthesize(text: string, voiceId: string, language: string): Promise<AudioStream | URL>`
  * `detectLanguage(audioBlob: Blob): Promise<string>`

* **Genkit Audio Provider (Current):**
  * Uses Google Genkit's built-in audio capabilities or the Google Cloud Speech-to-Text API for STT.
  * Uses Gemini's native audio output or Google Cloud Text-to-Speech for TTS.
  * **Limitation:** TTS quality for Nigerian tonal languages (Yoruba, Igbo) may be suboptimal.

* **Spitch Provider (Future Integration):**
  * **STT:** Sends audio to Spitch.app to transcribe Nigerian English, Yoruba, Hausa, Igbo, and Pidgin with high accuracy.
  * **TTS:** Sends generated text to Spitch.app to synthesize natural-sounding speech in the target language.
  * **Configuration:** The active provider is determined by an environment variable (`AUDIO_PROVIDER=spitch|genkit`) and user preference.

### 3.4 Genkit Orchestration Layer
* **Flow Definition:** Defines the primary execution flow (e.g., `executeUserIntent`).
  * Receives transcribed text and conversation history.
  * Manages the agent's decision-making loop.
* **Tool Registry:** A modular, task-agnostic collection of tools (`defineTool`) that the agent can invoke.
  * **Examples of Tool Categories:**
    * *Travel:* `searchFlights`, `bookHotel`, `checkVisaRequirements`
    * *Productivity:* `sendEmail`, `scheduleMeeting`, `createReminder`, `summarizeDocument`
    * *Research:* `webSearch`, `fetchNews`, `compareProducts`
    * *Local Services:* `findNearbyRestaurant`, `callRideShare`, `checkPowerOutage`
    * *Custom User Tools:* Dynamically loaded based on user configuration.
* **Agent Loop:** Implements a ReAct (Reasoning + Acting) loop where Gemini decides whether to answer directly, ask for clarification, or invoke a tool.
* **State Management:** Uses Redis/Firestore to persist conversation state and task progress across multiple turns, enabling complex, multi-step workflows that may pause for user input.

### 3.5 Language Models & Processing
* **Primary Engine:** Google Gemini API.
  * Handles natural language understanding (NLU) across multiple languages.
  * Performs reasoning to break down high-level user requests into actionable steps.
  * Generates text responses in English, Yoruba, Hausa, Igbo, or Pidgin.
* **System Prompting:** Defines a versatile agent persona capable of handling diverse tasks. Prompts must instruct the model on available tools, cultural context for Nigeria, and when to ask for clarification.

## 4. System Data Flow

### 4.1 Voice Interaction Flow
1. **Input Capture:** The user speaks a command in English, Yoruba, Hausa, Igbo, or Pidgin. The Next.js frontend captures the audio stream.
2. **Audio Transmission:** The frontend sends the audio stream to the `/api/agent/voice` endpoint.
3. **STT Processing:** The backend routes the audio to the active `IAudioProvider` (Genkit for now, Spitch later) to transcribe the speech into text.
4. **Genkit Trigger:** The transcribed text and conversation history are passed to the Genkit `executeUserIntent` flow.
5. **Intent Recognition & Planning:** Gemini analyzes the text, identifies the user's intent, and creates a plan. If the task is ambiguous, it asks clarifying questions.
6. **Tool Resolution:** If tools are required, Gemini selects the appropriate tool(s) and extracts parameters.
7. **Tool Execution:** Genkit executes the tool functions (e.g., querying a flight API, drafting an email). Results are returned to Gemini.
8. **Response Generation:** Gemini synthesizes the tool results into a natural language response in the user's detected language.
9. **TTS Processing:** The text response is sent to the active `IAudioProvider` to generate speech audio.
10. **Output:** The audio stream (and text transcript) is returned to the client and presented to the user.

### 4.2 Asynchronous Task Flow
For long-running tasks (e.g., monitoring flight prices, waiting for a document to be signed):
1. The agent initiates the task and returns an immediate acknowledgment to the user.
2. The task state is stored in Redis/Firestore.
3. Background workers (or scheduled Genkit flows) poll for updates.
4. When the task completes or requires input, the agent proactively notifies the user via push notifications or a callback mechanism.

## 5. Handling Nigerian Languages
* **Primary Strategy (Spitch.app):** Spitch is the designated provider for high-fidelity STT and TTS in Nigerian languages. It is specifically designed to handle the tonal nuances of Yoruba and Igbo, as well as the linguistic variations of Hausa and Pidgin.
* **Interim Strategy (Genkit/Google Cloud):** While Spitch integration is being finalized, Google Cloud Speech-to-Text and Text-to-Speech will serve as the fallback. This allows for English and basic multilingual support immediately.
* **Language Detection:** The Audio Processing Layer should attempt to auto-detect the language. If confidence is low, it defaults to English or asks the user to confirm.
* **Cultural Context:** The Gemini system prompt must be tuned to understand Nigerian cultural references, colloquialisms, and context (e.g., understanding "NEPA" means electricity, or "Gbera" means let's go).

## 6. Security & Scalability
* **API Key Management:** All API keys (Gemini, Spitch, travel APIs, etc.) must be stored securely in backend environment variables (e.g., Vercel Environment Variables, Google Secret Manager).
* **Rate Limiting:** Implement strict rate limiting on the `/api/agent/voice` endpoint using Vercel Edge Config or a Redis-based store to prevent abuse.
* **Data Privacy:** Audio recordings should be processed transiently. Do not persist raw audio files unless explicitly required by the user. Anonymize data where possible.
* **Modularity & Extensibility:**
  * **Tool Registry:** New tools must be registered by simply adding a new `defineTool` file; no changes to the core flow should be required.
  * **Audio Provider:** Swapping from Genkit to Spitch must only require updating the provider implementation and environment variables.
* **Scalability:** The WebSocket/HTTP endpoints should be stateless, relying on Redis for state. This allows the application to scale horizontally on Vercel and Google Cloud Run.

## 7. Future Considerations
* **Real-time Streaming:** Upgrade the STT pipeline to support streaming transcription (sending audio chunks as they are recorded) to reduce perceived latency.
* **Voice Cloning:** Integrate Spitch's voice cloning features to allow users to personalize the agent's voice.
* **On-device Processing:** Explore using smaller, quantized Gemini models or TensorFlow Lite models on the client for offline command recognition (e.g., "Hey Agent, wake up").
* **Multi-Agent Collaboration:** Allow the system to spawn sub-agents to handle parallel tasks simultaneously (e.g., one agent finds a flight while another books a hotel).
