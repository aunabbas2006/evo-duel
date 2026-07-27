import {
  BehaviorWeights,
  ActionRecord,
  Genome,
  BEHAVIOR_UPDATE_INTERVAL_MS,
} from '@evo-duel/shared';

/**
 * Utility AI Service — Dynamic Weighting
 *
 * Computes an "aggressionScore" for the player every interval, then outputs
 * behavior modifiers for all active enemies:
 *
 *  - Asad is AGGRESSIVE (high score) → enemies speed UP, attack LESS often
 *    (they back off to avoid the onslaught, look for openings)
 *
 *  - Asad is PASSIVE (low score) → enemies slow DOWN but attack MORE aggressively
 *    (they close in methodically and apply pressure)
 */
export class UtilityAIService {
  /**
   * Compute a 0-1 aggression score from recent player actions.
   *
   * Formula:
   *   attackFreq  = attacks in last 5s / max_expected_attacks
   *   moveFraction = move events in last 5s / max_expected_moves
   *   score = 0.65 * attackFreq + 0.35 * moveFraction
   */
  computeAggressionScore(recentActions: ActionRecord[]): number {
    const windowMs = 5000;
    const now = Date.now();
    const recent = recentActions.filter((a) => now - a.timestamp < windowMs);

    const attacks = recent.filter((a) => a.type === 'attack').length;
    const moves = recent.filter((a) => a.type === 'move').length;

    // Max expected in 5s: ~12 attacks, ~50 move events
    const attackFreq = Math.min(attacks / 12, 1);
    const moveFraction = Math.min(moves / 50, 1);

    return 0.65 * attackFreq + 0.35 * moveFraction;
  }

  /**
   * Given the player aggression score and genome, compute enemy behavior weights.
   *
   * speedMod:       1.0 = base speed
   *   Aggressive player → enemies move faster (pursuit mode), max ~1.4×
   *   Passive player    → enemies slow down (deliberate approach), min ~0.65×
   *
   * attackRateMod:  1.0 = base attack rate
   *   Aggressive player → enemies attack less (wait for gap), min ~0.55×
   *   Passive player    → enemies attack more (press advantage), max ~1.5×
   */
  getEnemyBehaviorWeights(
    aggressionScore: number,
    genome: Genome
  ): BehaviorWeights {
    const s = aggressionScore; // 0 = fully passive, 1 = fully aggressive
    const adapt = genome.speedAdaptation;
    const aggResp = genome.aggressionResponse;

    // Speed: passive→slow, aggressive→fast
    const speedMod =
      0.65 + s * 0.75 * adapt; // [0.65, 1.4] range

    // Attack rate: passive→high, aggressive→low
    const attackRateMod =
      1.5 - s * 0.95 * aggResp; // [0.55, 1.5] range

    const result: BehaviorWeights = {
      speedMod: Math.max(0.4, Math.min(1.8, speedMod)),
      attackRateMod: Math.max(0.4, Math.min(2.0, attackRateMod)),
      aggressionScore: s,
    };

    console.log(
      `[UtilityAI] aggression=${(s * 100).toFixed(0)}% ` +
      `(speedAdaptation=${adapt.toFixed(2)}, aggressionResponse=${aggResp.toFixed(2)}) → ` +
      `speedMod=${result.speedMod.toFixed(2)}x, attackRateMod=${result.attackRateMod.toFixed(2)}x`
    );

    return result;
  }
}

export const utilityAIService = new UtilityAIService();
