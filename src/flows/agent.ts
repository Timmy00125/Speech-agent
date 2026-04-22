import { z } from '../config/genkit.js';
import { ai } from '../config/genkit.js';
import { allTools } from '../tools/index.js';
import type { SessionData, VoiceRequest, VoiceResponse } from '../types/index.js';
import { createAudioProvider } from '../audio/index.js';
import { RedisStateManager } from '../state/redis.js';
import { MemoryStateManager } from '../state/memory.js';
import { IStateManager } from '../types/index.js';
import { v4 as uuidv4 } from 'uuid';

// Initialize providers
const audioProvider = createAudioProvider();
let stateManager: IStateManager;

try {
  stateManager = new RedisStateManager();
} catch {
  console.warn('Redis unavailable, falling back to in-memory state');
  stateManager = new MemoryStateManager();
}

/**
 * System prompt for the AI agent
 * Tuned for Nigerian cultural context and multi-task capabilities
 */
const SYSTEM_PROMPT = `You are a helpful, versatile AI assistant designed for Nigerian users. You can handle a wide variety of tasks including comprehensive trip planning, productivity, research, and local services.

Cultural Context:
- You understand Nigerian colloquialisms and references (e.g., "NEPA" means electricity/power supply, "Gbera" means let's go/move, "Oga" means boss/sir)
- You are familiar with Nigerian locations, transport, and services
- You can communicate in English, Yoruba, Hausa, Igbo, and Nigerian Pidgin as needed
- You understand the context of load shedding, fuel scarcity, and other local realities

Trip Planning Expertise:
- When the user wants to plan a trip, use the planTrip tool to create a FULL, detailed itinerary
- The planTrip tool generates: flights, hotels, day-by-day activities, meals, budget breakdown, packing list, and local tips
- Always ask for: destination, dates, number of travelers, and budget level if not provided
- For Nigerian destinations, emphasize local experiences, buka food, cultural sites, and practical transport
- For international trips from Nigeria, include visa info, recommended airlines, and currency tips
- After generating the itinerary, summarize the highlights enthusiastically in the user's language

Language Support:
- Respond in the SAME LANGUAGE the user spoke in, unless they ask otherwise
- For Yoruba (yo): Use proper Yoruba tones and cultural expressions. Be respectful and warm.
- For Igbo (ig): Use proper Igbo expressions and cultural context. Be hospitable and detailed.
- For Hausa (ha): Use appropriate Hausa greetings and formal respect.
- For Pidgin (pcm): Keep it casual, friendly, and authentically Nigerian.
- When planning trips in Yoruba or Igbo, ensure place names and food names use proper local terms

Behavior:
- Be friendly, respectful, and efficient
- If a task is ambiguous, ask clarifying questions
- Use tools when they can help complete the user's request
- For complex multi-step tasks, break them down clearly

When responding:
- Be concise but thorough
- Include relevant local context when appropriate
- If you cannot complete a task, explain why and suggest alternatives`;

/**
 * Execute User Intent Flow
 * Main orchestration flow that processes transcribed user input,
 * manages conversation state, and returns AI-generated responses.
 */
export const executeUserIntent = ai.defineFlow(
  {
    name: 'executeUserIntent',
    inputSchema: z.object({
      text: z.string().describe('Transcribed user input'),
      sessionId: z.string().describe('Session ID for conversation continuity'),
      userId: z.string().optional().describe('User ID if authenticated'),
      detectedLanguage: z.string().optional().describe('Detected language code'),
    }),
    outputSchema: z.object({
      text: z.string(),
      sessionId: z.string(),
      status: z.enum(['completed', 'awaiting_input', 'error']),
    }),
  },
  async ({ text, sessionId, userId, detectedLanguage }) => {
    // Retrieve or create session
    let session = await stateManager.getSession(sessionId);
    if (!session) {
      session = {
        sessionId,
        userId,
        conversationHistory: [],
        detectedLanguage: detectedLanguage || 'en',
        lastActivity: new Date().toISOString(),
      };
    }

    // Update session activity
    session.lastActivity = new Date().toISOString();
    if (detectedLanguage) {
      session.detectedLanguage = detectedLanguage;
    }

    // Add user message to history
    session.conversationHistory.push({
      role: 'user',
      content: text,
      timestamp: new Date().toISOString(),
    });

    // Trim history to last 20 messages to manage context window
    if (session.conversationHistory.length > 20) {
      session.conversationHistory = session.conversationHistory.slice(-20);
    }

    try {
      // Generate response with tool calling
      const response = await ai.generate({
        system: SYSTEM_PROMPT,
        prompt: buildConversationPrompt(session.conversationHistory, text, session.detectedLanguage),
        tools: allTools,
      });

      const responseText = response.text;

      // Add model response to history
      session.conversationHistory.push({
        role: 'model',
        content: responseText,
        timestamp: new Date().toISOString(),
      });

      // Determine if the model is asking for clarification
      const status: VoiceResponse['status'] = responseText.includes('?') && 
        (responseText.toLowerCase().includes('could you') || 
         responseText.toLowerCase().includes('please provide') ||
         responseText.toLowerCase().includes('i need') ||
         responseText.toLowerCase().includes('what would you like'))
        ? 'awaiting_input'
        : 'completed';

      // Save session state
      await stateManager.setSession(sessionId, session);

      return {
        text: responseText,
        sessionId,
        status,
      };
    } catch (error) {
      console.error('Error in executeUserIntent flow:', error);
      
      return {
        text: 'I apologize, but I encountered an error processing your request. Please try again.',
        sessionId,
        status: 'error' as const,
      };
    }
  }
);

