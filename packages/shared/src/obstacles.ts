import { ARENA_WIDTH, ARENA_HEIGHT } from './constants';

// ─────────────────────────────────────────────────────────────────────────────
// Arena obstacles (trees & rocks) — impassable for both player and enemies
// ─────────────────────────────────────────────────────────────────────────────

export type ObstacleType = 'tree' | 'rock';

export interface Obstacle {
  id: string;
  type: ObstacleType;
  x: number;
  y: number;
  /** Collision radius in px */
  radius: number;
}

/**
 * Static obstacle layout. Kept away from arena center (player spawn)
 * and edges (enemy spawn ring).
 */
export const OBSTACLES: Obstacle[] = [
  { id: 'tree-1', type: 'tree', x: 260, y: 180, radius: 19 },
  { id: 'tree-2', type: 'tree', x: 940, y: 190, radius: 20 },
  { id: 'tree-3', type: 'tree', x: 220, y: 620, radius: 19 },
  { id: 'tree-4', type: 'tree', x: 980, y: 610, radius: 19 },
  { id: 'tree-5', type: 'tree', x: 600, y: 130, radius: 17 },
  { id: 'rock-1', type: 'rock', x: 430, y: 400, radius: 21 },
  { id: 'rock-2', type: 'rock', x: 790, y: 420, radius: 23 },
  { id: 'rock-3', type: 'rock', x: 600, y: 660, radius: 19 },
];

/** True if a circle (entity or projectile) overlaps the obstacle. */
export function circleHitsObstacle(
  x: number,
  y: number,
  radius: number,
  ob: Obstacle
): boolean {
  const dx = x - ob.x;
  const dy = y - ob.y;
  return dx * dx + dy * dy < (radius + ob.radius) * (radius + ob.radius);
}

/** True if a circle overlaps ANY obstacle. */
export function collidesWithAnyObstacle(x: number, y: number, radius: number): boolean {
  return OBSTACLES.some((ob) => circleHitsObstacle(x, y, radius, ob));
}

/**
 * Push a point out of any obstacle it overlaps.
 * Returns a safe position (unchanged if no overlap).
 */
export function resolveObstacleCollision(
  x: number,
  y: number,
  radius: number
): { x: number; y: number } {
  let px = x;
  let py = y;
  for (const ob of OBSTACLES) {
    const dx = px - ob.x;
    const dy = py - ob.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const minDist = radius + ob.radius;
    if (dist < minDist) {
      if (dist === 0) {
        // Dead center: push straight up
        py = ob.y - minDist;
      } else {
        px = ob.x + (dx / dist) * minDist;
        py = ob.y + (dy / dist) * minDist;
      }
    }
  }
  // Keep within arena bounds after pushing
  px = Math.max(radius, Math.min(ARENA_WIDTH - radius, px));
  py = Math.max(radius, Math.min(ARENA_HEIGHT - radius, py));
  return { x: px, y: py };
}
