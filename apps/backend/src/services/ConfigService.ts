import { ASAD_STATS, ENEMY_STATS, GameConfigPayload, EnemyType } from '@evo-duel/shared';
import { prisma } from '../db/client';

const SINGLETON_ID = 'singleton';

const ENEMY_TYPES: EnemyType[] = ['brute', 'specter', 'archer', 'tank', 'wisp'];

/** Default balance values, sourced from the game's built-in constants. */
function defaultStats(): GameConfigPayload {
  return {
    playerName: 'Don',
    asad: {
      maxHp: ASAD_STATS.maxHp,
      attackDamage: { ...ASAD_STATS.attackDamage },
    },
    enemies: Object.fromEntries(
      ENEMY_TYPES.map((t) => [
        t,
        { maxHp: ENEMY_STATS[t].maxHp, attackDamage: ENEMY_STATS[t].attackDamage },
      ])
    ) as GameConfigPayload['enemies'],
  };
}

export class ConfigService {
  /** Fetch the current config, creating the singleton row with defaults if missing. */
  async getConfig(): Promise<GameConfigPayload> {
    const row = await prisma.gameConfig.findUnique({ where: { id: SINGLETON_ID } });
    if (!row) {
      const defaults = defaultStats();
      await prisma.gameConfig.create({
        data: {
          id: SINGLETON_ID,
          playerName: defaults.playerName,
          statsJson: JSON.stringify(defaults),
        },
      });
      return defaults;
    }

    try {
      const parsed = JSON.parse(row.statsJson) as GameConfigPayload;
      return { ...parsed, playerName: row.playerName };
    } catch {
      // Corrupted JSON — reset to defaults
      console.warn('[Config] Corrupted statsJson detected, resetting to defaults');
      return this.resetConfig();
    }
  }

  /** Overwrite the config (admin dashboard save). */
  async updateConfig(payload: GameConfigPayload): Promise<GameConfigPayload> {
    await prisma.gameConfig.upsert({
      where: { id: SINGLETON_ID },
      create: {
        id: SINGLETON_ID,
        playerName: payload.playerName,
        statsJson: JSON.stringify(payload),
      },
      update: {
        playerName: payload.playerName,
        statsJson: JSON.stringify(payload),
      },
    });
    return payload;
  }

  /** Reset the config back to the game's built-in defaults. */
  async resetConfig(): Promise<GameConfigPayload> {
    const defaults = defaultStats();
    return this.updateConfig(defaults);
  }
}

export const configService = new ConfigService();
