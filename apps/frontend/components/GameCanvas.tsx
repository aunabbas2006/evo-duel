'use client';

import {
  useRef,
  useEffect,
  useCallback,
  forwardRef,
  useImperativeHandle,
} from 'react';
import {
  AttackType,
  EnemyType,
  BehaviorWeights,
  AttackBias,
  AsadStatsOverride,
  EnemyStatOverride,
  SpawnDecision,
  Vec2,
  ARENA_WIDTH,
  ARENA_HEIGHT,
  ASAD_STATS,
  ENEMY_STATS,
  OBSTACLES,
  Obstacle,
  regenerateObstacles,
} from '@evo-duel/shared';
import {
  computeDamage,
  circleHitsObstacle,
  collidesWithAnyObstacle,
  resolveObstacleCollision,
} from '@evo-duel/shared';

// ─────────────────────────────────────────────────────────────────────────────
// Entity types (canvas-internal)
// ─────────────────────────────────────────────────────────────────────────────

interface AsadState {
  x: number; y: number;
  vx: number; vy: number;
  hp: number; maxHp: number;
  radius: number;
  facingX: number; facingY: number;
  cooldowns: Record<AttackType, number>;
  lastAttack: AttackType | null;
  attackFlash: number; // seconds remaining for visual flash
  invincible: number;  // seconds of i-frames
  speed: number;
}

interface EnemyState {
  id: string;
  type: EnemyType;
  x: number; y: number;
  hp: number; maxHp: number;
  speed: number;
  attackRate: number;
  attackCooldown: number;
  damage: number;
  attackRange: number;
  radius: number;
  attackType: AttackType;
  color: string;
  hitFlash: number;
  state: 'chase' | 'attack' | 'idle';
  label: string;
  /** Specter: cooldown before it can teleport/dodge again */
  teleportCooldown: number;
  /** Wisp: true once it has split into a trio (prevents re-splitting) */
  hasSplit: boolean;
  /** Wisp: seconds remaining resting after a split (idle, no move/attack) */
  restTimer: number;
  /** Date.now() at spawn — used to report how long this instance survived on death */
  spawnedAt: number;
}

interface Projectile {
  id: string;
  x: number; y: number;
  vx: number; vy: number;
  type: AttackType;
  damage: number;
  radius: number;
  isPlayer: boolean;
  life: number;
  ownerId?: string;
  ownerType?: EnemyType;
  glow: string;
  color: string;
}

interface Potion {
  id: string;
  x: number;
  y: number;
  heal: number;
  /** Age in seconds, used for bobbing animation */
  age: number;
}

