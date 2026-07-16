import { Router, Request } from 'express';
import { GameConfigPayload } from '@evo-duel/shared';
import { configService } from '../services/ConfigService';
import { config } from '../config';

export const configRouter = Router();

/** Public: fetch the current balance config (used by the game client). */
configRouter.get('/', async (_req, res) => {
  try {
    const cfg = await configService.getConfig();
    res.json(cfg);
  } catch {
    res.status(500).json({ error: 'Failed to fetch config' });
  }
});

function requireAdmin(req: Request): boolean {
  return req.header('x-admin-password') === config.adminPassword;
}

/** Admin: overwrite the balance config. */
configRouter.put('/admin', async (req, res) => {
  if (!requireAdmin(req)) {
    res.status(401).json({ error: 'Invalid admin password' });
    return;
  }
  try {
    const payload = req.body as GameConfigPayload;
    const updated = await configService.updateConfig(payload);
    res.json(updated);
  } catch {
    res.status(500).json({ error: 'Failed to update config' });
  }
});

/** Admin: reset the balance config to game defaults. */
configRouter.post('/admin/reset', async (req, res) => {
  if (!requireAdmin(req)) {
    res.status(401).json({ error: 'Invalid admin password' });
    return;
  }
  try {
    const reset = await configService.resetConfig();
    res.json(reset);
  } catch {
    res.status(500).json({ error: 'Failed to reset config' });
  }
});
