import {
  AttackType,
  EnemyType,
  Genome,
  SpawnDecision,
  AttackBias,
  Vec2,
  ATTACK_HISTORY_WINDOW,
} from '@evo-duel/shared';
import { getResistantTypes } from '@evo-duel/shared';
import { markovMovementService } from './MarkovMovementService';

const ENEMY_TYPES: EnemyType[] = ['brute', 'specter', 'archer', 'tank', 'wisp'];

type SurvivalStats = Record<EnemyType, { totalSeconds: number; deaths: number }>;

// A type needs at least this many deaths before its average survival time is
// trusted enough to influence spawn weight (one lucky/unlucky early kill
// shouldn't skew things).
const SURVIVAL_MIN_SAMPLE = 2;
// How strongly above-average survival time translates into extra spawn weight.
const SURVIVAL_BOOST_SCALE = 0.4;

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
   *
   * Survival-based boost: types that have been surviving longer than average
   * this match (harder for the player to kill quickly) get reinforced with
   * more spawns — a live "this is working" signal independent of the genome.
   */
  calculateSpawnWeights(
    attackBias: AttackBias,
    genome: Genome,
    survivalByType?: SurvivalStats
  ): Record<EnemyType, number> {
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
    const boost = genome.patternSensitivity * dominanceStrength * 4.5;

    const resistant = getResistantTypes(dominant);
    for (const t of resistant) {
      weights[t] = Math.min(1, weights[t] + boost);
    }

    // 3b. Boost types surviving above the match average (only once each has
    // a trustworthy sample size, and only compared against other types that
    // also have enough data).
    const survivalBoosts: Array<{ type: EnemyType; boost: number; avg: number }> = [];
    if (survivalByType) {
      const sampled = ENEMY_TYPES.filter((t) => survivalByType[t].deaths >= SURVIVAL_MIN_SAMPLE);
      if (sampled.length >= 2) {
        const totalSeconds = sampled.reduce((s, t) => s + survivalByType[t].totalSeconds, 0);
        const totalDeaths = sampled.reduce((s, t) => s + survivalByType[t].deaths, 0);
        const overallAvg = totalSeconds / totalDeaths;

        for (const t of sampled) {
          const avg = survivalByType[t].totalSeconds / survivalByType[t].deaths;
          if (avg > overallAvg) {
            const relativeAdvantage = (avg - overallAvg) / overallAvg;
            const survivalBoost = relativeAdvantage * SURVIVAL_BOOST_SCALE;
            weights[t] = Math.min(1, weights[t] + survivalBoost);
            survivalBoosts.push({ type: t, boost: survivalBoost, avg });
          }
        }
      }
    }

    // 4. Normalize to sum to 1
    const total = Object.values(weights).reduce((s, w) => s + w, 0);
    for (const t of ENEMY_TYPES) {
      weights[t] /= total;
    }

    // Only worth logging once the boost is big enough to actually move the
    // needle — near-zero dominanceStrength (player near an even 33/33/34
    // split) would otherwise spam a log line every kill for no real signal.
    if (resistant.length > 0 && boost > 0.02) {
      const odds = resistant.map((t) => `${t} ${(weights[t] * 100).toFixed(0)}%`).join(', ');
      console.log(
        `[Spawn] Player leans ${dominant} (${(attackBias[dominant] * 100).toFixed(0)}% of last ${ATTACK_HISTORY_WINDOW} attacks) — ` +
        `patternSensitivity=${genome.patternSensitivity.toFixed(2)} adds +${boost.toFixed(2)} weight to ${dominant}-resistant types. ` +
        `Spawn odds now: ${odds}`
      );
    }

    if (survivalBoosts.length > 0) {
      const detail = survivalBoosts
        .map((b) => `${b.type} avg ${b.avg.toFixed(1)}s alive (+${b.boost.toFixed(2)} weight)`)
        .join(', ');
      console.log(`[Spawn] Outlasting the average this match — reinforcing: ${detail}`);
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
    currentEnemyCount: number,
    survivalByType?: SurvivalStats
  ): Promise<SpawnDecision[]> {
    const maxEnemies = 6; // hard cap on simultaneous enemies on the map
    const toSpawn = Math.max(0, maxEnemies - currentEnemyCount);
    if (toSpawn === 0) return [];

    const weights = this.calculateSpawnWeights(attackBias, genome, survivalByType);

    // Determine dominant attack for debug label
    const dominant = (
      Object.entries(attackBias) as [AttackType, number][]
    ).reduce((a, b) => (b[1] > a[1] ? b : a))[0];

    const types = this.sampleEnemyTypes(weights, toSpawn);

    if (types.length > 0) {
      const counts = types.reduce<Partial<Record<EnemyType, number>>>((acc, t) => {
        acc[t] = (acc[t] ?? 0) + 1;
        return acc;
      }, {});
      const summary = Object.entries(counts).map(([t, n]) => `${n}× ${t}`).join(', ');
      console.log(
        `[Spawn] Spawning ${types.length} (${summary}) — ` +
        `${currentEnemyCount}/${maxEnemies} enemies on map before this wave, countering ${dominant}`
      );
    }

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
