'use client';

import { OpponentRecord } from '@evo-duel/shared';

interface OpponentCardProps {
  opponent: OpponentRecord;
  isSelected: boolean;
  onSelect: () => void;
}

const NAME_ICONS: Record<string, string> = {
  Berserker: '🪓',
  Fortress: '🛡',
  Trickster: '🎭',
  Economist: '📊',
  Balanced: '⚖',
};

const NAME_COLORS: Record<string, string> = {
  Berserker: '#ef4444',
  Fortress: '#f97316',
  Trickster: '#a855f7',
  Economist: '#22c55e',
  Balanced: '#06b6d4',
};

export default function OpponentCard({ opponent, isSelected, onSelect }: OpponentCardProps) {
  const color = NAME_COLORS[opponent.name] ?? '#94a3b8';
  const icon = NAME_ICONS[opponent.name] ?? '🤖';

  return (
    <button
      id={`opponent-card-${opponent.id}`}
      className={`opponent-card text-left w-full transition-all ${
        isSelected
          ? 'border-accent-purple glow-box-purple scale-[1.02]'
          : ''
      }`}
      onClick={onSelect}
      style={isSelected ? { borderColor: color } : {}}
    >
      {/* Top stripe */}
      <div
        className="absolute top-0 left-0 right-0 h-1 rounded-t-2xl"
        style={{ background: isSelected ? color : 'transparent' }}
      />

      {/* Header */}
      <div className="flex items-center gap-2 mb-3">
        <span className="text-2xl">{icon}</span>
        <div>
          <h3 className="font-bold text-white text-sm leading-tight">{opponent.name}</h3>
          <p className="text-slate-500 text-[10px] font-mono">Gen {opponent.generation}</p>
        </div>
      </div>

      {/* High score */}
      <div className="flex items-center justify-between rounded-lg bg-black/25 border border-bg-border/60 px-3 py-2.5 mb-1">
        <div>
          <div className="text-[10px] uppercase tracking-widest text-slate-500">High Score</div>
          <div className="text-2xl font-bold leading-tight" style={{ color }}>
            {opponent.highScore ?? 0}
            <span className="text-[10px] text-slate-500 font-normal ml-1">kills</span>
          </div>
        </div>
        <span className="text-2xl opacity-80">🏆</span>
      </div>
      <div className="text-[10px] text-slate-600 text-right">
        {opponent.totalGames} battles fought
      </div>

      {/* Selected indicator */}
      {isSelected && (
        <div
          className="mt-3 text-center text-[10px] font-semibold py-1 rounded-md"
          style={{ background: `${color}20`, color }}
        >
          Selected ✓
        </div>
      )}
    </button>
  );
}
