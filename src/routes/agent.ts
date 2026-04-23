import express, { Router, Request, Response } from 'express';
import { processVoiceInteraction, stateManager, executeUserIntent } from '../flows/agent.js';
import { VoiceRequestSchema, TTSRequestSchema } from '../types/index.js';
import { createAudioProvider } from '../audio/index.js';
import { v4 as uuidv4 } from 'uuid';

const router: Router = express.Router();

/**
 * POST /api/agent/voice
 * Primary endpoint for voice interactions.
 * Receives audio data, processes through STT -> Agent -> TTS pipeline.
 */
router.post('/voice', async (req: Request, res: Response) => {
  try {
    const parseResult = VoiceRequestSchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({
        error: 'Invalid request body',
        details: parseResult.error.format(),
      });
      return;
    }

    const { audioBase64, mimeType, language, sessionId, userId } = parseResult.data;

    const result = await processVoiceInteraction({
      audioBase64,
      mimeType,
      language,
      sessionId,
      userId,
    });

    res.json(result);
  } catch (error) {
    console.error('Voice endpoint error:', error);
    res.status(500).json({
      error: 'Internal server error processing voice request',
    });
  }
});

/**
 * POST /api/agent/text
 * Text-only endpoint for testing and fallback.
 * Bypasses STT and goes directly to the agent.
 * Optionally synthesizes the response to audio (TTS) when generateAudio is true.
 */
router.post('/text', async (req: Request, res: Response) => {
  try {
    const { text, sessionId, userId, detectedLanguage, generateAudio } = req.body;

    if (!text || typeof text !== 'string') {
      res.status(400).json({ error: 'Text input is required' });
      return;
    }

    const result = await executeUserIntent({
      text,
      sessionId: sessionId || uuidv4(),
      userId,
      detectedLanguage: detectedLanguage || 'en',
    });

    const responsePayload: {
      text: string;
      sessionId: string;
      status: 'completed' | 'awaiting_input' | 'error';
      audioBase64?: string;
      mimeType?: string;
    } = {
      text: result.text,
      sessionId: result.sessionId,
      status: result.status,
    };

    if (generateAudio) {
      try {
        const provider = createAudioProvider();
        const audioResult = await provider.synthesize(result.text, detectedLanguage || 'en');
        responsePayload.audioBase64 = audioResult.audioBase64;
        responsePayload.mimeType = audioResult.mimeType;
      } catch (audioError) {
        console.error('TTS synthesis error in text endpoint:', audioError);
        // Continue without audio if synthesis fails
      }
    }

    res.json(responsePayload);
  } catch (error) {
    console.error('Text endpoint error:', error);
    res.status(500).json({
      error: 'Internal server error processing text request',
    });
  }
});

/**
 * POST /api/agent/tts
 * Dedicated Text-to-Speech endpoint.
 * Converts text to audio without agent interaction.
 */
router.post('/tts', async (req: Request, res: Response) => {
  try {
    const parseResult = TTSRequestSchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({
        error: 'Invalid request body',
        details: parseResult.error.format(),
      });
      return;
    }

    const { text, language, voiceId } = parseResult.data;
    const provider = createAudioProvider();

    const result = await provider.synthesize(text, language, voiceId);

    res.json({
      audioBase64: result.audioBase64,
      mimeType: result.mimeType,
      text,
      language,
    });
  } catch (error) {
    console.error('TTS endpoint error:', error);
    res.status(500).json({
      error: 'Internal server error generating speech',
    });
  }
});

/**
 * GET /api/agent/session/:sessionId
 * Retrieve conversation history for a session.
 */
router.get('/session/:sessionId', async (req: Request, res: Response) => {
  try {
    const sessionId = req.params.sessionId as string;
    const session = await stateManager.getSession(sessionId);

    if (!session) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }

    res.json(session);
  } catch (error) {
    console.error('Session retrieval error:', error);
    res.status(500).json({ error: 'Failed to retrieve session' });
  }
});

/**
 * DELETE /api/agent/session/:sessionId
 * Clear a session's conversation history.
 */
router.delete('/session/:sessionId', async (req: Request, res: Response) => {
  try {
    const sessionId = req.params.sessionId as string;
    await stateManager.deleteSession(sessionId);
    res.json({ message: 'Session cleared successfully' });
  } catch (error) {
    console.error('Session deletion error:', error);
    res.status(500).json({ error: 'Failed to delete session' });
  }
});

export default router;
