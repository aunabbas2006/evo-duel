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
 * Obstacle layout for the current game — reassigned by regenerateObstacles()
 * at the start of every match. This initial value is only ever used as a
 * fallback before the first regeneration.
 */
export let OBSTACLES: Obstacle[] = [
  { id: 'tree-1', type: 'tree', x: 260, y: 180, radius: 19 },
  { id: 'tree-2', type: 'tree', x: 940, y: 190, radius: 20 },
  { id: 'tree-3', type: 'tree', x: 220, y: 620, radius: 19 },
  { id: 'tree-4', type: 'tree', x: 980, y: 610, radius: 19 },
  { id: 'tree-5', type: 'tree', x: 600, y: 130, radius: 17 },
  { id: 'rock-1', type: 'rock', x: 430, y: 400, radius: 21 },
  { id: 'rock-2', type: 'rock', x: 790, y: 420, radius: 23 },
  { id: 'rock-3', type: 'rock', x: 600, y: 660, radius: 19 },
];

// Kept clear of the player spawn point at arena center, the enemy spawn
// ring near the edges, and each other (so obstacles never form an
// impassable cluster).
const CENTER_X = ARENA_WIDTH / 2;
const CENTER_Y = ARENA_HEIGHT / 2;
const CENTER_SAFETY_RADIUS = 90;
const EDGE_MARGIN = 60;
const MIN_RADIUS = 17;
const MAX_RADIUS = 23;
const MIN_SPACING_PAD = 15;
const MAX_PLACEMENT_ATTEMPTS = 40;

/** Generates a fresh, randomly scattered obstacle layout for a new match. */
function generateRandomObstacles(): Obstacle[] {
  const count = 6 + Math.floor(Math.random() * 5); // 6-10
  const placed: Obstacle[] = [];

  for (let i = 0; i < count; i++) {
    const type: ObstacleType = Math.random() < 0.6 ? 'tree' : 'rock';
    const radius = MIN_RADIUS + Math.random() * (MAX_RADIUS - MIN_RADIUS);

    for (let attempt = 0; attempt < MAX_PLACEMENT_ATTEMPTS; attempt++) {
      const x = EDGE_MARGIN + Math.random() * (ARENA_WIDTH - 2 * EDGE_MARGIN);
      const y = EDGE_MARGIN + Math.random() * (ARENA_HEIGHT - 2 * EDGE_MARGIN);

      const distToCenter = Math.hypot(x - CENTER_X, y - CENTER_Y);
      if (distToCenter < CENTER_SAFETY_RADIUS + radius) continue;

      const overlapsExisting = placed.some(
        (ob) => Math.hypot(x - ob.x, y - ob.y) < ob.radius + radius + MIN_SPACING_PAD
      );
      if (overlapsExisting) continue;

      placed.push({ id: `${type}-${i}`, type, x, y, radius: Math.round(radius) });
      break;
    }
    // If every attempt failed (crowded layout), skip this obstacle rather
    // than force an overlapping placement.
  }

  return placed;
}

/** Reassigns OBSTACLES to a fresh randomized layout. Call once per new match. */
export function regenerateObstacles(): Obstacle[] {
  OBSTACLES = generateRandomObstacles();
  return OBSTACLES;
}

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
