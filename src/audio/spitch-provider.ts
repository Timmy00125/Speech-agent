import { IAudioProvider } from '../types/index.js';
import { config } from '../config/index.js';
import Spitch from 'spitch';
import { ai } from '../config/genkit.js';

/**
 * Spitch Audio Provider
 *
 * Integrates with Spitch.app for high-quality Text-to-Speech (TTS) and
 * Speech-to-Text (STT) in Nigerian and African languages.
 *
 * Uses the official Spitch Node SDK (npm: spitch).
 *
 * Supported languages: English (en), Yoruba (yo), Hausa (ha), Igbo (ig),
 * Nigerian Pidgin (pcm), Amharic (am)
 *
 * To enable, set AUDIO_PROVIDER=spitch and provide SPITCH_API_KEY.
 *
 * API Docs: https://docs.spitch.app/
 */
export class SpitchAudioProvider implements IAudioProvider {
  name = 'spitch';
  private client: Spitch;
  private genkitFallback: GenkitLanguageDetector;

  /**
   * Default voice mapping per language code.
   * See https://docs.spitch.app/concepts/voices for the full catalog.
   */
  private static readonly DEFAULT_VOICES: Record<string, string> = {
    en: 'lina', // English — Help Centers
    yo: 'femi', // Yoruba — Commercials
    ha: 'amina', // Hausa — Customer Support
    ig: 'ngozi', // Igbo — Virtual Assistants
    pcm: 'justice', // Nigerian Pidgin — Community Radio
    am: 'hana', // Amharic — Meditation, Calm
  };

  constructor() {
    this.client = new Spitch({
      apiKey: config.spitchApiKey,
      baseURL: config.spitchBaseUrl,
    });
    this.genkitFallback = new GenkitLanguageDetector();

    if (!config.spitchApiKey) {
      console.warn('WARNING: SPITCH_API_KEY is not set. Spitch provider will fail.');
    }
  }

  /**
   * Map unsupported language codes to Spitch-supported ones.
   * 'pcm' (Nigerian Pidgin) falls back to 'en' since the API rejects it.
   */
  private normalizeLanguage(language?: string): 'yo' | 'en' | 'ha' | 'ig' | 'am' {
    const code = (language || 'en').toLowerCase();
    if (code === 'pcm') return 'en';
    if (['yo', 'en', 'ha', 'ig', 'am'].includes(code)) return code as 'yo' | 'en' | 'ha' | 'ig' | 'am';
    return 'en';
  }

  /**
   * Select a default voice for the given language.
   */
  private resolveVoice(language?: string, voiceId?: string): string {
    if (voiceId) return voiceId;
    const code = (language || 'en').toLowerCase();
    return SpitchAudioProvider.DEFAULT_VOICES[code] || 'lina';
  }

  /**
   * Select the appropriate STT model for the given language.
   * - mansa_v1: English only (higher accuracy)
   * - null/omitted: Spitch auto-selects for non-English languages
   */
  private resolveModel(language: string): 'mansa_v1' | undefined {
    if (language === 'en') return 'mansa_v1';
    return undefined;
  }

