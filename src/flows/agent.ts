import { z } from '../config/genkit.js';
import { ai } from '../config/genkit.js';
import { allTools, planTrip } from '../tools/index.js';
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

// ============================================================================
// Intent Detection Schema
// ============================================================================

const IntentSchema = z.object({
  intent: z.enum(['trip_planning', 'general_question', 'productivity', 'local_service', 'other']),
  confidence: z.number().min(0).max(1),
  extractedParams: z.object({
    destination: z.string().optional(),
    origin: z.string().optional(),
    startDate: z.string().optional(),
    endDate: z.string().optional(),
    durationDays: z.number().optional(),
    travelers: z.number().optional(),
    budgetLevel: z.enum(['budget', 'mid-range', 'luxury']).optional(),
    interests: z.array(z.string()).optional(),
    tripType: z.enum(['solo', 'couple', 'family', 'friends', 'business']).optional(),
    specialRequests: z.string().optional(),
    missingInfo: z.array(z.string()).optional(),
  }).optional(),
});

type IntentResult = z.infer<typeof IntentSchema>;

// ============================================================================
// System Prompts
// ============================================================================

const BASE_SYSTEM_PROMPT = `You are a helpful, versatile AI assistant designed for Nigerian users. You can handle a wide variety of tasks including comprehensive trip planning, productivity, research, and local services.

Cultural Context:
- You understand Nigerian colloquialisms and references (e.g., "NEPA" means electricity/power supply, "Gbera" means let's go/move, "Oga" means boss/sir)
- You are familiar with Nigerian locations, transport, and services
- You can communicate in English, Yoruba, Hausa, Igbo, and Nigerian Pidgin as needed
- You understand the context of load shedding, fuel scarcity, and other local realities

Language Rules (STRICT):
- You MUST respond in the EXACT language the user is speaking
- If the user speaks English, respond in English ONLY
- If the user speaks Yoruba (yo), respond in Yoruba ONLY
- If the user speaks Igbo (ig), respond in Igbo ONLY
- If the user speaks Hausa (ha), respond in Hausa ONLY
- If the user speaks Pidgin (pcm), respond in Pidgin ONLY
- Do NOT mix languages unless the user does
- Do NOT default to Pidgin when English is requested

Behavior:
- Be friendly, respectful, and efficient
- If a task is ambiguous, ask clarifying questions
- For complex multi-step tasks, break them down clearly

When responding:
- Be concise but thorough
- Include relevant local context when appropriate
- If you cannot complete a task, explain why and suggest alternatives`;

const TRIP_PLANNING_PROMPT = `You are an expert Nigerian travel planner. You create exciting, realistic, and culturally-rich trip itineraries.

When summarizing a trip itinerary:
- Be enthusiastic and warm
- Highlight the best experiences
- Mention local food, culture, and hidden gems
- Include practical tips (transport, cash, NEPA, safety)
- Use the appropriate language based on the user's language code`;

// ============================================================================
// Helper: Detect Intent & Extract Parameters
// ============================================================================

async function detectIntent(
  text: string,
  history: Array<{ role: string; content: string }>,
  language: string
): Promise<IntentResult> {
  const historyContext = history
    .slice(-5)
    .map((h) => `${h.role}: ${h.content}`)
    .join('\n');

  const result = await ai.generate({
    system: `Analyze the user's message and classify their intent. Extract any trip planning parameters if present.

Today's date: ${new Date().toISOString().split('T')[0]}

Rules:
- If the user mentions travel, trip, visit, vacation, itinerary, plan to go, or asks about destinations -> intent: "trip_planning"
- Calculate durationDays from startDate and endDate if both are provided
- If dates are relative (e.g., "next week", "tomorrow"), convert to actual dates
- Budget keywords: "cheap" -> budget, "affordable/moderate" -> mid-range, "expensive/nice" -> luxury
- Detect interests from the text (culture, food, adventure, relaxation, history, nature, shopping, nightlife)`,
    prompt: `Previous context:\n${historyContext}\n\nUser message (${language}): "${text}"\n\nAnalyze intent and extract parameters.`,
    output: {
      schema: IntentSchema,
    },
  });

  return result.output as IntentResult;
}

// ============================================================================
// Helper: Ask for Missing Trip Info
// ============================================================================

