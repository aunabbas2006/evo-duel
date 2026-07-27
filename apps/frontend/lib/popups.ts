/**
 * In-match popup flavor text.
 *
 * INTRO / DANGER / NEAR_VICTORY are banked per opponent (static flavor,
 * no live game data involved). IMMUNITY / SPEED / SPAWN_RATIO / INSIGHT are
 * flat template pools shared across all opponents — these four report on
 * live AI state (resistance, pace, spawn composition, learned behavior),
 * so the opponent name is interpolated into the message rather than
 * duplicated into five near-identical per-opponent banks.
 */

export type PopupKind = 'intro' | 'insight' | 'immunity' | 'speed' | 'spawn_ratio' | 'danger' | 'milestone';

const pick = (arr: string[]): string => arr[Math.floor(Math.random() * arr.length)];

function fillTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, key) => vars[key] ?? `{${key}}`);
}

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

// ─── Attack-type immunity (learned resistance) — {opponent}, {attack} ───────

const IMMUNITY_TEMPLATES: string[] = [
  '{opponent} has built up a resistance to your {attack} — 75% less damage lands now.',
  "{opponent}'s enemies stopped flinching from {attack}. They saw it coming.",
  'Immunity locked in. {attack} barely scratches {opponent} anymore.',
  '{opponent} studied your {attack} pattern and hardened against it.',
  "That {attack} habit just cost you 75% of its damage. {opponent} adapted.",
  '{opponent} shrugs off {attack} now — it’s learned the tell.',
  'Resistance online: {opponent} cuts {attack} damage by three-quarters.',
  'You leaned on {attack} too long. {opponent} built a callus for it.',
  '{opponent} recalibrated its defenses specifically against {attack}.',
  'The model flagged {attack} as your favorite. {opponent} now resists it hard.',
  '{opponent} isn’t surprised by {attack} anymore. 75% mitigation applied.',
  'Overuse penalty: {opponent} has hardened against {attack}.',
  '{opponent} read the pattern. {attack} damage is down 75% against it.',
  'That {attack} spam just backfired — {opponent} adapted its armor.',
  '{opponent} no longer respects {attack}. It’s seen it too many times.',
  'Immunity shield up: {opponent} shrugs off {attack} like it’s nothing.',
  '{opponent} traced your {attack} rhythm and countered it cold.',
  'Pattern confirmed, defense deployed — {opponent} resists {attack} now.',
  '{opponent} stopped taking full damage from {attack} a while ago.',
  'Your {attack} spam trained {opponent} to resist it. Mix it up.',
  '{opponent} calls your {attack} predictable now — and punishes it less.',
  'The genome shifted: {opponent} is 75% tougher against {attack}.',
  '{opponent} anticipated that {attack}. Barely felt it.',
  'Repetition has a cost — {opponent} now resists {attack} heavily.',
  '{opponent} logged enough {attack} hits to build a real defense.',
  'That {attack} isn’t landing like it used to. {opponent} adapted.',
  '{opponent}’s learned your go-to move. {attack} resistance: 75%.',
  'Enough {attack}. {opponent} has seen the pattern and hardened up.',
  '{opponent} flags {attack} as a known threat — and shrugs it off.',
  'You just handed {opponent} the blueprint. {attack} resisted now.',
  '{opponent} isn’t guessing anymore — {attack} barely dents it.',
  'Overexposure detected: {opponent} resists {attack} by 75%.',
  '{opponent} built a counter for {attack} out of pure repetition.',
  'That’s the last clean {attack} hit you’ll land for a while.',
  '{opponent} caught on. {attack} damage cut to a quarter.',
  'The AI stopped respecting {attack} the moment it became predictable.',
  '{opponent} hardened its stance specifically against {attack}.',
  'Your {attack} habit is now working against you. {opponent} resists it.',
  '{opponent} shrugged that {attack} off without flinching.',
  'Resistance triggered — {attack} just lost most of its bite against {opponent}.',
  '{opponent} has your {attack} figured out. 75% less effective now.',
  'The model noticed the {attack} spam and reacted accordingly.',
  '{opponent} stopped bracing for {attack}. It doesn’t need to anymore.',
  'That much {attack} taught {opponent} exactly how to shrug it off.',
  '{opponent} converted your predictability into a defense.',
  '{attack} used to work. {opponent} adapted — now it barely does.',
  '{opponent} calls that {attack} old news. Immunity’s in.',
  'You trained {opponent} to resist {attack} through sheer repetition.',
  '{opponent} isn’t scared of {attack} anymore. It’s immune to the pattern.',
  'The pattern’s broken your own weapon — {opponent} resists {attack} now.',
];

