import { Router } from 'express';
import { prisma } from '../db/client';
import { parseJsonFields } from '../utils/json';
import { getPlayerOpponents } from '../services/UserInitService';

export const opponentsRouter = Router();

/** Get all opponents (user-specific if userId provided, else anonymous/shared) */
opponentsRouter.get('/', async (req, res) => {
  try {
    const userId = (req.query.userId as string) || undefined;
    const opponents = await getPlayerOpponents(userId);
    res.json(opponents.map((opp) => parseJsonFields(opp, ['genome'])));
  } catch {
    res.status(500).json({ error: 'Failed to fetch opponents' });
  }
});

/** Get a single opponent */
opponentsRouter.get('/:id', async (req, res) => {
  try {
    const opponent = await prisma.opponent.findUniqueOrThrow({
      where: { id: req.params.id },
    });
    res.json(parseJsonFields(opponent, ['genome']));
  } catch {
    res.status(404).json({ error: 'Opponent not found' });
  }
});

/** Get recent games for an opponent */
opponentsRouter.get('/:id/games', async (req, res) => {
  try {
    const games = await prisma.game.findMany({
      where: { opponentId: req.params.id },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });
    res.json(
      games.map((game) =>
        parseJsonFields(game, ['genomeSnapshot', 'attackCounts', 'killsByType'])
      )
    );
  } catch {
    res.status(500).json({ error: 'Failed to fetch games' });
  }
});
