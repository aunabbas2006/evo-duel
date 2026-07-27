import { Genome } from '@evo-duel/shared';
import { prisma } from '../db/client';

/**
 * Genetic Algorithm Service
 *
 * Evolves opponent genomes after each game session using:
 *  - Tournament selection (best of random subset wins)
 *  - Blend crossover (BLX-α) to create offspring
 *  - Gaussian mutation controlled by genome.mutationRate
 *
 * The winning genome replaces the current opponent genome.
 */
export class GeneticAlgorithmService {
  private readonly GENOME_KEYS: (keyof Genome)[] = [
    'patternSensitivity',
    'spawnBias_brute',
    'spawnBias_specter',
    'spawnBias_archer',
    'spawnBias_tank',
    'spawnBias_wisp',
    'aggressionResponse',
    'speedAdaptation',
    'mutationRate',
  ];

  // ─── Crossover ─────────────────────────────────────────────────────────────

  /**
   * BLX-α blend crossover: offspring genes are sampled uniformly from
   * the range [min - α·range, max + α·range] where α = 0.5.
   */
  crossover(parent1: Genome, parent2: Genome): Genome {
    const alpha = 0.5;
    const child: Partial<Genome> = {};

    for (const key of this.GENOME_KEYS) {
      const a = parent1[key] as number;
      const b = parent2[key] as number;
      const lo = Math.min(a, b);
      const hi = Math.max(a, b);
      const range = hi - lo;
      const lo2 = lo - alpha * range;
      const hi2 = hi + alpha * range;
      child[key] = lo2 + Math.random() * (hi2 - lo2);
    }

    return this.clamp(child as Genome);
  }

  // ─── Mutation ──────────────────────────────────────────────────────────────

  /**
   * Gaussian mutation: every gene is perturbed by N(0, σ) — no per-gene coin
   * flip. A probability gate here previously meant low-mutationRate genomes
   * (e.g. 0.05) would frequently roll ZERO mutated genes on a given call,
   * making evolution invisible for many games in a row. Always applying a
   * (pressure-scaled) nudge guarantees the genome visibly moves every game.
   *
   * `pressure` scales σ — high after the AI loses (explore hard), low after
   * a win (small drift on a genome that's already working).
   */
  mutate(genome: Genome, pressure = 1): Genome {
    const sigma = (0.05 + 0.15 * genome.mutationRate) * pressure;
    const mutated: Partial<Genome> = {};

    for (const key of this.GENOME_KEYS) {
      const val = genome[key] as number;
      // Box-Muller transform for Gaussian noise
      const u = 1 - Math.random();
      const v = Math.random();
      const gauss = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
      mutated[key] = val + gauss * sigma;
    }

    return this.clamp(mutated as Genome);
  }

  // ─── Mid-match micro-evolution ──────────────────────────────────────────────

  /**
   * A small, in-memory-only mutation applied mid-match at kill milestones
   * (see GameSessionService). Unlike evolveOpponent, this never touches the
   * DB — it only nudges the active session's live genome so counter-spawning
   * and Utility AI immediately react to the shift for the rest of the match.
   * The between-game evolveOpponent() always reads the ORIGINAL DB genome as
   * parent, so these in-match nudges never compound into persisted evolution.
   */
  microMutate(genome: Genome, pressure = 1.0): Genome {
    const mutated = this.normalizeSpawnBiases(this.mutate(genome, pressure));
    const diff = this.GENOME_KEYS
      .filter((k) => Math.abs((genome[k] as number) - (mutated[k] as number)) > 0.005)
      .map((k) => `${k} ${(genome[k] as number).toFixed(2)}->${(mutated[k] as number).toFixed(2)}`)
      .join(', ');
    console.log(`[GA] mid-match micro-mutation (pressure=${pressure}): ${diff || '(none)'}`);
    return mutated;
  }

  // ─── Main Evolution Entry ──────────────────────────────────────────────────

