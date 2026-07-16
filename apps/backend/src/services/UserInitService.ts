import { STARTER_GENOMES } from '@evo-duel/shared';
import { prisma } from '../db/client';

/**
 * Initialize a user's personal opponent roster.
 * Called on first login or first game for a user.
 * Creates 5 fresh Gen 0 opponents with the user's userId.
 */
export async function initializeUserOpponents(userId: string) {
  const existing = await prisma.opponent.findFirst({
    where: { userId },
  });
  if (existing) return; // Already initialized

  console.log(`[UserInit] 👤 Initializing opponents for user ${userId}`);

  // Use upsert to safely handle concurrent initialization attempts
  await Promise.all(
    STARTER_GENOMES.map((starter) =>
      prisma.opponent.upsert({
        where: { userId_name: { userId, name: starter.name } },
        update: {}, // No-op if already exists
        create: {
          userId,
          name: starter.name,
          genome: JSON.stringify(starter.genome),
          generation: 0,
          totalGames: 0,
        },
      })
    )
  );

  console.log(`[UserInit] ✅ Created 5 opponents for user ${userId}`);
}

/**
 * Get opponent roster for a player.
 * If userId is provided, return user-specific opponents.
 * Otherwise, return shared (anonymous) opponents.
 */
export async function getPlayerOpponents(userId?: string) {
  if (userId) {
    await initializeUserOpponents(userId); // Ensure they exist
    return prisma.opponent.findMany({
      where: { userId },
      orderBy: { name: 'asc' },
    });
  }

  // Anonymous: shared opponents (userId = null)
  return prisma.opponent.findMany({
    where: { userId: null },
    orderBy: { name: 'asc' },
  });
}
