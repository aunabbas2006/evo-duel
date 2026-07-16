/**
 * In-match popup flavor text — banked per opponent so replaying against a
 * different AI personality actually reads differently, with several
 * variants per situation so repeat playthroughs against the same opponent
 * don't feel like a script on rails.
 */

export type PopupKind = 'intro' | 'evolution' | 'immunity' | 'danger' | 'milestone';

const pick = (arr: string[]): string => arr[Math.floor(Math.random() * arr.length)];

// ─── Match intro (shown once, right when the fight starts) ──────────────────

const INTRO: Record<string, string[]> = {
  Berserker: [
    'Berserker roars and charges the second the gate drops. No plan. Just fury.',
    "It's already sprinting at you. Subtlety was never Berserker's style.",
  ],
  Fortress: [
    'Fortress digs in at the far wall. It will make you come to it.',
    'Wizards take position along the edges. Fortress plays the long game.',
  ],
  Trickster: [
    'Trickster grins from the shadows. It already knows which attack you’ll open with.',
    'Something flickers at the edge of vision. Trickster never fights fair.',
  ],
  Economist: [
    'Economist calculates spawn efficiency before the fight even begins.',
    'Archers line up at maximum range. Economist wastes nothing.',
  ],
  Balanced: [
    'Balanced gives nothing away — equal parts of everything, no tell.',
    'No obvious opening here. Balanced adapts to whatever you throw first.',
  ],
  default: [
    'The AI studies you the moment the gate drops.',
  ],
};

// ─── Kill-count evolution milestones (existing thresholds: 5, 10, 15, 20) ────

const EVOLUTION: Record<string, Record<number, string[]>> = {
  Berserker: {
    5: ['It’s learned your rhythm. Brutes start closing the gap faster.', 'Berserker stops charging blind — it’s reading your dodges now.'],
    10: ['Aggression spikes. +12% speed across the board. It wants this over fast.', 'Berserker mutated for pure velocity. Brace for a faster rush.'],
    15: ['It predicts your footwork 40% better now. Standing still is a death sentence.', 'Berserker anticipates your sidesteps. Change up your movement.'],
    20: ['Maximum aggression. The last five are coming for blood, all at once.', 'Berserker has nothing left to hold back. This is the real fight.'],
  },
  Fortress: {
    5: ['Fortress notes your favorite angle of attack. Wizards reposition.', 'It’s patient — studying, not reacting. That’s worse.'],
    10: ['Defensive genome hardens. Spawns lean even further into ranged casters.', 'Fortress digs in deeper. Frontal assaults just got harder.'],
    15: ['It’s mapped your approach vectors. Wizards pre-aim before you’re even close.', 'Fortress reads your positioning better than you’d like.'],
    20: ['Full siege mode. Every remaining spawn is built to outlast you.', 'Fortress commits everything to holding the line.'],
  },
  Trickster: {
    5: ['It noticed which attack you lean on. Expect a counter-type next.', 'Trickster’s already three moves ahead of your pattern.'],
    10: ['Speed mutation triggered. Specters blink in faster than before.', 'Trickster gets slippery — teleports come quicker now.'],
    15: ['Movement prediction improved 40%. Your dodges are less surprising now.', 'It reads your feet like a book. Stay unpredictable.'],
    20: ['Total chaos mode. Wisps and Specters flood in with no clear pattern.', 'Trickster stops holding back the weird stuff.'],
  },
  Economist: {
    5: ['Spawn efficiency recalculated. It’s optimizing against your habits.', 'Economist logs your attack ratio and adjusts the archer count.'],
    10: ['+12% speed allocated. Efficient doesn’t mean slow.', 'Resources reallocated toward speed. The math favors aggression now.'],
    15: ['Your movement is now a solved variable. Positioning matters more.', 'Economist’s prediction model just got a lot more accurate.'],
    20: ['Maximum resource commitment. No more holding assets in reserve.', 'Every remaining spawn is fully optimized against you specifically.'],
  },
  Balanced: {
    5: ['It’s no longer perfectly even — your habits are tipping the scales.', 'Balanced starts leaning toward whatever’s hurting it most.'],
    10: ['+12% speed genome-wide. Balance doesn’t mean static.', 'A mutation ripples through the whole roster’s speed stat.'],
    15: ['It’s modeling your footwork better than most specialists could.', 'Balanced adapts its read on your movement — 40% sharper.'],
    20: ['All-in. Balanced commits its final five without holding anything back.', 'The training wheels are off. This is Balanced at full tilt.'],
  },
  default: {
    5: ['It sees your habits. Spawns are countering you now.'],
    10: ['Genome mutated — +12% speed. They close in faster.'],
    15: ['It reads your feet. Movement predicted. Stay unpredictable.'],
    20: ['Aggression maxed. The last five are coming for blood.'],
  },
};