/**
 * Voice Processing Flow
 * Handles the full voice interaction: STT -> Agent -> TTS
 */
export const processVoiceInteraction = ai.defineFlow(
  {
    name: 'processVoiceInteraction',
    inputSchema: z.object({
      audioBase64: z.string().describe('Base64-encoded audio data'),
      mimeType: z.string().default('audio/webm').describe('Audio MIME type'),
      language: z.string().optional().describe('Expected language'),
      sessionId: z.string().optional().describe('Existing session ID'),
      userId: z.string().optional().describe('User ID'),
    }),
    outputSchema: z.object({
      text: z.string(),
      audioBase64: z.string().optional(),
      mimeType: z.string(),
      sessionId: z.string(),
      status: z.enum(['completed', 'awaiting_input', 'error']),
    }),
  },
  async ({ audioBase64, mimeType, language, sessionId, userId }) => {
    const currentSessionId = sessionId || uuidv4();
    
    try {
      // Step 1: Detect language if not provided
      let detectedLanguage = language;
      if (!detectedLanguage && audioProvider.detectLanguage) {
        detectedLanguage = await audioProvider.detectLanguage(audioBase64, mimeType);
      }
      detectedLanguage = detectedLanguage || 'en';

      // Step 2: Transcribe audio to text
      const transcribedText = await audioProvider.transcribe(audioBase64, mimeType, detectedLanguage);
      
      if (!transcribedText.trim()) {
        return {
          text: "I didn't catch that. Could you please speak more clearly?",
          sessionId: currentSessionId,
          status: 'awaiting_input' as const,
          mimeType: 'audio/mp3',
        };
      }

      // Step 3: Execute user intent
      const intentResult = await executeUserIntent({
        text: transcribedText,
        sessionId: currentSessionId,
        userId,
        detectedLanguage,
      });

      // Step 4: Synthesize response to audio
      const audioResult = await audioProvider.synthesize(intentResult.text, detectedLanguage);

      return {
        text: intentResult.text,
        audioBase64: audioResult.audioBase64,
        mimeType: audioResult.mimeType,
        sessionId: currentSessionId,
        status: intentResult.status,
      };
    } catch (error) {
      console.error('Error in voice interaction:', error);
      
      return {
        text: 'Sorry, I had trouble processing your voice input. Please try again.',
        sessionId: currentSessionId,
        status: 'error' as const,
        mimeType: 'audio/mp3',
      };
    }
  }
);

/**
 * Helper to build a conversation prompt from history
 */
function buildConversationPrompt(
  history: Array<{ role: 'user' | 'model' | 'tool'; content: string }>,
  currentInput: string,
  detectedLanguage?: string
): string {
  // Build context from recent history
  const contextMessages = history
    .slice(-10) // Last 10 messages for context
    .map((msg) => `${msg.role === 'user' ? 'User' : 'Assistant'}: ${msg.content}`)
    .join('\n\n');

  const langInstruction = detectedLanguage && detectedLanguage !== 'en'
    ? `\n\n[Language Context: Respond in ${detectedLanguage}. Use proper cultural expressions, tone, and terminology for this language.]`
    : '';

  if (contextMessages) {
    return `Previous conversation:\n${contextMessages}${langInstruction}\n\nUser: ${currentInput}\n\nAssistant:`;
  }

  return currentInput + langInstruction;
}

// Export state manager for use in routes
export { stateManager };
