import 'dotenv/config';
import { PrismaClient } from './generated/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Start seeding ...');

  // 1. Seed Demo Guest User for Landing Page Demo
  const guestUser = await prisma.user.upsert({
    where: { id: "DEMO-GUEST" },
    update: {},
    create: {
      id: "DEMO-GUEST",
      email: "guest@straps.demo",
      name: "Demo Guest User",
      role: "CLIENT",
      status: "ACTIVE",
      isAdminCreated: true,
    },
  });

  // 2. Seed Coach
  const coach1 = await prisma.user.upsert({
    where: { id: "C00001" },
    update: {},
    create: {
      id: "C00001",
      name: 'Coach One',
      role: 'COACH',
    },
  });

  // 3. Seed Client
  const client1 = await prisma.user.upsert({
    where: { id: "U00001" },
    update: {},
    create: {
      id: "U00001",
      name: 'Client One',
      role: 'CLIENT',
      coachId: coach1.id,
    },
  });

  console.log({ guestUser, coach1, client1 });
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });