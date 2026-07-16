'use client';

import { useEffect, useState } from 'react';
import { GameConfigPayload, EnemyType, AttackType } from '@evo-duel/shared';
import { fetchGameConfig, saveGameConfig, resetGameConfig } from '@/lib/config';

const ENEMY_TYPES: EnemyType[] = ['brute', 'specter', 'archer', 'tank', 'wisp'];
const ENEMY_LABELS: Record<EnemyType, string> = {
  brute: 'Brute',
  specter: 'Specter',
  archer: 'Archer',
  tank: 'Wizard',
  wisp: 'Wisp',
};
const ATTACK_TYPES: AttackType[] = ['melee', 'range', 'magic'];
const ATTACK_LABELS: Record<AttackType, string> = { melee: 'Melee', range: 'Range', magic: 'Magic' };

const SESSION_KEY = 'evo-duel-admin-password';

export default function AdminPage() {
  const [password, setPassword] = useState('');
  const [unlocked, setUnlocked] = useState(false);
  const [config, setConfig] = useState<GameConfigPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  useEffect(() => {
    const saved = sessionStorage.getItem(SESSION_KEY);
    if (saved) {
      setPassword(saved);
      setUnlocked(true);
    }
    fetchGameConfig().then((c) => {
      setConfig(c);
      setLoading(false);
    });
  }, []);

  const handleUnlock = () => {
    if (!password) return;
    sessionStorage.setItem(SESSION_KEY, password);
    setUnlocked(true);
  };

  const updateAsadHp = (v: number) => {
    setConfig((c) => (c ? { ...c, asad: { ...c.asad, maxHp: v } } : c));
  };

  const updateAsadDamage = (type: AttackType, v: number) => {
    setConfig((c) =>
      c ? { ...c, asad: { ...c.asad, attackDamage: { ...c.asad.attackDamage, [type]: v } } } : c
    );
  };

  const updateEnemy = (type: EnemyType, field: 'maxHp' | 'attackDamage', v: number) => {
    setConfig((c) =>
      c
        ? { ...c, enemies: { ...c.enemies, [type]: { ...c.enemies[type], [field]: v } } }
        : c
    );
  };

  const handleSave = async () => {
    if (!config) return;
    setSaving(true);
    setStatus(null);
    const result = await saveGameConfig(password, config);
    setSaving(false);
    if (result.ok) {
      setConfig(result.config);
      setStatus({ kind: 'ok', text: 'Saved! Changes apply to the next match started.' });
    } else {
      setStatus({ kind: 'error', text: result.error });
      if (result.error.toLowerCase().includes('password') || result.error.toLowerCase().includes('401')) {
        sessionStorage.removeItem(SESSION_KEY);
        setUnlocked(false);
      }
    }
  };

  const handleReset = async () => {
    setSaving(true);
    setStatus(null);
    const result = await resetGameConfig(password);
    setSaving(false);
    if (result.ok) {
      setConfig(result.config);
      setStatus({ kind: 'ok', text: 'Reset to built-in defaults.' });
    } else {
      setStatus({ kind: 'error', text: result.error });
    }
  };

  if (loading) {
    return (
      <main className="min-h-screen flex items-center justify-center text-slate-400">
        Loading config...
      </main>
    );
  }

  if (!unlocked) {
    return (
      <main className="min-h-screen flex items-center justify-center px-6">
        <div className="glass-card p-8 w-full max-w-sm">
          <h1 className="text-2xl font-display text-white mb-1">Admin Dashboard</h1>
          <p className="text-slate-500 text-sm mb-6">Enter the admin password to continue.</p>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleUnlock()}
            placeholder="Password"
            className="w-full px-3 py-2 rounded-lg bg-bg-panel border border-bg-border text-slate-200 mb-4 focus:outline-none focus:border-accent-purple"
            autoFocus
          />
          <button
            onClick={handleUnlock}
            className="w-full py-2.5 rounded-lg font-bold bg-gradient-to-r from-accent-purple to-accent-cyan text-white hover:opacity-90 transition-all"
          >
            Unlock
          </button>
        </div>
      </main>
    );
  }

  if (!config) return null;

  return (
    <main className="min-h-screen px-6 py-12 max-w-4xl mx-auto">
      <div className="mb-8">
        <h1 className="text-3xl font-display text-white mb-1">Admin Dashboard</h1>
        <p className="text-slate-500 text-sm">
          Edit health and attack power for {config.playerName} and each enemy spawn type.
        </p>
      </div>

      {status && (
        <div
          className={`mb-6 px-4 py-3 rounded-xl text-sm ${
            status.kind === 'ok'
              ? 'bg-accent-purple/10 border border-accent-purple/30 text-accent-purple'
              : 'bg-red-950/40 border border-red-800/60 text-red-300'
          }`}
        >
          {status.text}
        </div>
      )}

      {/* Player character */}
      <div className="glass-card p-6 mb-6">
        <h2 className="text-lg font-bold text-accent-gold mb-4">Player Character</h2>

        <label className="block text-xs text-slate-500 uppercase tracking-wider mb-1">Name</label>
        <input
          type="text"
          value={config.playerName}
          onChange={(e) => setConfig((c) => (c ? { ...c, playerName: e.target.value } : c))}
          className="w-full px-3 py-2 rounded-lg bg-bg-panel border border-bg-border text-slate-200 mb-4 focus:outline-none focus:border-accent-purple"
        />

        <label className="block text-xs text-slate-500 uppercase tracking-wider mb-1">Max HP</label>
        <input
          type="number"
          min={1}
          value={config.asad.maxHp}
          onChange={(e) => updateAsadHp(Number(e.target.value))}
          className="w-full px-3 py-2 rounded-lg bg-bg-panel border border-bg-border text-slate-200 mb-4 focus:outline-none focus:border-accent-purple"
        />

        <label className="block text-xs text-slate-500 uppercase tracking-wider mb-2">Attack Power</label>
        <div className="grid grid-cols-3 gap-3">
          {ATTACK_TYPES.map((type) => (
            <div key={type}>
              <div className="text-xs text-slate-500 mb-1">{ATTACK_LABELS[type]}</div>
              <input
                type="number"
                min={0}
                value={config.asad.attackDamage[type]}
                onChange={(e) => updateAsadDamage(type, Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg bg-bg-panel border border-bg-border text-slate-200 focus:outline-none focus:border-accent-purple"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Enemy spawns */}
      <div className="glass-card p-6 mb-6">
        <h2 className="text-lg font-bold text-accent-gold mb-4">Enemy Spawns</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {ENEMY_TYPES.map((type) => (
            <div key={type} className="bg-bg-panel/60 rounded-xl p-4 border border-bg-border/60">
              <div className="font-semibold text-slate-200 mb-3">{ENEMY_LABELS[type]}</div>
              <label className="block text-xs text-slate-500 mb-1">Max HP</label>
              <input
                type="number"
                min={1}
                value={config.enemies[type].maxHp}
                onChange={(e) => updateEnemy(type, 'maxHp', Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg bg-bg-card border border-bg-border text-slate-200 mb-3 focus:outline-none focus:border-accent-purple"
              />
              <label className="block text-xs text-slate-500 mb-1">Attack Power</label>
              <input
                type="number"
                min={0}
                value={config.enemies[type].attackDamage}
                onChange={(e) => updateEnemy(type, 'attackDamage', Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg bg-bg-card border border-bg-border text-slate-200 focus:outline-none focus:border-accent-purple"
              />
            </div>
          ))}
        </div>
      </div>

      <div className="flex gap-4">
        <button
          onClick={handleSave}
          disabled={saving}
          className="flex-1 py-3 rounded-xl font-bold bg-gradient-to-r from-accent-purple to-accent-cyan text-white hover:opacity-90 transition-all disabled:opacity-50"
        >
          {saving ? 'Saving...' : '💾 Save Changes'}
        </button>
        <button
          onClick={handleReset}
          disabled={saving}
          className="px-6 py-3 rounded-xl font-bold bg-bg-card border-2 border-bg-border text-slate-300 hover:border-accent-gold transition-all disabled:opacity-50"
        >
          Reset to Defaults
        </button>
      </div>
    </main>
  );
}
