import { getEnv } from '../config/env';
import { BootstrapService } from './bootstrap.service';
import { PrismaService } from './prisma.service';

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