  /**
   * Retry a function with exponential backoff for transient errors.
   */
  private async withRetry<T>(
    fn: () => Promise<T>,
    context: string,
    maxRetries = 2,
    baseDelayMs = 1000,
  ): Promise<T> {
    let lastError: Error | undefined;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await fn();
      } catch (error: any) {
        lastError = error;
        const status = error?.status;
        const isRetryable = status === 500 || status === 502 || status === 503 || status === 429;

        if (!isRetryable || attempt === maxRetries) {
          throw error;
        }

        const delay = baseDelayMs * Math.pow(2, attempt);
        const retryAfter = error?.headers?.get?.('retry-after');
        const waitMs = retryAfter ? parseInt(retryAfter, 10) * 1000 : delay;

        console.warn(
          `Spitch ${context} attempt ${attempt + 1}/${maxRetries + 1} failed (status ${status}), retrying in ${waitMs}ms...`,
        );
        await new Promise((resolve) => setTimeout(resolve, waitMs));
      }
    }
    throw lastError!;
  }

  /**
   * Text-to-Speech (TTS)
   * POST /v1/speech
   * Returns binary audio data (Response) which we convert to base64.
   */
  async synthesize(
    text: string,
    language?: string,
    voiceId?: string,
  ): Promise<{ audioBase64: string; mimeType: string }> {
    try {
      const voice = this.resolveVoice(language, voiceId);
      const format = 'mp3';
      const lang = this.normalizeLanguage(language);

      const response = await this.withRetry(
        () =>
          this.client.speech.generate({
            language: lang,
            text,
            voice: voice as any,
            format,
          }),
        'TTS',
      );

      const arrayBuffer = await response.arrayBuffer();
      const audioBase64 = Buffer.from(arrayBuffer).toString('base64');

      return {
        audioBase64,
        mimeType: `audio/${format}`,
      };
    } catch (error) {
      console.error('Spitch synthesis error:', error);
      throw new Error('Failed to synthesize speech using Spitch provider');
    }
  }

  /**
   * Speech-to-Text (STT)
   * POST /v1/transcriptions
   * Sends multipart/form-data with the audio file.
   *
   * Model selection:
   * - English (en): uses mansa_v1 (higher accuracy, English-only)
   * - All other languages: omits model param, letting Spitch auto-select
   */
  async transcribe(audioBase64: string, mimeType: string, language?: string): Promise<string> {
    const lang = this.normalizeLanguage(language);

    try {
      const buffer = Buffer.from(audioBase64, 'base64');
      const file = new File([buffer], 'audio.webm', { type: mimeType });

      const params: any = {
        language: lang,
        content: file,
      };

      const model = this.resolveModel(lang);
      if (model) {
        params.model = model;
      }

      const result = await this.withRetry(() => this.client.speech.transcribe(params), 'STT');
      return result.text;
    } catch (error) {
      console.warn(`Spitch STT failed for language "${lang}", falling back to Genkit STT.`, error);

      // Fallback to Genkit for languages Spitch STT doesn't handle well
      const fallback = new (await import('./genkit-provider.js')).GenkitAudioProvider();
      return fallback.transcribe(audioBase64, mimeType, language);
    }
  }

  /**
   * Detect the language spoken in audio.
   *
   * Spitch does not have a dedicated language detection API, so we use
   * Gemini's multimodal capability as a fallback (shared with Genkit provider).
   */
  async detectLanguage(audioBase64: string, mimeType: string): Promise<string> {
    return this.genkitFallback.detectLanguage(audioBase64, mimeType);
  }
}

/**
 * Shared language detection utility using Gemini.
 * Used by both Spitch and Genkit providers since Spitch has no
 * dedicated language detection endpoint.
 */
class GenkitLanguageDetector {
  private static readonly VALID_CODES = ['en', 'yo', 'ha', 'ig', 'pcm', 'fr'];

  async detectLanguage(audioBase64: string, mimeType: string): Promise<string> {
    try {
      const result = await ai.generate({
        prompt: [
          {
            text: `Detect the primary language spoken in this audio. Return ONLY the ISO 639-1 language code, nothing else.

Valid codes:
- "en" for English
- "yo" for Yoruba
- "ha" for Hausa
- "ig" for Igbo
- "pcm" for Nigerian Pidgin

If unsure, return "en".`,
          },
          {
            media: {
              contentType: mimeType,
              url: `data:${mimeType};base64,${audioBase64}`,
            },
          },
        ],
      });

      const detectedLang = result.text
        .trim()
        .toLowerCase()
        .replace(/[^a-z]/g, '');
      if (GenkitLanguageDetector.VALID_CODES.includes(detectedLang)) {
        return detectedLang;
      }
      return 'en';
    } catch (error) {
      console.error('Language detection error:', error);
      return 'en';
    }
  }
}
