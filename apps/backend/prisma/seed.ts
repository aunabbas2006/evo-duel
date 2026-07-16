import { PrismaClient } from '@prisma/client';
import { STARTER_GENOMES } from '@evo-duel/shared';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database with 5 starter opponent genomes...\n');

  for (const { name, genome } of STARTER_GENOMES) {
    const opponent = await prisma.opponent.upsert({
      where: { userId_name: { userId: null, name } },
      update: { genome: JSON.stringify(genome) },
      create: {
        userId: null,
        name,
        genome: JSON.stringify(genome),
        generation: 0,
        totalGames: 0,
      },
    });
    console.log(`  ✅ ${opponent.name} (id: ${opponent.id})`);
  }

  console.log('\n✨ Seed complete! 5 opponents ready to fight.');
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