interface Particle {
  x: number; y: number;
  vx: number; vy: number;
  life: number;
  maxLife: number;
  color: string;
  radius: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────────────────────

const ATTACK_COLORS: Record<AttackType, string> = {
  melee: '#ff4444',
  range: '#22dd55',
  magic: '#00d9ff',
};

const ATTACK_GLOWS: Record<AttackType, string> = {
  melee: 'rgba(255,68,68,0.8)',
  range: 'rgba(34,221,85,0.8)',
  magic: 'rgba(0,217,255,0.8)',
};

const ENEMY_LABELS: Record<EnemyType, string> = {
  brute: 'B',
  specter: 'S',
  archer: 'A',
  tank: 'Z', // Wizard
  wisp: 'W',
};

// Specter teleport-dodge tuning
const SPECTER_DODGE_COOLDOWN = 1.2;   // seconds between dodges
const SPECTER_DODGE_CHANCE = 0.85;    // chance to actually blink when threatened
const SPECTER_DODGE_RANGE = 90;       // px — incoming threat must be this close to trigger
const SPECTER_DODGE_DISTANCE = 130;   // px — how far it blinks away

// Wisp split-and-rest tuning
const WISP_SPLIT_DISTANCE = 45; // px from Asad that triggers the split
const WISP_REST_DURATION = 3;   // seconds all 3 wisps rest after splitting

// Hard cap on simultaneous enemies on the map (matches backend SpawnService)
const MAX_ENEMIES_ON_MAP = 6;

// Learned obstacle avoidance: an obstacle enemies keep getting stuck on
// (cumulative time, deduped per-frame across all enemies) becomes
// "hazardous" — future spawns and chase pathing give it a wider berth.
const OBSTACLE_STUCK_THRESHOLD_SEC = 1.2;
const OBSTACLE_HAZARD_MARGIN = 25; // px of extra clearance around a hazardous obstacle

// Immunity: enemies learn the player's most-used attack type and gain a
// flat damage reduction against it. Requires a minimum sample of attacks
// and a clear lead over the other two types, so it doesn't fire off the
// default equal-split bias at the start of a match.
const IMMUNITY_MIN_ATTACKS = 4;
const IMMUNITY_THRESHOLD = 0.36;
const IMMUNITY_DAMAGE_MULT = 0.25; // 75% reduction

const PROJECTILE_SPEEDS: Record<AttackType, number> = {
  melee: 0,   // instant
  range: 520,
  magic: 250,
};

const PROJECTILE_LIFETIMES: Record<AttackType, number> = {
  melee: 0,
  range: 1.5,
  magic: 1.8,
};

const ASAD_COLOR = '#ff6b35';
const ASAD_GLOW  = 'rgba(255,107,53,0.7)';
let projCounter = 0;

// Health potions
const POTION_SPAWN_INTERVAL = 12; // seconds between spawns
const POTION_MAX_ON_FIELD = 3;
const POTION_HEAL = 25;
const POTION_RADIUS = 12;

// Decorative scenery inside the arena (visual only — no collision)
const ARENA_DECOR: Array<{ x: number; y: number; size: number; kind: 'bush' | 'grass' }> = [
  { x: 90,   y: 90,  size: 14, kind: 'bush' },
  { x: 1110, y: 80,  size: 12, kind: 'bush' },
  { x: 70,   y: 720, size: 13, kind: 'bush' },
  { x: 1130, y: 730, size: 15, kind: 'bush' },
  { x: 350,  y: 60,  size: 9,  kind: 'grass' },
  { x: 860,  y: 70,  size: 9,  kind: 'grass' },
  { x: 160,  y: 400, size: 10, kind: 'grass' },
  { x: 1050, y: 380, size: 10, kind: 'grass' },
  { x: 480,  y: 750, size: 9,  kind: 'grass' },
  { x: 760,  y: 740, size: 9,  kind: 'grass' },
  { x: 300,  y: 300, size: 8,  kind: 'grass' },
  { x: 920,  y: 550, size: 8,  kind: 'grass' },
];

// ─────────────────────────────────────────────────────────────────────────────
// Props
// ─────────────────────────────────────────────────────────────────────────────

export interface GameCanvasRef {
  triggerAttack: (type: AttackType) => void;
}

interface GameCanvasProps {
  /** next/dynamic strips forwarded refs, so the imperative handle is exposed via this prop */
  handleRef?: React.MutableRefObject<GameCanvasRef | null>;
  behaviorWeights: BehaviorWeights;
  attackBias: AttackBias;
  pendingSpawns: SpawnDecision[];
  onSpawnsConsumed: () => void;
  onAttack: (type: AttackType, pos: Vec2, facing: Vec2, hitIds: string[]) => void;
  onMove: (pos: Vec2, vel: Vec2) => void;
  onEnemyKilled: (id: string, type: EnemyType, by: AttackType, enemyCount?: number, playerPos?: { x: number; y: number }, aliveSeconds?: number) => void;
  onGameOver: (won: boolean) => void;
  onImmunityChange?: (type: AttackType | null) => void;
  onHpChange?: (hp: number, maxHp: number) => void;
  active: boolean;
  /** Display name drawn above the player character (admin-editable, default "DON") */
  playerName?: string;
  /** Admin-editable HP/attack overrides for the player character */
  asadStatsOverride?: AsadStatsOverride;
  /** Admin-editable HP/attack overrides per enemy spawn type */
  enemyStatsOverride?: Record<EnemyType, EnemyStatOverride>;
}

// ─────────────────────────────────────────────────────────────────────────────
// GameCanvas Component
// ─────────────────────────────────────────────────────────────────────────────

const GameCanvas = forwardRef<GameCanvasRef, GameCanvasProps>(
  (
    {
      handleRef,
      behaviorWeights,
      attackBias,
      pendingSpawns,
      onSpawnsConsumed,
      onAttack,
      onMove,
      onEnemyKilled,
      onGameOver,
      onImmunityChange,
      onHpChange,
      active,
      playerName,
      asadStatsOverride,
      enemyStatsOverride,
    },
    ref
  ) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const rafRef = useRef<number>(0);
    const lastTimeRef = useRef<number>(0);

    // Mutable game state (no re-renders in the loop)
    const asadRef = useRef<AsadState>({
      x: ARENA_WIDTH / 2,
      y: ARENA_HEIGHT / 2,
      vx: 0, vy: 0,
      hp: ASAD_STATS.maxHp,
      maxHp: ASAD_STATS.maxHp,
      radius: ASAD_STATS.radius,
      facingX: 0, facingY: 1, // start facing down
      cooldowns: { melee: 0, range: 0, magic: 0 },
      lastAttack: null,
      attackFlash: 0,
      invincible: 0,
      speed: ASAD_STATS.speed,
    });

    const enemiesRef = useRef<EnemyState[]>([]);
    const projectilesRef = useRef<Projectile[]>([]);
    const potionsRef = useRef<Potion[]>([]);
    const potionTimerRef = useRef(POTION_SPAWN_INTERVAL);
    const particlesRef = useRef<Particle[]>([]);
    const keysRef = useRef<Set<string>>(new Set());
    
    // Track last pressed move key to support 100% cardinal movement
    const lastMoveKeyRef = useRef<string | null>(null);
    
    const behaviorRef = useRef<BehaviorWeights>(behaviorWeights);
    const attackBiasRef = useRef<AttackBias>(attackBias);
    const immuneTypeRef = useRef<AttackType | null>(null);
    const asadStatsOverrideRef = useRef<AsadStatsOverride | undefined>(asadStatsOverride);
    const enemyStatsOverrideRef = useRef<Record<EnemyType, EnemyStatOverride> | undefined>(enemyStatsOverride);
    const playerNameRef = useRef<string | undefined>(playerName);
    const gameOverFiredRef = useRef(false);
    const lastReportedHpRef = useRef<number | null>(null);
    const killsRef = useRef(0);
    const roundsRef = useRef(0);
    const lastMoveEmitRef = useRef(0);
    const lastAttackTypeRef = useRef<AttackType | null>(null);
    const activeRef = useRef(active);

    // Learned obstacle avoidance (per-session — reset whenever obstacles regenerate)
    const obstacleStuckTimeRef = useRef<Map<string, number>>(new Map());
    const hazardousObstaclesRef = useRef<Set<string>>(new Set());

    // ── Fresh obstacle layout every match ───────────────────────────────────
    // Must run before any effect that reads OBSTACLES — the "consume pending
    // spawns" effect below calls spawnEnemy() (which resolves against
    // obstacles), and the game-loop effect renders them. Declaring this
    // effect first guarantees it runs first on mount (new game, "Play
    // Again" reload, or navigating to a new opponent all remount this
    // component). Old stuck-time/hazard data is meaningless once the
    // obstacle ids it was keyed against no longer exist, so clear it here.
    useEffect(() => {
      regenerateObstacles();
      obstacleStuckTimeRef.current.clear();
      hazardousObstaclesRef.current.clear();
    }, []);

    // ── Sync refs with props ────────────────────────────────────────────────
    useEffect(() => { behaviorRef.current = behaviorWeights; }, [behaviorWeights]);
    useEffect(() => { attackBiasRef.current = attackBias; }, [attackBias]);
    useEffect(() => { enemyStatsOverrideRef.current = enemyStatsOverride; }, [enemyStatsOverride]);
    useEffect(() => { playerNameRef.current = playerName; }, [playerName]);
    // Admin HP override: apply to the live Asad state (reset HP to the new max)
    useEffect(() => {
      asadStatsOverrideRef.current = asadStatsOverride;
      if (asadStatsOverride) {
        const asad = asadRef.current;
        asad.maxHp = asadStatsOverride.maxHp;
        asad.hp = asadStatsOverride.maxHp;
      }
    }, [asadStatsOverride]);
    useEffect(() => { activeRef.current = active; }, [active]);

    // ── Consume pending spawns ──────────────────────────────────────────────
    useEffect(() => {
      if (pendingSpawns.length === 0) return;
      for (const spawn of pendingSpawns) {
        spawnEnemy(spawn);
      }
      onSpawnsConsumed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [pendingSpawns]);

    // ── Keyboard listeners ──────────────────────────────────────────────────
    useEffect(() => {
      const onKeyDown = (e: KeyboardEvent) => {
        const key = e.key.toLowerCase();
        keysRef.current.add(key);
        
        // Track directional keys for movement
        if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
          lastMoveKeyRef.current = key;
        }
        
        // Attack shortcuts: J, K, L
        if (key === 'j') doAttack('melee');
        if (key === 'k') doAttack('range');
        if (key === 'l') doAttack('magic');
      };
      
      const onKeyUp = (e: KeyboardEvent) => {
        const key = e.key.toLowerCase();
        keysRef.current.delete(key);
        
        if (lastMoveKeyRef.current === key) {
          // Find another currently pressed move key to take over direction
          const pressed = Array.from(keysRef.current).filter(k =>
            ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)
          );
          lastMoveKeyRef.current = pressed.length > 0 ? pressed[pressed.length - 1] : null;
        }
      };
      
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      return () => {
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
      };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // ── Expose imperative handle ────────────────────────────────────────────
    useImperativeHandle(ref, () => ({
      triggerAttack: (type: AttackType) => doAttack(type),
    }));

    // ── Helper: spawn enemy ─────────────────────────────────────────────────
    const spawnEnemy = useCallback((decision: SpawnDecision) => {
      // Defensive cap — the server already targets MAX_ENEMIES_ON_MAP, but
      // never let the visible map exceed it regardless of spawn source.
      if (enemiesRef.current.length >= MAX_ENEMIES_ON_MAP) return;
      const base = ENEMY_STATS[decision.type];
      const override = enemyStatsOverrideRef.current?.[decision.type];
      const maxHp = override?.maxHp ?? base.maxHp;
      const damage = override?.attackDamage ?? base.attackDamage;
      const id = `enemy-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      // Nudge spawn out of trees/rocks if the server picked a blocked spot,
      // and give hazardous obstacles (enemies keep getting stuck there)
      // extra clearance so new spawns don't land in the same trap.
      const spawnPos = resolveSpawnPositionWithHazards(decision.spawnX, decision.spawnY, base.radius);
      enemiesRef.current.push({
        id,
        type: decision.type,
        x: spawnPos.x,
        y: spawnPos.y,
        hp: maxHp,
        maxHp: maxHp,
        speed: base.speed,
        attackRate: base.attackRate,
        attackCooldown: 1,
        damage: damage,
        attackRange: base.attackRange,
        radius: base.radius,
        attackType: base.attackType,
        color: base.color,
        hitFlash: 0,
        state: 'chase',
        label: ENEMY_LABELS[decision.type],
        teleportCooldown: 0,
        hasSplit: false,
        restTimer: 0,
        spawnedAt: Date.now(),
      });
    }, []);

    // ── Helper: trigger attack ──────────────────────────────────────────────
    const doAttack = useCallback((type: AttackType) => {
      if (!activeRef.current) return;
      const asad = asadRef.current;
      if (asad.cooldowns[type] > 0) return;

      asad.cooldowns[type] = ASAD_STATS.attackCooldowns[type];
      asad.lastAttack = type;
      asad.attackFlash = 0.3;
      lastAttackTypeRef.current = type;
      roundsRef.current++;

      const hitIds: string[] = [];
      const getAsadDamage = (t: AttackType) =>
        asadStatsOverrideRef.current?.attackDamage[t] ?? ASAD_STATS.attackDamage[t];

      if (type === 'melee') {
        // AOE around Asad
        const range = ASAD_STATS.attackRange.melee;
        for (const enemy of enemiesRef.current) {
          const dx = enemy.x - asad.x;
          const dy = enemy.y - asad.y;
          if (Math.sqrt(dx * dx + dy * dy) <= range) {
            let dmg = computeDamage(getAsadDamage('melee'), type, enemy.type);
            if (immuneTypeRef.current === type) dmg = Math.round(dmg * IMMUNITY_DAMAGE_MULT);
            enemy.hp -= dmg;
            enemy.hitFlash = 0.2;
            hitIds.push(enemy.id);
            spawnDamageParticles(enemy.x, enemy.y, ATTACK_COLORS.melee, 8);
          }
        }
        // Melee flash ring
        particlesRef.current.push({
          x: asad.x, y: asad.y,
          vx: 0, vy: 0,
          life: 0.25, maxLife: 0.25,
          color: ATTACK_COLORS.melee,
          radius: range,
        });
      } else {
        // Spawn projectile in facing direction (cardinal only)
        const speed = PROJECTILE_SPEEDS[type];
        const dx = asad.facingX;
        const dy = asad.facingY;

        projectilesRef.current.push({
          id: `proj-${projCounter++}`,
          x: asad.x + dx * asad.radius,
          y: asad.y + dy * asad.radius,
          vx: dx * speed,
          vy: dy * speed,
          type,
          damage: getAsadDamage(type),
          radius: type === 'magic' ? 14 : 8,
          isPlayer: true,
          life: PROJECTILE_LIFETIMES[type],
          glow: ATTACK_GLOWS[type],
          color: ATTACK_COLORS[type],
        });
      }

      onAttack(type, { x: asad.x, y: asad.y }, { x: asad.facingX, y: asad.facingY }, hitIds);
    }, [onAttack]);

    // next/dynamic does not forward refs, so also expose the handle via prop
    useEffect(() => {
      if (!handleRef) return;
      handleRef.current = { triggerAttack: (type: AttackType) => doAttack(type) };
      return () => { handleRef.current = null; };
    }, [handleRef, doAttack]);

    // ── Helper: damage particles ────────────────────────────────────────────
    const spawnDamageParticles = (x: number, y: number, color: string, count: number) => {
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 60 + Math.random() * 120;
        particlesRef.current.push({
          x, y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0.4 + Math.random() * 0.3,
          maxLife: 0.7,
          color,
          radius: 2 + Math.random() * 3,
        });
      }
    };

    // ── Learned obstacle avoidance helpers ──────────────────────────────────

    /** Which obstacle (if any) a circle at (x,y) is actually colliding with. */
    const findBlockingObstacle = (x: number, y: number, radius: number): Obstacle | null => {
      for (const ob of OBSTACLES) {
        if (circleHitsObstacle(x, y, radius, ob)) return ob;
      }
      return null;
    };

    /**
     * Same as collidesWithAnyObstacle, but obstacles enemies keep getting
     * stuck on (hazardousObstaclesRef) get extra clearance so future
     * pathing routes around them earlier instead of repeatedly bumping in.
     */
    const isBlockedConsideringHazards = (x: number, y: number, radius: number): boolean => {
      for (const ob of OBSTACLES) {
        const effectiveRadius = hazardousObstaclesRef.current.has(ob.id)
          ? ob.radius + OBSTACLE_HAZARD_MARGIN
          : ob.radius;
        if (circleHitsObstacle(x, y, radius, { ...ob, radius: effectiveRadius })) return true;
      }
      return false;
    };

    /**
     * Spawn-point resolution that additionally pushes clear of hazardous
     * obstacles with extra margin, before delegating to the shared
     * resolveObstacleCollision for the normal-obstacle + arena-bounds pass.
     */
    const resolveSpawnPositionWithHazards = (x: number, y: number, radius: number): Vec2 => {
      let px = x;
      let py = y;
      for (const ob of OBSTACLES) {
        if (!hazardousObstaclesRef.current.has(ob.id)) continue;
        const dx = px - ob.x;
        const dy = py - ob.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const minDist = radius + ob.radius + OBSTACLE_HAZARD_MARGIN;
        if (dist < minDist) {
          if (dist === 0) {
            py = ob.y - minDist;
          } else {
            px = ob.x + (dx / dist) * minDist;
            py = ob.y + (dy / dist) * minDist;
          }
        }
      }
      return resolveObstacleCollision(px, py, radius);
    };

    // ── Game loop ───────────────────────────────────────────────────────────
    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d')!;

      const loop = (timestamp: number) => {
        if (!activeRef.current) {
          rafRef.current = requestAnimationFrame(loop);
          return;
        }

        const dt = Math.min((timestamp - lastTimeRef.current) / 1000, 0.05);
        lastTimeRef.current = timestamp;

        update(dt);
        render(ctx);

        rafRef.current = requestAnimationFrame(loop);
      };

      lastTimeRef.current = performance.now();
      rafRef.current = requestAnimationFrame(loop);

      return () => cancelAnimationFrame(rafRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // ── Update ──────────────────────────────────────────────────────────────
    const update = (dt: number) => {
      const asad = asadRef.current;
      const weights = behaviorRef.current;

      // ── Immunity: recompute the enemies' learned attack-type shield ──────
      const nextImmuneType = computeImmuneType(attackBiasRef.current, roundsRef.current);
      if (nextImmuneType !== immuneTypeRef.current) {
        immuneTypeRef.current = nextImmuneType;
        onImmunityChange?.(nextImmuneType);
      }

      // ── Asad movement (100% Cardinal directions - No diagonals) ──────────
      let mx = 0, my = 0;
      const lastKey = lastMoveKeyRef.current;
      if (lastKey) {
        if (lastKey === 'w' || lastKey === 'arrowup') my = -1;
        else if (lastKey === 's' || lastKey === 'arrowdown') my = 1;
        else if (lastKey === 'a' || lastKey === 'arrowleft') mx = -1;
        else if (lastKey === 'd' || lastKey === 'arrowright') mx = 1;
      }

      if (mx !== 0 || my !== 0) {
        asad.facingX = mx;
        asad.facingY = my;
      }

      const speed = asad.speed;
      const nextX = Math.max(asad.radius, Math.min(ARENA_WIDTH - asad.radius, asad.x + mx * speed * dt));
      const nextY = Math.max(asad.radius, Math.min(ARENA_HEIGHT - asad.radius, asad.y + my * speed * dt));
      // Obstacles block movement (slide along them via push-out)
      const resolved = resolveObstacleCollision(nextX, nextY, asad.radius);
      asad.x = resolved.x;
      asad.y = resolved.y;

      // Emit move (throttled to 100ms)
      const now = Date.now();
      if (now - lastMoveEmitRef.current > 100 && (mx !== 0 || my !== 0)) {
        onMove({ x: asad.x, y: asad.y }, { x: mx * speed, y: my * speed });
        lastMoveEmitRef.current = now;
      }

      // ── Cooldowns ────────────────────────────────────────────────────────
      for (const t of ['melee', 'range', 'magic'] as AttackType[]) {
        asad.cooldowns[t] = Math.max(0, asad.cooldowns[t] - dt);
      }
      asad.attackFlash = Math.max(0, asad.attackFlash - dt);
      asad.invincible = Math.max(0, asad.invincible - dt);

      // ── Enemies ──────────────────────────────────────────────────────────
      const killedEnemies: EnemyState[] = [];
      // Obstacles blocking at least one enemy this frame — deduped here so
      // 3 enemies stuck on the same obstacle in one frame accumulate dt
      // once, not 3x (would otherwise cross the hazard threshold 3x too fast).
      const stuckObstaclesThisFrame = new Set<string>();

      for (const enemy of enemiesRef.current) {
        const dx = asad.x - enemy.x;
        const dy = asad.y - enemy.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const effectiveSpeed = enemy.speed * weights.speedMod;
        const effectiveAttackRate = enemy.attackRate * weights.attackRateMod;

        enemy.teleportCooldown = Math.max(0, enemy.teleportCooldown - dt);

        // ── Wisp: rest after splitting ────────────────────────────────────
        let skipMovement = false;
        if (enemy.type === 'wisp' && enemy.restTimer > 0) {
          enemy.restTimer -= dt;
          enemy.state = 'idle';
          skipMovement = true;
        }

        // ── Wisp: split into a trio when it gets close enough ─────────────
        if (enemy.type === 'wisp' && !enemy.hasSplit && enemy.restTimer <= 0 &&
            dist <= WISP_SPLIT_DISTANCE + enemy.radius + asad.radius) {
          enemy.hasSplit = true;
          enemy.restTimer = WISP_REST_DURATION;
          enemy.state = 'idle';
          spawnDamageParticles(enemy.x, enemy.y, enemy.color, 16);

          // Wisps always split into a full trio (itself + 2 clones) —
          // MAX_ENEMIES_ON_MAP is a spawn-throttling cap for new spawns,
          // not a rule that should partially block an in-progress split.
          const cloneCount = 2;
          for (let c = 0; c < cloneCount; c++) {
            const angle = Math.random() * Math.PI * 2;
            const offset = 22 + Math.random() * 16;
            const spot = resolveObstacleCollision(
              enemy.x + Math.cos(angle) * offset,
              enemy.y + Math.sin(angle) * offset,
              enemy.radius
            );
            enemiesRef.current.push({
              ...enemy,
              id: `wisp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              x: spot.x,
              y: spot.y,
              hasSplit: true,
              restTimer: WISP_REST_DURATION,
              state: 'idle',
              teleportCooldown: 0,
              spawnedAt: Date.now(), // new instance born at the split, not the original wisp's spawn time
            });
          }
          skipMovement = true;
        }