  /**
   * Evolve the opponent's genome after a game — a (1+1) evolution strategy
   * where the GAME OUTCOME is the fitness signal:
   *
   *  - Player won (AI lost): the current genome demonstrably failed.
   *    Replace it with an aggressively mutated offspring (high exploration),
   *    nudging combat genes (aggression, speed adaptation, pattern
   *    sensitivity) upward so losses always produce a harder opponent.
   *
   *  - AI won: the genome works. Keep it, applying only light mutation drift
   *    (and occasionally accept a crossover child to preserve diversity).
   *
   * Returns the updated genome.
   */
  async evolveOpponent(
    opponentId: string,
    playerWon: boolean,
    roundsPlayed: number
  ): Promise<{ newGenome: Genome; generation: number }> {
    const opp = await prisma.opponent.findUniqueOrThrow({ where: { id: opponentId } });
    const parent = JSON.parse(opp.genome as string) as Genome;

    let winner: Genome;

    if (playerWon) {
      // AI lost → explore hard. Crossover with a strong mutant, then mutate again.
      const challenger = this.mutate(parent, 2.5);
      const child = this.mutate(this.crossover(parent, challenger), 1.5);

      // Directional pressure: losing AIs get meaner and more perceptive
      child.aggressionResponse = Math.min(1, child.aggressionResponse + 0.05);
      child.speedAdaptation = Math.min(1, child.speedAdaptation + 0.04);
      child.patternSensitivity = Math.min(1, child.patternSensitivity + 0.04);

      winner = child;
    } else {
      // AI won → exploit. Light but guaranteed-visible drift; 25% chance to
      // accept a crossover child for diversity. Small directional nudge to
      // patternSensitivity: a winning AI keeps learning the player's habits.
      const drifted = this.mutate(parent, 0.6);
      const exploited = Math.random() < 0.25 ? this.crossover(parent, drifted) : drifted;
      exploited.patternSensitivity = Math.min(1, exploited.patternSensitivity + 0.015);
      winner = exploited;
    }

    // Normalize spawn biases to sum to 1
    const normalized = this.normalizeSpawnBiases(winner);

    const updated = await prisma.opponent.update({
      where: { id: opponentId },
      data: {
        genome: JSON.stringify(normalized),
        generation: { increment: 1 },
        totalGames: { increment: 1 },
      },
    });

    // Log which genes actually moved, and why, so evolution is observable
    const diff = this.GENOME_KEYS
      .filter((k) => Math.abs((parent[k] as number) - (normalized[k] as number)) > 0.005)
      .map((k) => `${k} ${(parent[k] as number).toFixed(2)}->${(normalized[k] as number).toFixed(2)}`)
      .join(', ');
    const driver = playerWon
      ? `AI lost after ${roundsPlayed} rounds → exploring hard (mutation pressure 2.5x/1.5x + directional nudges)`
      : `AI won after ${roundsPlayed} rounds → light drift (mutation pressure 0.6x, 25% crossover chance)`;
    console.log(`[GA] gen ${updated.generation} — ${driver}. Changed: ${diff || '(none)'}`);

    return {
      newGenome: normalized,
      generation: updated.generation,
    };
  }

  // ─── Helpers ───────────────────────────────────────────────────────────────

  private clamp(genome: Genome): Genome {
    const result = { ...genome };
    for (const key of this.GENOME_KEYS) {
      result[key] = Math.max(0.01, Math.min(1, genome[key] as number)) as any;
    }
    return result;
  }

  private normalizeSpawnBiases(genome: Genome): Genome {
    const biasKeys = [
      'spawnBias_brute',
      'spawnBias_specter',
      'spawnBias_archer',
      'spawnBias_tank',
      'spawnBias_wisp',
    ] as const;

    const total = biasKeys.reduce((s, k) => s + (genome[k] as number), 0);
    const result = { ...genome };
    for (const k of biasKeys) {
      result[k] = (genome[k] as number) / total;
    }
    return result;
  }
}

export const gaService = new GeneticAlgorithmService();
