# Evo-Duel ⚔ — Evolutionary AI Combat

A **2D arena game** where enemies learn your attack patterns and movement using real machine learning: Markov chains, genetic algorithms, and Utility AI.

## 🎮 Game Overview

You control **Asad** in a 2D top-down arena. 2-3 enemies attack at a time, and they **evolve between sessions** using genetic algorithms. The longer you play, the smarter they get.

### Controls
| Input | Action |
|-------|--------|
| **WASD** | Move Asad |
| **Q** | Melee attack (80px AOE, fast) |
| **W** | Range attack (projectile) |
| **E** | Magic attack (slow, heavy damage) |

### Enemy Types
| Type | Label | Resists | Weak To |
|------|-------|---------|---------|
| **Brute** | B | Melee | Range |
| **Specter** | S | Magic | Range |
| **Archer** | A | Range | Melee |
| **Tank** | T | Melee+Range | Magic |
| **Wisp** | W | Magic | Melee |

---

## 🧠 AI Architecture

### 1. Markov Chain (Attack Patterns)
- Tracks your last 30 attacks as a sliding window
- Builds an order-2 Markov chain: `"melee,range" → "magic"` with counts
- **Counter-spawning**: If you use Melee 70% of the time, the AI spawns more Brutes and Tanks (Melee-resistant)
- Stored in PostgreSQL `attack_patterns` table

### 2. Markov Chain (Movement)
- Divides the 900×600 arena into an 8×6 grid of zones
- Records your zone transitions: `"3,2" → "4,2"` with counts
- **Predictive spawning**: Enemies spawn near your predicted next position
- Stored in `movement_patterns` table

### 3. Utility AI — Dynamic Weighting
Every 2 seconds, computes your **aggression score**:
```
aggressionScore = 0.65 * (attacks/5s ÷ 12) + 0.35 * (moves/5s ÷ 50)
```
Then adjusts all active enemies:
- **Aggressive Asad** → enemies speed UP (`1.0–1.4×`), attack LESS (`0.55–1.0×`)
- **Passive Asad** → enemies slow DOWN (`0.65–1.0×`), attack MORE (`1.0–1.5×`)

### 4. Genetic Algorithm (Post-Game)
After each game session ends:
1. Load current genome (parent)
2. Mutate parent via Gaussian noise → parent2
3. **BLX-α crossover** between parent and parent2 → child
4. Mutate child
5. Evaluate **fitness** of child vs parent
6. Winner genome replaces opponent in DB
7. Generation counter increments

Genome structure:
```typescript
{
  patternSensitivity: 0-1,  // how strongly to counter your dominant attack
  spawnBias_brute: 0-1,     // base spawn weight per type
  spawnBias_specter: 0-1,
  spawnBias_archer: 0-1,
  spawnBias_tank: 0-1,
  spawnBias_wisp: 0-1,
  aggressionResponse: 0-1,  // how much to react to your aggression
  speedAdaptation: 0-1,     // how much to vary enemy speed
  mutationRate: 0-1,        // controls GA mutation σ
}
```

---

## 🏗 Project Structure