        // ── Specter: teleport-dodge when a threat gets close ──────────────
        if (enemy.type === 'specter' && enemy.teleportCooldown <= 0 && !skipMovement) {
          const meleeThreat =
            asad.attackFlash > 0 && asad.lastAttack === 'melee' &&
            dist <= ASAD_STATS.attackRange.melee + enemy.radius + 20;

          let projectileThreat = false;
          for (const p of projectilesRef.current) {
            if (!p.isPlayer) continue;
            const pdx = enemy.x - p.x;
            const pdy = enemy.y - p.y;
            if (Math.sqrt(pdx * pdx + pdy * pdy) <= SPECTER_DODGE_RANGE) {
              projectileThreat = true;
              break;
            }
          }

          if ((meleeThreat || projectileThreat) && Math.random() < SPECTER_DODGE_CHANCE) {
            const angle = Math.random() * Math.PI * 2;
            const landing = resolveObstacleCollision(
              enemy.x + Math.cos(angle) * SPECTER_DODGE_DISTANCE,
              enemy.y + Math.sin(angle) * SPECTER_DODGE_DISTANCE,
              enemy.radius
            );
            spawnDamageParticles(enemy.x, enemy.y, '#8b5cf6', 8);
            enemy.x = landing.x;
            enemy.y = landing.y;
            spawnDamageParticles(enemy.x, enemy.y, '#8b5cf6', 8);
            enemy.teleportCooldown = SPECTER_DODGE_COOLDOWN;
            skipMovement = true;
          }
        }

