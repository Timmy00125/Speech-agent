import dotenv from 'dotenv';

dotenv.config();

export const config = {
  port: parseInt(process.env.PORT || '3000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  
  // AI
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
  
  // Audio
  audioProvider: (process.env.AUDIO_PROVIDER || 'genkit') as 'genkit' | 'spitch',
  
  // Redis
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  
  // Spitch (future)
  spitchApiKey: process.env.SPITCH_API_KEY || '',
  spitchBaseUrl: process.env.SPITCH_BASE_URL || 'https://api.spitch.app',
  
  // Security
  rateLimitWindowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000', 10),
  rateLimitMax: parseInt(process.env.RATE_LIMIT_MAX || '30', 10),
  
  // CORS
  corsOrigin: process.env.CORS_ORIGIN || '*',
};

export function validateConfig(): void {
  if (!config.geminiApiKey) {
    console.warn('WARNING: GEMINI_API_KEY is not set. The AI agent will not function.');
  }
  
  if (config.audioProvider === 'spitch' && !config.spitchApiKey) {
    console.warn('WARNING: SPITCH_API_KEY is not set but AUDIO_PROVIDER is set to spitch.');
  }
}
