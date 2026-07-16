'use client';

import { AttackType, ASAD_STATS } from '@evo-duel/shared';

interface AttackBarProps {
  cooldowns: Record<AttackType, number>;
  onAttack: (type: AttackType) => void;
  disabled?: boolean;
}

const ATTACK_CONFIG: Array<{
  type: AttackType;
  label: string;
  key: string;
  icon: string;
  desc: string;
}> = [
  { type: 'melee', label: 'Melee', key: 'J', icon: '⚔', desc: '80px AOE · Fast' },
  { type: 'range', label: 'Range', key: 'K', icon: '🏹', desc: 'Projectile · Mid' },
  { type: 'magic', label: 'Magic', key: 'L', icon: '✨', desc: 'Slow AOE · Heavy' },
];

export default function AttackBar({ cooldowns, onAttack, disabled }: AttackBarProps) {
  return (
    <div className="flex gap-3 justify-center">
      {ATTACK_CONFIG.map(({ type, label, key, icon, desc }) => {
        const cd = cooldowns[type] ?? 0;
        const maxCd = ASAD_STATS.attackCooldowns[type];
        const pct = cd > 0 ? (cd / maxCd) * 100 : 0;
        const isReady = cd <= 0;

        return (
          <button
            key={type}
            id={`attack-${type}`}
            className={`attack-btn attack-btn-${type} flex-1 max-w-[120px]`}
            onClick={() => onAttack(type)}
            disabled={disabled || !isReady}
          >
            <span className="text-2xl">{icon}</span>
            <span className="text-sm font-bold">{label}</span>
            <span className="text-[10px] opacity-60">{desc}</span>
            <div className="flex items-center gap-1 mt-1">
              <kbd className="text-[9px] border border-current opacity-60 px-1 rounded font-mono">
                {key}
              </kbd>
              {cd > 0 && (
                <span className="text-[10px] opacity-70 font-mono">
                  {cd.toFixed(1)}s
                </span>
              )}
            </div>

            {/* Cooldown fill overlay */}
            {pct > 0 && (
              <div
                className="cooldown-overlay"
                style={{ height: `${pct}%` }}
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