        if (skipMovement) {
          enemy.attackCooldown = Math.max(0, enemy.attackCooldown - dt);
          enemy.hitFlash = Math.max(0, enemy.hitFlash - dt);
          if (enemy.hp <= 0) killedEnemies.push(enemy);
          continue;
        }

        if (dist > enemy.attackRange + enemy.radius) {
          // Chase (Enforce pure cardinal movement only - No diagonal floating)
          enemy.state = 'chase';
          const step = effectiveSpeed * dt;
          const preferX = Math.abs(dx) > Math.abs(dy);
          const tryX = preferX ? Math.sign(dx) * step : 0;
          const tryY = preferX ? 0 : Math.sign(dy) * step;
          let moved = false;

          if (!isBlockedConsideringHazards(enemy.x + tryX, enemy.y + tryY, enemy.radius)) {
            enemy.x += tryX;
            enemy.y += tryY;
            moved = true;
          } else {
            // Blocked: try the other cardinal axis to path around the obstacle
            const altX = preferX ? 0 : Math.sign(dx) * step;
            const altY = preferX ? Math.sign(dy) * step : 0;
            if ((altX !== 0 || altY !== 0) &&
                !isBlockedConsideringHazards(enemy.x + altX, enemy.y + altY, enemy.radius)) {
              enemy.x += altX;
              enemy.y += altY;
              moved = true;
            }
          }

          // Neither axis moved it — genuinely stuck against an obstacle this
          // frame. Track which one so it can be learned as hazardous.
          if (!moved) {
            const blocker = findBlockingObstacle(enemy.x + tryX, enemy.y + tryY, enemy.radius);
            if (blocker) stuckObstaclesThisFrame.add(blocker.id);
          }

          // Specter blinks toward Asad while closing distance (faster approach)
          if (enemy.type === 'specter' && enemy.teleportCooldown <= 0 && Math.random() < 0.004) {
            const jumpX = Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) * 80 : 0;
            const jumpY = Math.abs(dx) > Math.abs(dy) ? 0 : Math.sign(dy) * 80;
            const landing = resolveObstacleCollision(enemy.x + jumpX, enemy.y + jumpY, enemy.radius);
            enemy.x = landing.x;
            enemy.y = landing.y;
            enemy.teleportCooldown = SPECTER_DODGE_COOLDOWN * 0.5;
          }
        } else {
          // Attack
          enemy.state = 'attack';
          if (enemy.attackCooldown <= 0) {
            if (enemy.attackRange < 100) {
              // Melee attack: direct damage
              if (asad.invincible <= 0) {
                asad.hp -= enemy.damage;
                asad.invincible = 0.5;
                spawnDamageParticles(asad.x, asad.y, '#ffffff', 5);
              }
            } else {
              // Ranged attack: spawn enemy projectile aimed at Asad (full 360°)
              const nx = dist > 0 ? dx / dist : 0;
              const ny = dist > 0 ? dy / dist : 0;
              const pSpeed = 220;
              projectilesRef.current.push({
                id: `eproj-${projCounter++}`,
                x: enemy.x + nx * enemy.radius,
                y: enemy.y + ny * enemy.radius,
                vx: nx * pSpeed,
                vy: ny * pSpeed,
                type: enemy.attackType,
                damage: enemy.damage,
                radius: 7,
                isPlayer: false,
                life: 2,
                ownerId: enemy.id,
                ownerType: enemy.type,
                glow: `rgba(${hexToRgb(enemy.color)},0.5)`,
                color: enemy.color,
              });
            }
            enemy.attackCooldown = 1 / effectiveAttackRate;
          }
        }

        enemy.attackCooldown = Math.max(0, enemy.attackCooldown - dt);
        enemy.hitFlash = Math.max(0, enemy.hitFlash - dt);

        if (enemy.hp <= 0) killedEnemies.push(enemy);
      }

      // ── Learned obstacle avoidance: accumulate stuck time, mark hazards ──
      for (const obId of stuckObstaclesThisFrame) {
        const t = (obstacleStuckTimeRef.current.get(obId) ?? 0) + dt;
        obstacleStuckTimeRef.current.set(obId, t);
        if (t >= OBSTACLE_STUCK_THRESHOLD_SEC && !hazardousObstaclesRef.current.has(obId)) {
          hazardousObstaclesRef.current.add(obId);
          console.log(
            `[Obstacle] ${obId} marked hazardous after ${t.toFixed(1)}s of enemies getting stuck — future spawns/pathing avoid it`
          );
        }
      }

      // Remove dead enemies
      for (const dead of killedEnemies) {
        enemiesRef.current = enemiesRef.current.filter((e) => e.id !== dead.id);
        spawnDamageParticles(dead.x, dead.y, dead.color, 15);
        const attack = lastAttackTypeRef.current ?? 'melee';
        const playerPos = { x: asadRef.current.x, y: asadRef.current.y };
        const remainingEnemyCount = enemiesRef.current.length;
        const aliveSeconds = (Date.now() - dead.spawnedAt) / 1000;
        onEnemyKilled(dead.id, dead.type, attack, remainingEnemyCount, playerPos, aliveSeconds);
        killsRef.current++;
      }

      // ── Projectiles ──────────────────────────────────────────────────────
      const deadProj: string[] = [];

      for (const p of projectilesRef.current) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;

        if (
          p.life <= 0 ||
          p.x < -20 || p.x > ARENA_WIDTH + 20 ||
          p.y < -20 || p.y > ARENA_HEIGHT + 20
        ) {
          deadProj.push(p.id);
          continue;
        }

        // Trees and rocks block projectiles
        if (collidesWithAnyObstacle(p.x, p.y, p.radius)) {
          spawnDamageParticles(p.x, p.y, '#94a3b8', 4);
          deadProj.push(p.id);
          continue;
        }

        if (p.isPlayer) {
          // Check hits on enemies
          for (const enemy of enemiesRef.current) {
            const dx = enemy.x - p.x;
            const dy = enemy.y - p.y;
            if (Math.sqrt(dx * dx + dy * dy) < p.radius + enemy.radius) {
              let dmg = computeDamage(p.damage, p.type, enemy.type);
              if (immuneTypeRef.current === p.type) dmg = Math.round(dmg * IMMUNITY_DAMAGE_MULT);
              enemy.hp -= dmg;
              enemy.hitFlash = 0.2;
              spawnDamageParticles(p.x, p.y, p.color, 6);
              deadProj.push(p.id);
              break;
            }
          }
        } else {
          // Check hit on Asad
          if (asad.invincible <= 0) {
            const dx = asad.x - p.x;
            const dy = asad.y - p.y;
            if (Math.sqrt(dx * dx + dy * dy) < p.radius + asad.radius) {
              asad.hp -= p.damage;
              asad.invincible = 0.4;
              spawnDamageParticles(asad.x, asad.y, '#ffffff', 5);
              deadProj.push(p.id);
            }
          }
        }
      }

      projectilesRef.current = projectilesRef.current.filter(
        (p) => !deadProj.includes(p.id)
      );

      // ── Particles ────────────────────────────────────────────────────────
      for (const part of particlesRef.current) {
        part.x += part.vx * dt;
        part.y += part.vy * dt;
        part.vx *= 0.9;
        part.vy *= 0.9;
        part.life -= dt;
      }
      particlesRef.current = particlesRef.current.filter((p) => p.life > 0);

      // ── Health potions ───────────────────────────────────────────────────
      potionTimerRef.current -= dt;
      if (potionTimerRef.current <= 0 && potionsRef.current.length < POTION_MAX_ON_FIELD) {
        potionTimerRef.current = POTION_SPAWN_INTERVAL;
        // Random spot clear of obstacles and away from arena edges
        for (let attempt = 0; attempt < 10; attempt++) {
          const px = 60 + Math.random() * (ARENA_WIDTH - 120);
          const py = 60 + Math.random() * (ARENA_HEIGHT - 120);
          if (!collidesWithAnyObstacle(px, py, POTION_RADIUS)) {
            potionsRef.current.push({
              id: `potion-${Date.now()}`,
              x: px, y: py,
              heal: POTION_HEAL,
              age: 0,
            });
            break;
          }
        }
      }

      const pickedUp: string[] = [];
      for (const potion of potionsRef.current) {
        potion.age += dt;
        const pdx = asad.x - potion.x;
        const pdy = asad.y - potion.y;
        if (Math.sqrt(pdx * pdx + pdy * pdy) < asad.radius + POTION_RADIUS) {
          asad.hp = Math.min(asad.maxHp, asad.hp + potion.heal);
          spawnDamageParticles(potion.x, potion.y, '#4ade80', 12);
          pickedUp.push(potion.id);
        }
      }
      if (pickedUp.length > 0) {
        potionsRef.current = potionsRef.current.filter((p) => !pickedUp.includes(p.id));
      }

      // ── Report HP changes (throttled by change-detection, not time) ──────
      if (lastReportedHpRef.current !== asad.hp) {
        lastReportedHpRef.current = asad.hp;
        onHpChange?.(asad.hp, asad.maxHp);
      }

      // ── Game over check ──────────────────────────────────────────────────
      if (asad.hp <= 0 && !gameOverFiredRef.current) {
        asad.hp = 0;
        gameOverFiredRef.current = true;
        onGameOver(false);
      }
    };

    // ── Render ──────────────────────────────────────────────────────────────
    const render = (ctx: CanvasRenderingContext2D) => {
      const asad = asadRef.current;

      // Clear
      ctx.clearRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

      // 1. Draw solid forest floor (matches forest & wood theme)
      ctx.fillStyle = '#151c0f'; // mossy earth floor base
      ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

      // 2. Draw styled brick patterns
      ctx.strokeStyle = '#2b3218'; // olive grout lines
      ctx.lineWidth = 1.5;
      const tileSize = 80;
      for (let x = 0; x < ARENA_WIDTH; x += tileSize) {
        for (let y = 0; y < ARENA_HEIGHT; y += tileSize) {
          ctx.strokeRect(x, y, tileSize, tileSize);
          
          // Draw random cracked floor lines for relatable retro dungeon vibe
          if ((x + y) % 320 === 0) {
            ctx.beginPath();
            ctx.strokeStyle = 'rgba(100, 116, 139, 0.25)';
            ctx.moveTo(x + 10, y + 10);
            ctx.lineTo(x + tileSize * 0.4, y + tileSize * 0.4);
            ctx.lineTo(x + tileSize * 0.3, y + tileSize * 0.7);
            ctx.stroke();
          }
          
          // Draw cute moss patches & small grass tufts in corners
          if ((x * 2 + y) % 400 === 0) {
            ctx.fillStyle = '#022c22'; // deep green moss
            ctx.beginPath();
            ctx.arc(x + tileSize * 0.5, y + tileSize * 0.5, 14, 0, Math.PI * 2);
            ctx.fill();
            
            ctx.fillStyle = '#064e3b'; // lighter moss center
            ctx.beginPath();
            ctx.arc(x + tileSize * 0.5, y + tileSize * 0.5, 8, 0, Math.PI * 2);
            ctx.fill();
            
            // Draw tiny green grass blades
            ctx.strokeStyle = '#059669'; 
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(x + tileSize * 0.5 - 3, y + tileSize * 0.5);
            ctx.lineTo(x + tileSize * 0.5 - 6, y + tileSize * 0.5 - 8);
            ctx.moveTo(x + tileSize * 0.5 + 3, y + tileSize * 0.5);
            ctx.lineTo(x + tileSize * 0.5 + 6, y + tileSize * 0.5 - 10);
            ctx.stroke();
          }
        }
      }

      // ── Decorative scenery (no collision) ────────────────────────────────
      for (const decor of ARENA_DECOR) {
        drawDecor(ctx, decor.x, decor.y, decor.size, decor.kind);
      }

      // ── Obstacles (trees & rocks) ────────────────────────────────────────
      for (const ob of OBSTACLES) {
        drawObstacle(ctx, ob);
      }

      // ── Health potions ───────────────────────────────────────────────────
      for (const potion of potionsRef.current) {
        drawPotion(ctx, potion);
      }

      // ── Particles ────────────────────────────────────────────────────────
      for (const p of particlesRef.current) {
        const alpha = p.life / p.maxLife;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;

        if (p.vx === 0 && p.vy === 0) {
          // Ring particle (melee AOE)
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 2;
          ctx.globalAlpha = alpha * 0.5;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius * (1 - alpha * 0.3), 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius * alpha, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      // ── Projectiles ──────────────────────────────────────────────────────
      for (const p of projectilesRef.current) {
        // Glow
        ctx.shadowBlur = 12;
        ctx.shadowColor = p.glow;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();

        // Magic has inner white core
        if (p.type === 'magic') {
          ctx.fillStyle = 'rgba(255,255,255,0.8)';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius * 0.4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.shadowBlur = 0;
      }

      // ── Enemies (Real proper cartoon characters style drawing) ───────────
      const immuneType = immuneTypeRef.current;
      for (const enemy of enemiesRef.current) {
        drawCartoonEnemy(ctx, enemy, asad.x, asad.y);

        // Immunity shield ring — enemies resisting the player's most-used attack
        if (immuneType) {
          const pulse = 0.6 + 0.4 * Math.sin(Date.now() / 200);
          ctx.save();
          ctx.globalAlpha = pulse;
          ctx.strokeStyle = ATTACK_COLORS[immuneType];
          ctx.lineWidth = 2;
          ctx.shadowBlur = 8;
          ctx.shadowColor = ATTACK_GLOWS[immuneType];
          ctx.beginPath();
          ctx.arc(enemy.x, enemy.y, enemy.radius + 6, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // HP bar
        drawHpBar(
          ctx,
          enemy.x - enemy.radius,
          enemy.y - enemy.radius - 12,
          enemy.radius * 2,
          5,
          enemy.hp / enemy.maxHp,
          enemy.color
        );
      }

      // ── Asad (Real proper cartoon character style drawing) ───────────────
      const isAsadFlash = asad.invincible > 0;
      ctx.shadowBlur = asad.attackFlash > 0 ? 25 : 12;
      ctx.shadowColor = asad.attackFlash > 0
        ? (asad.lastAttack ? ATTACK_GLOWS[asad.lastAttack] : ASAD_GLOW)
        : ASAD_GLOW;

      drawCartoonAsad(
        ctx,
        asad.x,
        asad.y,
        asad.radius,
        asad.facingX,
        asad.facingY,
        isAsadFlash,
        asad.lastAttack ?? 'melee'
      );
      ctx.shadowBlur = 0;

      // Asad name label
      ctx.fillStyle = '#fde68a';
      ctx.font = 'bold 12px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText((playerNameRef.current ?? 'DON').toUpperCase(), asad.x, asad.y - asad.radius - 14);

      // Asad HP bar
      drawHpBar(ctx, asad.x - 30, asad.y - asad.radius - 10, 60, 6, asad.hp / asad.maxHp, ASAD_COLOR);

      // ── Attack flash overlays ─────────────────────────────────────────────
      if (asad.attackFlash > 0 && asad.lastAttack === 'melee') {
        const alpha = asad.attackFlash / 0.3;
        ctx.strokeStyle = ATTACK_COLORS.melee;
        ctx.lineWidth = 3;
        ctx.globalAlpha = alpha * 0.4;
        ctx.beginPath();
        ctx.arc(asad.x, asad.y, ASAD_STATS.attackRange.melee, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    };

    // ── Decor Drawer (bushes & grass tufts, faded background) ──────────────
    const drawDecor = (
      ctx: CanvasRenderingContext2D,
      x: number, y: number,
      size: number,
      kind: 'bush' | 'grass'
    ) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.globalAlpha = 0.55;

      if (kind === 'bush') {
        ctx.fillStyle = '#2d4a1e';
        ctx.beginPath();
        ctx.arc(-size * 0.5, 0, size * 0.7, 0, Math.PI * 2);
        ctx.arc(size * 0.5, 0, size * 0.7, 0, Math.PI * 2);
        ctx.arc(0, -size * 0.5, size * 0.75, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#3f6428';
        ctx.beginPath();
        ctx.arc(0, -size * 0.4, size * 0.4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.strokeStyle = '#4a7a30';
        ctx.lineWidth = 1.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (let i = -2; i <= 2; i++) {
          ctx.moveTo(i * 3, size * 0.4);
          ctx.quadraticCurveTo(i * 3 + i, -size * 0.3, i * 4, -size);
        }
        ctx.stroke();
      }

      ctx.restore();
    };

    // ── Obstacle Drawer (trees & rocks) ─────────────────────────────────────
    const drawObstacle = (ctx: CanvasRenderingContext2D, ob: Obstacle) => {
      const { x, y, radius: r } = ob;
      ctx.save();
      ctx.translate(x, y);

      if (ob.type === 'tree') {
        // Shadow
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath();
        ctx.ellipse(0, r * 0.35, r * 1.1, r * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();

        // Trunk
        ctx.fillStyle = '#78350f';
        ctx.strokeStyle = '#451a03';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(-r * 0.2, -r * 0.1, r * 0.4, r * 0.7, 3);
        ctx.fill();
        ctx.stroke();

        // Canopy: three overlapping leaf blobs
        ctx.fillStyle = '#166534';
        ctx.strokeStyle = '#052e16';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(-r * 0.4, -r * 0.35, r * 0.55, 0, Math.PI * 2);
        ctx.arc(r * 0.4, -r * 0.35, r * 0.55, 0, Math.PI * 2);
        ctx.arc(0, -r * 0.75, r * 0.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Leaf highlights
        ctx.fillStyle = '#22c55e';
        ctx.beginPath();
        ctx.arc(-r * 0.25, -r * 0.75, r * 0.18, 0, Math.PI * 2);
        ctx.arc(r * 0.35, -r * 0.45, r * 0.14, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Shadow
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath();
        ctx.ellipse(0, r * 0.4, r * 1.1, r * 0.45, 0, 0, Math.PI * 2);
        ctx.fill();

        // Boulder body (irregular polygon)
        ctx.fillStyle = '#57534e';
        ctx.strokeStyle = '#292524';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(-r, r * 0.3);
        ctx.lineTo(-r * 0.75, -r * 0.45);
        ctx.lineTo(-r * 0.2, -r * 0.8);
        ctx.lineTo(r * 0.55, -r * 0.6);
        ctx.lineTo(r, r * 0.05);
        ctx.lineTo(r * 0.7, r * 0.5);
        ctx.lineTo(-r * 0.5, r * 0.55);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Highlight facet
        ctx.fillStyle = '#a8a29e';
        ctx.beginPath();
        ctx.moveTo(-r * 0.2, -r * 0.8);
        ctx.lineTo(r * 0.55, -r * 0.6);
        ctx.lineTo(r * 0.15, -r * 0.2);
        ctx.closePath();
        ctx.fill();

        // Cracks
        ctx.strokeStyle = '#44403c';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-r * 0.4, 0);
        ctx.lineTo(-r * 0.1, r * 0.25);
        ctx.lineTo(r * 0.2, r * 0.15);
        ctx.stroke();
      }

      ctx.restore();
    };

    // ── Potion Drawer ───────────────────────────────────────────────────────
    const drawPotion = (ctx: CanvasRenderingContext2D, potion: Potion) => {
      const bob = Math.sin(potion.age * 3) * 3;
      const x = potion.x;
      const y = potion.y + bob;

      ctx.save();
      ctx.translate(x, y);

      // Glow
      ctx.shadowBlur = 14;
      ctx.shadowColor = 'rgba(74,222,128,0.8)';

      // Flask body
      ctx.fillStyle = '#16a34a';
      ctx.strokeStyle = '#dcfce7';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 3, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Neck & cork
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#dcfce7';
      ctx.fillRect(-2.5, -8, 5, 6);
      ctx.fillStyle = '#a16207';
      ctx.fillRect(-3, -11, 6, 4);

      // Cross symbol
      ctx.fillStyle = '#f0fdf4';
      ctx.fillRect(-1.5, 0, 3, 7);
      ctx.fillRect(-3.5, 2, 7, 3);

      ctx.restore();
    };

    // ── Cartoon Asad Drawer ─────────────────────────────────────────────────
    const drawCartoonAsad = (
      ctx: CanvasRenderingContext2D,
      x: number, y: number,
      r: number,
      fx: number, fy: number,
      isFlash: boolean,
      attackType: AttackType
    ) => {
      ctx.save();
      ctx.translate(x, y);

      if (isFlash) {
        ctx.globalAlpha = 0.5;
      }

      // 1. Draw flowing Red Cape behind Asad
      ctx.fillStyle = '#991b1b'; // cape color
      ctx.beginPath();
      ctx.ellipse(-fx * r * 0.7, -fy * r * 0.7, r * 0.8, r * 0.5, Math.atan2(fy, fx), 0, Math.PI * 2);
      ctx.fill();

      // 2. Draw Knight Armor Body (Iron Grey)
      ctx.fillStyle = '#475569';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 3. Draw Steel Helmet (Upper visor cap)
      ctx.fillStyle = '#64748b';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.95, -Math.PI, 0);
      ctx.fill();

      // 4. Plume/Crest
      ctx.fillStyle = '#dc2626'; // Bright red plume
      ctx.beginPath();
      ctx.moveTo(-r * 0.3, -r * 0.9);
      ctx.quadraticCurveTo(-r * 0.6, -r * 1.5, 0, -r * 1.6);
      ctx.quadraticCurveTo(r * 0.2, -r * 1.4, r * 0.2, -r * 0.95);
      ctx.closePath();
      ctx.fill();

      // 5. Visor horizontal strip (Facing direction)
      const angle = Math.atan2(fy, fx);
      ctx.rotate(angle);

      ctx.fillStyle = '#0f172a'; // visor slit
      ctx.fillRect(r * 0.2, -r * 0.25, r * 0.7, r * 0.5);

      // Glowing cute hero eyes inside visor
      ctx.fillStyle = '#fbbf24'; // Gold glowing visor eyes
      ctx.beginPath();
      ctx.arc(r * 0.45, -r * 0.08, 2.5, 0, Math.PI * 2);
      ctx.arc(r * 0.45, r * 0.08, 2.5, 0, Math.PI * 2);
      ctx.fill();

      // 6. Draw hands and weapons
      ctx.restore();
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);

      ctx.fillStyle = '#cbd5e1'; // grey steel glove
      ctx.beginPath();
      ctx.arc(r * 0.6, r * 0.6, 5, 0, Math.PI * 2);
      ctx.fill();

      // Weapons
      if (attackType === 'melee') {
        // Knight Broadsword
        ctx.strokeStyle = '#e2e8f0'; // shiny steel blade
        ctx.lineWidth = 3.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(r * 0.6, r * 0.6);
        ctx.lineTo(r * 1.6, r * 0.9);
        ctx.stroke();

        // Sword Hilt/Guard
        ctx.strokeStyle = '#fbbf24'; // golden guard
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(r * 0.85, r * 0.45);
        ctx.lineTo(r * 0.65, r * 0.8);
        ctx.stroke();
      } else if (attackType === 'range') {
        // Ranger Longbow
        ctx.strokeStyle = '#b45309'; // wooden bow
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(r * 0.8, r * 0.6, 12, -Math.PI / 2.5, Math.PI / 2.5);
        ctx.stroke();

        // Bow string
        ctx.strokeStyle = 'rgba(255,255,255,0.4)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(r * 0.8 - 6, r * 0.6 - 10);
        ctx.lineTo(r * 0.8 - 6, r * 0.6 + 10);
        ctx.stroke();
      } else {
        // Mage crystal staff
        ctx.strokeStyle = '#78350f'; // wood staff
        ctx.lineWidth = 3.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(r * 0.6, r * 0.6);
        ctx.lineTo(r * 1.5, r * 0.7);
        ctx.stroke();

        // Staff Crystal Gem
        ctx.fillStyle = '#c084fc'; // glowing crystal
        ctx.beginPath();
        ctx.arc(r * 1.5, r * 0.7, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = '#f3e8ff';
        ctx.stroke();
      }

      ctx.restore();
    };

    // ── Cartoon Enemy Drawer ────────────────────────────────────────────────
    const drawCartoonEnemy = (
      ctx: CanvasRenderingContext2D,
      enemy: EnemyState,
      asadX: number,
      asadY: number
    ) => {
      const isFlash = enemy.hitFlash > 0;
      const r = enemy.radius;
      const x = enemy.x;
      const y = enemy.y;

      ctx.save();
      ctx.translate(x, y);

      if (isFlash) {
        ctx.globalAlpha = 0.6;
      }

      // Face toward Asad
      const angle = Math.atan2(asadY - y, asadX - x);
      ctx.rotate(angle);

      // Cartoon details per type
      if (enemy.type === 'brute') {
        // ── Brute (Big red angry stone monster)
        // Stone body block
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.roundRect(-r * 1.1, -r, r * 2.2, r * 2, 8);
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#7f1d1d';
        ctx.stroke();

        // Big gold horns
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        // Left horn
        ctx.moveTo(r * 0.3, -r * 0.75);
        ctx.quadraticCurveTo(r * 0.8, -r * 1.3, r * 1.3, -r * 1.2);
        ctx.quadraticCurveTo(r * 0.9, -r * 0.6, r * 0.5, -r * 0.3);
        ctx.closePath();
        ctx.fill();

        // Right horn
        ctx.beginPath();
        ctx.moveTo(r * 0.3, r * 0.75);
        ctx.quadraticCurveTo(r * 0.8, r * 1.3, r * 1.3, r * 1.2);
        ctx.quadraticCurveTo(r * 0.9, r * 0.6, r * 0.5, r * 0.3);
        ctx.closePath();
        ctx.fill();

        // Angry yellow cartoon eyes
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(r * 0.4, -r * 0.45, 5, 3);
        ctx.fillRect(r * 0.4, r * 0.2, 5, 3);
      } 
      else if (enemy.type === 'specter') {
        // ── Specter (teleporting ghost — shimmers when it can dodge)
        if (enemy.teleportCooldown <= 0) {
          ctx.globalAlpha *= 0.7 + 0.3 * Math.sin(Date.now() / 120);
        }
        ctx.fillStyle = '#8b5cf6'; // purple ghost hood
        ctx.beginPath();
        // Shroud outline
        ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
        // Trailing wavy tail
        ctx.lineTo(-r * 1.5, r * 0.6);
        ctx.lineTo(-r * 0.9, 0);
        ctx.lineTo(-r * 1.5, -r * 0.6);
        ctx.closePath();
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#4c1d95';
        ctx.stroke();

        // Face opening (black oval)
        ctx.fillStyle = '#1e1b4b';
        ctx.beginPath();
        ctx.ellipse(r * 0.2, 0, r * 0.35, r * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();

        // Glowing turquoise eyes
        ctx.fillStyle = '#22d3ee';
        ctx.beginPath();
        ctx.arc(r * 0.3, -r * 0.16, 2.5, 0, Math.PI * 2);
        ctx.arc(r * 0.3, r * 0.16, 2.5, 0, Math.PI * 2);
        ctx.fill();
      } 
      else if (enemy.type === 'archer') {
        // ── Archer (Green hood rogue)
        ctx.fillStyle = '#10b981'; // emerald green hood
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#064e3b';
        ctx.stroke();

        // Pointed hood back
        ctx.fillStyle = '#047857';
        ctx.beginPath();
        ctx.moveTo(-r, -r * 0.4);
        ctx.lineTo(-r * 1.4, 0);
        ctx.lineTo(-r, r * 0.4);
        ctx.closePath();
        ctx.fill();

        // Wooden bow drawn
        ctx.strokeStyle = '#d97706';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(r * 0.6, 0, 11, -Math.PI / 3, Math.PI / 3);
        ctx.stroke();

        // Tiny white eyes
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(r * 0.2, -r * 0.3, 4, 2);
        ctx.fillRect(r * 0.2, r * 0.1, 4, 2);
      } 
      else if (enemy.type === 'tank') {
        // ── Wizard (violet robed spellcaster)
        // Robe body (tapered cone)
        ctx.fillStyle = '#7c3aed';
        ctx.strokeStyle = '#4c1d95';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.9);
        ctx.lineTo(r * 0.85, r);
        ctx.lineTo(-r * 0.85, r);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Pointed wizard hat
        ctx.fillStyle = '#5b21b6';
        ctx.beginPath();
        ctx.moveTo(-r * 0.6, -r * 0.75);
        ctx.lineTo(r * 0.6, -r * 0.75);
        ctx.lineTo(0, -r * 1.8);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#4c1d95';
        ctx.stroke();

        // Hat brim
        ctx.fillStyle = '#4c1d95';
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.75, r * 0.65, r * 0.18, 0, 0, Math.PI * 2);
        ctx.fill();

        // Glowing eyes under hood
        ctx.fillStyle = '#e9d5ff';
        ctx.beginPath();
        ctx.arc(r * 0.22, -r * 0.35, 2.5, 0, Math.PI * 2);
        ctx.arc(r * 0.22, -r * 0.15, 2.5, 0, Math.PI * 2);
        ctx.fill();

        // Staff with glowing orb, held toward Asad
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(r * 0.3, r * 0.5);
        ctx.lineTo(r * 1.3, r * 0.1);
        ctx.stroke();

        ctx.shadowBlur = 8;
        ctx.shadowColor = 'rgba(124,58,237,0.9)';
        ctx.fillStyle = '#c084fc';
        ctx.beginPath();
        ctx.arc(r * 1.35, r * 0.05, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      }
      else if (enemy.type === 'wisp') {
        // ── Wisp (Cyan floating wing fairy)
        ctx.fillStyle = 'rgba(6, 182, 212, 0.4)';
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#e0f7fa'; // white-blue inner core
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.6, 0, Math.PI * 2);
        ctx.fill();

        // Animated fairy wings
        ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
        ctx.beginPath();
        ctx.ellipse(-r * 0.5, -r * 0.75, r * 0.4, r * 0.7, -Math.PI / 4, 0, Math.PI * 2);
        ctx.ellipse(-r * 0.5, r * 0.75, r * 0.4, r * 0.7, Math.PI / 4, 0, Math.PI * 2);
        ctx.fill();

        // Sparkle yellow eyes
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(r * 0.25, -r * 0.12, 2, 0, Math.PI * 2);
        ctx.arc(r * 0.25, r * 0.12, 2, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    };

    // ── Draw HP bar ─────────────────────────────────────────────────────────
    const drawHpBar = (
      ctx: CanvasRenderingContext2D,
      x: number, y: number,
      width: number, height: number,
      fraction: number,
      color: string
    ) => {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.beginPath();
      ctx.roundRect(x, y, width, height, height / 2);
      ctx.fill();

      const clampedFraction = Math.max(0, Math.min(1, fraction));
      const barColor = clampedFraction > 0.5 ? color : clampedFraction > 0.25 ? '#f59e0b' : '#ef4444';
      ctx.fillStyle = barColor;
      ctx.beginPath();
      if (clampedFraction > 0) {
        ctx.roundRect(x, y, width * clampedFraction, height, height / 2);
        ctx.fill();
      }
    };

    return (
      <div className="canvas-container w-full h-full border-2 border-bg-border rounded-2xl overflow-hidden shadow-2xl">
        <canvas
          ref={canvasRef}
          width={ARENA_WIDTH}
          height={ARENA_HEIGHT}
          className="w-full h-full block object-contain"
          style={{ display: 'block', position: 'relative', zIndex: 2 }}
        />
      </div>
    );
  }
);

GameCanvas.displayName = 'GameCanvas';
export default GameCanvas;

// ─────────────────────────────────────────────────────────────────────────────
// Utilities
// ─────────────────────────────────────────────────────────────────────────────

/**
 * The enemies "learn" the player's dominant attack type and gain a flat
 * damage reduction against it. Requires a minimum sample size and a clear
 * lead over the other two types so it doesn't fire on the default
 * equal-split bias at the start of a match.
 */
function computeImmuneType(bias: AttackBias, totalAttacks: number): AttackType | null {
  if (totalAttacks < IMMUNITY_MIN_ATTACKS) return null;
  const entries = Object.entries(bias) as [AttackType, number][];
  entries.sort((a, b) => b[1] - a[1]);
  const [topType, topVal] = entries[0];
  return topVal >= IMMUNITY_THRESHOLD ? topType : null;
}

function hexToRgb(hex: string): string {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!result) return '255,255,255';
  return `${parseInt(result[1], 16)},${parseInt(result[2], 16)},${parseInt(result[3], 16)}`;
}
