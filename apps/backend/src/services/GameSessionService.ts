import { v4 as uuidv4 } from 'uuid';
import {
  SessionState,
  AttackType,
  EnemyType,
  Vec2,
  Genome,
  ActionRecord,
  MovementZone,
  SpawnDecision,
  ATTACK_HISTORY_WINDOW,
  POSITION_HISTORY_WINDOW,
  MICRO_MUTATION_KILL_MILESTONES,
} from '@evo-duel/shared';
import { prisma } from '../db/client';
import { markovAttackService } from './MarkovAttackService';
import { markovMovementService } from './MarkovMovementService';
import { spawnService } from './SpawnService';
import { utilityAIService } from './UtilityAIService';
import { gaService } from './GeneticAlgorithmService';

// In-memory session store (keyed by sessionId)
const sessions = new Map<string, SessionState>();

export class GameSessionService {
  // ─── Session lifecycle ────────────────────────────────────────────────────

  async createSession(opponentId: string, userId?: string): Promise<SessionState> {
    const opp = await prisma.opponent.findUniqueOrThrow({ where: { id: opponentId } });

    const session: SessionState = {
      sessionId: uuidv4(),
      opponentId,
      userId,
      genome: JSON.parse(opp.genome as string) as Genome,
      attackHistory: [],
      positionHistory: [],
      killsByType: { brute: 0, specter: 0, archer: 0, tank: 0, wisp: 0 },
      killsByAttack: { melee: 0, range: 0, magic: 0 },
      survivalByType: {
        brute: { totalSeconds: 0, deaths: 0 },
        specter: { totalSeconds: 0, deaths: 0 },
        archer: { totalSeconds: 0, deaths: 0 },
        tank: { totalSeconds: 0, deaths: 0 },
        wisp: { totalSeconds: 0, deaths: 0 },
      },
      enemyKillsOnAsad: 0,
      totalRounds: 0,
      startTime: Date.now(),
      recentActions: [],
    };

    sessions.set(session.sessionId, session);
    return session;
  }

  getSession(sessionId: string): SessionState | undefined {
    return sessions.get(sessionId);
  }

  // ─── Player events ────────────────────────────────────────────────────────

  /**
   * Process a player attack event.
   * Updates Markov chain, computes attack bias. Spawning moved to enemy kill.
   */
  async processPlayerAttack(
    sessionId: string,
    attackType: AttackType,
    playerPos: Vec2,
    currentEnemyCount: number
  ) {
    const session = sessions.get(sessionId);
    if (!session) return null;

    // 1. Update attack history
    session.attackHistory.push(attackType);
    if (session.attackHistory.length > ATTACK_HISTORY_WINDOW) {
      session.attackHistory.shift();
    }

    // 2. Record in Markov chain (need at least 2 attacks)
    if (session.attackHistory.length >= 2) {
      await markovAttackService.recordAttack(
        session.opponentId,
        session.attackHistory.slice(-3, -1),
        attackType
      );
    }

    // 3. Log action for Utility AI
    session.recentActions.push({
      timestamp: Date.now(),
      type: 'attack',
      detail: attackType,
    });
    this.pruneActions(session);

    session.totalRounds++;

    // 4. Compute updated attack bias
    const attackBias = markovAttackService.computeAttackBias(session.attackHistory);

    return { attackBias, spawns: [] };
  }

  /**
   * Process a player move event.
   * Updates movement Markov chain.
   */
  async processPlayerMove(sessionId: string, newPos: Vec2): Promise<void> {
    const session = sessions.get(sessionId);
    if (!session) return;

    const newZone = markovMovementService.posToZone(newPos);
    const lastZone = session.positionHistory[session.positionHistory.length - 1];

    if (lastZone) {
      await markovMovementService.recordZoneTransition(
        session.opponentId,
        lastZone,
        newZone
      );
    }

    session.positionHistory.push(newZone);
    if (session.positionHistory.length > POSITION_HISTORY_WINDOW) {
      session.positionHistory.shift();
    }

    session.recentActions.push({
      timestamp: Date.now(),
      type: 'move',
      detail: `${newZone.col},${newZone.row}`,
    });
    this.pruneActions(session);
  }

  /**
   * Process enemy kill event.
   * Records kill stats and triggers spawn if below max enemy count.
   */
  async processEnemyKilled(
    sessionId: string,
    enemyType: EnemyType,
    killedByAttack: AttackType,
    playerPos: Vec2,
    currentEnemyCount: number,
    aliveSeconds = 0
  ): Promise<{ spawns: SpawnDecision[]; mutation?: { genome: Genome } } | null> {
    const session = sessions.get(sessionId);
    if (!session) return null;

    const totalBefore = Object.values(session.killsByType).reduce((s, v) => s + v, 0);
    session.killsByType[enemyType]++;
    session.killsByAttack[killedByAttack]++;
    session.survivalByType[enemyType].totalSeconds += aliveSeconds;
    session.survivalByType[enemyType].deaths += 1;
    const totalAfter = totalBefore + 1;

    // Mid-match micro-evolution: at kill milestones, nudge the session's
    // live genome in memory (never persisted — evolveOpponent still reads
    // the original DB genome as parent at game-end).
    let mutation: { genome: Genome } | undefined;
    const milestone = MICRO_MUTATION_KILL_MILESTONES.find(
      (m) => m > totalBefore && m <= totalAfter
    );
    if (milestone !== undefined) {
      session.genome = gaService.microMutate(session.genome);
      mutation = { genome: session.genome };
      console.log(`[GA] session=${sessionId} hit ${milestone}-kill milestone — genome mutated live`);
    }

    // Decide spawns if below max enemy count
    const attackBias = markovAttackService.computeAttackBias(session.attackHistory);
    const spawns = await spawnService.decideSpawn(
      session.opponentId,
      attackBias,
      session.genome,
      playerPos,
      currentEnemyCount,
      session.survivalByType
    );

    return { spawns, mutation };
  }

  /**
   * Get current behavior weights (call every ~2s for Utility AI update).
   */
  getBehaviorWeights(sessionId: string) {
    const session = sessions.get(sessionId);
    if (!session) return null;

    const aggressionScore = utilityAIService.computeAggressionScore(
      session.recentActions
    );
    return utilityAIService.getEnemyBehaviorWeights(aggressionScore, session.genome);
  }

  /**
   * Finalize the session for DB storage.
   */
  async finalizeSession(
    sessionId: string,
    playerWon: boolean
  ): Promise<SessionState | null> {
    const session = sessions.get(sessionId);
    if (!session) return null;

    const durationSeconds = (Date.now() - session.startTime) / 1000;

    await prisma.game.create({
      data: {
        opponentId: session.opponentId,
        playerWon,
        roundsPlayed: session.totalRounds,
        totalKills:
          Object.values(session.killsByType).reduce((s, v) => s + v, 0),
        durationSeconds,
        genomeSnapshot: JSON.stringify(session.genome),
        attackCounts: JSON.stringify(session.killsByAttack),
        killsByType: JSON.stringify(session.killsByType),
      },
    });

    sessions.delete(sessionId);
    return session;
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────

  private pruneActions(session: SessionState): void {
    const cutoff = Date.now() - 10_000; // keep last 10s
    session.recentActions = session.recentActions.filter(
      (a) => a.timestamp > cutoff
    );
  }
}

export const gameSessionService = new GameSessionService();
