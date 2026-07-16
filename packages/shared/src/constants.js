"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.STARTER_GENOMES = exports.ENEMY_STATS = exports.ASAD_STATS = exports.BEHAVIOR_UPDATE_INTERVAL_MS = exports.POSITION_HISTORY_WINDOW = exports.ATTACK_HISTORY_WINDOW = exports.ZONE_H = exports.ZONE_W = exports.ZONE_ROWS = exports.ZONE_COLS = exports.ARENA_HEIGHT = exports.ARENA_WIDTH = void 0;
// ─────────────────────────────────────────────────────────────────────────────
// Arena dimensions
// ─────────────────────────────────────────────────────────────────────────────
exports.ARENA_WIDTH = 900;
exports.ARENA_HEIGHT = 600;
// Zone grid for movement tracking (8 cols × 6 rows)
exports.ZONE_COLS = 8;
exports.ZONE_ROWS = 6;
exports.ZONE_W = exports.ARENA_WIDTH / exports.ZONE_COLS; // 112.5
exports.ZONE_H = exports.ARENA_HEIGHT / exports.ZONE_ROWS; // 100
// ─────────────────────────────────────────────────────────────────────────────
// Attack sliding-window config
// ─────────────────────────────────────────────────────────────────────────────
exports.ATTACK_HISTORY_WINDOW = 30;
exports.POSITION_HISTORY_WINDOW = 30;
exports.BEHAVIOR_UPDATE_INTERVAL_MS = 2000; // how often Utility AI recalculates
// ─────────────────────────────────────────────────────────────────────────────
// Asad base stats
// ─────────────────────────────────────────────────────────────────────────────
exports.ASAD_STATS = {
    maxHp: 100,
    speed: 180, // px/s
    radius: 18,
    attackCooldowns: {
        melee: 0.6, // seconds
        range: 0.4,
        magic: 1.2,
    },
    attackDamage: {
        melee: 30,
        range: 18,
        magic: 45,
    },
    attackRange: {
        melee: 80, // AOE radius
        range: 500, // projectile range
        magic: 200, // AOE radius
    },
};
exports.ENEMY_STATS = {
    brute: {
        maxHp: 80,
        speed: 90,
        radius: 22,
        attackRate: 0.8,
        attackDamage: 15,
        attackRange: 55,
        attackType: 'melee',
        color: '#ef4444',
    },
    specter: {
        maxHp: 50,
        speed: 140,
        radius: 17,
        attackRate: 1.2,
        attackDamage: 10,
        attackRange: 45,
        attackType: 'magic',
        color: '#a855f7',
    },
    archer: {
        maxHp: 45,
        speed: 100,
        radius: 16,
        attackRate: 1.0,
        attackDamage: 12,
        attackRange: 350,
        attackType: 'range',
        color: '#22c55e',
    },
    tank: {
        maxHp: 160,
        speed: 55,
        radius: 28,
        attackRate: 0.4,
        attackDamage: 25,
        attackRange: 60,
        attackType: 'melee',
        color: '#f97316',
    },
    wisp: {
        maxHp: 30,
        speed: 200,
        radius: 13,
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
exports.STARTER_GENOMES = [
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