// ─── Speed change (Utility AI) — {opponent}, {direction}, {percent} ─────────

const SPEED_TEMPLATES: string[] = [
  "{opponent}'s enemies are {direction} — {percent}% shift in pace.",
  '{opponent} just recalibrated. Enemy movement speed is {direction}.',
  'Pace shift detected: {opponent}’s roster is {direction} by {percent}%.',
  '{opponent} read your aggression and adjusted — enemies are {direction}.',
  'The Utility AI just kicked in. {opponent}’s spawns are {direction}.',
  '{opponent}’s enemies are {direction}, {percent}% off baseline speed.',
  'Speed genome active: {opponent} is {direction} in response to you.',
  '{opponent} reacted to your play style — movement speed {direction}.',
  'You changed the tempo. {opponent}’s enemies are {direction} now.',
  '{opponent} recalculated pursuit speed — {direction} by {percent}%.',
  'The AI’s reading your aggression score. Enemies are {direction}.',
  '{opponent}’s pace just shifted — {direction}, {percent}% change.',
  'Behavior update: {opponent}’s roster is {direction} across the board.',
  '{opponent} noticed your rhythm and is {direction} to match.',
  'Speed multiplier updated — {opponent}’s enemies are {direction}.',
  '{opponent} is {direction} its approach speed by {percent}%.',
  'That was enough to trigger a pace shift. {opponent} is {direction}.',
  '{opponent}’s Utility AI just adjusted — everyone’s {direction}.',
  'You’re {percent}% responsible for this — {opponent} is {direction}.',
  '{opponent} recalibrated movement in real time. Now {direction}.',
  'The model’s tracking your tempo. {opponent} is {direction}.',
  '{opponent}’s enemies just shifted gears — {direction}, {percent}%.',
  'Live adjustment: {opponent} is {direction} its whole roster’s speed.',
  '{opponent} reads passive as an opening — right now it’s {direction}.',
  'Your aggression score moved the needle. {opponent} is {direction}.',
  '{opponent}’s pursuit speed just changed — {direction} by {percent}%.',
  'The pace just flipped. {opponent}’s enemies are {direction}.',
  '{opponent} is {direction} its enemies in response to your play.',
  'Speed adaptation triggered — {opponent} is {direction}, {percent}%.',
  '{opponent} clocked your tempo and is {direction} to counter it.',
  'That shift in play style just made {opponent} {direction}.',
  '{opponent}’s enemies are moving differently now — {direction}.',
  'Utility AI recalculated: {opponent} is {direction} by {percent}%.',
  '{opponent} is reading you live. Movement speed {direction}.',
  'You forced a recalibration. {opponent}’s enemies are {direction}.',
  '{opponent}’s pace just adjusted to your aggression — {direction}.',
  'Real-time shift: {opponent} is {direction}, {percent}% off pace.',
  '{opponent} doesn’t stay static — right now it’s {direction}.',
  'The AI’s dialing in your tempo. {opponent} is {direction}.',
  '{opponent}’s enemies just got the memo — {direction} by {percent}%.',
  'Speed genome responding live — {opponent} is {direction}.',
  '{opponent} adjusted on the fly. Enemies are {direction} now.',
  'That’s a real-time reaction — {opponent}’s pace is {direction}.',
  '{opponent}’s Utility AI is {direction} the whole roster’s speed.',
  'You set the tempo, {opponent} followed — {direction}, {percent}%.',
  '{opponent} is {direction} in response to how you’re playing right now.',
  'The model just updated its speed weights. {opponent} is {direction}.',
  '{opponent}’s enemies react to your pace in real time — {direction}.',
  'Aggression detected, response deployed — {opponent} is {direction}.',
  '{opponent} shifted speed live. Right now, it’s {direction} by {percent}%.',
];

// ─── Spawn ratio shift (counter-spawning) — {opponent}, {type}, {percent} ───

