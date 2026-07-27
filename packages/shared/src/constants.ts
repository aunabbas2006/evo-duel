import { EnemyType, AttackType, Genome } from './types';

// ─────────────────────────────────────────────────────────────────────────────
// Arena dimensions
// ─────────────────────────────────────────────────────────────────────────────

export const ARENA_WIDTH = 1200;
export const ARENA_HEIGHT = 800;

// Zone grid for movement tracking (8 cols × 6 rows)
export const ZONE_COLS = 8;
export const ZONE_ROWS = 6;
export const ZONE_W = ARENA_WIDTH / ZONE_COLS;   // 112.5
export const ZONE_H = ARENA_HEIGHT / ZONE_ROWS;  // 100

// ─────────────────────────────────────────────────────────────────────────────
// Attack sliding-window config
// ─────────────────────────────────────────────────────────────────────────────

export const ATTACK_HISTORY_WINDOW = 16;
export const POSITION_HISTORY_WINDOW = 30;
export const BEHAVIOR_UPDATE_INTERVAL_MS = 1200; // how often Utility AI recalculates

// Kill counts at which a mid-match genome micro-mutation fires (backend)
// and the "insight" popup surfaces what the AI has learned (frontend) —
// shared so both sides fire at exactly the same moments.
export const MICRO_MUTATION_KILL_MILESTONES = [5, 10, 15, 20];

// ─────────────────────────────────────────────────────────────────────────────
// Asad base stats
// ─────────────────────────────────────────────────────────────────────────────

export const ASAD_STATS = {
  maxHp: 100,
  speed: 150,  // px/s
  radius: 13,
  attackCooldowns: {
    melee: 0.6,   // seconds
    range: 0.4,
    magic: 1.2,
  } as Record<AttackType, number>,
  attackDamage: {
    melee: 30,
    range: 18,
    magic: 45,
  } as Record<AttackType, number>,
  attackRange: {
    melee: 80,    // AOE radius
    range: 500,   // projectile range
    magic: 200,   // AOE radius
  } as Record<AttackType, number>,
};

// ─────────────────────────────────────────────────────────────────────────────
// Enemy base stats
// ─────────────────────────────────────────────────────────────────────────────

export interface EnemyBaseStats {
  maxHp: number;
  speed: number;       // px/s
  radius: number;
  attackRate: number;  // attacks/sec
  attackDamage: number;
  attackRange: number; // px (melee-range attackers)
  attackType: AttackType;
  color: string;
}

export const ENEMY_STATS: Record<EnemyType, EnemyBaseStats> = {
  brute: {
    maxHp: 32,
    speed: 72,
    radius: 16,
    attackRate: 0.8,
    attackDamage: 15,
    attackRange: 55,
    attackType: 'melee',
    color: '#ef4444',
  },
  specter: {
    maxHp: 20,
    speed: 112,
    radius: 12,
    attackRate: 1.2,
    attackDamage: 10,
    attackRange: 45,
    attackType: 'magic',
    color: '#a855f7',
  },
  archer: {
    maxHp: 18,
    speed: 80,
    radius: 12,
    attackRate: 1.0,
    attackDamage: 12,
    attackRange: 350,
    attackType: 'range',
    color: '#22c55e',
  },
  // NOTE: type key stays 'tank' for backward-compat with saved genomes
  // (spawnBias_tank, DB rows), but this enemy is now the "Wizard" — a
  // squishy ranged magic caster that keeps its distance and bolts you.
  tank: {
    maxHp: 26,
    speed: 62,
    radius: 15,
    attackRate: 0.7,
    attackDamage: 20,
    attackRange: 300,
    attackType: 'magic',
    color: '#7c3aed',
  },
  wisp: {
    maxHp: 12,
    speed: 155,
    radius: 10,
    attackRate: 2.0,
    attackDamage: 7,
    attackRange: 40,
    attackType: 'magic',
    color: '#06b6d4',
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// Starter genomes (used in seed script)
// ─────────────────────────────────────────────────────────────────────────────

export const STARTER_GENOMES: Array<{ name: string; genome: Genome }> = [
  {
    name: 'Berserker',
    genome: {
      patternSensitivity: 0.3,
      spawnBias_brute: 0.5,
      spawnBias_specter: 0.1,
      spawnBias_archer: 0.1,
      spawnBias_tank: 0.2,
      spawnBias_wisp: 0.1,
      aggressionResponse: 0.9,
      speedAdaptation: 0.8,
      mutationRate: 0.15,
    },
  },
  {
    name: 'Fortress',
    genome: {
      patternSensitivity: 0.7,
      spawnBias_brute: 0.1,
      spawnBias_specter: 0.1,
      spawnBias_archer: 0.1,
      spawnBias_tank: 0.6,
      spawnBias_wisp: 0.1,
      aggressionResponse: 0.3,
      speedAdaptation: 0.3,
      mutationRate: 0.05,
    },
  },
  {
    name: 'Trickster',
    genome: {
      patternSensitivity: 0.8,
      spawnBias_brute: 0.1,
      spawnBias_specter: 0.4,
      spawnBias_archer: 0.1,
      spawnBias_tank: 0.1,
      spawnBias_wisp: 0.3,
      aggressionResponse: 0.6,
      speedAdaptation: 0.9,
      mutationRate: 0.2,
    },
  },
  {
    name: 'Economist',
    genome: {
      patternSensitivity: 0.9,
      spawnBias_brute: 0.15,
      spawnBias_specter: 0.2,
      spawnBias_archer: 0.4,
      spawnBias_tank: 0.1,
      spawnBias_wisp: 0.15,
      aggressionResponse: 0.5,
      speedAdaptation: 0.5,
      mutationRate: 0.08,
    },
  },
  {
    name: 'Balanced',
    genome: {
      patternSensitivity: 0.5,
      spawnBias_brute: 0.2,
      spawnBias_specter: 0.2,
      spawnBias_archer: 0.2,
      spawnBias_tank: 0.2,
      spawnBias_wisp: 0.2,
      aggressionResponse: 0.5,
      speedAdaptation: 0.5,
      mutationRate: 0.1,
    },
  },
];
