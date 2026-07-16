import { GameConfigPayload, ASAD_STATS, ENEMY_STATS, EnemyType } from '@evo-duel/shared';

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL ?? 'http://localhost:3001';

const ENEMY_TYPES: EnemyType[] = ['brute', 'specter', 'archer', 'tank', 'wisp'];

/** Fallback used if the backend/config endpoint is unreachable. */
export function defaultGameConfig(): GameConfigPayload {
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

export async function fetchGameConfig(): Promise<GameConfigPayload> {
  try {
    const res = await fetch(`${BACKEND_URL}/api/config`);
    if (!res.ok) throw new Error('bad response');
    return (await res.json()) as GameConfigPayload;
  } catch {
    return defaultGameConfig();
  }
}

export async function saveGameConfig(
  password: string,
  payload: GameConfigPayload
): Promise<{ ok: true; config: GameConfigPayload } | { ok: false; error: string }> {
  try {
    const res = await fetch(`${BACKEND_URL}/api/config/admin`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'x-admin-password': password },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      return { ok: false, error: body.error ?? `Request failed (${res.status})` };
    }
    return { ok: true, config: (await res.json()) as GameConfigPayload };
  } catch {
    return { ok: false, error: 'Cannot reach backend' };
  }
}

export async function resetGameConfig(
  password: string
): Promise<{ ok: true; config: GameConfigPayload } | { ok: false; error: string }> {
  try {
    const res = await fetch(`${BACKEND_URL}/api/config/admin/reset`, {
      method: 'POST',
      headers: { 'x-admin-password': password },
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      return { ok: false, error: body.error ?? `Request failed (${res.status})` };
    }
    return { ok: true, config: (await res.json()) as GameConfigPayload };
  } catch {
    return { ok: false, error: 'Cannot reach backend' };
  }
}
