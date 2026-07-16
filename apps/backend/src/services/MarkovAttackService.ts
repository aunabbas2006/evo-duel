import { prisma } from '../db/client';
import {
  AttackType,
  AttackBias,
  ATTACK_HISTORY_WINDOW,
} from '@evo-duel/shared';

/**
 * Markov Chain (order-2) for player attack patterns.
 *
 * Records sequences like "melee,range" → "magic" with occurrence counts,
 * enabling next-attack prediction with confidence scores.
 */
export class MarkovAttackService {
  // In-memory cache to avoid hitting DB on every frame
  private cache = new Map<string, Map<string, number>>();

  // ─── Recording ─────────────────────────────────────────────────────────────

  /**
   * Record that after the given attack sequence, the player played nextAttack.
   * history should be the last 2 attacks (order-2 Markov).
   */
  async recordAttack(
    opponentId: string,
    history: AttackType[],
    nextAttack: AttackType
  ): Promise<void> {
    if (history.length < 2) return;

    const sequence = history.slice(-2).join(',');
    const cacheKey = `${opponentId}:${sequence}`;

    // Update DB (upsert)
    await prisma.attackPattern.upsert({
      where: {
        opponentId_sequence_nextAttack: {
          opponentId,
          sequence,
          nextAttack,
        },
      },
      update: { count: { increment: 1 } },
      create: { opponentId, sequence, nextAttack, count: 1 },
    });

    // Update cache
    if (!this.cache.has(cacheKey)) {
      this.cache.set(cacheKey, new Map());
    }
    const inner = this.cache.get(cacheKey)!;
    inner.set(nextAttack, (inner.get(nextAttack) ?? 0) + 1);
  }

  // ─── Prediction ────────────────────────────────────────────────────────────

  /**
   * Predicts the player's next attack given the last 2 attacks.
   * Returns { predicted, confidence } where confidence is 0-1.
   */
  async predictNextAttack(
    opponentId: string,
    history: AttackType[]
  ): Promise<{ predicted: AttackType; confidence: number } | null> {
    if (history.length < 2) return null;

    const sequence = history.slice(-2).join(',');

    const patterns = await prisma.attackPattern.findMany({
      where: { opponentId, sequence },
      orderBy: { count: 'desc' },
    });

    if (patterns.length === 0) return null;

    const total = patterns.reduce((s, p) => s + p.count, 0);
    const top = patterns[0];

    return {
      predicted: top.nextAttack as AttackType,
      confidence: top.count / total,
    };
  }

  // ─── Bias Computation ──────────────────────────────────────────────────────

  /**
   * Computes the attack type bias from a sliding window of recent attacks.
   * Returns fractions summing to 1.
   */
  computeAttackBias(attackHistory: AttackType[]): AttackBias {
    if (attackHistory.length === 0) {
      return { melee: 0.33, range: 0.33, magic: 0.34 };
    }

    const window = attackHistory.slice(-ATTACK_HISTORY_WINDOW);
    const counts = { melee: 0, range: 0, magic: 0 };
    for (const a of window) counts[a]++;
    const total = window.length;

    return {
      melee: counts.melee / total,
      range: counts.range / total,
      magic: counts.magic / total,
    };
  }
}

export const markovAttackService = new MarkovAttackService();