```
evo-duel/
├── apps/
│   ├── frontend/           # Next.js 14 + TypeScript + Tailwind CSS
│   │   ├── app/
│   │   │   ├── page.tsx              # Opponent selection landing page
│   │   │   └── game/[opponentId]/   # Game arena
│   │   ├── components/
│   │   │   ├── GameCanvas.tsx        # HTML5 Canvas game engine
│   │   │   ├── AIStatsPanel.tsx      # Live AI stats sidebar
│   │   │   ├── AttackBar.tsx         # Q/W/E attack buttons
│   │   │   ├── OpponentCard.tsx      # Opponent selection card
│   │   │   └── RadarChart.tsx        # SVG genome radar chart
│   │   ├── hooks/
│   │   │   └── useGameSocket.ts      # Socket.io game hook
│   │   └── lib/
│   │       └── socket.ts             # Socket.io client singleton
│   │
│   └── backend/            # Express + Socket.io + Prisma + Bull
│       ├── prisma/
│       │   ├── schema.prisma         # DB schema
│       │   └── seed.ts               # 5 starter genomes
│       └── src/
│           ├── index.ts              # Server entrypoint
│           ├── db/client.ts          # Prisma client
│           ├── services/
│           │   ├── MarkovAttackService.ts    # Attack pattern Markov chain
│           │   ├── MarkovMovementService.ts  # Movement Markov chain
│           │   ├── SpawnService.ts           # Counter-spawning logic
│           │   ├── UtilityAIService.ts       # Dynamic weighting
│           │   ├── GeneticAlgorithmService.ts # GA (crossover + mutation)
│           │   └── GameSessionService.ts     # Session orchestration
│           ├── queues/
│           │   └── evolutionQueue.ts  # Bull queue for async GA
│           └── socket/
│               └── gameHandler.ts     # Socket.io event handlers
│
└── packages/
    └── shared/             # Shared TypeScript types + constants
        └── src/
            ├── types.ts          # All game types
            ├── constants.ts      # Stats, starter genomes
            └── attack-matrix.ts  # Damage multiplier matrix
```

---

## 🚀 Quick Start

### Prerequisites
- Node.js 18+
- Docker Desktop (for PostgreSQL + Redis)

### 1. Clone and install
```bash
git clone <repo>
cd evo-duel
npm install
```

### 2. Start database + Redis
```bash
npm run docker:up
```
Wait ~5 seconds for services to be healthy.

### 3. Set up environment
```bash
# Backend
cp apps/backend/.env.example apps/backend/.env

# Frontend
cp apps/frontend/.env.local.example apps/frontend/.env.local
```

### 4. Migrate and seed database
```bash
npm run db:push      # Push schema (dev mode, no migration history)
npm run db:seed      # Seed 5 starter opponent genomes
```

### 5. Run both servers
```bash
npm run dev
```

| Service | URL |
|---------|-----|
| Frontend | http://localhost:3000 |
| Backend | http://localhost:3001 |
| DB Studio | `npm run db:studio` |

---

## 🔌 Socket.io Event Reference

### Client → Server
| Event | Payload | Description |
|-------|---------|-------------|
| `join_game` | `{ opponentId }` | Start a new game session |
| `player_attack` | `{ sessionId, attackType, position, facing, hitEnemyIds }` | Player attacks |
| `player_move` | `{ sessionId, position, velocity }` | Player position update |
| `enemy_killed` | `{ sessionId, enemyId, enemyType, killedByAttack }` | Enemy death event |
| `game_over` | `{ sessionId, playerWon, roundsPlayed, totalKills }` | Game ended |

### Server → Client
| Event | Payload | Description |
|-------|---------|-------------|
| `game_started` | `{ sessionId, opponentName, genome, initialEnemies }` | Session initialized |
| `enemy_spawned` | `{ enemies: SpawnDecision[], attackBias }` | New enemy spawn order |
| `behavior_update` | `{ weights: BehaviorWeights, attackBias }` | Utility AI update (every 2s) |
| `attack_bias_update` | `{ attackBias }` | Attack pattern update |
| `game_ended` | `{ playerWon, genomeDiff, newGeneration }` | Post-GA confirmation |

---

## 🐳 Docker Services

```yaml
postgres: postgresql://evoduel:evoduel_pass@localhost:5432/evoduel
redis:    redis://localhost:6379
```

Stop with: `npm run docker:down`

---

## 5 Starter Opponents

| Name | Specialty | Key Trait |
|------|-----------|-----------|
| **Berserker** | Brute spawning | High aggression response, low pattern sensitivity |
| **Fortress** | Tank spawning | High pattern sensitivity, defensive |
| **Trickster** | Specter + Wisp | High mutation rate, unpredictable |
| **Economist** | Archer spam | Maximum pattern sensitivity, strategic |
| **Balanced** | Equal weights | Perfect starting opponent |

All genomes evolve after each game via the **Bull background queue**.
