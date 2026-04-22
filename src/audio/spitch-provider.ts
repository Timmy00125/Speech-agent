import { IAudioProvider } from '../types/index.js';
import { config } from '../config/index.js';

/**
 * Spitch Audio Provider (Future Integration)
 * 
 * This provider integrates with Spitch.app for high-quality
 * Text-to-Speech (TTS) and Speech-to-Text (STT) in Nigerian languages.
 * 
 * Supported languages: English, Yoruba, Hausa, Igbo, Nigerian Pidgin
 * 
 * To enable, set AUDIO_PROVIDER=spitch and provide SPITCH_API_KEY.
 */
export class SpitchAudioProvider implements IAudioProvider {
  name = 'spitch';
  private baseUrl: string;
  private apiKey: string;

  constructor() {
    this.baseUrl = config.spitchBaseUrl;
    this.apiKey = config.spitchApiKey;
  }

  private async fetchSpitch(endpoint: string, body: Record<string, unknown>): Promise<Response> {
    const response = await fetch(`${this.baseUrl}${endpoint}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Spitch API error (${response.status}): ${errorText}`);
    }

    return response;
  }

  async transcribe(audioBase64: string, mimeType: string, language?: string): Promise<string> {
    try {
      const response = await this.fetchSpitch('/v1/stt', {
        audio: audioBase64,
        mime_type: mimeType,
        language: language || 'auto',
      });

      const data = await response.json() as { text?: string };
      return data.text || '';
    } catch (error) {
      console.error('Spitch transcription error:', error);
      throw new Error('Failed to transcribe audio using Spitch provider');
    }
  }

  async synthesize(text: string, language?: string, voiceId?: string): Promise<{ audioBase64: string; mimeType: string }> {
    try {
      const response = await this.fetchSpitch('/v1/tts', {
        text,
        language: language || 'en',
        voice_id: voiceId || 'default',
      });

      const data = await response.json() as { audio?: string; mime_type?: string };
      return {
        audioBase64: data.audio || '',
        mimeType: data.mime_type || 'audio/mp3',
      };
    } catch (error) {
      console.error('Spitch synthesis error:', error);
      throw new Error('Failed to synthesize speech using Spitch provider');
    }
  }

  async detectLanguage(audioBase64: string, mimeType: string): Promise<string> {
    try {
      const response = await this.fetchSpitch('/v1/detect-language', {
        audio: audioBase64,
        mime_type: mimeType,
      });

      const data = await response.json() as { language_code?: string };
      return data.language_code || 'en';
    } catch (error) {
      console.error('Spitch language detection error:', error);
      return 'en';
    }
  }
}
