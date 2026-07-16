import { prisma } from '../db/client';
import {
  MovementZone,
  Vec2,
  ZONE_COLS,
  ZONE_ROWS,
  ZONE_W,
  ZONE_H,
  ARENA_WIDTH,
  ARENA_HEIGHT,
} from '@evo-duel/shared';

/**
 * Markov Chain for 2D player movement zones.
 *
 * Divides the arena into an 8×6 grid.  Tracks transitions between zones
 * ("3,2" → "4,2" seen N times) to predict where the player will move next,
 * enabling strategic enemy spawning from likely directions.
 */
/** Max time to wait on the movement-prediction DB lookup before falling back. */
const PREDICTION_TIMEOUT_MS = 700;
/** How long a predicted zone stays cached before re-querying the DB. */
const PREDICTION_CACHE_TTL_MS = 4000;

export class MarkovMovementService {
  /**
   * Short-lived cache of "opponentId:fromZoneKey" → predicted zone.
   * Prevents a burst of near-simultaneous spawn requests (e.g. a melee AOE
   * killing 3 enemies at once) from each firing their own DB round-trip —
   * without this, spawn delays would multiply with every enemy killed in
   * the same instant.
   */
  private predictionCache = new Map<string, { zone: MovementZone | null; expiresAt: number }>();

  // ─── Zone utilities ────────────────────────────────────────────────────────

  /** Convert pixel position → discrete grid zone */
  posToZone(pos: Vec2): MovementZone {
    return {
      col: Math.min(Math.floor(pos.x / ZONE_W), ZONE_COLS - 1),
      row: Math.min(Math.floor(pos.y / ZONE_H), ZONE_ROWS - 1),
    };
  }

  zoneToKey(zone: MovementZone): string {
    return `${zone.col},${zone.row}`;
  }

  keyToZone(key: string): MovementZone {
    const [col, row] = key.split(',').map(Number);
    return { col, row };
  }

  /** Center pixel of a zone (for spawn point calculation) */
  zoneCenterPx(zone: MovementZone): Vec2 {
    return {
      x: zone.col * ZONE_W + ZONE_W / 2,
      y: zone.row * ZONE_H + ZONE_H / 2,
    };
  }

  // ─── Recording ─────────────────────────────────────────────────────────────

  async recordZoneTransition(
    opponentId: string,
    fromZone: MovementZone,
    toZone: MovementZone
  ): Promise<void> {
    const from = this.zoneToKey(fromZone);
    const to = this.zoneToKey(toZone);
    if (from === to) return; // no movement

    await prisma.movementPattern.upsert({
      where: { opponentId_fromZone_toZone: { opponentId, fromZone: from, toZone: to } },
      update: { count: { increment: 1 } },
      create: { opponentId, fromZone: from, toZone: to, count: 1 },
    });
  }

  // ─── Prediction ────────────────────────────────────────────────────────────

  /**
   * Predict the player's next zone given current zone.
   * Returns a spawn position that intercepts that predicted zone.
   */
  async predictNextZone(
    opponentId: string,
    currentZone: MovementZone
  ): Promise<MovementZone | null> {
    const fromKey = this.zoneToKey(currentZone);
    const cacheKey = `${opponentId}:${fromKey}`;

    const cached = this.predictionCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.zone;
    }

    let zone: MovementZone | null;
    try {
      const patterns = await this.withTimeout(
        prisma.movementPattern.findMany({
          where: { opponentId, fromZone: fromKey },
          orderBy: { count: 'desc' },
          take: 1,
        }),
        PREDICTION_TIMEOUT_MS
      );
      zone = patterns.length === 0 ? null : this.keyToZone(patterns[0].toZone);
    } catch {
      // DB slow/unreachable — spawn should never hang waiting on this lookup
      zone = null;
    }

    this.predictionCache.set(cacheKey, { zone, expiresAt: Date.now() + PREDICTION_CACHE_TTL_MS });
    return zone;
  }

  /** Races a promise against a timeout, rejecting if the timeout wins. */
  private withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('timeout')), ms);
      promise.then(
        (v) => { clearTimeout(timer); resolve(v); },
        (e) => { clearTimeout(timer); reject(e); }
      );
    });
  }

  /**
   * Compute a spawn position for a new enemy.
   * Prefers the predicted player movement zone's edge, else falls back to
   * a random arena edge.
   */
  async computeSpawnPosition(
    opponentId: string,
    currentPlayerPos: Vec2
  ): Promise<Vec2> {
    const currentZone = this.posToZone(currentPlayerPos);
    const predictedZone = await this.predictNextZone(opponentId, currentZone);

    if (predictedZone) {
      // Spawn on the opposite side of the arena from the predicted zone
      // so the enemy walks into the player's path
      const target = this.zoneCenterPx(predictedZone);
      return this.nearestEdgePoint(target);
    }

    // Fallback: random edge
    return this.randomEdgePoint();
  }

  private nearestEdgePoint(target: Vec2): Vec2 {
    // Find which edge is furthest from target to spawn on the opposite side
    const distLeft = target.x;
    const distRight = ARENA_WIDTH - target.x;
    const distTop = target.y;
    const distBottom = ARENA_HEIGHT - target.y;

    const maxDist = Math.max(distLeft, distRight, distTop, distBottom);

    if (maxDist === distRight) {
      return { x: ARENA_WIDTH - 20, y: target.y };
    } else if (maxDist === distLeft) {
      return { x: 20, y: target.y };
    } else if (maxDist === distBottom) {
      return { x: target.x, y: ARENA_HEIGHT - 20 };
    } else {
      return { x: target.x, y: 20 };
    }
  }

  private randomEdgePoint(): Vec2 {
    const edge = Math.floor(Math.random() * 4);
    switch (edge) {
      case 0: return { x: Math.random() * ARENA_WIDTH, y: 20 };
      case 1: return { x: Math.random() * ARENA_WIDTH, y: ARENA_HEIGHT - 20 };
      case 2: return { x: 20, y: Math.random() * ARENA_HEIGHT };
      default: return { x: ARENA_WIDTH - 20, y: Math.random() * ARENA_HEIGHT };
    }
  }
}

export const markovMovementService = new MarkovMovementService();
