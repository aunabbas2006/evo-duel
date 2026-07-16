'use client';

import { useState, forwardRef, useImperativeHandle } from 'react';

interface EvolutionNotification {
  id: string;
  message: string;
  type: 'evolution' | 'milestone' | 'info';
  duration: number;
}

export interface EvolutionPopupHandle {
  show: (message: string, type?: 'evolution' | 'milestone' | 'info', duration?: number) => void;
}

const EvolutionPopup = forwardRef<EvolutionPopupHandle, { onNotification?: (n: EvolutionNotification) => void }>(
  ({ onNotification }, ref) => {
    const [notifications, setNotifications] = useState<EvolutionNotification[]>([]);

    const show = (message: string, type: 'evolution' | 'milestone' | 'info' = 'info', duration = 4000) => {
      const id = Date.now().toString();
      const notification: EvolutionNotification = { id, message, type, duration };

      setNotifications((prev) => [...prev, notification]);
      onNotification?.(notification);

      setTimeout(() => {
        setNotifications((prev) => prev.filter((n) => n.id !== id));
      }, duration);
    };

    useImperativeHandle(ref, () => ({ show }), []);

    return (
      <div className="fixed top-24 right-6 z-40 pointer-events-none max-w-sm">
        {notifications.map((notif) => (
          <div
            key={notif.id}
            className="mb-3 animate-float-up pointer-events-auto"
          >
            {notif.type === 'evolution' && (
              <div className="glass-card p-4 border-l-4 border-accent-gold bg-gradient-to-r from-accent-gold/10 to-transparent">
                <div className="font-bold text-accent-gold mb-1">🧬 AI EVOLUTION</div>
                <div className="text-sm text-slate-300">{notif.message}</div>
              </div>
            )}
            {notif.type === 'milestone' && (
              <div className="glass-card p-4 border-l-4 border-accent-purple bg-gradient-to-r from-accent-purple/10 to-transparent">
                <div className="font-bold text-accent-purple mb-1">⚡ MILESTONE</div>
                <div className="text-sm text-slate-300">{notif.message}</div>
              </div>
            )}
            {notif.type === 'info' && (
              <div className="glass-card p-3 border-l-4 border-accent-cyan bg-gradient-to-r from-accent-cyan/10 to-transparent">
                <div className="text-sm text-slate-300">ℹ {notif.message}</div>
              </div>
            )}
          </div>
        ))}
      </div>
    );
  }
);

EvolutionPopup.displayName = 'EvolutionPopup';

export default EvolutionPopup;
