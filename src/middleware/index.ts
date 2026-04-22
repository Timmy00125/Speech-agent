import { Request, Response, NextFunction } from 'express';
import { config } from '../config/index.js';

/**
 * Request logging middleware
 */
export function requestLogger(req: Request, res: Response, next: NextFunction) {
  const start = Date.now();
  
  res.on('finish', () => {
    const duration = Date.now() - start;
    console.log(
      `[${new Date().toISOString()}] ${req.method} ${req.path} - ${res.statusCode} - ${duration}ms`
    );
  });
  
  next();
}

/**
 * Error handling middleware
 */
export function errorHandler(err: Error, _req: Request, res: Response, _next: NextFunction) {
  console.error('Unhandled error:', err);
  
  if (config.nodeEnv === 'development') {
    res.status(500).json({
      error: 'Internal server error',
      message: err.message,
      stack: err.stack,
    });
  } else {
    res.status(500).json({
      error: 'Internal server error',
    });
  }
}

/**
 * Simple API key authentication middleware (optional)
 */
export function apiKeyAuth(req: Request, res: Response, next: NextFunction) {
  // Skip auth in development if no API key is configured
  if (config.nodeEnv === 'development' && !process.env.API_KEY) {
    return next();
  }

  const apiKey = req.headers['x-api-key'];
  const expectedKey = process.env.API_KEY;

  if (expectedKey && apiKey !== expectedKey) {
    res.status(401).json({ error: 'Unauthorized: Invalid or missing API key' });
    return;
  }

  next();
}