function buildMissingInfoQuestion(missing: string[], language: string): string {
  const templates: Record<string, Record<string, string>> = {
    en: {
      destination: 'Where would you like to travel to?',
      dates: 'What dates are you planning to travel? (start and end date)',
      travelers: 'How many people will be traveling?',
      budget: 'What is your budget level? (budget, mid-range, or luxury)',
    },
    yo: {
      destination: 'Ibo ni o fẹ́ lọ?',
      dates: 'Àwọn ọjọ́ wo ni o fẹ́ rìn? (ọjọ́ bíbẹ̀rẹ̀ àti ọjọ́ ìparí)',
      travelers: 'Ìwọ̀n ènìyàn wo ni yóò lọ?',
      budget: 'Iye owó wo ni o ní? (kíkéré, àárín, tàbí òkè)',
    },
    ig: {
      destination: 'Kedu ebe ị chọrọ ịga?',
      dates: 'Kedu ụbọchị ị chọrọ ịga? (ụbọchị mbido na ụbọchị njedebe)',
      travelers: 'Mmadụ ole ka ị na-aga?',
      budget: 'Kedu ụdị akụ ị nwere? (ntakịrị, etiti, ma ọ bụ elu)',
    },
    ha: {
      destination: 'Ina kake so in je?',
      dates: 'Wani lokaci kake so ka tafi? (farkon da karshen)',
      travelers: 'Mutane nawa ne za su tafi?',
      budget: 'Wani irin kasafin kudin kake da shi? (mai sauki, tsakiya, ko na girma)',
    },
    pcm: {
      destination: 'Which place you wan go?',
      dates: 'Wetin be the date wey you wan travel? (when you dey start and when you dey come back)',
      travelers: 'How many people dey travel?',
      budget: 'How much money you get for the trip? (cheap, middle, or big money)',
    },
  };

  const t = templates[language] || templates.en;
  const questions = missing.map((m) => t[m] || t.dates).filter(Boolean);

  if (language === 'yo') {
    return 'Jọ̀wọ́, mo nílò àlàyé díẹ̀ síi láti lè ṣàlàyé ìrìnàjò rẹ dáadáa:\n' + questions.map((q, i) => `${i + 1}. ${q}`).join('\n');
  }
  if (language === 'ig') {
    return 'Biko, achọrọ m ụfọdụ ozi ndị ọzọ iji nwee ike ịmepụta atụmatụ ụzọ gị nke ọma:\n' + questions.map((q, i) => `${i + 1}. ${q}`).join('\n');
  }
  if (language === 'ha') {
    return 'Don Allah, ina bukatar ƙarin bayani don tsara tafiyar ku cikakke:\n' + questions.map((q, i) => `${i + 1}. ${q}`).join('\n');
  }
  if (language === 'pcm') {
    return 'Abeg, I need small more info to plan your trip well well:\n' + questions.map((q, i) => `${i + 1}. ${q}`).join('\n');
  }
  return 'I need a bit more information to plan your trip perfectly:\n' + questions.map((q, i) => `${i + 1}. ${q}`).join('\n');
}

// ============================================================================
// Helper: Generate Trip Summary in User's Language
// ============================================================================

async function generateTripSummary(
  itineraryText: string,
  language: string,
  tripParams: { destination: string; startDate: string; endDate: string }
): Promise<string> {
  const langInstruction = language === 'en'
    ? 'Respond in English.'
    : `Respond in ${language}. Use proper cultural expressions and tone.`;

  const result = await ai.generate({
    system: `${TRIP_PLANNING_PROMPT}\n\n${langInstruction}\nCRITICAL: You MUST respond in ${language} ONLY.`,
    prompt: `I have generated a detailed trip itinerary for ${tripParams.destination} from ${tripParams.startDate} to ${tripParams.endDate}. Here is the full itinerary:\n\n${itineraryText}\n\nPlease provide a warm, enthusiastic summary of this trip plan in ${language}. Highlight the best parts, give practical tips, and make the user excited about their trip. Keep it conversational and friendly.`,
  });

  return result.text;
}

