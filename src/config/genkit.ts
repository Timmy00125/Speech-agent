import { genkit, z } from 'genkit';
import { googleAI } from '@genkit-ai/google-genai';
import { config } from './index.js';

export const ai = genkit({
  plugins: [
    googleAI({
      apiKey: config.geminiApiKey,
    }),
  ],
  model: googleAI.model(config.geminiModel),
});

export { z };
