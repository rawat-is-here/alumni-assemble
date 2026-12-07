import { Prisma, PrismaClient } from '@prisma/client';
import env from './env';

const cache_wala_variable = globalThis as unknown as {
  prismavar: PrismaClient | undefined;
};

const prismakelog: Prisma.LogLevel[] =
  env.nodeenv === 'development' ? ['warn', 'error'] : ['error'];

const prismavar =
  cache_wala_variable.prismavar ??
  new PrismaClient({
    datasourceUrl: env.databaseurl,
    log: prismakelog,
  });

if (env.nodeenv !== 'production') {
  cache_wala_variable.prismavar = prismavar;
}

export default prismavar;
