import { IAudioProvider } from '../types/index.js';
import { config } from '../config/index.js';
import Spitch from 'spitch';
import { GenkitAudioProvider } from './genkit-provider.js';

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

  /**
   * Default voice mapping per language code.
   * See https://docs.spitch.app/concepts/voices for the full catalog.
   */
  private static readonly DEFAULT_VOICES: Record<string, string> = {
    en: 'lina',      // English — Help Centers
    yo: 'femi',      // Yoruba — Commercials
    ha: 'amina',     // Hausa — Customer Support
    ig: 'ngozi',     // Igbo — Virtual Assistants
    pcm: 'justice',  // Nigerian Pidgin — Community Radio
    am: 'hana',      // Amharic — Meditation, Calm
  };

  constructor() {
    this.client = new Spitch({
      apiKey: config.spitchApiKey,
      baseURL: config.spitchBaseUrl,
    });

    if (!config.spitchApiKey) {
      console.warn('WARNING: SPITCH_API_KEY is not set. Spitch provider will fail.');
    }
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
   * Text-to-Speech (TTS)
   * POST /v1/speech
   * Returns binary audio data (Response) which we convert to base64.
   */
  async synthesize(
    text: string,
    language?: string,
    voiceId?: string
  ): Promise<{ audioBase64: string; mimeType: string }> {
    try {
      const voice = this.resolveVoice(language, voiceId);
      const format = 'mp3';
      const lang = (language || 'en').toLowerCase() as 'yo' | 'en' | 'ha' | 'ig' | 'am' | 'pcm';

      const response = await this.client.speech.generate({
        language: lang,
        text,
        voice: voice as any, // cast for voices newer than SDK types
        format,
      });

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
   */
  async transcribe(
    audioBase64: string,
    mimeType: string,
    language?: string
  ): Promise<string> {
    const lang = (language || 'en').toLowerCase() as 'yo' | 'en' | 'ha' | 'ig' | 'am' | 'pcm';

    try {
      const buffer = Buffer.from(audioBase64, 'base64');
      const file = new File([buffer], 'audio.webm', { type: mimeType });

      const params: any = {
        language: lang,
        content: file,
      };
      if (lang === 'en') {
        params.model = 'mansa_v1';
      }

      const result = await this.client.speech.transcribe(params);
      return result.text;
    } catch (error) {
      console.warn(`Spitch STT failed for language "${lang}", falling back to Genkit STT.`, error);

      // Fallback to Genkit for languages Spitch STT doesn't handle well (e.g., Pidgin)
      const fallback = new GenkitAudioProvider();
      return fallback.transcribe(audioBase64, mimeType, language);
    }
  }
}
