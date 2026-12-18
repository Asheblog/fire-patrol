import { getEnv } from '../src/config/env';
import { BootstrapService } from '../src/prisma/bootstrap.service';
import { PrismaService } from '../src/prisma/prisma.service';

async function main(): Promise<void> {
  const prisma = new PrismaService();
  await prisma.$connect();
  const bootstrap = new BootstrapService(prisma);
  const env = getEnv();
  const res = await bootstrap.runIdempotentBootstrap(env.seedDemoData);
  console.log('[seed] FirePatrol bootstrap finished:', res);
  await prisma.$disconnect();
}

main().catch((err) => {
  console.error('[seed] Failed:', err);
  process.exit(1);
});
