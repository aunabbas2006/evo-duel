import Bull from 'bull';
import { gaService } from '../services/GeneticAlgorithmService';

interface EvolutionJob {
  opponentId: string;
  playerWon: boolean;
  roundsPlayed: number;
  userId?: string; // Optional; identifies which user's opponent to evolve
}

const REDIS_URL = process.env.REDIS_URL ?? 'redis://localhost:6379';
let isRedisOffline = false;

// Bull parses host/port/password/db out of the URL itself but ignores the
// `rediss:` scheme, silently dropping TLS — which breaks providers like
// Upstash that require TLS on their standard port (connection gets reset).
// Passing `redis: { tls: {} }` explicitly forces ioredis to use TLS.
const isTlsUrl = REDIS_URL.startsWith('rediss://');

// Create Bull queue
export const evolutionQueue = new Bull<EvolutionJob>('evolution', REDIS_URL, {
  ...(isTlsUrl ? { redis: { tls: {} } } : {}),
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 2000 },
    removeOnComplete: 50,
    removeOnFail: 20,
  },
});

// Suppress unhandled Redis connection errors so server doesn't crash
evolutionQueue.on('error', (err) => {
  if (!isRedisOffline) {
    console.warn(
      `[GA] Redis connection issue detected: ${err.message}. ` +
      `Falling back to in-memory processing for background evolution.`
    );
    isRedisOffline = true;
  }
});

// Process evolution jobs (when Redis/Bull is active)
evolutionQueue.process(async (job) => {
  const { opponentId, playerWon, roundsPlayed, userId } = job.data;
  return runEvolutionTask(opponentId, playerWon, roundsPlayed, userId);
});

evolutionQueue.on('failed', (job, err) => {
  console.error(`[GA] ❌ Evolution job failed for ${job.data.opponentId}:`, err.message);
});

/**
 * Executes the evolution task. Shared by both Bull worker and in-memory fallback.
 */
async function runEvolutionTask(
  opponentId: string,
  playerWon: boolean,
  roundsPlayed: number,
  userId?: string
) {
  console.log(`[GA] 🧬 Evolving opponent ${opponentId} (playerWon=${playerWon})${userId ? ` for user ${userId}` : ''}`);
  const result = await gaService.evolveOpponent(opponentId, playerWon, roundsPlayed);
  console.log(
    `[GA] ✅ Evolution complete — generation ${result.generation}, ` +
    `patternSensitivity=${result.newGenome.patternSensitivity.toFixed(3)}`
  );
  return result;
}

/**
 * Enqueue a GA evolution job after a game session ends.
 */
export async function enqueueEvolution(
  opponentId: string,
  playerWon: boolean,
  roundsPlayed: number,
  userId?: string
): Promise<void> {
  if (isRedisOffline) {
    // Run in-memory fallback
    setTimeout(async () => {
      try {
        await runEvolutionTask(opponentId, playerWon, roundsPlayed, userId);
      } catch (err: any) {
        console.error(`[GA] ❌ In-memory evolution failed for ${opponentId}:`, err.message);
      }
    }, 500);
    return;
  }

  try {
    await evolutionQueue.add(
      { opponentId, playerWon, roundsPlayed, userId },
      { delay: 500 } // slight delay so DB writes complete first
    );
  } catch (err: any) {
    console.warn(`[GA] Failed to queue via Bull: ${err.message}. Running in-memory instead.`);
    isRedisOffline = true;
    // Immediate fallback
    setTimeout(async () => {
      try {
        await runEvolutionTask(opponentId, playerWon, roundsPlayed, userId);
      } catch (fErr: any) {
        console.error(`[GA] ❌ In-memory evolution failed:`, fErr.message);
      }
    }, 500);
  }
}
