"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getDamageMultiplier = getDamageMultiplier;
exports.getResistantTypes = getResistantTypes;
exports.getWeakTypes = getWeakTypes;
exports.getInteractionLabel = getInteractionLabel;
exports.computeDamage = computeDamage;
// ─────────────────────────────────────────────────────────────────────────────
// Damage multiplier matrix
// getDamageMultiplier(attackType, enemyType) → float
//   > 1.0  = player attack is effective (weakness)
//   < 1.0  = player attack is resisted
//   = 1.0  = neutral
// ─────────────────────────────────────────────────────────────────────────────
const DAMAGE_MATRIX = {
    melee: {
        brute: 0.5, // Brute resists melee (thick armor)
        specter: 0.7, // Specter partially resists melee (phasing)
        archer: 1.5, // Archer is weak to melee (close quarters)
        tank: 0.4, // Tank heavily resists melee
        wisp: 1.8, // Wisp is very weak to melee (fragile)
    },
    range: {
        brute: 1.6, // Brute is weak to range (slow, big target)
        specter: 1.4, // Specter is weak to range
        archer: 0.5, // Archer resists range (mirror)
        tank: 1.2, // Tank somewhat weak to range
        wisp: 0.8, // Wisp dodges some range shots
    },
    magic: {
        brute: 1.4, // Brute is weak to magic
        specter: 0.3, // Specter heavily resists magic (ethereal)
        archer: 1.0, // Archer neutral to magic
        tank: 1.6, // Tank is very weak to magic (magic pierces armor)
        wisp: 0.6, // Wisp resists magic (magic affinity)
    },
};
/**
 * Returns the damage multiplier for a given attack vs enemy combo.
 * Base damage × multiplier = final damage.
 */
function getDamageMultiplier(attack, enemy) {
    return DAMAGE_MATRIX[attack][enemy];
}
/**
 * Returns enemy types that RESIST a given attack type (multiplier < 0.7).
 * Used by spawn service to pick counter-types for player's dominant attack.
 */
function getResistantTypes(attack) {
    const row = DAMAGE_MATRIX[attack];
    return Object.keys(row).filter((t) => row[t] < 0.7);
}
/**
 * Returns enemy types that are WEAK to a given attack type (multiplier > 1.3).
 * Used for Markov-based spawn steering (spawn weak types to bait player).
 */
function getWeakTypes(attack) {
    const row = DAMAGE_MATRIX[attack];
    return Object.keys(row).filter((t) => row[t] > 1.3);
}
/**
 * Returns the label describing the attack interaction.
 */
function getInteractionLabel(attack, enemy) {
    const mult = getDamageMultiplier(attack, enemy);
    if (mult >= 1.5)
        return 'Super Effective!';
    if (mult >= 1.2)
        return 'Effective';
    if (mult <= 0.4)
        return 'Ineffective!';
    if (mult <= 0.7)
        return 'Resisted';
    return 'Normal';
}
/**
 * Compute effective damage given base damage, attack type, and enemy type.
 */
function computeDamage(baseDamage, attack, enemy) {
    return Math.round(baseDamage * getDamageMultiplier(attack, enemy));
}