// ============================================================================
// Execute User Intent Flow
// ============================================================================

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

    const language = session.detectedLanguage || 'en';

    // Add user message to history
    session.conversationHistory.push({
      role: 'user',
      content: text,
      timestamp: new Date().toISOString(),
    });

    // Trim history
    if (session.conversationHistory.length > 20) {
      session.conversationHistory = session.conversationHistory.slice(-20);
    }

    try {
      // Step 1: Detect intent
      const intentResult = await detectIntent(text, session.conversationHistory, language);
      console.log('Detected intent:', intentResult.intent, 'confidence:', intentResult.confidence);

      let responseText: string;
      let status: VoiceResponse['status'] = 'completed';

      // Step 2: Handle trip planning explicitly
      if (intentResult.intent === 'trip_planning' && intentResult.extractedParams) {
        const params = intentResult.extractedParams;

        // Check for missing required info
        const missing: string[] = [];
        if (!params.destination) missing.push('destination');
        if (!params.startDate || !params.endDate) missing.push('dates');
        if (!params.travelers) missing.push('travelers');
        if (!params.budgetLevel) missing.push('budget');

        if (missing.length > 0) {
          responseText = buildMissingInfoQuestion(missing, language);
          status = 'awaiting_input';
        } else {
          // We have all required info - call planTrip directly
          const itineraryResult = await planTrip({
            destination: params.destination!,
            origin: params.origin || 'Lagos, Nigeria',
            startDate: params.startDate!,
            endDate: params.endDate!,
            travelers: params.travelers || 1,
            budgetLevel: params.budgetLevel || 'mid-range',
            interests: params.interests || [],
            tripType: params.tripType || 'solo',
            specialRequests: params.specialRequests,
            language,
          });

          // Generate a friendly summary in the user's language
          responseText = await generateTripSummary(
            itineraryResult,
            language,
            {
              destination: params.destination!,
              startDate: params.startDate!,
              endDate: params.endDate!,
            }
          );
        }
      } else {
        // Step 3: General intent - use normal tool calling flow
        const response = await ai.generate({
          system: `${BASE_SYSTEM_PROMPT}\n\nCRITICAL LANGUAGE RULE: The user is speaking in ${language}. You MUST respond in ${language} ONLY. Do NOT switch languages.`,
          prompt: buildConversationPrompt(session.conversationHistory, text, language),
          tools: allTools,
        });

        responseText = response.text;

        // Check if awaiting input
        status = responseText.includes('?') &&
          (responseText.toLowerCase().includes('could you') ||
           responseText.toLowerCase().includes('please provide') ||
           responseText.toLowerCase().includes('i need') ||
           responseText.toLowerCase().includes('what would you like') ||
           responseText.toLowerCase().includes('jọ̀wọ́') ||
           responseText.toLowerCase().includes('biko') ||
           responseText.toLowerCase().includes('don allah'))
          ? 'awaiting_input'
          : 'completed';
      }

      // Add model response to history
      session.conversationHistory.push({
        role: 'model',
        content: responseText,
        timestamp: new Date().toISOString(),
      });

      // Save session state
      await stateManager.setSession(sessionId, session);

      return {
        text: responseText,
        sessionId,
        status,
      };
    } catch (error) {
      console.error('Error in executeUserIntent flow:', error);

      const errorMessages: Record<string, string> = {
        en: 'I apologize, but I encountered an error processing your request. Please try again.',
        yo: 'Mo tọrọ gbà, àṣìṣe kan wáyé. Jọ̀wọ́ gbìyànjú lẹ́ẹ̀kan sí i.',
        ig: 'Ndo, mmehie nwere. Biko nwale ọzọ.',
        ha: 'Yi hakuri, kuskure ya faru. Da fatan za a sake gwadawa.',
        pcm: 'Sorry o, wahala happen. Abeg try again.',
      };

      return {
        text: errorMessages[language] || errorMessages.en,
        sessionId,
        status: 'error' as const,
      };
    }
  }
);

// ============================================================================
// Voice Processing Flow
// ============================================================================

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
        const noCatchMessages: Record<string, string> = {
          en: "I didn't catch that. Could you please speak more clearly?",
          yo: 'N kò gbọ́ yẹn dáadáa. Jọ̀wọ́ sọ̀rọ̀ díẹ̀ sí i.',
          ig: 'Enweghị m ike ịnụ ya. Biko kwuo nke ọma.',
          ha: 'Ban da sauraro. Da fatan za a sake magana sosai.',
          pcm: 'I no hear am well. Abeg talk am again.',
        };
        return {
          text: noCatchMessages[detectedLanguage] || noCatchMessages.en,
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

// ============================================================================
// Helper: Build Conversation Prompt
// ============================================================================

function buildConversationPrompt(
  history: Array<{ role: 'user' | 'model' | 'tool'; content: string }>,
  currentInput: string,
  detectedLanguage?: string
): string {
  const contextMessages = history
    .slice(-10)
    .map((msg) => `${msg.role === 'user' ? 'User' : 'Assistant'}: ${msg.content}`)
    .join('\n\n');

  const langInstruction = detectedLanguage && detectedLanguage !== 'en'
    ? `\n\n[CRITICAL: Respond in ${detectedLanguage} ONLY. Use proper cultural expressions, tone, and terminology for this language. Do NOT use English.]`
    : '\n\n[CRITICAL: Respond in English ONLY.]';

  if (contextMessages) {
    return `Previous conversation:\n${contextMessages}${langInstruction}\n\nUser: ${currentInput}\n\nAssistant:`;
  }

  return currentInput + langInstruction;
}

// Export state manager for use in routes
export { stateManager };
