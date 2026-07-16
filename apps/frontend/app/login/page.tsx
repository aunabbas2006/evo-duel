'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { apiLogin, apiRegister, getStoredUser } from '@/lib/auth';

type Mode = 'login' | 'register';

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (getStoredUser()) router.replace('/');
  }, [router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'register') {
        await apiRegister(username.trim(), password);
      } else {
        await apiLogin(username.trim(), password);
      }
      router.replace('/');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-6">
      <div className="w-full max-w-sm">
        {/* Logo */}
        <div className="text-center mb-10">
          <h1 className="text-5xl font-black tracking-tight mb-2">
            <span className="text-white">EVO</span>
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-accent-purple to-accent-cyan">
              -DUEL
            </span>
          </h1>
          <p className="text-slate-500 text-sm">Sign in to track your battles</p>
        </div>

        {/* Card */}
        <div className="glass-card p-8">
          {/* Mode toggle */}
          <div className="flex rounded-lg overflow-hidden border border-bg-border mb-7 text-sm font-semibold">
            {(['login', 'register'] as Mode[]).map((m) => (
              <button
                key={m}
                onClick={() => { setMode(m); setError(''); }}
                className={`flex-1 py-2 transition-colors duration-150 ${
                  mode === m
                    ? 'bg-accent-purple text-white'
                    : 'bg-bg-panel text-slate-400 hover:text-slate-200'
                }`}
              >
                {m === 'login' ? 'Sign In' : 'Register'}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1.5 font-medium uppercase tracking-wide">
                Username
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. don_warrior"
                maxLength={20}
                required
                className="w-full bg-bg-panel border border-bg-border rounded-lg px-4 py-2.5 text-slate-200
                           placeholder-slate-600 focus:outline-none focus:border-accent-purple transition-colors"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1.5 font-medium uppercase tracking-wide">
                Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'register' ? 'At least 6 characters' : ''}
                required
                className="w-full bg-bg-panel border border-bg-border rounded-lg px-4 py-2.5 text-slate-200
                           placeholder-slate-600 focus:outline-none focus:border-accent-purple transition-colors"
              />
            </div>

            {error && (
              <p className="text-red-400 text-sm bg-red-950/30 border border-red-800/50 rounded-lg px-3 py-2">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl font-bold text-lg bg-gradient-to-r from-accent-purple to-accent-cyan
                         text-white hover:opacity-90 transition-opacity disabled:opacity-50 mt-2"
            >
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  {mode === 'login' ? 'Signing in…' : 'Creating account…'}
                </span>
              ) : (
                mode === 'login' ? '⚔ Sign In' : '⚔ Create Account'
              )}
            </button>
          </form>
        </div>

        <p className="text-center text-slate-600 text-xs mt-6">
          You can also{' '}
          <button
            onClick={() => router.replace('/')}
            className="text-slate-400 hover:text-slate-200 underline transition-colors"
          >
            play as a guest
          </button>{' '}
          — your kills still count.
        </p>
      </div>
    </main>
  );
}
