'use client';

import { useRef, useState, useCallback, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { AttackType, EnemyType, Vec2, ASAD_STATS, GameConfigPayload } from '@evo-duel/shared';
import dynamic from 'next/dynamic';
import { useGameSocket } from '@/hooks/useGameSocket';
import { fetchGameConfig } from '@/lib/config';
import { getIntroPopup, getEvolutionPopup, getImmunityPopup, getDangerPopup, getNearVictoryPopup } from '@/lib/popups';
import AIStatsPanel from '@/components/AIStatsPanel';
import AttackBar from '@/components/AttackBar';
import type { GameCanvasRef } from '@/components/GameCanvas';

// Dynamically import Canvas (client-only, no SSR)
const GameCanvas = dynamic(() => import('@/components/GameCanvas'), { ssr: false });

// ─────────────────────────────────────────────────────────────────────────────

const VICTORY_KILL_THRESHOLD = 25;
const ATTACK_LABEL: Record<AttackType, string> = { melee: 'Melee', range: 'Range', magic: 'Magic' };
const ATTACK_ICON: Record<AttackType, string> = { melee: '⚔', range: '🏹', magic: '✨' };
const IMMUNITY_COLORS: Record<AttackType, string> = { melee: '#ff4444', range: '#22dd55', magic: '#a855f7' };
const OPPONENT_COLOR: Record<string, string> = {
  Berserker: '#ef4444', Fortress: '#f97316', Trickster: '#a855f7', Economist: '#22c55e', Balanced: '#06b6d4',
};

type PopupNotif = { id: string; message: string; kind: 'intro' | 'evolution' | 'immunity' | 'danger' | 'milestone' };
const POPUP_META: Record<PopupNotif['kind'], { icon: string; label: string }> = {
  intro: { icon: '⚔', label: 'Opponent' },
  evolution: { icon: '🧬', label: 'Evolution' },
  immunity: { icon: '🛡', label: 'Immunity' },
  danger: { icon: '⚠️', label: 'Danger' },
  milestone: { icon: '🎯', label: 'Milestone' },
};
const DANGER_HP_THRESHOLD = 0.25;
const DANGER_REARM_THRESHOLD = 0.45;
const NEAR_VICTORY_KILLS = VICTORY_KILL_THRESHOLD - 5;

export default function GamePage() {
  const params = useParams();
  const router = useRouter();
  const opponentId = params.opponentId as string;

  const canvasRef = useRef<GameCanvasRef>(null);
  const gameContainerRef = useRef<HTMLDivElement>(null);
  const [gamePhase, setGamePhase] = useState<'waiting' | 'playing' | 'won' | 'lost'>('waiting');
  const [killCount, setKillCount] = useState(0);
  const [roundCount, setRoundCount] = useState(0);
  const [asadHp, setAsadHp] = useState(ASAD_STATS.maxHp);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [immuneType, setImmuneType] = useState<AttackType | null>(null);
  const [gameConfig, setGameConfig] = useState<GameConfigPayload | null>(null);
  const [evolutionNotifications, setEvolutionNotifications] = useState<PopupNotif[]>([]);
  const introShownRef = useRef(false);
  const dangerArmedRef = useRef(true);
  const nearVictoryShownRef = useRef(false);
  const [cooldowns, setCooldowns] = useState<Record<AttackType, number>>({
    melee: 0, range: 0, magic: 0,
  });

  const {
    connected,
    sessionId,
    opponentName,
    genome,
    attackBias,
    behaviorWeights,
    pendingSpawns,
    gameEnded,
    error,
    emitAttack,
    emitMove,
    emitEnemyKilled,
    emitGameOver,
    consumeSpawns,
  } = useGameSocket(opponentId);

  // Fetch admin-editable balance config (HP/attack overrides, player name)
  useEffect(() => {
    fetchGameConfig().then(setGameConfig);
  }, []);

  // Start playing once connected and game started
  useEffect(() => {
    if (sessionId && gamePhase === 'waiting') {
      setGamePhase('playing');
    }
  }, [sessionId, gamePhase]);

  // Handle remote game ended confirmation
  useEffect(() => {
    if (gameEnded) {
      setGamePhase(gameEnded.playerWon ? 'won' : 'lost');
    }
  }, [gameEnded]);

  // Reset pause whenever the match ends (win/lose) so a reload starts fresh
  useEffect(() => {
    if (gamePhase !== 'playing') setIsPaused(false);
  }, [gamePhase]);

  // Escape toggles pause while actively playing
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && gamePhase === 'playing') {
        setIsPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gamePhase]);

  // ── Cooldown ticker (UI refresh) ─────────────────────────────────────────
  useEffect(() => {
    if (gamePhase !== 'playing' || isPaused) return;
    const id = setInterval(() => {
      setCooldowns((prev) => {
        const next = { ...prev };
        for (const k of Object.keys(next) as AttackType[]) {
          next[k] = Math.max(0, (next[k] ?? 0) - 0.05);
        }
        return next;
      });
    }, 50);
    return () => clearInterval(id);
  }, [gamePhase, isPaused]);

  // ── Popup helper: show a flavored notification, auto-dismiss after a bit ──
  const addPopup = useCallback((kind: PopupNotif['kind'], message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setEvolutionNotifications((prev) => [...prev, { id, message, kind }]);
    setTimeout(() => {
      setEvolutionNotifications((prev) => prev.filter((n) => n.id !== id));
    }, 5000);
  }, []);

  // ── Match intro (shown once, right as the fight begins) ──────────────────
  useEffect(() => {
    if (gamePhase === 'playing' && opponentName && !introShownRef.current) {
      introShownRef.current = true;
      addPopup('intro', getIntroPopup(opponentName));
    }
  }, [gamePhase, opponentName, addPopup]);

  // ── Evolution milestones (flavor differs per opponent) ───────────────────
  useEffect(() => {
    if (killCount === 0 || !opponentName) return;
    const message = getEvolutionPopup(opponentName, killCount);
    if (message) addPopup('evolution', message);
  }, [killCount, opponentName, addPopup]);

  // ── Near-victory callout ──────────────────────────────────────────────────
  useEffect(() => {
    if (killCount === NEAR_VICTORY_KILLS && opponentName && !nearVictoryShownRef.current) {
      nearVictoryShownRef.current = true;
      addPopup('milestone', getNearVictoryPopup(opponentName));
    }
  }, [killCount, opponentName, addPopup]);

  // ── Callbacks passed to GameCanvas ───────────────────────────────────────

  const handleAttack = useCallback(
    (type: AttackType, pos: Vec2, facing: Vec2, hitIds: string[]) => {
      setRoundCount((n) => n + 1);
      setCooldowns((prev) => ({
        ...prev,
        [type]: ASAD_STATS.attackCooldowns[type],
      }));
      emitAttack(type, pos, facing, hitIds);
    },
    [emitAttack]
  );

  const handleMove = useCallback(
    (pos: Vec2, vel: Vec2) => {
      emitMove(pos, vel);
    },
    [emitMove]
  );

  const handleEnemyKilled = useCallback(
    (id: string, type: EnemyType, by: AttackType, enemyCount?: number, playerPos?: { x: number; y: number }) => {
      setKillCount((prevCount) => {
        const newCount = prevCount + 1;
        if (newCount >= VICTORY_KILL_THRESHOLD && gamePhase === 'playing') {
          setGamePhase('won');
          emitGameOver(true, roundCount, newCount);
        }
        return newCount;
      });
      emitEnemyKilled(id, type, by, enemyCount, playerPos);
    },
    [emitEnemyKilled, gamePhase, roundCount]
  );

  const handleGameOver = useCallback(
    (won: boolean) => {
      setGamePhase(won ? 'won' : 'lost');
      emitGameOver(won, roundCount, killCount);
    },
    [emitGameOver, roundCount, killCount]
  );

  const handleAttackButton = useCallback(
    (type: AttackType) => {
      canvasRef.current?.triggerAttack(type);
    },
    []
  );

  const handleFullscreen = useCallback(() => {
    setIsFullscreen((prev) => !prev);
  }, []);

  const handlePauseToggle = useCallback(() => {
    setIsPaused((prev) => !prev);
  }, []);

  const handleImmunityChange = useCallback((type: AttackType | null) => {
    setImmuneType(type);
    if (type && opponentName) {
      addPopup('immunity', `${getImmunityPopup(opponentName)} (${ATTACK_LABEL[type]} resisted 75%)`);
    }
  }, [opponentName, addPopup]);

  const handleHpChange = useCallback((hp: number, maxHp: number) => {
    setAsadHp(hp);
    const frac = maxHp > 0 ? hp / maxHp : 1;
    if (frac <= DANGER_HP_THRESHOLD && dangerArmedRef.current && opponentName) {
      dangerArmedRef.current = false;
      addPopup('danger', getDangerPopup(opponentName));
    } else if (frac >= DANGER_REARM_THRESHOLD) {
      dangerArmedRef.current = true;
    }
  }, [opponentName, addPopup]);

  // ─────────────────────────────────────────────────────────────────────────

  return (
    <main
      ref={gameContainerRef}
      className={`bg-gradient-to-b from-bg-deep via-bg-dark to-bg-deep transition-all duration-300 ${
        isFullscreen
          ? 'fixed inset-0 z-50 flex flex-col'
          : 'min-h-screen flex flex-col'
      }`}
    >
      {/* ── Top bar ─────────────────────────────────────────────────────── */}
      <div className={`flex items-center justify-between border-b border-bg-border/60 bg-bg-dark/50 backdrop-blur-xl transition-all ${
        isFullscreen ? 'px-4 py-2' : 'px-6 py-4'
      }`}>
        {!isFullscreen && (
          <button
            onClick={() => router.push('/')}
            className="text-slate-400 hover:text-accent-cyan transition-all text-sm flex items-center gap-2 font-medium"
          >
            ← Back to Arena
          </button>
        )}
        {isFullscreen && <div />}
        <div className="flex items-center gap-2">
          <button
            onClick={handlePauseToggle}
            disabled={gamePhase !== 'playing'}
            className="text-slate-400 hover:text-accent-gold transition-all text-sm flex items-center gap-2 font-medium px-3 py-1.5 rounded-lg hover:bg-accent-gold/10 disabled:opacity-40 disabled:cursor-not-allowed"
            title="Pause (Esc)"
          >
            {isPaused ? '▶ Resume' : '⏸ Pause'}
          </button>
          <button
            onClick={handleFullscreen}
            className="text-slate-400 hover:text-accent-cyan transition-all text-sm flex items-center gap-2 font-medium px-3 py-1.5 rounded-lg hover:bg-accent-cyan/10"
            title="Toggle Fullscreen"
          >
            {isFullscreen ? '⛶ Exit Fullscreen' : '⛶ Fullscreen'}
          </button>
        </div>

        <div className={`flex items-center transition-all ${isFullscreen ? 'gap-3' : 'gap-6'}`}>
          {/* Connection Status - Hidden in fullscreen */}
          {!isFullscreen && (
            <div className="flex items-center gap-2">
              <div
                className="w-2.5 h-2.5 rounded-full transition-all"
                style={{
                  background: connected ? '#22c55e' : '#f59e0b',
                  boxShadow: connected ? '0 0 12px rgba(34,197,94,0.6)' : '0 0 12px rgba(245,158,11,0.6)',
                }}
              />
              <span className="text-xs font-medium" style={{ color: connected ? '#22c55e' : '#f59e0b' }}>
                {connected ? 'Connected' : 'Connecting...'}
              </span>
            </div>
          )}

          {/* Opponent Info - Hidden in fullscreen */}
          {!isFullscreen && opponentName && (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-accent-purple/10 border border-accent-purple/30">
              <span className="text-xs text-slate-400">Battle vs</span>
              <span className="text-sm font-bold text-accent-purple">{opponentName}</span>
            </div>
          )}

          {/* Stats Display - Always visible */}
          <div className={`flex items-center text-xs font-mono transition-all ${isFullscreen ? 'gap-2' : 'gap-6'}`}>
            <div className={`flex items-center gap-1 px-2 py-1 rounded-lg bg-accent-gold/10 border border-accent-gold/30 transition-all ${isFullscreen ? 'text-[10px]' : ''}`}>
              <span className="text-accent-gold text-lg">⚔</span>
              <span className="text-slate-300">{killCount}</span>
            </div>
            <div className={`flex items-center gap-1 px-2 py-1 rounded-lg bg-accent-cyan/10 border border-accent-cyan/30 transition-all ${isFullscreen ? 'text-[10px]' : ''}`}>
              <span className="text-accent-cyan text-lg">✦</span>
              <span className="text-slate-300">{roundCount}</span>
            </div>
            {immuneType && (
              <div
                className={`flex items-center gap-1 px-2 py-1 rounded-lg border animate-pulse-glow transition-all ${isFullscreen ? 'text-[10px]' : ''}`}
                style={{ background: `${IMMUNITY_COLORS[immuneType]}1a`, borderColor: `${IMMUNITY_COLORS[immuneType]}55` }}
                title={`Enemies resist ${ATTACK_LABEL[immuneType]} by 75%`}
              >
                <span className="text-lg">🛡</span>
                <span style={{ color: IMMUNITY_COLORS[immuneType] }}>
                  {ATTACK_ICON[immuneType]} {ATTACK_LABEL[immuneType]}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── Main content ────────────────────────────────────────────────── */}
      <div className={`flex-1 flex flex-col gap-4 overflow-hidden transition-all ${
        isFullscreen ? 'p-2' : 'p-6'
      }`}>
        {/* Error */}
        {!isFullscreen && error && (
          <div className="w-full bg-red-950/40 border border-red-800/60 rounded-xl p-4 text-red-300 text-sm flex items-center gap-3">
            <span className="text-lg">⚠️</span>
            <div>
              <p className="font-semibold">Connection Error</p>
              <p className="text-red-400/80">{error}</p>
            </div>
          </div>
        )}

        {/* Game canvas - full width */}
        <div className={`flex items-center justify-center min-h-0 transition-all ${
          isFullscreen ? 'flex-1' : 'flex-1'
        }`}>
          <div className={`relative w-full h-full transition-all ${
            isFullscreen ? 'max-w-none max-h-none' : 'max-w-[1200px] max-h-[600px]'
          }`}>
            <GameCanvas
              handleRef={canvasRef}
              behaviorWeights={behaviorWeights}
              attackBias={attackBias}
              pendingSpawns={pendingSpawns}
              onSpawnsConsumed={consumeSpawns}
              onAttack={handleAttack}
              onMove={handleMove}
              onEnemyKilled={handleEnemyKilled}
              onGameOver={handleGameOver}
              onImmunityChange={handleImmunityChange}
              onHpChange={handleHpChange}
              active={gamePhase === 'playing' && !isPaused}
              playerName={gameConfig?.playerName}
              asadStatsOverride={gameConfig?.asad}
              enemyStatsOverride={gameConfig?.enemies}
            />

            {/* Paused overlay */}
            {gamePhase === 'playing' && isPaused && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/80 rounded-2xl z-20 backdrop-blur-md animate-fade-in">
                <div className="text-6xl mb-4">⏸</div>
                <h2 className="text-3xl font-display text-white mb-6">Paused</h2>
                <button
                  onClick={handlePauseToggle}
                  className="px-8 py-3 rounded-xl font-bold bg-gradient-to-r from-accent-purple to-accent-cyan text-white
                             hover:opacity-90 transition-all transform hover:scale-105 active:scale-95 shadow-lg"
                >
                  ▶ Resume
                </button>
                <p className="text-slate-500 text-xs mt-4 font-mono">Press Esc to resume</p>
              </div>
            )}

            {/* Waiting overlay */}
            {gamePhase === 'waiting' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/75 rounded-2xl z-20 backdrop-blur-sm">
                <div className="w-12 h-12 border-3 border-accent-purple border-t-accent-cyan rounded-full animate-spin mb-6" />
                <p className="text-slate-200 font-bold text-lg mb-2">
                  {connected ? '⚡ Starting battle...' : '🔌 Connecting to server...'}
                </p>
                <p className="text-slate-500 text-sm">
                  {sessionId ? 'Summoning opponents...' : 'Initializing session...'}
                </p>
              </div>
            )}

            {/* Win/Lose overlay */}
            {(gamePhase === 'won' || gamePhase === 'lost') && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-b from-black/90 to-black/80 rounded-2xl z-20 backdrop-blur-md animate-fade-in">
                <div className="text-8xl mb-6 animate-bounce">
                  {gamePhase === 'won' ? '🏆' : '💀'}
                </div>
                <h2 className="text-5xl font-black mb-4 tracking-tighter" style={{
                  color: gamePhase === 'won' ? '#ff6b35' : '#ff4444',
                  textShadow: gamePhase === 'won'
                    ? '0 0 40px rgba(255,107,53,0.8)'
                    : '0 0 40px rgba(255,68,68,0.8)'
                }}>
                  {gamePhase === 'won' ? 'ARENA MASTER!' : 'DEFEATED!'}
                </h2>
                <div className="flex gap-8 mb-8 text-slate-300">
                  <div className="text-center">
                    <div className="text-3xl font-bold text-accent-gold">{killCount} / {VICTORY_KILL_THRESHOLD}</div>
                    <div className="text-xs uppercase tracking-wider text-slate-500">Enemies Slain</div>
                  </div>
                  <div className="text-center">
                    <div className="text-3xl font-bold text-accent-cyan">{roundCount}</div>
                    <div className="text-xs uppercase tracking-wider text-slate-500">Attacks Landed</div>
                  </div>
                </div>
                {gamePhase === 'lost' && (
                  <p className="text-slate-400 text-sm mb-8 max-w-xs text-center">
                    Defeated! The AI evolved from watching you. Try again, warrior.
                  </p>
                )}
                {gamePhase === 'won' && (
                  <p className="text-slate-400 text-sm mb-8 max-w-xs text-center">
                    Annihilated all {VICTORY_KILL_THRESHOLD} opponents! Legendary performance! The AI trembles before your skill.
                  </p>
                )}
                <div className="flex gap-4">
                  <button
                    id="play-again-btn"
                    onClick={() => window.location.reload()}
                    className="px-8 py-3 rounded-xl font-bold bg-gradient-to-r from-accent-purple to-accent-cyan text-white
                               hover:opacity-90 transition-all transform hover:scale-105 active:scale-95 shadow-lg"
                  >
                    ⚡ Play Again
                  </button>
                  <button
                    onClick={() => router.push('/')}
                    className="px-8 py-3 rounded-xl font-bold bg-bg-card border-2 border-bg-border text-slate-300
                               hover:border-accent-purple hover:bg-bg-card/80 transition-all transform hover:scale-105 active:scale-95"
                  >
                    🏛 Choose Opponent
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Attack bar */}
        {!isFullscreen && (
          <div className="flex flex-col items-center gap-3">
            <AttackBar
              cooldowns={cooldowns}
              onAttack={handleAttackButton}
              disabled={gamePhase !== 'playing'}
            />
            <p className="text-slate-500 text-xs font-mono uppercase tracking-widest">
              WASD move · J melee · K ranged · L magic · Esc pause
            </p>
            <p className="text-slate-600 text-[10px] font-mono">
              Spam one attack too long and they'll gain 75% resistance to it — mix it up
            </p>
          </div>
        )}

        {/* AI Stats below game - full width grid */}
        {!isFullscreen && (
          <div className="w-full overflow-y-auto max-h-[280px]">
            <AIStatsPanel
              opponentName={opponentName || 'Loading...'}
              genome={genome}
              attackBias={attackBias}
              behaviorWeights={behaviorWeights}
              kills={killCount}
              rounds={roundCount}
            />
          </div>
        )}
      </div>

      {/* In-match popups */}
      <div className="fixed top-24 right-6 z-40 pointer-events-none max-w-sm">
        {evolutionNotifications.map((notif) => {
          const meta = POPUP_META[notif.kind];
          const accent = notif.kind === 'intro' && opponentName ? OPPONENT_COLOR[opponentName] : undefined;
          return (
            <div key={notif.id} className="mb-3 animate-float-up pointer-events-auto">
              <div
                className="evo-popup"
                style={accent ? { borderColor: accent, boxShadow: `0 0 24px ${accent}55` } : undefined}
              >
                <div className="evo-title mb-0.5" style={accent ? { color: accent } : undefined}>
                  {meta.icon} {meta.label}
                </div>
                <div className="text-sm text-slate-200 leading-snug">{notif.message}</div>
              </div>
            </div>
          );
        })}
      </div>
    </main>
  );
}
