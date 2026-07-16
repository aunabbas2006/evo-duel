import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import { config } from './config';
import { healthRouter } from './routes/health';
import { opponentsRouter } from './routes/opponents';
import { configRouter } from './routes/config';
import { authRouter } from './routes/auth';
import { registerGameHandlers } from './socket/gameHandler';
import { prisma } from './db/client';

// ─────────────────────────────────────────────────────────────────────────────
// Express app
// ─────────────────────────────────────────────────────────────────────────────

const app = express();
app.use(cors({ origin: config.frontendUrl, credentials: true }));
app.use(express.json());

app.use(healthRouter);
app.use('/api/opponents', opponentsRouter);
app.use('/api/config', configRouter);
app.use('/api/auth', authRouter);

// ─────────────────────────────────────────────────────────────────────────────
// Socket.io
// ─────────────────────────────────────────────────────────────────────────────

const httpServer = createServer(app);

const io = new Server(httpServer, {
  cors: {
    origin: config.frontendUrl,
    methods: ['GET', 'POST'],
    credentials: true,
  },
  transports: config.socket.transports,
});

io.on('connection', (socket) => {
  console.log(`[Socket] 🔗 Connected: ${socket.id}`);
  registerGameHandlers(io, socket);
});

// ─────────────────────────────────────────────────────────────────────────────
// Start
// ─────────────────────────────────────────────────────────────────────────────

async function bootstrap() {
  try {
    await prisma.$connect();
    console.log('✅ Database connected');

    httpServer.listen(config.port, () => {
      console.log(`\n🚀 Evo-Duel backend running on http://localhost:${config.port}`);
      console.log(`   Socket.io ready | Frontend: ${config.frontendUrl}\n`);
    });
  } catch (err) {
    console.error('❌ Failed to start:', err);
    process.exit(1);
  }
}

bootstrap();
