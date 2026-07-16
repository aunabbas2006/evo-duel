'use client';

import { Genome, AttackBias, BehaviorWeights } from '@evo-duel/shared';

interface AIStatsPanelProps {
  opponentName: string;
  genome: Genome | null;
  attackBias: AttackBias;
  behaviorWeights: BehaviorWeights;
  generation?: number;
  kills: number;
  rounds: number;
}

const BIAS_COLORS = {
  melee: '#ef4444',
  range: '#22c55e',
  magic: '#a855f7',
};

export default function AIStatsPanel({
  opponentName,
  genome,
  attackBias,
  behaviorWeights,
  generation = 0,
  kills,
  rounds,
}: AIStatsPanelProps) {
  const { aggressionScore, speedMod, attackRateMod } = behaviorWeights;
  const aggressPct = Math.round(aggressionScore * 100);

  return (
    <div className="flex flex-col gap-4 w-full">
      {/* Header + Quick Stats - Horizontal Layout */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {/* Opponent Header */}
        <div className="glass-card p-4 md:col-span-1">
          <div className="flex items-center justify-between mb-2">
            <h3 className="font-bold text-white text-sm">{opponentName}</h3>
            <span className="text-xs bg-accent-purple/30 px-2 py-1 rounded-full text-accent-purple font-mono">
              Gen {generation}
            </span>
          </div>
          <p className="text-slate-500 text-[10px]">AI Profile</p>
        </div>

        {/* Session score */}
        <div className="glass-card p-4 md:col-span-1 flex flex-col items-center justify-center gap-1">
          <div className="text-3xl font-bold text-accent-gold">⚔ {kills}</div>
          <div className="text-[10px] text-slate-500 uppercase tracking-wider">Kills this battle</div>
          <div className="text-xs text-slate-400 font-mono mt-1">{rounds} attacks thrown</div>
        </div>

        {/* Attack Bias - compact inline */}
        <div className="glass-card p-4 md:col-span-1">
          <p className="text-xs text-slate-500 mb-3 font-semibold uppercase tracking-wider">Attack Pattern</p>
          <div className="space-y-1.5">
            {(['melee', 'range', 'magic'] as const).map((t) => (
              <div key={t} className="flex items-center gap-2">
                <div className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: BIAS_COLORS[t] }} />
                <span className="text-xs text-slate-400 flex-1 capitalize">{t}</span>
                <span className="text-xs font-mono font-semibold" style={{ color: BIAS_COLORS[t] }}>
                  {Math.round(attackBias[t] * 100)}%
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Behavior & Enemy Adaptations */}
        <div className="glass-card p-4 md:col-span-1">
          <p className="text-xs text-slate-500 mb-3 font-semibold uppercase tracking-wider">AI Response</p>
          <div className="space-y-2">
            <div className="text-center">
              <div className="text-lg font-bold" style={{
                color: aggressPct > 65 ? '#ef4444' : aggressPct > 35 ? '#f59e0b' : '#22c55e'
              }}>
                {aggressPct}%
              </div>
              <div className="text-[10px] text-slate-500">Your Aggression</div>
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[10px]">
              <div className="bg-bg-panel/60 rounded p-1.5 text-center">
                <span style={{ color: speedMod > 1 ? '#ef4444' : '#22c55e' }} className="font-bold">
                  {speedMod.toFixed(2)}×
                </span>
                <div className="text-slate-600 text-[8px]">Speed</div>
              </div>
              <div className="bg-bg-panel/60 rounded p-1.5 text-center">
                <span style={{ color: attackRateMod > 1 ? '#ef4444' : '#22c55e' }} className="font-bold">
                  {attackRateMod.toFixed(2)}×
                </span>
                <div className="text-slate-600 text-[8px]">Rate</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Enemy Types Legend - full width below */}
      <div className="glass-card p-3">
        <p className="text-xs text-slate-500 mb-2 font-semibold uppercase tracking-wider">
          Enemy Types Reference
        </p>
        <div className="grid grid-cols-3 md:grid-cols-5 gap-2">
          {[
            { color: '#ef4444', name: 'Brute', resist: '⚔ Melee' },
            { color: '#a855f7', name: 'Specter', resist: '✨ Magic' },
            { color: '#22c55e', name: 'Archer', resist: '🏹 Range' },
            { color: '#7c3aed', name: 'Wizard', resist: '✨ Magic' },
            { color: '#06b6d4', name: 'Wisp', resist: '✨ Magic' },
          ].map((e) => (
            <div key={e.name} className="bg-bg-panel/40 rounded-lg p-2 text-center text-[10px]">
              <div className="w-2.5 h-2.5 rounded-full mx-auto mb-1 flex-shrink-0" style={{ background: e.color }} />
              <div className="font-semibold text-slate-300">{e.name}</div>
              <div className="text-slate-600 text-[8px]">{e.resist}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
