'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { OpponentRecord } from '@evo-duel/shared';
import OpponentCard from '@/components/OpponentCard';
import { fetchGameConfig } from '@/lib/config';
import { getStoredUser, clearAuth, type AuthUser } from '@/lib/auth';
import { connectSocket } from '@/lib/socket';

const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL ?? 'http://localhost:3001';

export default function HomePage() {
  const router = useRouter();
  const [opponents, setOpponents] = useState<OpponentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<OpponentRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [playerName, setPlayerName] = useState('Don');
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);

  const loadOpponents = (user: AuthUser | null) => {
    setLoading(true);
    const url = user ? `${BACKEND_URL}/api/opponents?userId=${user.id}` : `${BACKEND_URL}/api/opponents`;
    fetch(url)
      .then((r) => r.json())
      .then((data) => {
        setOpponents(data);
        setLoading(false);
      })
      .catch(() => {
        setError('Cannot connect to backend. Make sure it is running on port 3001.');
        setLoading(false);
      });
  };

  useEffect(() => {
    // Pre-connect socket on home page load to warm up connection for faster fight start
    connectSocket();

    const user = getStoredUser();
    setAuthUser(user);
    loadOpponents(user);
    fetchGameConfig().then((c) => setPlayerName(c.playerName));
    // Runs once on mount only — do not add `authUser` here, it's derived from
    // localStorage (a fresh object every read) and would re-fire forever.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLogout = () => {
    clearAuth();
    setAuthUser(null);
    loadOpponents(null);
  };

  const handlePlay = () => {
    if (selected) router.push(`/game/${selected.id}`);
  };

  return (
    <main className="min-h-screen flex flex-col items-center px-6 py-12">
      {/* ── Auth bar ─────────────────────────────────────────────────────── */}
      <div className="absolute top-4 right-6 flex items-center gap-3 text-sm">
        {authUser ? (
          <>
            <span className="text-slate-400">
              ⚔ <span className="text-slate-200 font-semibold">{authUser.username}</span>
            </span>
            <button
              onClick={handleLogout}
              className="px-3 py-1 rounded-lg border border-bg-border text-slate-500 hover:text-slate-200 hover:border-slate-500 transition-colors text-xs"
            >
              Sign out
            </button>
          </>
        ) : (
          <button
            onClick={() => router.push('/login')}
            className="px-3 py-1.5 rounded-lg bg-accent-purple/20 border border-accent-purple/40 text-accent-purple
                       hover:bg-accent-purple/30 transition-colors text-xs font-semibold"
          >
            Sign in / Register
          </button>
        )}
      </div>
      {/* ── Hero ─────────────────────────────────────────────────────────── */}
      <div className="text-center mb-14 animate-fade-in">
        <div className="inline-flex items-center gap-2 bg-bg-panel border border-bg-border px-4 py-1.5 rounded-full text-xs text-slate-400 mb-6">
          <span className="w-2 h-2 rounded-full bg-accent-green animate-pulse" />
          Genetic AI · Markov Chains · Utility AI
        </div>

        <h1 className="text-6xl md:text-7xl font-black tracking-tight mb-4">
          <span className="text-white">EVO</span>
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-accent-purple to-accent-cyan">
            -DUEL
          </span>
        </h1>

        <p className="text-slate-400 text-lg max-w-xl mx-auto leading-relaxed">
          Fight against <strong className="text-slate-200">{playerName}</strong> — but the enemies{' '}
          <em>learn</em>. They study your attack patterns, predict your movement,
          and evolve between sessions using real genetic algorithms.
        </p>

        {/* Controls legend */}
        <div className="flex justify-center gap-6 mt-8 text-sm text-slate-500">
          <div className="flex items-center gap-2">
            <kbd className="bg-bg-card border border-bg-border px-2 py-1 rounded text-xs font-mono text-slate-300">WASD</kbd>
            <span>Move</span>
          </div>
          <div className="flex items-center gap-2">
            <kbd className="bg-red-950 border border-red-800 px-2 py-1 rounded text-xs font-mono text-red-300">J</kbd>
            <span>Melee</span>
          </div>
          <div className="flex items-center gap-2">
            <kbd className="bg-green-950 border border-green-800 px-2 py-1 rounded text-xs font-mono text-green-300">K</kbd>
            <span>Range</span>
          </div>
          <div className="flex items-center gap-2">
            <kbd className="bg-purple-950 border border-purple-800 px-2 py-1 rounded text-xs font-mono text-purple-300">L</kbd>
            <span>Magic</span>
          </div>
        </div>
      </div>

      {/* ── Error state ───────────────────────────────────────────────────── */}
      {error && (
        <div className="glass-card border-red-800 bg-red-950/20 p-6 max-w-lg text-center mb-8">
          <p className="text-red-400 font-medium">⚠ {error}</p>
          <p className="text-slate-500 text-sm mt-2">
            Run <code className="text-slate-300 font-mono">npm run docker:up && npm run db:seed && npm run dev</code>
          </p>
        </div>
      )}

      {/* ── Loading ───────────────────────────────────────────────────────── */}
      {loading && !error && (
        <div className="flex items-center gap-3 text-slate-400">
          <div className="w-5 h-5 border-2 border-accent-purple border-t-transparent rounded-full animate-spin" />
          Loading opponents...
        </div>
      )}

      {/* ── Opponent grid ─────────────────────────────────────────────────── */}
      {!loading && !error && (
        <>
          <div className="w-full max-w-5xl mb-8">
            <h2 className="text-xl font-bold text-slate-300 mb-1">
              Choose Your Opponent
            </h2>
            <p className="text-slate-500 text-sm mb-6">
              Each AI has a unique genome. It will evolve after every match.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
              {opponents.map((opp) => (
                <OpponentCard
                  key={opp.id}
                  opponent={opp}
                  isSelected={selected?.id === opp.id}
                  onSelect={() =>
                    setSelected(selected?.id === opp.id ? null : opp)
                  }
                />
              ))}
            </div>
          </div>

          {/* ── Selected preview ──────────────────────────────────────────── */}
          {selected && (
            <div className="w-full max-w-5xl glass-card p-6 animate-slide-up">
              <div className="flex flex-col md:flex-row items-start gap-8">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-3">
                    <div
                      className="w-3 h-3 rounded-full animate-pulse"
                      style={{ background: getOpponentColor(selected.name) }}
                    />
                    <h3 className="text-2xl font-bold text-white">
                      {selected.name}
                    </h3>
                    <span className="text-xs bg-bg-border px-2 py-0.5 rounded-full text-slate-400">
                      Gen {selected.generation}
                    </span>
                  </div>

                  <p className="text-slate-400 text-sm mb-4">
                    {getOpponentDesc(selected.name)}
                  </p>

                  {/* Stats row */}
                  <div className="grid grid-cols-3 gap-4 mb-6">
                    <div className="bg-bg-panel rounded-lg p-3 text-center">
                      <div className="text-2xl font-bold text-accent-gold">
                        🏆 {selected.highScore ?? 0}
                      </div>
                      <div className="text-xs text-slate-500">High Score</div>
                    </div>
                    <div className="bg-bg-panel rounded-lg p-3 text-center">
                      <div className="text-2xl font-bold text-accent-purple">
                        {selected.totalGames}
                      </div>
                      <div className="text-xs text-slate-500">Battles</div>
                    </div>
                    <div className="bg-bg-panel rounded-lg p-3 text-center">
                      <div className="text-2xl font-bold text-accent-cyan">
                        Gen {selected.generation}
                      </div>
                      <div className="text-xs text-slate-500">Evolution</div>
                    </div>
                  </div>

                  <button
                    id="play-btn"
                    onClick={handlePlay}
                    className="w-full py-3 rounded-xl font-bold text-lg bg-gradient-to-r from-accent-purple to-accent-cyan text-white
                               hover:opacity-90 hover:scale-[1.02] transition-all duration-150 shadow-lg glow-box-purple"
                  >
                    ⚔ Fight {selected.name}
                  </button>
                </div>

              </div>
            </div>
          )}
        </>
      )}

      {/* ── Footer ───────────────────────────────────────────────────────── */}
      <footer className="mt-16 text-center text-slate-600 text-xs">
        <p>Evo-Duel · Genetic AI · Markov Chains · Utility AI</p>
        <p className="mt-1 font-mono">
          5 opponents · Evolving across sessions
        </p>
      </footer>
    </main>
  );
}

function getOpponentColor(name: string): string {
  const map: Record<string, string> = {
    Berserker: '#ef4444',
    Fortress: '#f97316',
    Trickster: '#a855f7',
    Economist: '#22c55e',
    Balanced: '#06b6d4',
  };
  return map[name] ?? '#94a3b8';
}

function getOpponentDesc(name: string): string {
  const map: Record<string, string> = {
    Berserker:
      'High aggression, spawns Brutes. Rushes you relentlessly. Pattern sensitivity is low — raw power over strategy.',
    Fortress:
      'Defensive & patient. Loves spawning Wizards that bolt you from range. Slow to adapt. Best counter: rush them down with Melee.',
    Trickster:
      'Unpredictable. High pattern sensitivity. Mixes teleporting Specters and multiplying Wisps to counter your every move.',
    Economist:
      'Strategic Archer spam. Learns your patterns quickly and maintains optimal spawn efficiency.',
    Balanced:
      'The all-rounder. Equal spawn weights. A true test of adaptability — and perfect for learning the game.',
  };
  return map[name] ?? 'Unknown opponent.';
}
