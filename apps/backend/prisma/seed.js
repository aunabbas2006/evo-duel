"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const client_1 = require("@prisma/client");
const shared_1 = require("@evo-duel/shared");
const prisma = new client_1.PrismaClient();
async function main() {
    console.log('🌱 Seeding database with 5 starter opponent genomes...\n');
    for (const { name, genome } of shared_1.STARTER_GENOMES) {
        const opponent = await prisma.opponent.upsert({
            where: { name },
            update: { genome: JSON.stringify(genome) },
            create: {
                name,
                genome: JSON.stringify(genome),
                generation: 0,
                wins: 0,
                losses: 0,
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