const SPAWN_RATIO_TEMPLATES: string[] = [
  '{opponent} is leaning hard into {type} — now {percent}% of spawns.',
  '{type} makes up {percent}% of what {opponent}’s throwing at you.',
  '{opponent} keeps sending {type}. That’s {percent}% of the roster now.',
  'Counter-spawning active: {type} now accounts for {percent}% of enemies.',
  '{opponent} has decided {type} is the answer — {percent}% of spawns.',
  'You’re seeing a lot of {type} lately — {percent}% and climbing.',
  '{opponent}’s spawn bias just shifted hard toward {type}, {percent}%.',
  '{type} is dominating the spawn pool now — {percent}% of {opponent}’s picks.',
  '{opponent} is countering your pattern with {type} — {percent}% share.',
  'The genome favors {type} right now. {percent}% of spawns and rising.',
  '{opponent} keeps reaching for {type} — up to {percent}% of the roster.',
  'Spawn weights shifted: {type} is now {percent}% of what you’re facing.',
  '{opponent} thinks {type} is your weakness. {percent}% of spawns confirm it.',
  '{type} is {opponent}’s answer to your attack pattern — {percent}% share.',
  'You’re facing more {type} than anything else — {percent}% of the field.',
  '{opponent}’s counter-spawn logic is all-in on {type} right now, {percent}%.',
  '{type} spawn rate just spiked to {percent}% under {opponent}.',
  '{opponent} is stacking {type} against you — {percent}% of enemies.',
  'The spawn bias tilted toward {type} — {percent}% and climbing.',
  '{opponent} reads {type} as your counter and keeps sending them, {percent}%.',
  '{type} now makes up {percent}% of {opponent}’s active roster.',
  '{opponent}’s genome is skewing toward {type} — {percent}% share.',
  'That’s {percent}% {type} now. {opponent} isn’t backing off the strategy.',
  '{opponent} committed to {type} as the counter — {percent}% of spawns.',
  'Spawn composition shifted: {type} at {percent}% under {opponent}.',
  '{opponent} keeps reinforcing with {type} — {percent}% share and rising.',
  '{type} is becoming the signature spawn for {opponent} — {percent}%.',
  '{opponent}’s pattern sensitivity is pushing {type} hard, {percent}%.',
  'You’ll be seeing a lot more {type} — {opponent} just bumped it to {percent}%.',
  '{opponent} is betting on {type} to counter you — {percent}% of the field.',
  'The counter-spawn algorithm picked {type} — {percent}% of enemies now.',
  '{type} spawn frequency just crossed {percent}% under {opponent}.',
  '{opponent}’s roster composition is leaning {type}-heavy, {percent}%.',
  'That’s a real shift — {type} now at {percent}% of {opponent}’s spawns.',
  '{opponent} keeps doubling down on {type}. {percent}% share confirmed.',
  'The AI decided {type} is the play — {percent}% of what you’re facing.',
  '{opponent}’s spawn bias for {type} just ratcheted up to {percent}%.',
  '{type} is dominating {opponent}’s spawn queue — {percent}% share.',
  '{opponent} is committing resources to {type} — {percent}% and rising.',
  'You’ve triggered a {type} surge — {percent}% of {opponent}’s spawns.',
  '{opponent}’s counter-strategy is clearly {type} right now, {percent}%.',
  '{type} keeps showing up — {opponent} has it at {percent}% of the roster.',
  '{opponent} is stacking the odds with {type} — {percent}% share.',
  'The spawn pool is skewing {type} under {opponent} — {percent}%.',
  '{opponent} picked its counter: {type}, now {percent}% of spawns.',
  '{type} frequency is climbing fast — {percent}% under {opponent}.',
  '{opponent}’s genome keeps favoring {type} — {percent}% of the field.',
  'That’s {percent}% {type} now — {opponent} isn’t switching it up.',
  '{opponent} is leaning on {type} more than anything else, {percent}%.',
  'The counter-spawn logic locked onto {type} — {percent}% share and holding.',
];

// ─── Behavioral insight (what the model is learning) — {opponent}, {attack}, {percent}

