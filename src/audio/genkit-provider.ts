import { IAudioProvider } from '../types/index.js';
import { ai } from '../config/genkit.js';

/**
 * Genkit Audio Provider
 * Uses Gemini's multimodal capabilities for transcription
 * and Google Cloud TTS (via Gemini audio output when available) for synthesis.
 *
 * NOTE: This is the interim provider. For high-quality Nigerian language support,
 * switch to the Spitch provider by setting AUDIO_PROVIDER=spitch.
 */
export class GenkitAudioProvider implements IAudioProvider {
  name = 'genkit';

  async transcribe(audioBase64: string, mimeType: string, language?: string): Promise<string> {
    try {
      const result = await ai.generate({
        prompt: [
          {
            text: `Transcribe the following audio to text${language ? ` in ${language}` : ''}. Only return the transcribed text, nothing else.`,
          },
          {
            media: {
              contentType: mimeType,
              url: `data:${mimeType};base64,${audioBase64}`,
            },
          },
        ],
      });

      return result.text.trim();
    } catch (error) {
      console.error('Genkit transcription error:', error);
      throw new Error('Failed to transcribe audio using Genkit provider');
    }
  }

  async synthesize(
    text: string,
    language?: string,
    _voiceId?: string,
  ): Promise<{ audioBase64: string; mimeType: string }> {
    try {
      // Map language codes to full names for better prompting
      const langMap: Record<string, string> = {
        yo: 'Yoruba',
        ig: 'Igbo',
        ha: 'Hausa',
        pcm: 'Nigerian Pidgin',
        en: 'English',
      };
      const langName = language ? langMap[language.toLowerCase()] || language : 'English';

      // Use Gemini's audio output capability for TTS
      // Note: This uses the model's built-in audio generation if available,
      // otherwise falls back to returning text-only (client can use Web Speech API)
      const result = await ai.generate({
        prompt: [
          {
            text:
              `Read the following text aloud in a natural, conversational tone in ${langName}. ` +
              `Pronounce all words correctly in ${langName} including names, places, and cultural terms. ` +
              `Speak clearly and warmly as if talking to a friend.`,
          },
          {
            text: text,
          },
        ],
        output: {
          format: 'media',
        },
      });

      // Check if the model returned audio media
      const media = result.media;
      if (media && media.url) {
        // Extract base64 from data URL
        const base64Data = media.url.split(',')[1];
        if (base64Data) {
          return {
            audioBase64: base64Data,
            mimeType: media.contentType || 'audio/mp3',
          };
        }
      }

      // Fallback: return empty audio, client should use Web Speech API or similar
      console.warn('Genkit TTS did not return audio. Client should use fallback TTS.');
      return {
        audioBase64: '',
        mimeType: 'audio/mp3',
      };
    } catch (error) {
      console.error('Genkit synthesis error:', error);
      throw new Error('Failed to synthesize speech using Genkit provider');
    }
  }

  async detectLanguage(audioBase64: string, mimeType: string): Promise<string> {
    try {
      const result = await ai.generate({
        prompt: [
          {
            text: 'Detect the primary language spoken in this audio. Return only the ISO 639-1 language code (e.g., "en", "yo", "ha", "ig", "pcm").',
          },
          {
            media: {
              contentType: mimeType,
              url: `data:${mimeType};base64,${audioBase64}`,
            },
          },
        ],
      });

      const detectedLang = result.text.trim().toLowerCase();
      // Validate common Nigerian language codes
      const validCodes = ['en', 'yo', 'ha', 'ig', 'pcm', 'fr'];
      if (validCodes.includes(detectedLang)) {
        return detectedLang;
      }
      return 'en'; // Default to English
    } catch (error) {
      console.error('Genkit language detection error:', error);
      return 'en';
    }
  }
}
