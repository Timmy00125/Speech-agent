import { z } from 'zod';

export const VoiceRequestSchema = z.object({
  audioBase64: z.string(),
  mimeType: z.string().default('audio/webm'),
  language: z.string().optional(),
  sessionId: z.string().optional(),
  userId: z.string().optional(),
});

export type VoiceRequest = z.infer<typeof VoiceRequestSchema>;

export const VoiceResponseSchema = z.object({
  text: z.string(),
  audioBase64: z.string().optional(),
  mimeType: z.string().default('audio/mp3'),
  sessionId: z.string(),
  status: z.enum(['completed', 'awaiting_input', 'error']),
});

export type VoiceResponse = z.infer<typeof VoiceResponseSchema>;

export const TTSRequestSchema = z.object({
  text: z.string().min(1).max(5000),
  language: z.string().default('en'),
  voiceId: z.string().optional(),
});

export type TTSRequest = z.infer<typeof TTSRequestSchema>;

export const TTSResponseSchema = z.object({
  audioBase64: z.string(),
  mimeType: z.string().default('audio/mp3'),
  text: z.string(),
  language: z.string(),
});

export type TTSResponse = z.infer<typeof TTSResponseSchema>;

export const TaskSchema = z.object({
  id: z.string(),
  userId: z.string(),
  status: z.enum(['pending', 'running', 'completed', 'failed', 'awaiting_input']),
  type: z.string(),
  description: z.string(),
  result: z.string().optional(),
  error: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type Task = z.infer<typeof TaskSchema>;

export interface IAudioProvider {
  name: string;
  transcribe(audioBase64: string, mimeType: string, language?: string): Promise<string>;
  synthesize(
    text: string,
    language?: string,
    voiceId?: string,
  ): Promise<{ audioBase64: string; mimeType: string }>;
  detectLanguage?(audioBase64: string, mimeType: string): Promise<string>;
}

export interface IStateManager {
  getSession(sessionId: string): Promise<SessionData | null>;
  setSession(sessionId: string, data: SessionData, ttl?: number): Promise<void>;
  deleteSession(sessionId: string): Promise<void>;
  getTask(taskId: string): Promise<Task | null>;
  setTask(task: Task): Promise<void>;
  getUserTasks(userId: string): Promise<Task[]>;
}

export interface SessionData {
  sessionId: string;
  userId?: string;
  conversationHistory: Array<{
    role: 'user' | 'model' | 'tool';
    content: string;
    timestamp: string;
  }>;
  currentTask?: Task;
  detectedLanguage?: string;
  lastActivity: string;
}
