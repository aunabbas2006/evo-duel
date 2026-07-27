import { Server, Socket } from 'socket.io';
import {
  JoinGamePayload,
  PlayerAttackPayload,
  PlayerMovePayload,
  EnemyKilledPayload,
  GameOverPayload,
  GameStartedPayload,
  EnemySpawnedPayload,
  BehaviorUpdatePayload,
  GameEndedPayload,
  GenomeMutatedPayload,
  BEHAVIOR_UPDATE_INTERVAL_MS,
  ARENA_WIDTH,
  ARENA_HEIGHT,
} from '@evo-duel/shared';
import { prisma } from '../db/client';
import { gameSessionService } from '../services/GameSessionService';
import { markovAttackService } from '../services/MarkovAttackService';
import { enqueueEvolution } from '../queues/evolutionQueue';
import { spawnService } from '../services/SpawnService';

/**
 * Registers all Socket.io game event handlers on a connected socket.
 */
export function registerGameHandlers(io: Server, socket: Socket): void {
  let behaviorInterval: ReturnType<typeof setInterval> | null = null;

  // ── join_game ─────────────────────────────────────────────────────────────
  socket.on('join_game', async (payload: JoinGamePayload) => {
    try {
      const { opponentId, userId } = payload;

      const opp = await prisma.opponent.findUniqueOrThrow({
        where: { id: opponentId },
      });

      // Validate opponent belongs to user (if userId provided)
      // For anonymous (userId=null), opponent must also be shared (opp.userId=null)
      if (userId) {
        if (opp.userId !== userId) {
          return socket.emit('error', { message: 'Opponent not found' });
        }
      } else {
        if (opp.userId !== null) {
          return socket.emit('error', { message: 'Opponent not found' });
        }
      }

      const session = await gameSessionService.createSession(opponentId, userId);

      // Join a socket room for this session
      socket.join(session.sessionId);

      // Compute initial spawns (no attack history yet → genome base biases)
      const attackBias = { melee: 0.33, range: 0.33, magic: 0.34 };
      const { spawnBias_brute, spawnBias_specter, spawnBias_archer, spawnBias_tank, spawnBias_wisp } = session.genome;
      const totalBias = spawnBias_brute + spawnBias_specter + spawnBias_archer + spawnBias_tank + spawnBias_wisp;

      const initialEnemies = await Promise.all(
        Array.from({ length: 4 }, async (_, i) => {
          const { spawnService } = await import('../services/SpawnService');
          const decisions = await spawnService.decideSpawn(
            opponentId,
            attackBias,
            session.genome,
            { x: ARENA_WIDTH / 2, y: ARENA_HEIGHT / 2 },
            i // pass i to simulate mock current count to ensure we get a single spawn decision per loop
          );
          return decisions[0] ?? null;
        })
      );

      const validInitial = initialEnemies.filter(Boolean);

      const gameStarted: GameStartedPayload = {
        sessionId: session.sessionId,
        opponentName: opp.name,
        genome: session.genome,
        initialEnemies: validInitial as any,
        arenaWidth: ARENA_WIDTH,
        arenaHeight: ARENA_HEIGHT,
      };

      socket.emit('game_started', gameStarted);

      // Start Utility AI behavior update loop
      behaviorInterval = setInterval(() => {
        const weights = gameSessionService.getBehaviorWeights(session.sessionId);
        if (!weights) return;

        const bias = markovAttackService.computeAttackBias(
          session.attackHistory
        );

        const update: BehaviorUpdatePayload = {
          weights,
          attackBias: bias,
        };
        socket.emit('behavior_update', update);
      }, BEHAVIOR_UPDATE_INTERVAL_MS);

      console.log(
        `[Socket] 🎮 New game — session=${session.sessionId} opponent=${opp.name}`
      );
    } catch (err) {
      console.error('[Socket] join_game error:', err);
      socket.emit('error', { message: 'Failed to start game' });
    }
  });

  // ── player_attack ─────────────────────────────────────────────────────────
  socket.on('player_attack', async (payload: PlayerAttackPayload) => {
    try {
      const { sessionId, attackType, position, hitEnemyIds } = payload;
      const session = gameSessionService.getSession(sessionId);
      if (!session) return;

      const result = await gameSessionService.processPlayerAttack(
        sessionId,
        attackType,
        position,
        payload.hitEnemyIds?.length ?? 0
      );

      if (!result) return;

      const { attackBias } = result;

      // Broadcast updated attack bias only (no spawning on attack)
      socket.emit('attack_bias_update', { attackBias });
    } catch (err) {
      console.error('[Socket] player_attack error:', err);
    }
  });

  // ── player_move ───────────────────────────────────────────────────────────
  socket.on('player_move', async (payload: PlayerMovePayload) => {
    try {
      await gameSessionService.processPlayerMove(
        payload.sessionId,
        payload.position
      );
    } catch (err) {
      console.error('[Socket] player_move error:', err);
    }
  });

  // ── enemy_killed ──────────────────────────────────────────────────────────
  socket.on('enemy_killed', async (payload: EnemyKilledPayload & { currentEnemyCount?: number; playerPos?: { x: number; y: number } }) => {
    try {
      const result = await gameSessionService.processEnemyKilled(
        payload.sessionId,
        payload.enemyType,
        payload.killedByAttack,
        payload.playerPos || { x: ARENA_WIDTH / 2, y: ARENA_HEIGHT / 2 },
        payload.currentEnemyCount ?? 0,
        payload.aliveSeconds ?? 0
      );

      if (!result) return;

      const { spawns, mutation } = result;

      if (spawns.length > 0) {
        const session = gameSessionService.getSession(payload.sessionId);
        if (session) {
          const attackBias = markovAttackService.computeAttackBias(session.attackHistory);
          const spawnPayload: EnemySpawnedPayload = {
            enemies: spawns,
            attackBias,
          };
          socket.emit('enemy_spawned', spawnPayload);
        }
      }

      if (mutation) {
        const mutatedPayload: GenomeMutatedPayload = { genome: mutation.genome };
        socket.emit('genome_mutated', mutatedPayload);
      }
    } catch (err) {
      console.error('[Socket] enemy_killed error:', err);
    }
  });

  // ── game_over ─────────────────────────────────────────────────────────────
  socket.on('game_over', async (payload: GameOverPayload) => {
    try {
      if (behaviorInterval) {
        clearInterval(behaviorInterval);
        behaviorInterval = null;
      }

      const session = await gameSessionService.finalizeSession(
        payload.sessionId,
        payload.playerWon
      );

      if (!session) return;

      // Track the player's best kill count against this opponent
      const opp = await prisma.opponent.findUnique({
        where: { id: session.opponentId },
        select: { highScore: true },
      });
      if (opp && payload.totalKills > opp.highScore) {
        await prisma.opponent.update({
          where: { id: session.opponentId },
          data: { highScore: payload.totalKills },
        });
        console.log(`[Socket] 🏆 New high score vs opponent: ${payload.totalKills} kills`);
      }

      // Enqueue GA evolution job
      await enqueueEvolution(
        session.opponentId,
        payload.playerWon,
        payload.roundsPlayed,
        session.userId
      );

      const gameEnded: GameEndedPayload = {
        playerWon: payload.playerWon,
        genomeDiff: {},
        newGeneration: -1, // will be updated by GA job async
      };

      socket.emit('game_ended', gameEnded);

      console.log(
        `[Socket] 🏁 Game ended — session=${payload.sessionId} ` +
        `playerWon=${payload.playerWon} rounds=${payload.roundsPlayed}`
      );
    } catch (err) {
      console.error('[Socket] game_over error:', err);
    }
  });

  // ── disconnect ────────────────────────────────────────────────────────────
  socket.on('disconnect', () => {
    if (behaviorInterval) {
      clearInterval(behaviorInterval);
      behaviorInterval = null;
    }
    console.log(`[Socket] 🔌 Disconnected: ${socket.id}`);
  });
}