const INSIGHT_TEMPLATES: string[] = [
  '{opponent} has clocked your {attack} habit — {percent}% of your recent hits.',
  'The model’s read on you: {attack} is your go-to, {percent}% of the time.',
  '{opponent} logged it — {attack} accounts for {percent}% of your attacks.',
  'Pattern confirmed: you favor {attack} {percent}% of the time. {opponent} knows.',
  '{opponent}’s Markov chain just updated — {attack} dominance at {percent}%.',
  'The AI’s profile on you: heavy {attack} user, {percent}% share.',
  '{opponent} has a read on your habits — {attack}, {percent}% of recent plays.',
  'That’s {percent}% {attack} now. {opponent} is building a model around it.',
  '{opponent} tracked your last several moves — {attack} leads at {percent}%.',
  'The genome just adjusted based on your {attack} bias — {percent}% share.',
  '{opponent}’s learned enough to predict you — {attack}, {percent}% confidence.',
  'Your attack pattern is no secret anymore — {attack} at {percent}%.',
  '{opponent} is quietly cataloging every move — {attack} leads, {percent}%.',
  'The model flags {attack} as your dominant choice — {percent}% of hits.',
  '{opponent} sees the pattern clearly now: {attack}, {percent}% of the time.',
  'That’s enough data — {opponent} has {attack} pegged at {percent}%.',
  '{opponent}’s prediction engine locked onto {attack} — {percent}% share.',
  'The AI is learning fast. {attack} dominance: {percent}% and tracked.',
  '{opponent} knows your habits better than you’d like — {attack}, {percent}%.',
  'Every {attack} you land teaches {opponent} more. Currently {percent}%.',
  '{opponent}’s attack-bias model updated — {attack} sits at {percent}%.',
  'The pattern’s clear from here: {attack}, {percent}% of your recent moves.',
  '{opponent} is mapping your tendencies live — {attack} leads at {percent}%.',
  'That much {attack} builds a profile. {opponent} has it at {percent}%.',
  '{opponent}’s reading your rhythm — {attack} confirmed at {percent}% share.',
  'The model’s confidence in predicting your {attack} just hit {percent}%.',
  '{opponent} has learned your tell — {attack}, {percent}% of the time.',
  'Your habits are data now. {opponent} logs {attack} at {percent}%.',
  '{opponent}’s genome is adapting to what it’s learned — {attack}, {percent}%.',
  'The AI doesn’t guess anymore — {attack} is tracked at {percent}%.',
  '{opponent} has a working theory on you: {attack}-heavy, {percent}% share.',
  'That’s a strong signal — {opponent} clocks {attack} at {percent}%.',
  '{opponent}’s prediction model just got sharper on {attack} — {percent}%.',
  'The pattern recognition is paying off — {attack} at {percent}% for {opponent}.',
  '{opponent} is quietly learning your next move — {attack}, {percent}% likely.',
  'Behavioral read updated: {attack} dominance sits at {percent}% under {opponent}.',
  '{opponent} has enough history now — {attack} confirmed at {percent}%.',
  'The model’s profile on you keeps sharpening — {attack}, {percent}%.',
  '{opponent} knows what’s coming more often than not — {attack} at {percent}%.',
  'That’s your tell, and {opponent} caught it — {attack}, {percent}% share.',
  '{opponent}’s learning curve just leveled up — {attack} tracked at {percent}%.',
  'The AI’s confidence in your {attack} habit just hit {percent}%.',
  '{opponent} has been watching closely — {attack} leads at {percent}%.',
  'Every fight teaches {opponent} more about you — {attack}, {percent}% now.',
  '{opponent}’s data on your {attack} usage just crossed {percent}%.',
  'The pattern’s locked in — {opponent} reads {attack} at {percent}% confidence.',
  '{opponent} is starting to predict you — {attack}, {percent}% of your moves.',
  'That’s enough repetition to profile you — {attack} at {percent}% for {opponent}.',
  '{opponent}’s model just sharpened its read on {attack} — {percent}% share.',
  'The AI’s learning who you are as a fighter — {attack} dominant, {percent}%.',
];

function bank<T>(map: Record<string, T>, opponentName: string): T {
  return map[opponentName] ?? map.default;
}

export function getIntroPopup(opponentName: string): string {
  return pick(bank(INTRO, opponentName));
}

export function getDangerPopup(opponentName: string): string {
  return pick(bank(DANGER, opponentName));
}

export function getNearVictoryPopup(opponentName: string): string {
  return pick(bank(NEAR_VICTORY, opponentName));
}

export function getImmunityMessage(opponentName: string, attackLabel: string): string {
  return fillTemplate(pick(IMMUNITY_TEMPLATES), { opponent: opponentName, attack: attackLabel });
}

export function getSpeedMessage(
  opponentName: string,
  direction: 'speeding up' | 'slowing down',
  percent: number
): string {
  return fillTemplate(pick(SPEED_TEMPLATES), {
    opponent: opponentName,
    direction,
    percent: String(percent),
  });
}

export function getSpawnRatioMessage(opponentName: string, typeLabel: string, percent: number): string {
  return fillTemplate(pick(SPAWN_RATIO_TEMPLATES), {
    opponent: opponentName,
    type: typeLabel,
    percent: String(percent),
  });
}

export function getInsightMessage(opponentName: string, attackLabel: string, percent: number): string {
  return fillTemplate(pick(INSIGHT_TEMPLATES), {
    opponent: opponentName,
    attack: attackLabel,
    percent: String(percent),
  });
}
