import { IAudioProvider } from '../types/index.js';
import { GenkitAudioProvider } from './genkit-provider.js';
import { SpitchAudioProvider } from './spitch-provider.js';
import { config } from '../config/index.js';

/**
 * Audio Provider Factory
 * Creates the appropriate audio provider based on configuration.
 */
export function createAudioProvider(): IAudioProvider {
  switch (config.audioProvider) {
    case 'spitch':
      return new SpitchAudioProvider();
    case 'genkit':
    default:
      return new GenkitAudioProvider();
  }
}
