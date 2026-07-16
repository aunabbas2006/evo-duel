import {
  AttackType,
  EnemyType,
  Genome,
  SpawnDecision,
  AttackBias,
  Vec2,
} from '@evo-duel/shared';
import { getResistantTypes } from '@evo-duel/shared';
import { markovMovementService } from './MarkovMovementService';

const ENEMY_TYPES: EnemyType[] = ['brute', 'specter', 'archer', 'tank', 'wisp'];

/**
 * Decides which enemy types to spawn and where.
 *
 * Algorithm:
 *  1. Start with genome's base spawn biases.
 *  2. Boost types that resist the player's dominant attack (counter-spawning).
 *  3. Apply Markov movement prediction to choose spawn positions.
 *  4. Normalize weights, then sample 2-3 enemy types.
 */
export class SpawnService {
  /**
   * Calculate per-type spawn weights given current attack bias and genome.
   *
   * Counter-spawning: if player uses melee 70% of the time,
   * types resistant to melee get a bonus proportional to genome.patternSensitivity.
   */
  calculateSpawnWeights(attackBias: AttackBias, genome: Genome): Record<EnemyType, number> {
    // 1. Base weights from genome biases
    const weights: Record<EnemyType, number> = {
      brute:   genome.spawnBias_brute,
      specter: genome.spawnBias_specter,
      archer:  genome.spawnBias_archer,
      tank:    genome.spawnBias_tank,
      wisp:    genome.spawnBias_wisp,
    };

    // 2. Find dominant attack (highest bias)
    const dominant = (
      Object.entries(attackBias) as [AttackType, number][]
    ).reduce((a, b) => (b[1] > a[1] ? b : a))[0];

    // 3. Boost resistant types based on patternSensitivity
    const dominanceStrength = Math.max(...Object.values(attackBias)) - 1 / 3;
    const boost = genome.patternSensitivity * dominanceStrength * 3;

    const resistant = getResistantTypes(dominant);
    for (const t of resistant) {
      weights[t] = Math.min(1, weights[t] + boost);
    }

    // 4. Normalize to sum to 1
    const total = Object.values(weights).reduce((s, w) => s + w, 0);
    for (const t of ENEMY_TYPES) {
      weights[t] /= total;
    }

    return weights;
  }

  /**
   * Weighted random sample of enemyTypes (2-3 enemies, no repeats).
   */
  sampleEnemyTypes(
    weights: Record<EnemyType, number>,
    count: number
  ): EnemyType[] {
    const result: EnemyType[] = [];
    const remaining = { ...weights };

    for (let i = 0; i < count; i++) {
      const total = Object.values(remaining).reduce((s, w) => s + w, 0);
      if (total <= 0) break;

      let r = Math.random() * total;
      for (const t of ENEMY_TYPES) {
        r -= remaining[t];
        if (r <= 0) {
          result.push(t);
          remaining[t] = 0; // no repeat
          break;
        }
      }
    }

    return result;
  }

  /**
   * Main decision method: returns 2-3 SpawnDecision objects.
   */
  async decideSpawn(
    opponentId: string,
    attackBias: AttackBias,
    genome: Genome,
    playerPos: Vec2,
    currentEnemyCount: number
  ): Promise<SpawnDecision[]> {
    const maxEnemies = 6; // hard cap on simultaneous enemies on the map
    const toSpawn = Math.max(0, maxEnemies - currentEnemyCount);
    if (toSpawn === 0) return [];

    const weights = this.calculateSpawnWeights(attackBias, genome);

    // Determine dominant attack for debug label
    const dominant = (
      Object.entries(attackBias) as [AttackType, number][]
    ).reduce((a, b) => (b[1] > a[1] ? b : a))[0];

    const types = this.sampleEnemyTypes(weights, toSpawn);

    // Compute all spawn positions concurrently — awaiting them one at a time
    // means an empty arena (toSpawn = 5) pays for 5 sequential DB round-trips
    // before a single enemy appears.
    const positions = await Promise.all(
      types.map(() => markovMovementService.computeSpawnPosition(opponentId, playerPos))
    );

    return types.map((type, i) => ({
      type,
      spawnX: positions[i].x,
      spawnY: positions[i].y,
      reason: `counter:${dominant}(${Math.round(attackBias[dominant] * 100)}%)`,
    }));
  }
}

export const spawnService = new SpawnService();
