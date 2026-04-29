import express, { Express, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { config, validateConfig } from './config/index.js';
import { requestLogger, errorHandler, apiKeyAuth } from './middleware/index.js';
import agentRoutes from './routes/agent.js';
import taskRoutes from './routes/tasks.js';

const app: Express = express();

// Validate configuration
validateConfig();

// Security middleware
app.use(helmet());
app.use(
  cors({
    origin: config.corsOrigin,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-API-Key', 'X-User-Id'],
  }),
);

// Rate limiting
const limiter = rateLimit({
  windowMs: config.rateLimitWindowMs,
  max: config.rateLimitMax,
  message: { error: 'Too many requests, please try again later.' },
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api/', limiter);

// Body parsing
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Logging
app.use(requestLogger);

// Health check
app.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// API routes
app.use('/api/agent', apiKeyAuth, agentRoutes);
app.use('/api/tasks', apiKeyAuth, taskRoutes);

// Error handling
app.use(errorHandler);

// 404 handler
app.use((_req: Request, res: Response) => {
  res.status(404).json({ error: 'Not found' });
});

const PORT = config.port;

app.listen(PORT, () => {
  console.log(`🚀 Voice AI Agent Backend running on port ${PORT}`);
  console.log(`📍 Environment: ${config.nodeEnv}`);
  console.log(`🔊 Audio Provider: ${config.audioProvider}`);
  console.log(`🤖 AI Model: ${config.geminiModel}`);
  console.log(`\nAvailable endpoints:`);
  console.log(`  POST /api/agent/voice  - Voice interaction endpoint`);
  console.log(`  POST /api/agent/text   - Text-only interaction endpoint`);
  console.log(`  GET  /api/agent/session/:id - Get session history`);
  console.log(`  GET  /api/tasks        - List user tasks`);
  console.log(`  POST /api/tasks        - Create a new task`);
});

export default app;
