'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import {
  Genome,
  AttackBias,
  BehaviorWeights,
  SpawnDecision,
  GameStartedPayload,
  EnemySpawnedPayload,
  BehaviorUpdatePayload,
  GameEndedPayload,
  GenomeMutatedPayload,
  JoinGamePayload,
  PlayerAttackPayload,
  PlayerMovePayload,
  EnemyKilledPayload,
  GameOverPayload,
  AttackType,
  EnemyType,
  Vec2,
} from '@evo-duel/shared';
import { connectSocket, disconnectSocket } from '@/lib/socket';
import { getStoredUser } from '@/lib/auth';

export interface GameSocketState {
  connected: boolean;
  sessionId: string | null;
  opponentName: string;
  genome: Genome | null;
  attackBias: AttackBias;
  behaviorWeights: BehaviorWeights;
  pendingSpawns: SpawnDecision[];
  gameEnded: GameEndedPayload | null;
  error: string | null;
}

const DEFAULT_BIAS: AttackBias = { melee: 0.33, range: 0.33, magic: 0.34 };
const DEFAULT_WEIGHTS: BehaviorWeights = { speedMod: 1, attackRateMod: 1, aggressionScore: 0 };

export function useGameSocket(opponentId: string) {
  const [state, setState] = useState<GameSocketState>({
    connected: false,
    sessionId: null,
    opponentName: '',
    genome: null,
    attackBias: DEFAULT_BIAS,
    behaviorWeights: DEFAULT_WEIGHTS,
    pendingSpawns: [],
    gameEnded: null,
    error: null,
  });

  const sessionIdRef = useRef<string | null>(null);
  const socketRef = useRef(connectSocket());

  // ── Setup socket listeners ──────────────────────────────────────────────
  useEffect(() => {
    const socket = socketRef.current;

    const onConnect = () => {
      setState((s) => ({ ...s, connected: true, error: null }));
      // Join game immediately on connect
      const user = getStoredUser();
      const payload: JoinGamePayload = { opponentId, userId: user?.id };
      socket.emit('join_game', payload);
    };

    const onDisconnect = () => {
      setState((s) => ({ ...s, connected: false }));
    };

    const onConnectError = (err: Error) => {
      setState((s) => ({
        ...s,
        error: `Cannot connect to server: ${err.message}`,
      }));
    };

    const onGameStarted = (data: GameStartedPayload) => {
      sessionIdRef.current = data.sessionId;
      setState((s) => ({
        ...s,
        sessionId: data.sessionId,
        opponentName: data.opponentName,
        genome: data.genome,
        pendingSpawns: data.initialEnemies,
      }));
    };

    const onEnemySpawned = (data: EnemySpawnedPayload) => {
      setState((s) => ({
        ...s,
        pendingSpawns: [...s.pendingSpawns, ...data.enemies],
        attackBias: data.attackBias,
      }));
    };

    const onBehaviorUpdate = (data: BehaviorUpdatePayload) => {
      setState((s) => ({
        ...s,
        behaviorWeights: data.weights,
        attackBias: data.attackBias,
      }));
    };

    const onAttackBiasUpdate = (data: { attackBias: AttackBias }) => {
      setState((s) => ({ ...s, attackBias: data.attackBias }));
    };

    const onGenomeMutated = (data: GenomeMutatedPayload) => {
      setState((s) => ({ ...s, genome: data.genome }));
    };

    const onGameEnded = (data: GameEndedPayload) => {
      setState((s) => ({ ...s, gameEnded: data }));
    };

    const onError = (data: { message: string }) => {
      setState((s) => ({ ...s, error: data.message }));
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onConnectError);
    socket.on('game_started', onGameStarted);
    socket.on('enemy_spawned', onEnemySpawned);
    socket.on('behavior_update', onBehaviorUpdate);
    socket.on('attack_bias_update', onAttackBiasUpdate);
    socket.on('genome_mutated', onGenomeMutated);
    socket.on('game_ended', onGameEnded);
    socket.on('error', onError);

    if (socket.connected) {
      // Socket connected before listeners were attached — join immediately
      onConnect();
    } else {
      socket.connect();
    }

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onConnectError);
      socket.off('game_started', onGameStarted);
      socket.off('enemy_spawned', onEnemySpawned);
      socket.off('behavior_update', onBehaviorUpdate);
      socket.off('attack_bias_update', onAttackBiasUpdate);
      socket.off('genome_mutated', onGenomeMutated);
      socket.off('game_ended', onGameEnded);
      socket.off('error', onError);
    };
  }, [opponentId]);

  // ── Emit helpers ────────────────────────────────────────────────────────

  const emitAttack = useCallback(
    (attackType: AttackType, position: Vec2, facing: Vec2, hitEnemyIds: string[]) => {
      if (!sessionIdRef.current) return;
      const payload: PlayerAttackPayload = {
        sessionId: sessionIdRef.current,
        attackType,
        position,
        facing,
        hitEnemyIds,
      };
      socketRef.current.emit('player_attack', payload);
    },
    []
  );

  const emitMove = useCallback((position: Vec2, velocity: Vec2) => {
    if (!sessionIdRef.current) return;
    const payload: PlayerMovePayload = {
      sessionId: sessionIdRef.current,
      position,
      velocity,
    };
    socketRef.current.emit('player_move', payload);
  }, []);

  const emitEnemyKilled = useCallback(
    (
      enemyId: string,
      enemyType: EnemyType,
      killedByAttack: AttackType,
      currentEnemyCount?: number,
      playerPos?: { x: number; y: number },
      aliveSeconds?: number
    ) => {
      if (!sessionIdRef.current) return;
      const payload: any = {
        sessionId: sessionIdRef.current,
        enemyId,
        enemyType,
        killedByAttack,
        currentEnemyCount: currentEnemyCount ?? 0,
        playerPos: playerPos || { x: 0, y: 0 },
        aliveSeconds: aliveSeconds ?? 0,
      };
      socketRef.current.emit('enemy_killed', payload);
    },
    []
  );

  const emitGameOver = useCallback(
    (playerWon: boolean, roundsPlayed: number, totalKills: number) => {
      if (!sessionIdRef.current) return;
      const payload: GameOverPayload = {
        sessionId: sessionIdRef.current,
        playerWon,
        roundsPlayed,
        totalKills,
      };
      socketRef.current.emit('game_over', payload);
    },
    []
  );

  /** Clear pending spawns after they've been consumed by the game canvas */
  const consumeSpawns = useCallback(() => {
    setState((s) => ({ ...s, pendingSpawns: [] }));
  }, []);

  return {
    ...state,
    emitAttack,
    emitMove,
    emitEnemyKilled,
    emitGameOver,
    consumeSpawns,
  };
}
