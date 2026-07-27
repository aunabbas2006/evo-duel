// ─────────────────────────────────────────────────────────────────────────────
// Core enumerations
// ─────────────────────────────────────────────────────────────────────────────

export type AttackType = 'melee' | 'range' | 'magic';

export type EnemyType = 'brute' | 'specter' | 'archer' | 'tank' | 'wisp';

export type EnemyAIState = 'idle' | 'chase' | 'attack' | 'retreat';

// ─────────────────────────────────────────────────────────────────────────────
// Genome — the AI's evolvable personality
// ─────────────────────────────────────────────────────────────────────────────

export interface Genome {
  /** 0-1: how strongly to counter player's dominant attack */
  patternSensitivity: number;
  /** 0-1: base spawn weight for brute type */
  spawnBias_brute: number;
  /** 0-1: base spawn weight for specter type */
  spawnBias_specter: number;
  /** 0-1: base spawn weight for archer type */
  spawnBias_archer: number;
  /** 0-1: base spawn weight for tank type */
  spawnBias_tank: number;
  /** 0-1: base spawn weight for wisp type */
  spawnBias_wisp: number;
  /** 0-1: how aggressively to respond to passive player */
  aggressionResponse: number;
  /** 0-1: multiplier for enemy movement speed mod */
  speedAdaptation: number;
  /** mutation rate for GA */
  mutationRate: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// Game entities
// ─────────────────────────────────────────────────────────────────────────────

export interface Vec2 {
  x: number;
  y: number;
}

export interface EntityBase {
  id: string;
  position: Vec2;
  hp: number;
  maxHp: number;
  radius: number;
}

export interface AsadSnapshot {
  position: Vec2;
  hp: number;
  maxHp: number;
  facing: Vec2;
  isAlive: boolean;
}

export interface EnemySnapshot {
  id: string;
  type: EnemyType;
  position: Vec2;
  hp: number;
  maxHp: number;
  speed: number;
  attackRate: number;
  aiState: EnemyAIState;
}

// ─────────────────────────────────────────────────────────────────────────────
// AI computed outputs
// ─────────────────────────────────────────────────────────────────────────────

export interface AttackBias {
  melee: number;  // 0-1 fraction of recent attacks
  range: number;
  magic: number;
}

export interface BehaviorWeights {
  speedMod: number;       // multiplier on base enemy speed
  attackRateMod: number;  // multiplier on base attack rate
  aggressionScore: number; // 0-1 raw score
}

export interface SpawnDecision {
  type: EnemyType;
  spawnX: number;
  spawnY: number;
  reason: string; // debug label
}

export interface MovementZone {
  col: number;  // 0-7
  row: number;  // 0-5
}

// ─────────────────────────────────────────────────────────────────────────────
// Socket.io event payloads
// ─────────────────────────────────────────────────────────────────────────────

export interface JoinGamePayload {
  opponentId: string;
  playerName?: string;
  userId?: string; // Optional; if provided, game is linked to this user
}

export interface GameStartedPayload {
  sessionId: string;
  opponentName: string;
  genome: Genome;
  initialEnemies: SpawnDecision[];
  arenaWidth: number;
  arenaHeight: number;
}

export interface PlayerAttackPayload {
  sessionId: string;
  attackType: AttackType;
  position: Vec2;
  facing: Vec2;
  hitEnemyIds: string[];
}

export interface PlayerMovePayload {
  sessionId: string;
  position: Vec2;
  velocity: Vec2;
}

export interface EnemyKilledPayload {
  sessionId: string;
  enemyId: string;
  enemyType: EnemyType;
  killedByAttack: AttackType;
  /** How long this enemy instance survived on the field, in seconds — feeds the survival-based spawn boost. */
  aliveSeconds?: number;
}

export interface EnemySpawnedPayload {
  enemies: SpawnDecision[];
  attackBias: AttackBias;
}

export interface BehaviorUpdatePayload {
  weights: BehaviorWeights;
  attackBias: AttackBias;
}

/** Emitted when a mid-match kill milestone triggers a live genome mutation. */
export interface GenomeMutatedPayload {
  genome: Genome;
}

export interface GameOverPayload {
  sessionId: string;
  playerWon: boolean;
  roundsPlayed: number;
  totalKills: number;
}

export interface GameEndedPayload {
  playerWon: boolean;
  genomeDiff: Partial<Genome>;
  newGeneration: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// Session state (backend-managed)
// ─────────────────────────────────────────────────────────────────────────────

export interface SessionState {
  sessionId: string;
  opponentId: string;
  userId?: string; // Optional; if set, game belongs to this user
  genome: Genome;
  attackHistory: AttackType[];   // sliding window last 30
  positionHistory: MovementZone[]; // sliding window last 30
  killsByType: Record<EnemyType, number>;
  killsByAttack: Record<AttackType, number>;
  /** Cumulative alive-time per enemy type this match — types surviving longer get a spawn boost. */
  survivalByType: Record<EnemyType, { totalSeconds: number; deaths: number }>;
  enemyKillsOnAsad: number;
  totalRounds: number;
  startTime: number;
  recentActions: ActionRecord[];
}

export interface ActionRecord {
  timestamp: number;
  type: 'attack' | 'move';
  detail: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Opponent (DB model mirror)
// ─────────────────────────────────────────────────────────────────────────────

export interface OpponentRecord {
  id: string;
  name: string;
  genome: Genome;
  generation: number;
  totalGames: number;
  /** Player's best kill count against this opponent */
  highScore: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// Admin-editable balance config (health & attack power overrides)
// ─────────────────────────────────────────────────────────────────────────────

export interface AsadStatsOverride {
  maxHp: number;
  attackDamage: Record<AttackType, number>;
}

export interface EnemyStatOverride {
  maxHp: number;
  attackDamage: number;
}

export interface GameConfigPayload {
  /** Display name for the player character (default "Don") */
  playerName: string;
  asad: AsadStatsOverride;
  enemies: Record<EnemyType, EnemyStatOverride>;
}