// ─── Attack-type immunity (learned resistance) ───────────────────────────────

const IMMUNITY: Record<string, string[]> = {
  Berserker: ['Berserker shrugs off the hit. It’s built a callus for that attack.', 'It stopped flinching from that one a while ago.'],
  Fortress: ['Fortress reinforces against that exact angle. 75% less damage now.', 'The wall adapts. That attack barely dents it anymore.'],
  Trickster: ['Trickster saw that coming a mile off. Resistance locked in.', 'It’s already countering that move before you finish it.'],
  Economist: ['Cost-benefit favors resisting that attack now. 75% mitigation applied.', 'Economist allocated defenses precisely where you keep hitting.'],
  Balanced: ['Balanced tips the scale toward resisting your favorite move.', 'It’s no longer balanced against that attack specifically — it’s hardened.'],
  default: ['Enemies learned your habit — they now resist it 75%. Mix up your attacks!'],
};

// ─── Low HP warning (danger) ─────────────────────────────────────────────────

const DANGER: Record<string, string[]> = {
  Berserker: ['You’re bleeding out and Berserker can smell it. Disengage.', 'Low HP against the most aggressive AI here. Retreat, now.'],
  Fortress: ['Fortress won’t chase you down — use the breathing room to heal.', 'HP critical. Fortress can afford to wait you out; you can’t.'],
  Trickster: ['Danger zone. Trickster loves a cornered, predictable target.', 'HP low — don’t let panic make you predictable right now.'],
  Economist: ['Critical HP. Economist will press the advantage efficiently.', 'You’re the cheapest kill on the field right now. Be careful.'],
  Balanced: ['HP critical against a foe with no glaring weakness. Play safe.', 'Low health. Balanced won’t give you an easy opening.'],
  default: ['HP critical! Find an opening to recover.'],
};

// ─── Near-victory (a few kills from the win threshold) ───────────────────────

const NEAR_VICTORY: Record<string, string[]> = {
  Berserker: ['Five kills from breaking it entirely. Don’t let up.', 'Berserker is almost out of Brutes to throw at you.'],
  Fortress: ['The siege is nearly won. Five more and the wall falls.', 'Fortress is running low on things to hide behind.'],
  Trickster: ['Nearly there — but Trickster saves its best tricks for last.', 'Five kills to go. Expect the unexpected right at the end.'],
  Economist: ['The math is turning in your favor. Five kills from victory.', 'Economist is running a losing model now. Keep pushing.'],
  Balanced: ['So close. Balanced has no late-game trick up its sleeve — just grit.', 'Five kills left. Stay sharp to the finish line.'],
  default: ['Almost there — five kills to go!'],
};

function bank<T>(map: Record<string, T>, opponentName: string): T {
  return map[opponentName] ?? map.default;
}

export function getIntroPopup(opponentName: string): string {
  return pick(bank(INTRO, opponentName));
}

export function getEvolutionPopup(opponentName: string, killCount: number): string | null {
  const forOpponent = bank(EVOLUTION, opponentName);
  const variants = forOpponent[killCount];
  return variants ? pick(variants) : null;
}

export function getImmunityPopup(opponentName: string): string {
  return pick(bank(IMMUNITY, opponentName));
}

export function getDangerPopup(opponentName: string): string {
  return pick(bank(DANGER, opponentName));
}

export function getNearVictoryPopup(opponentName: string): string {
  return pick(bank(NEAR_VICTORY, opponentName));
}
