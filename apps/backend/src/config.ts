import 'dotenv/config';

// ─────────────────────────────────────────────────────────────────────────────
// Centralized environment / server configuration
// ─────────────────────────────────────────────────────────────────────────────

export const config = {
  port: parseInt(process.env.PORT ?? '3001', 10),
  frontendUrl: process.env.FRONTEND_URL ?? 'http://localhost:3000',
  socket: {
    transports: ['websocket', 'polling'] as ('websocket' | 'polling')[],
  },
  /** Shared secret required (via `x-admin-password` header) to write admin config */
  adminPassword: process.env.ADMIN_PASSWORD ?? 'admin123',
} as const;
