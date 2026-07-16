import { Router } from 'express';

export const healthRouter = Router();

/** Health check */
healthRouter.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});
