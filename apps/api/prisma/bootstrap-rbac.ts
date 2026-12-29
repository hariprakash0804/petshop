import { PrismaClient } from '@prisma/client';
import { seedRbac, verifyRequiredRoles } from './rbac-seed';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  await seedRbac(prisma);
  const verified = await verifyRequiredRoles(prisma);
  console.log(`RBAC bootstrap verified roles: ${verified.join(', ')}`);
}

main()
  .catch((err) => {
    console.error('RBAC bootstrap failed:', err instanceof Error ? err.message : err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
